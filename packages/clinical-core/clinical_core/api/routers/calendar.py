"""Calendar & Multi-Provider Scheduling Router.

Provides session dispatch, automated driving time buffers, scheduling conflict detection,
cancellation with CMS reason codes, and Prior Authorization burn tracking.
"""

from typing import Any, Dict, List, Optional
import datetime
import math
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from clinical_core.db.mongodb import get_mongo_db, is_mongo_available, serialize_docs, utcnow_iso

router = APIRouter(prefix="/api/calendar", tags=["Calendar & Sessions"])

# In-memory mock store initialized with realistic Wisconsin clinical fixtures
SESSIONS_DB = [
    {
        "id": "ses-101",
        "client_id": "c-arthur",
        "client_name": "Arthur Kowalski",
        "provider_id": "w-dana",
        "provider_name": "Dana Whitfield, PCW",
        "service_code": "T1019-U1 (Personal Care)",
        "date": "2026-11-09",
        "start_time": "08:30",
        "end_time": "11:30",
        "duration_mins": 180,
        "drive_time_mins": 14,
        "mileage_mi": 5.8,
        "status": "COMPLETED",
        "is_billable": True,
        "location": "1428 N Prospect Ave, Milwaukee, WI 53202",
        "adls": ["Bathing", "Transfer", "Meal Prep"],
        "pa_remaining_units": 142,
    },
    {
        "id": "ses-102",
        "client_id": "c-ellie",
        "client_name": "Eleanor Jenkins",
        "provider_id": "w-leon",
        "provider_name": "Leon Portis, PCW",
        "service_code": "T1019-U1 (Personal Care)",
        "date": "2026-11-09",
        "start_time": "12:15",
        "end_time": "15:15",
        "duration_mins": 180,
        "drive_time_mins": 22,
        "mileage_mi": 9.4,
        "status": "COMPLETED",
        "is_billable": True,
        "location": "3201 W Wisconsin Ave, Milwaukee, WI 53208",
        "adls": ["Dressing", "Locomotion", "Light Housekeeping"],
        "pa_remaining_units": 98,
    },
    {
        "id": "ses-103",
        "client_id": "c-mateo",
        "client_name": "Mateo Alvarez",
        "provider_id": "w-david",
        "provider_name": "David Pfeffer, PCW",
        "service_code": "T1019-U1 (Personal Care)",
        "date": "2026-11-10",
        "start_time": "09:00",
        "end_time": "12:00",
        "duration_mins": 180,
        "drive_time_mins": 10,
        "mileage_mi": 4.2,
        "status": "SCHEDULED",
        "is_billable": True,
        "location": "720 E Wells St, Milwaukee, WI 53202",
        "adls": ["Bathing", "Hygiene", "Mobility Assist"],
        "pa_remaining_units": 180,
    }
]


class SessionCreatePayload(BaseModel):
    client_id: str
    client_name: str
    provider_id: str
    provider_name: str
    service_code: str = "T1019-U1 (Personal Care)"
    date: str
    start_time: str
    end_time: str
    duration_mins: int = 180
    location: str
    adls: List[str] = Field(default_factory=list)
    drive_origin_address: Optional[str] = None


class SessionCancelPayload(BaseModel):
    reason_code: str = Field(..., description="CMS cancellation code: CLIENT_HOSPITALIZED, CLIENT_REFUSED, CAREGIVER_ILLNESS, WEATHER_EMERGENCY, SCHEDULE_CONFLICT")
    notes: Optional[str] = None
    billable_hours_retained: float = 0.0


@router.get("/sessions")
def list_sessions(
    date: Optional[str] = Query(None, description="Filter by YYYY-MM-DD"),
    provider_id: Optional[str] = Query(None),
    client_id: Optional[str] = Query(None),
):
    """Retrieve scheduled, completed, and in-progress therapy/care encounters."""
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            q: Dict[str, Any] = {}
            if date:
                q["date"] = date
            if provider_id and provider_id != "all":
                q["provider_id"] = provider_id
            if client_id and client_id != "all":
                q["client_id"] = client_id
            rows = serialize_docs(list(mdb["calendar_sessions"].find(q).sort("date", 1)))
            return {"status": "SUCCESS", "source": "mongodb", "count": len(rows), "sessions": rows}

    res = SESSIONS_DB
    if date:
        res = [s for s in res if s["date"] == date]
    if provider_id and provider_id != "all":
        res = [s for s in res if s["provider_id"] == provider_id]
    if client_id and client_id != "all":
        res = [s for s in res if s["client_id"] == client_id]
    return {
        "status": "SUCCESS",
        "source": "memory_fallback",
        "count": len(res),
        "sessions": res,
    }


@router.post("/sessions")
def create_session(payload: SessionCreatePayload):
    """Schedule a new visit encounter with automated drive time calculation."""
    # Check for scheduling overlap
    for s in SESSIONS_DB:
        if s["provider_id"] == payload.provider_id and s["date"] == payload.date and s["status"] != "CANCELLED":
            if (payload.start_time < s["end_time"]) and (payload.end_time > s["start_time"]):
                raise HTTPException(
                    status_code=409,
                    detail=f"Scheduling conflict: Provider {payload.provider_name} is already booked from {s['start_time']} to {s['end_time']}."
                )

    new_id = f"ses-{len(SESSIONS_DB) + 101}"
    # Simulated drive time estimation
    drive_mins = 15
    mileage = 6.2

    new_session = {
        "id": new_id,
        "client_id": payload.client_id,
        "client_name": payload.client_name,
        "provider_id": payload.provider_id,
        "provider_name": payload.provider_name,
        "service_code": payload.service_code,
        "date": payload.date,
        "start_time": payload.start_time,
        "end_time": payload.end_time,
        "duration_mins": payload.duration_mins,
        "drive_time_mins": drive_mins,
        "mileage_mi": mileage,
        "status": "SCHEDULED",
        "is_billable": True,
        "location": payload.location,
        "adls": payload.adls,
        "pa_remaining_units": 120,
    }
    new_session["created_at"] = utcnow_iso()
    new_session["updated_at"] = new_session["created_at"]
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            mdb["calendar_sessions"].insert_one(dict(new_session))
    SESSIONS_DB.append(new_session)
    return {
        "status": "CREATED",
        "source": "mongodb" if is_mongo_available() else "memory_fallback",
        "session": new_session,
        "message": f"Session {new_id} successfully scheduled with {drive_mins}m travel buffer."
    }


@router.post("/sessions/{session_id}/cancel")
def cancel_session(session_id: str, payload: SessionCancelPayload):
    """Cancel visit encounter with CMS-compliant cancellation reason code."""
    for s in SESSIONS_DB:
        if s["id"] == session_id:
            s["status"] = "CANCELLED"
            s["cancel_reason"] = payload.reason_code
            s["cancel_notes"] = payload.notes
            s["cancel_timestamp"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
            return {
                "status": "SUCCESS",
                "session_id": session_id,
                "reason_code": payload.reason_code,
                "message": f"Session {session_id} cancelled under reason code {payload.reason_code}."
            }
    raise HTTPException(status_code=404, detail=f"Session {session_id} not found.")


@router.get("/driving-time")
def calculate_driving_time(
    origin: str = Query(..., description="Origin address"),
    destination: str = Query(..., description="Destination address"),
):
    """Estimate transit duration and mileage between two consecutive service addresses."""
    # Deterministic simulated transit buffer using string hashing for stable testing
    h = abs(hash(origin + destination))
    est_mins = 8 + (h % 22)
    est_miles = round(est_mins * 0.45, 1)
    return {
        "origin": origin,
        "destination": destination,
        "estimated_duration_mins": est_mins,
        "estimated_distance_miles": est_miles,
        "buffer_suggested_mins": est_mins + 10,
        "provider_reimbursement": round(est_miles * 0.67, 2),  # IRS standard 2026 mileage rate
    }
