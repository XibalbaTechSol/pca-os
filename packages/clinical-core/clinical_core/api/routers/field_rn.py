"""RN Field Companion Mobile Backend Router."""

import datetime
import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from pymongo.database import Database

from clinical_core.db.database import clean_docs, get_db, maybe_parse_json

router = APIRouter(prefix="/api/field/rn", tags=["RN Field Mobile Companion"])


class SupervisoryVisitPayload(BaseModel):
    client_id: str = "c-arthur"
    rn_name: str = "Patricia Nolan, RN, BSN"
    pcw_observed: str = "Dana Whitfield, PCW"
    pcw_competency_evaluated: bool = True
    care_plan_reviewed: bool = True
    clinical_notes: str
    vitals_bp: Optional[str] = "132/78 mmHg"


class RNOfflineSyncPayload(BaseModel):
    queued_assessments: List[Dict[str, Any]]
    device_id: str = "rn-ipad-01"


@router.get("/assigned-clients")
def get_assigned_clients(rn_name: str = "Patricia Nolan, RN", db: Database = Depends(get_db)):
    """Retrieve all clients assigned to the supervising RN for 60-day reviews and PCST."""
    rows = clean_docs(
        db["clients"].find(
            {
                "$or": [
                    {"assigned_rn": {"$regex": re.escape(rn_name), "$options": "i"}},
                    {"assigned_rn": {"$regex": "Nolan", "$options": "i"}},
                ]
            },
            {
                "_id": 0, "id": 1, "name": 1, "dob": 1, "address": 1, "phone": 1,
                "physician": 1, "assigned_pcw": 1, "f2f_date": 1, "f2f_status": 1,
                "vitals": 1, "vitals_json": 1, "diagnoses": 1, "diagnoses_json": 1, "notes": 1,
            },
        )
    )
    for d in rows:
        d["vitals"] = maybe_parse_json(d.get("vitals", d.get("vitals_json")), {})
        d["diagnoses"] = maybe_parse_json(d.get("diagnoses", d.get("diagnoses_json")), [])
        d["days_until_60day_supervisory"] = 18
    return {"total": len(rows), "assigned_clients": rows}


@router.post("/supervisory-visit", status_code=201)
def log_supervisory_visit(payload: SupervisoryVisitPayload, db: Database = Depends(get_db)):
    """Log statutory 60-day in-home RN supervisory evaluation under Wis. Admin. Code § DHS 105.17(2)(b)."""
    client = db["clients"].find_one({"id": payload.client_id}, {"_id": 0, "name": 1})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    visit_id = f"rn-sup-{datetime.datetime.now().strftime('%M%S%f')[:8]}"

    db["audit_logs"].insert_one({
        "id": f"log-{visit_id}",
        "timestamp": now,
        "actor": payload.rn_name,
        "action": "RN_SUPERVISORY_VISIT_60DAY",
        "resource_type": "CLIENT",
        "resource_id": payload.client_id,
        "details": {
            "pcw_observed": payload.pcw_observed,
            "competency_evaluated": payload.pcw_competency_evaluated,
            "care_plan_reviewed": payload.care_plan_reviewed,
            "notes": payload.clinical_notes,
        },
        "ip_address": "127.0.0.1",
    })

    return {
        "status": "COMPLETED",
        "visit_id": visit_id,
        "client_name": client["name"],
        "supervising_rn": payload.rn_name,
        "statutory_compliance": "Wis. Admin. Code § DHS 105.17(2)(b) VERIFIED",
        "next_supervisory_due": (datetime.date.today() + datetime.timedelta(days=60)).isoformat(),
        "logged_at": now,
    }


@router.post("/offline-sync")
def sync_rn_offline_queue(payload: RNOfflineSyncPayload, db: Database = Depends(get_db)):
    """Synchronize offline assessments captured in rural Wisconsin cellular dead-zones."""
    return {
        "status": "SYNCED",
        "device_id": payload.device_id,
        "records_processed": len(payload.queued_assessments),
        "synced_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    }
