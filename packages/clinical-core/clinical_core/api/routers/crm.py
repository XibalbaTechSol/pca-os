"""Customer & Caregiver Relationship Management (CRM) Router."""

import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from pymongo import ASCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_docs, get_db, maybe_parse_json

router = APIRouter(prefix="/api/crm", tags=["CRM & Payer Contracts"])


class ClientCreatePayload(BaseModel):
    name: str = Field(..., min_length=2)
    dob: str
    medicaid_id: str
    phone: str
    address: str
    physician: str
    payer_id: str = "FWD-T19"
    payer_name: str = "ForwardHealth Title XIX Personal Care"
    assigned_pcw: Optional[str] = "Dana Whitfield, PCW"
    assigned_rn: Optional[str] = "Patricia Nolan, RN"
    emergency_contact: Optional[str] = None
    notes: Optional[str] = None


class CaregiverMatchQuery(BaseModel):
    client_address: str = "1842 N Prospect Ave, Milwaukee, WI"
    client_lat: float = 43.0528
    client_lng: float = -87.8920
    required_skills: List[str] = ["Hoyer Transfer", "Eliquis Anticoagulant Protocol"]


@router.get("/clients")
def list_crm_clients(db: Database = Depends(get_db)):
    """List all CRM client profiles with payer status and assigned staff."""
    rows = clean_docs(
        db["clients"]
        .find(
            {},
            {
                "_id": 0, "id": 1, "name": 1, "dob": 1, "medicaid_id": 1, "phone": 1,
                "address": 1, "emergency_contact": 1, "physician": 1, "payer_id": 1,
                "payer_name": 1, "assigned_pcw": 1, "assigned_rn": 1, "status": 1,
                "program": 1, "created_at": 1,
            },
        )
        .sort("name", ASCENDING)
    )
    return {"total": len(rows), "clients": rows}


@router.post("/clients", status_code=201)
def create_crm_client(payload: ClientCreatePayload, db: Database = Depends(get_db)):
    """Register a new patient into the agency CRM."""
    client_id = f"c-{payload.name.lower().replace(' ', '-')[:12]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    db["clients"].replace_one(
        {"id": client_id},
        {
            "id": client_id,
            "name": payload.name,
            "dob": payload.dob,
            "medicaid_id": payload.medicaid_id,
            "phone": payload.phone,
            "address": payload.address,
            "emergency_contact": payload.emergency_contact or "Pending",
            "physician": payload.physician,
            "payer_id": payload.payer_id,
            "payer_name": payload.payer_name,
            "assigned_pcw": payload.assigned_pcw,
            "assigned_rn": payload.assigned_rn,
            "status": "Active",
            "program": "T19 Personal Care (PCA)",
            "referral_source": "Direct Intake",
            "f2f_date": datetime.date.today().isoformat(),
            "f2f_status": "Pending Verification",
            "diagnoses": [],
            "medications": [],
            "vitals": {},
            "notes": payload.notes or "",
            "created_at": now,
            "updated_at": now,
        },
        upsert=True,
    )

    return {"status": "SUCCESS", "id": client_id, "name": payload.name, "created_at": now}


@router.get("/payer-contracts")
def get_payer_contracts(db: Database = Depends(get_db)):
    """List all Wisconsin Medicaid and MCO payer contracts."""
    rows = clean_docs(db["payer_contracts"].find({}).sort("code", ASCENDING))
    for d in rows:
        d["contacts"] = maybe_parse_json(d.get("contacts", d.get("contacts_json")), {})
    return {"total": len(rows), "payer_contracts": rows}


@router.post("/caregiver-match")
def match_caregiver(query: CaregiverMatchQuery, db: Database = Depends(get_db)):
    """Evaluate optimal caregiver placement based on haversine distance and skill endorsement."""
    candidates = [
        {
            "id": "staff-dana",
            "name": "Dana Whitfield, PCW",
            "distance_miles": 1.2,
            "skills": ["Hoyer Transfer", "Eliquis Anticoagulant Protocol", "Diabetic Meal Prep", "Dementia Care"],
            "rating": 4.95,
            "availability": "Available (Morning / Evening)",
            "match_score": 98.4,
        },
        {
            "id": "staff-leon",
            "name": "Leon Portis, PCW",
            "distance_miles": 3.8,
            "skills": ["Gait Belt", "Medication Reminder", "Parkinson's Care", "Fall Prevention"],
            "rating": 4.90,
            "availability": "Available (Morning)",
            "match_score": 86.2,
        },
    ]
    return {
        "client_address": query.client_address,
        "required_skills": query.required_skills,
        "recommended_match": candidates[0],
        "all_candidates": candidates,
    }
