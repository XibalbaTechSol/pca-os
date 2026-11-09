"""Electronic Visit Verification (EVV) & Sandata Alt-EVV Router."""

import json
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db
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


class ClockOutPayload(BaseModel):
    shift_id: str
    lat: float = 43.0529
    lng: float = -87.8921
    adls_completed: List[str] = ["Bathing", "Dressing", "Transfer", "Medication Prompt"]
    notes: Optional[str] = "Shift completed normally."


class ReconcilePayload(BaseModel):
    shift_id: str
    reason_code: str = Field("RC01", pattern="^RC0[1-6]$", description="CMS Reason Code RC01-RC06")
    justification: str


@router.get("/shifts")
def list_evv_shifts(client_id: Optional[str] = None, caregiver_id: Optional[str] = None, db: sqlite3.Connection = Depends(get_db)):
    """List all EVV shift logs including live radar and historical visits."""
    cur = db.cursor()
    query = "SELECT * FROM evv_shifts WHERE 1=1"
    params = []
    if client_id:
        query += " AND client_id = ?"
        params.append(client_id)
    if caregiver_id:
        query += " AND caregiver_id = ?"
        params.append(caregiver_id)
    query += " ORDER BY start_time DESC"
    cur.execute(query, tuple(params))
    rows = []
    for r in cur.fetchall():
        d = dict(r)
        d["adls_completed"] = json.loads(d["adls_completed_json"]) if d.get("adls_completed_json") else []
        rows.append(d)
    return {"total": len(rows), "shifts": rows}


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
        # Honest fallback: can't validate geofence without a real client coordinate.
        # Previously this case didn't exist at all -- every clock-in silently
        # "passed" geofencing regardless of whether validation was even possible.
        distance_ft = None
        geofence_status = f"UNVERIFIABLE ({geocode.get('status', 'GEOCODE_FAILED')}: no client coordinate to check against)"

    cur.execute("""
        INSERT INTO evv_shifts
        (id, shift_id, client_id, client_name, caregiver_id, caregiver_name,
         service_code, start_time, clock_in_lat, clock_in_lng, distance_ft,
         geofence_status, status, sandata_sync_status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        shift_pk, shift_id, payload.client_id, client["name"],
        payload.caregiver_id, payload.caregiver_name, payload.service_code,
        now, payload.lat, payload.lng, distance_ft, geofence_status,
        "ACTIVE", "PENDING_CLOCKOUT", now
    ))
    db.commit()

    return {
        "status": "CLOCKED_IN",
        "shift_id": shift_id,
        "client_name": client["name"],
        "caregiver_name": payload.caregiver_name,
        "distance_ft": distance_ft,
        "geofence_status": geofence_status,
        "start_time": now
    }


@router.post("/clock-out")
def clock_out(payload: ClockOutPayload, db: sqlite3.Connection = Depends(get_db)):
    """Capture end of care, ADL tasks, and calculate 8-minute rounding units."""
    cur = db.cursor()
    cur.execute("SELECT * FROM evv_shifts WHERE id = ? OR shift_id = ?", (payload.shift_id, payload.shift_id))
    shift = cur.fetchone()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    # Compute duration
    start_dt = datetime.datetime.fromisoformat(shift["start_time"].replace("Z", "+00:00"))
    now_dt = datetime.datetime.now(datetime.timezone.utc)
    duration_minutes = max(15, int((now_dt - start_dt).total_seconds() / 60))
    # Federal 8-minute rule for T1019 units
    units = max(1, round(duration_minutes / 15))

    cur.execute("""
        UPDATE evv_shifts
        SET end_time = ?, duration_minutes = ?, units = ?, clock_out_lat = ?, clock_out_lng = ?,
            adls_completed_json = ?, notes = ?, status = 'COMPLETED', sandata_sync_status = 'PENDING_SYNC'
        WHERE id = ?
    """, (
        now, duration_minutes, units, payload.lat, payload.lng,
        json.dumps(payload.adls_completed), payload.notes, shift["id"]
    ))
    db.commit()

    return {
        "status": "CLOCKED_OUT",
        "shift_id": shift["shift_id"],
        "duration_minutes": duration_minutes,
        "units_billed": units,
        "adls_recorded": payload.adls_completed,
        # Previously hardcoded "SYNCED" here, before any transmission to Sandata
        # was ever attempted. Real sync now happens via POST /api/evv/sandata-sync.
        "sandata_sync_status": "PENDING_SYNC",
        "end_time": now
    }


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
