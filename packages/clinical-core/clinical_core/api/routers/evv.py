"""Electronic Visit Verification (EVV) & Sandata Alt-EVV Router."""

import datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo import DESCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_docs, get_db, maybe_parse_json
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
def list_evv_shifts(client_id: Optional[str] = None, caregiver_id: Optional[str] = None, db: Database = Depends(get_db)):
    """List all EVV shift logs including live radar and historical visits."""
    query: Dict[str, Any] = {}
    if client_id:
        query["client_id"] = client_id
    if caregiver_id:
        query["caregiver_id"] = caregiver_id
    rows = clean_docs(db["evv_shifts"].find(query).sort("start_time", DESCENDING))
    for d in rows:
        d["adls_completed"] = maybe_parse_json(d.get("adls_completed", d.get("adls_completed_json")), [])
    return {"total": len(rows), "shifts": rows}


@router.post("/clock-in", status_code=201)
def clock_in(payload: ClockInPayload, db: Database = Depends(get_db)):
    """Capture start of care with GPS coordinates and real client geofence validation."""
    client = db["clients"].find_one({"id": payload.client_id}, {"_id": 0, "name": 1, "address": 1})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    shift_pk = f"shift-{datetime.datetime.now().strftime('%M%S%f')[:8]}"
    shift_id = f"SH-2026-{datetime.datetime.now().strftime('%M%S%f')[:6]}"

    geocode = census_geocoder.geocode_full_address(client["address"]) if client.get("address") else {"status": "NO_ADDRESS"}
    if geocode.get("status") == "MATCHED":
        distance_ft = census_geocoder.haversine_distance_ft(
            geocode["latitude"], geocode["longitude"], payload.lat, payload.lng
        )
        geofence_status = "IN_GEOFENCE" if distance_ft <= GEOFENCE_THRESHOLD_FT else "OUT_OF_GEOFENCE"
    else:
        distance_ft = None
        geofence_status = f"UNVERIFIABLE ({geocode.get('status', 'GEOCODE_FAILED')}: no client coordinate to check against)"

    db["evv_shifts"].insert_one({
        "id": shift_pk,
        "shift_id": shift_id,
        "client_id": payload.client_id,
        "client_name": client["name"],
        "caregiver_id": payload.caregiver_id,
        "caregiver_name": payload.caregiver_name,
        "service_code": payload.service_code,
        "start_time": now,
        "end_time": None,
        "duration_minutes": None,
        "units": None,
        "clock_in_lat": payload.lat,
        "clock_in_lng": payload.lng,
        "clock_out_lat": None,
        "clock_out_lng": None,
        "distance_ft": distance_ft,
        "geofence_status": geofence_status,
        "adls_completed": [],
        "status": "ACTIVE",
        "sandata_sync_status": "PENDING_CLOCKOUT",
        "claim_id": None,
        "created_at": now,
    })

    return {
        "status": "CLOCKED_IN",
        "shift_id": shift_id,
        "client_name": client["name"],
        "caregiver_name": payload.caregiver_name,
        "distance_ft": distance_ft,
        "geofence_status": geofence_status,
        "start_time": now,
    }


@router.post("/clock-out")
def clock_out(payload: ClockOutPayload, db: Database = Depends(get_db)):
    """Capture end of care, ADL tasks, and calculate 8-minute rounding units."""
    shift = db["evv_shifts"].find_one({"$or": [{"id": payload.shift_id}, {"shift_id": payload.shift_id}]})
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    start_dt = datetime.datetime.fromisoformat(shift["start_time"].replace("Z", "+00:00"))
    now_dt = datetime.datetime.now(datetime.timezone.utc)
    duration_minutes = max(15, int((now_dt - start_dt).total_seconds() / 60))
    units = max(1, round(duration_minutes / 15))

    db["evv_shifts"].update_one(
        {"id": shift["id"]},
        {"$set": {
            "end_time": now,
            "duration_minutes": duration_minutes,
            "units": units,
            "clock_out_lat": payload.lat,
            "clock_out_lng": payload.lng,
            "adls_completed": payload.adls_completed,
            "notes": payload.notes,
            "status": "COMPLETED",
            "sandata_sync_status": "PENDING_SYNC",
        }},
    )

    return {
        "status": "CLOCKED_OUT",
        "shift_id": shift["shift_id"],
        "duration_minutes": duration_minutes,
        "units_billed": units,
        "adls_recorded": payload.adls_completed,
        "sandata_sync_status": "PENDING_SYNC",
        "end_time": now,
    }


@router.post("/reconcile")
def reconcile_shift(payload: ReconcilePayload, db: Database = Depends(get_db)):
    """Record a CMS Reason Code exception reconciliation on an EVV shift."""
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    res = db["evv_shifts"].update_one(
        {"$or": [{"id": payload.shift_id}, {"shift_id": payload.shift_id}]},
        {"$set": {
            "reason_code": payload.reason_code,
            "reconciliation_notes": payload.justification,
            "reconciled_at": now,
            "geofence_status": f"RECONCILED ({payload.reason_code})",
        }},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Shift not found")
    return {
        "status": "RECONCILED",
        "shift_id": payload.shift_id,
        "reason_code": payload.reason_code,
        "reconciled_at": now,
    }


@router.post("/sandata-sync")
def sync_sandata(db: Database = Depends(get_db)):
    """Transmit completed, not-yet-synced EVV shifts to Sandata Alt-EVV."""
    pending_shifts = list(db["evv_shifts"].find({
        "status": "COMPLETED",
        "sandata_sync_status": {"$ne": "SYNCED"},
    }))

    if not pending_shifts:
        return {"status": "NOTHING_TO_SYNC", "shifts_pending": 0}

    visit_records = []
    for i, shift in enumerate(pending_shifts, start=1):
        visit_records.append(sandata_client.build_visit_record(
            provider_id="1942008811",
            visit_other_id=shift["shift_id"],
            sequence_id=i,
            employee_identifier=shift["caregiver_id"],
            client_id=shift["client_id"],
            procedure_code=shift.get("service_code") or "T1019",
            visit_time_zone="US/Central",
            payer_id="WIFFS",
            payer_program="FFS",
            call_in_datetime=shift.get("start_time"),
            call_out_datetime=shift.get("end_time"),
            call_in_lat=shift.get("clock_in_lat"),
            call_in_lng=shift.get("clock_in_lng"),
            call_out_lat=shift.get("clock_out_lat"),
            call_out_lng=shift.get("clock_out_lng"),
        ))

    result = sandata_client.submit_visits(visit_records)

    if result["status"] == "NOT_CONFIGURED":
        return {**result, "shifts_pending": len(pending_shifts)}

    new_status = "SYNC_SUBMITTED" if result["status"] == "OK" else "SYNC_FAILED"
    shift_ids = [s["id"] for s in pending_shifts]
    db["evv_shifts"].update_many({"id": {"$in": shift_ids}}, {"$set": {"sandata_sync_status": new_status}})

    return {
        "status": result["status"],
        "shifts_submitted": len(pending_shifts),
        "sandata_result": result,
        "note": "status=OK means Sandata accepted the batch and returned a UUID to poll -- "
                "it does not yet confirm each visit passed validation. Poll GET "
                "/api/evv/sandata-status/{uuid} for real acceptance/rejection per record."
                if result["status"] == "OK" else result.get("detail"),
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    }


@router.get("/sandata-status/{uuid}")
def get_sandata_status(uuid: str):
    """Real per-record acceptance/rejection status for a previously submitted visit batch."""
    return sandata_client.check_status("visits", uuid)
