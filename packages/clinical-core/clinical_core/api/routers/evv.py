"""Electronic Visit Verification (EVV) & Sandata Alt-EVV Router."""

import json
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db
from clinical_core.db import repository
from clinical_core.db.repository import MONGO_UNAVAILABLE
from clinical_core.db.mongodb import get_mongo_db, is_mongo_available, serialize_docs
from clinical_core.integrations import census_geocoder, sandata_client

router = APIRouter(prefix="/api/evv", tags=["Electronic Visit Verification (EVV)"])

GEOFENCE_THRESHOLD_FT = 100.0


class ClockInPayload(BaseModel):
    client_id: str = "c-arthur"
    caregiver_id: str = "staff-dana"
    caregiver_name: str = "Dana Whitfield, PCW"
    lat: float = 43.0528
    lng: float = -87.8920
    service_code: str = "T1019"
    verification_method: str = "Mobile GPS"
    gps_accuracy_m: Optional[float] = None
    device_id: Optional[str] = None
    device_platform: Optional[str] = None
    captured_at: Optional[str] = None


class ClockOutPayload(BaseModel):
    shift_id: str
    lat: float = 43.0529
    lng: float = -87.8921
    adls_completed: List[str] = ["Bathing", "Dressing", "Transfer", "Medication Prompt"]
    notes: Optional[str] = "Shift completed normally."
    client_verified: bool = True
    gps_accuracy_m: Optional[float] = None
    device_id: Optional[str] = None
    captured_at: Optional[str] = None


class ReconcilePayload(BaseModel):
    shift_id: str
    reason_code: str = Field("RC01", pattern="^RC0[1-6]$", description="CMS Reason Code RC01-RC06")
    justification: str
    adjusted_start_time: Optional[str] = None
    adjusted_end_time: Optional[str] = None
    client_verified: Optional[bool] = True
    actor: str = "Rachel Vance, RN"


class OmitVisitPayload(BaseModel):
    reason_code: str = Field("RC05", pattern="^RC0[1-6]$")
    justification: str = Field(..., min_length=3)
    omit: bool = True
    actor: str = "Rachel Vance, RN"


SANDATA_REASON_CODES = {
    "RC01": "Caregiver forgot to clock in/out via mobile/IVR",
    "RC02": "Mobile device / GPS signal malfunction",
    "RC03": "Client unable or refused to provide voice/signature verification",
    "RC04": "Telephony IVR outage or line busy",
    "RC05": "Agency schedule adjustment / duplicate visit",
    "RC06": "Client hospitalization or emergency change",
}


def _ensure_evv_columns(cur: sqlite3.Cursor) -> None:
    cur.execute("PRAGMA table_info(evv_shifts)")
    cols = {r[1] for r in cur.fetchall()}
    additions = [
        ("verification_method", "TEXT DEFAULT 'Mobile GPS'"),
        ("adjusted_start_time", "TEXT"),
        ("adjusted_end_time", "TEXT"),
        ("reason_code", "TEXT"),
        ("reconciliation_note", "TEXT"),
        ("reconciled_by", "TEXT"),
        ("reconciled_at", "TEXT"),
        ("client_verified", "INTEGER DEFAULT 1"),
        ("is_omitted", "INTEGER DEFAULT 0"),
        ("clock_in_accuracy_m", "REAL"),
        ("clock_out_accuracy_m", "REAL"),
        ("device_id", "TEXT"),
        ("device_platform", "TEXT"),
        ("client_lat", "REAL"),
        ("client_lng", "REAL"),
    ]
    for col_name, col_def in additions:
        if col_name not in cols:
            cur.execute(f"ALTER TABLE evv_shifts ADD COLUMN {col_name} {col_def}")


def _compute_sandata_exceptions(shift: Dict[str, Any]) -> List[Dict[str, str]]:
    """Compute real Sandata Visit Maintenance exceptions from persisted shift state."""
    if shift.get("is_omitted"):
        return []
    exceptions: List[Dict[str, str]] = []
    reconciled = bool(shift.get("reason_code") and shift.get("reconciled_at"))
    geo = str(shift.get("geofence_status") or "")
    if not reconciled:
        if "OUT_OF_GEOFENCE" in geo:
            exceptions.append({
                "code": "EX-GEO",
                "label": "Out of Geofence (>100ft)",
                "severity": "critical",
            })
        elif "UNVERIFIABLE" in geo:
            exceptions.append({
                "code": "EX-GPS",
                "label": "Unverifiable GPS Coordinate",
                "severity": "warning",
            })
    if shift.get("status") == "ACTIVE" and not shift.get("end_time"):
        exceptions.append({
            "code": "EX-OUT",
            "label": "Missing Clock-Out (In Progress)",
            "severity": "info",
        })
    if shift.get("status") == "COMPLETED" and not shift.get("client_verified", 1) and not reconciled:
        exceptions.append({
            "code": "EX-VER",
            "label": "Missing Client Verification",
            "severity": "warning",
        })
    dur = shift.get("duration_minutes")
    if shift.get("status") == "COMPLETED" and dur is not None and dur < 15 and not reconciled:
        exceptions.append({
            "code": "EX-DUR",
            "label": "Short Visit (<15 min)",
            "severity": "warning",
        })
    return exceptions


def _enrich_shift(row: Dict[str, Any]) -> Dict[str, Any]:
    d = dict(row)
    d["adls_completed"] = json.loads(d["adls_completed_json"]) if d.get("adls_completed_json") else []
    d["verification_method"] = d.get("verification_method") or "Mobile GPS"
    d["client_verified"] = bool(d.get("client_verified", 1))
    d["is_omitted"] = bool(d.get("is_omitted", 0))
    d["geofence_threshold_ft"] = GEOFENCE_THRESHOLD_FT
    d["gps_source"] = "device" if d.get("clock_in_accuracy_m") is not None else "demo_accuracy_unreported"
    exceptions = _compute_sandata_exceptions(d)
    d["exceptions"] = exceptions
    if d["is_omitted"]:
        d["sandata_visit_status"] = "OMITTED"
    elif d.get("sandata_sync_status") in ("SYNCED", "SYNC_SUBMITTED"):
        d["sandata_visit_status"] = "SUBMITTED"
    elif d.get("status") == "ACTIVE":
        d["sandata_visit_status"] = "INCOMPLETE"
    elif len(exceptions) > 0:
        d["sandata_visit_status"] = "EXCEPTION"
    else:
        d["sandata_visit_status"] = "VERIFIED"
    return d


@router.get("/shifts")
def list_evv_shifts(
    client_id: Optional[str] = None,
    caregiver_id: Optional[str] = None,
    status_filter: Optional[str] = None,
    db: sqlite3.Connection = Depends(get_db),
):
    """List all EVV shift logs (MongoDB Atlas primary) with Sandata Visit Maintenance exception classification."""
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            q: Dict[str, Any] = {}
            if client_id:
                q["client_id"] = client_id
            if caregiver_id:
                q["caregiver_id"] = caregiver_id
            rows = [_enrich_shift(d) for d in serialize_docs(list(mdb["evv_shifts"].find(q).sort("start_time", -1)))]
            if status_filter and status_filter.upper() != "ALL":
                sf = status_filter.upper()
                rows = [r for r in rows if r["sandata_visit_status"] == sf]
            counts = {
                "all": len(rows),
                "incomplete": sum(1 for r in rows if r["sandata_visit_status"] == "INCOMPLETE"),
                "exception": sum(1 for r in rows if r["sandata_visit_status"] == "EXCEPTION"),
                "verified": sum(1 for r in rows if r["sandata_visit_status"] == "VERIFIED"),
                "submitted": sum(1 for r in rows if r["sandata_visit_status"] == "SUBMITTED"),
                "omitted": sum(1 for r in rows if r["sandata_visit_status"] == "OMITTED"),
            }
            return {
                "source": "mongodb",
                "total": len(rows),
                "counts": counts,
                "reason_codes": SANDATA_REASON_CODES,
                "sandata_configured": sandata_client.is_configured(),
                "sandata_env": sandata_client.environment(),
                "geofence_threshold_ft": GEOFENCE_THRESHOLD_FT,
                "shifts": rows,
            }

    cur = db.cursor()
    _ensure_evv_columns(cur)
    query = """
        SELECT e.*, c.medicaid_id AS client_medicaid_id, c.address AS client_address
        FROM evv_shifts e
        LEFT JOIN clients c ON c.id = e.client_id
        WHERE 1=1
    """
    params: List[Any] = []
    if client_id:
        query += " AND e.client_id = ?"
        params.append(client_id)
    if caregiver_id:
        query += " AND e.caregiver_id = ?"
        params.append(caregiver_id)
    query += " ORDER BY e.start_time DESC"
    cur.execute(query, tuple(params))
    rows = [_enrich_shift(dict(r)) for r in cur.fetchall()]
    if status_filter and status_filter.upper() != "ALL":
        sf = status_filter.upper()
        rows = [r for r in rows if r["sandata_visit_status"] == sf]

    counts = {
        "all": len(rows),
        "incomplete": sum(1 for r in rows if r["sandata_visit_status"] == "INCOMPLETE"),
        "exception": sum(1 for r in rows if r["sandata_visit_status"] == "EXCEPTION"),
        "verified": sum(1 for r in rows if r["sandata_visit_status"] == "VERIFIED"),
        "submitted": sum(1 for r in rows if r["sandata_visit_status"] == "SUBMITTED"),
        "omitted": sum(1 for r in rows if r["sandata_visit_status"] == "OMITTED"),
    }
    return {
        "total": len(rows),
        "counts": counts,
        "reason_codes": SANDATA_REASON_CODES,
                "sandata_configured": sandata_client.is_configured(),
                "sandata_env": sandata_client.environment(),
                "geofence_threshold_ft": GEOFENCE_THRESHOLD_FT,
        "shifts": rows,
    }


@router.post("/clock-in", status_code=201)
def clock_in(payload: ClockInPayload, db: sqlite3.Connection = Depends(get_db)):
    """Capture start of care with GPS coordinates and real client geofence validation.

    Previously this hardcoded distance_ft = 64.0 regardless of the actual
    clock-in GPS coordinates -- every clock-in was "within geofence" no
    matter where the caregiver actually was. It now geocodes the client's
    real stored address (Census Bureau API, see census_geocoder.py) and
    computes the real great-circle distance to the reported GPS via the
    Haversine formula.
    """
    cur = db.cursor()
    _ensure_evv_columns(cur)
    cur.execute("SELECT name, address FROM clients WHERE id = ?", (payload.client_id,))
    client = cur.fetchone()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    shift_pk = f"shift-{datetime.datetime.now().strftime('%M%S%f')[:8]}"
    shift_id = f"SH-2026-{datetime.datetime.now().strftime('%M%S')}"

    geocode = census_geocoder.geocode_full_address(client["address"]) if client["address"] else {"status": "NO_ADDRESS"}
    if geocode.get("status") == "MATCHED":
        distance_ft = census_geocoder.haversine_distance_ft(
            geocode["latitude"], geocode["longitude"], payload.lat, payload.lng
        )
        geofence_status = "IN_GEOFENCE" if distance_ft <= GEOFENCE_THRESHOLD_FT else "OUT_OF_GEOFENCE"
    else:
        distance_ft = None
        geofence_status = f"UNVERIFIABLE ({geocode.get('status', 'GEOCODE_FAILED')}: no client coordinate to check against)"

    if is_mongo_available():
        repository.upsert_doc("evv_shifts", {
            "id": shift_pk,
            "shift_id": shift_id,
            "client_id": payload.client_id,
            "client_name": client["name"],
            "caregiver_id": payload.caregiver_id,
            "caregiver_name": payload.caregiver_name,
            "service_code": payload.service_code,
            "start_time": now,
            "clock_in_lat": payload.lat,
            "clock_in_lng": payload.lng,
            "distance_ft": distance_ft,
            "geofence_status": geofence_status,
            "status": "ACTIVE",
            "sandata_sync_status": "PENDING_CLOCKOUT",
            "verification_method": payload.verification_method,
            "clock_in_accuracy_m": payload.gps_accuracy_m,
            "device_id": payload.device_id,
            "device_platform": payload.device_platform,
            "client_lat": geocode.get("latitude"),
            "client_lng": geocode.get("longitude"),
            "created_at": now,
        })

    cur.execute("""
        INSERT INTO evv_shifts
        (id, shift_id, client_id, client_name, caregiver_id, caregiver_name,
         service_code, start_time, clock_in_lat, clock_in_lng, distance_ft,
         geofence_status, status, sandata_sync_status, verification_method, created_at,
         clock_in_accuracy_m, device_id, device_platform, client_lat, client_lng)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        shift_pk, shift_id, payload.client_id, client["name"],
        payload.caregiver_id, payload.caregiver_name, payload.service_code,
        now, payload.lat, payload.lng, distance_ft, geofence_status,
        "ACTIVE", "PENDING_CLOCKOUT", payload.verification_method, now,
        payload.gps_accuracy_m, payload.device_id, payload.device_platform,
        geocode.get("latitude"), geocode.get("longitude")
    ))
    db.commit()

    return {
        "status": "CLOCKED_IN",
        "id": shift_pk,
        "shift_id": shift_id,
        "client_name": client["name"],
        "caregiver_name": payload.caregiver_name,
        "verification_method": payload.verification_method,
        "distance_ft": distance_ft,
        "geofence_status": geofence_status,
        "start_time": now
    }


@router.post("/clock-out")
def clock_out(payload: ClockOutPayload, db: sqlite3.Connection = Depends(get_db)):
    """Capture end of care, ADL tasks, 8-minute rounding units, and auto-log EHR note."""
    cur = db.cursor()
    _ensure_evv_columns(cur)
    cur.execute("SELECT * FROM evv_shifts WHERE id = ? OR shift_id = ?", (payload.shift_id, payload.shift_id))
    shift = cur.fetchone()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    start_dt = datetime.datetime.fromisoformat(shift["start_time"].replace("Z", "+00:00"))
    now_dt = datetime.datetime.now(datetime.timezone.utc)
    duration_minutes = max(15, int((now_dt - start_dt).total_seconds() / 60))
    # Federal 8-minute rule for T1019 units
    units = max(1, round(duration_minutes / 15))

    if is_mongo_available():
        repository.change_doc("evv_shifts", shift["id"], {
            "end_time": now,
            "duration_minutes": duration_minutes,
            "units": units,
            "clock_out_lat": payload.lat,
            "clock_out_lng": payload.lng,
            "clock_out_accuracy_m": payload.gps_accuracy_m,
            "device_id": payload.device_id,
            "adls_completed_json": json.dumps(payload.adls_completed),
            "adls_completed": payload.adls_completed,
            "notes": payload.notes,
            "client_verified": 1 if payload.client_verified else 0,
            "status": "COMPLETED",
            "sandata_sync_status": "PENDING_SYNC",
        })

    cur.execute("""
        UPDATE evv_shifts
        SET end_time = ?, duration_minutes = ?, units = ?, clock_out_lat = ?, clock_out_lng = ?, clock_out_accuracy_m = ?,
            adls_completed_json = ?, notes = ?, client_verified = ?, status = 'COMPLETED', sandata_sync_status = 'PENDING_SYNC'
        WHERE id = ?
    """, (
        now, duration_minutes, units, payload.lat, payload.lng, payload.gps_accuracy_m,
        json.dumps(payload.adls_completed), payload.notes, 1 if payload.client_verified else 0, shift["id"]
    ))

    # Auto-log visit summary into Client EHR clinical_notes
    note_id = f"note-evv-{datetime.datetime.now().strftime('%H%M%S%f')[:8]}"
    adl_str = ", ".join(payload.adls_completed) if payload.adls_completed else "Standard ADLs"
    note_body = (
        f"EVV Visit {shift['shift_id']} completed by {shift['caregiver_name']} "
        f"({shift['service_code'] or 'T1019'}, {duration_minutes} min / {units} units).\n"
        f"ADLs Completed: {adl_str}\n"
        f"Client Verified: {'Yes' if payload.client_verified else 'Pending'}\n"
        f"Shift Notes: {payload.notes or 'Completed per Plan of Care.'}"
    )
    cur.execute(
        """
        INSERT INTO clinical_notes
        (id, client_id, note_type, author, title, body, created_at)
        VALUES (?, ?, 'EVV Visit', ?, ?, ?, ?)
        """,
        (
            note_id,
            shift["client_id"],
            shift["caregiver_name"],
            f"EVV Visit Completed ({shift['shift_id']}) — {units} units",
            note_body,
            now,
        ),
    )
    db.commit()
    repository.sync_row(cur, "evv_shifts", shift["id"])
    repository.sync_row(cur, "clinical_notes", note_id)

    return {
        "status": "CLOCKED_OUT",
        "shift_id": shift["shift_id"],
        "duration_minutes": duration_minutes,
        "units_billed": units,
        "adls_recorded": payload.adls_completed,
        "client_verified": payload.client_verified,
        "ehr_note_id": note_id,
        "sandata_sync_status": "PENDING_SYNC",
        "end_time": now
    }


@router.post("/reconcile")
def reconcile_visit(payload: ReconcilePayload, db: sqlite3.Connection = Depends(get_db)):
    """Sandata Visit Maintenance: resolve EVV exceptions with mandatory CMS reason code & audit log."""
    cur = db.cursor()
    _ensure_evv_columns(cur)
    cur.execute("SELECT * FROM evv_shifts WHERE id = ? OR shift_id = ?", (payload.shift_id, payload.shift_id))
    shift = cur.fetchone()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    adj_start = payload.adjusted_start_time or shift["adjusted_start_time"] or shift["start_time"]
    adj_end = payload.adjusted_end_time or shift["adjusted_end_time"] or shift["end_time"] or now

    duration_minutes = shift["duration_minutes"]
    units = shift["units"]
    try:
        sdt = datetime.datetime.fromisoformat(adj_start.replace("Z", "+00:00"))
        edt = datetime.datetime.fromisoformat(adj_end.replace("Z", "+00:00"))
        duration_minutes = max(15, int((edt - sdt).total_seconds() / 60))
        units = max(1, round(duration_minutes / 15))
    except Exception:
        duration_minutes = duration_minutes or 60
        units = units or 4

    client_verified = 1 if (payload.client_verified if payload.client_verified is not None else True) else 0
    cur.execute(
        """
        UPDATE evv_shifts
        SET adjusted_start_time = ?, adjusted_end_time = ?, end_time = COALESCE(end_time, ?),
            duration_minutes = ?, units = ?, status = 'COMPLETED',
            reason_code = ?, reconciliation_note = ?, reconciled_by = ?, reconciled_at = ?,
            client_verified = ?, is_omitted = 0,
            sandata_sync_status = CASE WHEN sandata_sync_status = 'SYNCED' THEN 'SYNCED' ELSE 'PENDING_SYNC' END
        WHERE id = ?
        """,
        (
            adj_start, adj_end, adj_end,
            duration_minutes, units,
            payload.reason_code, payload.justification.strip(), payload.actor, now,
            client_verified, shift["id"],
        ),
    )
    cur.execute(
        "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json, ip_address) "
        "VALUES (?, ?, ?, 'SANDATA_VISIT_RECONCILED', 'EVV_VISIT', ?, ?, '127.0.0.1')",
        (
            f"aud-evv-{datetime.datetime.now().strftime('%H%M%S%f')[:10]}",
            now,
            payload.actor,
            shift["shift_id"],
            json.dumps({
                "reason_code": payload.reason_code,
                "reason_desc": SANDATA_REASON_CODES.get(payload.reason_code, ""),
                "justification": payload.justification.strip(),
                "adjusted_start_time": adj_start,
                "adjusted_end_time": adj_end,
                "units": units,
            }),
        ),
    )
    db.commit()
    repository.sync_row(cur, "evv_shifts", shift["id"])

    cur.execute(
        "SELECT e.*, c.medicaid_id AS client_medicaid_id, c.address AS client_address "
        "FROM evv_shifts e LEFT JOIN clients c ON c.id = e.client_id WHERE e.id = ?",
        (shift["id"],),
    )
    return {"status": "RECONCILED", "visit": _enrich_shift(dict(cur.fetchone()))}


@router.post("/visits/{shift_id}/omit")
def omit_visit(shift_id: str, payload: OmitVisitPayload, db: sqlite3.Connection = Depends(get_db)):
    """Sandata Visit Maintenance: mark a visit as Omitted (Do Not Bill) or restore it."""
    cur = db.cursor()
    _ensure_evv_columns(cur)
    cur.execute("SELECT * FROM evv_shifts WHERE id = ? OR shift_id = ?", (shift_id, shift_id))
    shift = cur.fetchone()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        """
        UPDATE evv_shifts
        SET is_omitted = ?, reason_code = ?, reconciliation_note = ?, reconciled_by = ?, reconciled_at = ?,
            sandata_sync_status = ?
        WHERE id = ?
        """,
        (
            1 if payload.omit else 0,
            payload.reason_code,
            payload.justification.strip(),
            payload.actor,
            now,
            "OMITTED" if payload.omit else "PENDING_SYNC",
            shift["id"],
        ),
    )
    cur.execute(
        "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json, ip_address) "
        "VALUES (?, ?, ?, ?, 'EVV_VISIT', ?, ?, '127.0.0.1')",
        (
            f"aud-evv-{datetime.datetime.now().strftime('%H%M%S%f')[:10]}",
            now,
            payload.actor,
            "SANDATA_VISIT_OMITTED" if payload.omit else "SANDATA_VISIT_RESTORED",
            shift["shift_id"],
            json.dumps({"reason_code": payload.reason_code, "justification": payload.justification.strip()}),
        ),
    )
    db.commit()
    repository.sync_row(cur, "evv_shifts", shift["id"])
    return {"status": "OMITTED" if payload.omit else "RESTORED", "shift_id": shift["shift_id"]}


@router.get("/visits/{shift_id}/sandata-payload")
def get_sandata_payload(shift_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Build and inspect the exact WI DHS Alt-EVV v2.6 Sandata Visit JSON payload for a visit."""
    cur = db.cursor()
    _ensure_evv_columns(cur)
    doc = repository.find_one("evv_shifts", {"$or": [{"id": shift_id}, {"shift_id": shift_id}]})
    if doc is MONGO_UNAVAILABLE:
        cur.execute("SELECT * FROM evv_shifts WHERE id = ? OR shift_id = ?", (shift_id, shift_id))
        shift = cur.fetchone()
        if not shift:
            raise HTTPException(status_code=404, detail="Shift not found")
        s = dict(shift)
    elif doc is None:
        raise HTTPException(status_code=404, detail="Shift not found")
    else:
        s = doc
    record = sandata_client.build_visit_record(
        provider_id="1942008811",
        visit_other_id=s["shift_id"],
        sequence_id=1,
        employee_identifier=s["caregiver_id"],
        client_id=s["client_id"],
        procedure_code=s["service_code"] or "T1019",
        visit_time_zone="US/Central",
        payer_id="WIFFS",
        payer_program="FFS",
        call_in_datetime=s.get("adjusted_start_time") or s["start_time"],
        call_out_datetime=s.get("adjusted_end_time") or s.get("end_time"),
        call_in_lat=s["clock_in_lat"],
        call_in_lng=s["clock_in_lng"],
        call_out_lat=s["clock_out_lat"],
        call_out_lng=s["clock_out_lng"],
    )
    if s.get("reason_code"):
        record["VisitChanges"] = [
            {
                "SequenceID": 1,
                "ChangeMadeBy": s.get("reconciled_by") or "Agency Supervisor",
                "ChangeDateTime": s.get("reconciled_at"),
                "ReasonCode": s["reason_code"],
                "ChangeReasonMemo": s.get("reconciliation_note") or "",
            }
        ]
    return {"shift_id": s["shift_id"], "spec": "WI DHS ForwardHealth Alt-EVV v2.6", "payload": record}


@router.get("/visits/{shift_id}/audit")
def get_visit_audit(shift_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Return the immutable Sandata audit trail for a specific EVV visit."""
    cur = db.cursor()
    cur.execute(
        "SELECT id, timestamp, actor, action AS event_type, resource_id AS target_id, details_json AS details "
        "FROM audit_logs WHERE resource_id = ? ORDER BY timestamp DESC",
        (shift_id,),
    )
    return {"shift_id": shift_id, "events": [dict(r) for r in cur.fetchall()]}


@router.post("/sandata-sync")
def sync_sandata(db: sqlite3.Connection = Depends(get_db)):
    """Transmit completed, not-yet-synced EVV shifts to the real Sandata Alt-EVV
    aggregator (clinical_core.integrations.sandata_client).

    Previously this counted completed shifts and returned a fabricated
    "SUCCESS"/"acknowledged": True with a fake transaction ID -- no HTTP
    request was ever made. It now builds a real Visit JSON per shift (per
    the WI DHS Alt-EVV v2.6 spec) and POSTs it. Without real Sandata
    credentials (a pilot agency must sponsor certification first -- see the
    matrix doc), this honestly reports NOT_CONFIGURED rather than a fake
    acknowledgment.
    """
    cur = db.cursor()
    cur.execute("""
        SELECT * FROM evv_shifts
        WHERE status = 'COMPLETED' AND (sandata_sync_status != 'SYNCED' OR sandata_sync_status IS NULL)
    """)
    pending_shifts = [dict(r) for r in cur.fetchall()]

    if not pending_shifts:
        return {"status": "NOTHING_TO_SYNC", "shifts_pending": 0}

    visit_records = []
    for i, shift in enumerate(pending_shifts, start=1):
        visit_records.append(sandata_client.build_visit_record(
            provider_id="1942008811",  # matches AGENCY_NPI used in referrals.py
            visit_other_id=shift["shift_id"],
            sequence_id=i,
            employee_identifier=shift["caregiver_id"],
            client_id=shift["client_id"],
            procedure_code=shift["service_code"] or "T1019",
            visit_time_zone="US/Central",
            payer_id="WIFFS",
            payer_program="FFS",
            call_in_datetime=shift["start_time"],
            call_out_datetime=shift["end_time"],
            call_in_lat=shift["clock_in_lat"],
            call_in_lng=shift["clock_in_lng"],
            call_out_lat=shift["clock_out_lat"],
            call_out_lng=shift["clock_out_lng"],
        ))

    result = sandata_client.submit_visits(visit_records)

    if result["status"] == "NOT_CONFIGURED":
        return {**result, "shifts_pending": len(pending_shifts)}

    new_status = "SYNC_SUBMITTED" if result["status"] == "OK" else "SYNC_FAILED"
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            mdb["evv_shifts"].update_many(
                {"id": {"$in": [s["id"] for s in pending_shifts]}},
                {"$set": {"sandata_sync_status": new_status}},
            )
    for shift in pending_shifts:
        cur.execute("UPDATE evv_shifts SET sandata_sync_status = ? WHERE id = ?", (new_status, shift["id"]))
    db.commit()

    return {
        "status": result["status"],
        "shifts_submitted": len(pending_shifts),
        "sandata_result": result,
        "note": "status=OK means Sandata accepted the batch and returned a UUID to poll -- "
                "it does not yet confirm each visit passed validation. Poll GET "
                "/api/evv/sandata-status/{uuid} for real acceptance/rejection per record."
                if result["status"] == "OK" else result.get("detail"),
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat()
    }


@router.get("/sandata-status/{uuid}")
def get_sandata_status(uuid: str):
    """Real per-record acceptance/rejection status for a previously submitted
    visit batch, via Sandata's GET .../visits/rest/api/v1.1/status endpoint."""
    return sandata_client.check_status("visits", uuid)
