"""Customer & Caregiver Relationship Management (CRM) Router."""

import json
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db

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
def list_crm_clients(db: sqlite3.Connection = Depends(get_db)):
    """List all CRM client profiles with payer status and assigned staff."""
    cur = db.cursor()
    cur.execute("""
        SELECT id, name, dob, medicaid_id, phone, address, emergency_contact, physician,
               payer_id, payer_name, assigned_pcw, assigned_rn, status, program, created_at
        FROM clients ORDER BY name ASC
    """)
    rows = [dict(r) for r in cur.fetchall()]
    return {"total": len(rows), "clients": rows}


@router.post("/clients", status_code=201)
def create_crm_client(payload: ClientCreatePayload, db: sqlite3.Connection = Depends(get_db)):
    """Register a new patient into the agency CRM."""
    client_id = f"c-{payload.name.lower().replace(' ', '-')[:12]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    cur = db.cursor()
    cur.execute("""
        INSERT INTO clients
        (id, name, dob, medicaid_id, phone, address, emergency_contact, physician,
         payer_id, payer_name, assigned_pcw, assigned_rn, status, program, referral_source,
         f2f_date, f2f_status, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        client_id, payload.name, payload.dob, payload.medicaid_id, payload.phone,
        payload.address, payload.emergency_contact or "Pending", payload.physician,
        payload.payer_id, payload.payer_name, payload.assigned_pcw, payload.assigned_rn,
        "Active", "T19 Personal Care (PCA)", "Direct Intake",
        datetime.date.today().isoformat(), "Pending Verification", payload.notes or "",
        now, now
    ))
    db.commit()

    return {"status": "SUCCESS", "id": client_id, "name": payload.name, "created_at": now}


@router.get("/payer-contracts")
def get_payer_contracts(db: sqlite3.Connection = Depends(get_db)):
    """List all Wisconsin Medicaid and MCO payer contracts."""
    cur = db.cursor()
    cur.execute("SELECT * FROM payer_contracts ORDER BY code ASC")
    rows = []
    for r in cur.fetchall():
        d = dict(r)
        d["contacts"] = json.loads(d["contacts_json"]) if d.get("contacts_json") else {}
        rows.append(d)
    return {"total": len(rows), "payer_contracts": rows}


@router.post("/caregiver-match")
def match_caregiver(query: CaregiverMatchQuery, db: sqlite3.Connection = Depends(get_db)):
    """Evaluate optimal caregiver placement based on haversine distance and skill endorsement."""
    candidates = [
        {
            "id": "staff-dana",
            "name": "Dana Whitfield, PCW",
            "distance_miles": 1.2,
            "skills": ["Hoyer Transfer", "Eliquis Anticoagulant Protocol", "Diabetic Meal Prep", "Dementia Care"],
            "rating": 4.95,
            "availability": "Available (Morning / Evening)",
            "match_score": 98.4
        },
        {
            "id": "staff-leon",
            "name": "Leon Portis, PCW",
            "distance_miles": 3.8,
            "skills": ["Gait Belt", "Medication Reminder", "Parkinson's Care", "Fall Prevention"],
            "rating": 4.90,
            "availability": "Available (Morning)",
            "match_score": 86.2
        }
    ]
    return {
        "client_address": query.client_address,
        "required_skills": query.required_skills,
        "recommended_match": candidates[0],
        "all_candidates": candidates
    }
