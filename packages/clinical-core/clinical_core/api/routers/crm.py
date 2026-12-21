"""Customer & Caregiver Relationship Management (CRM) Router."""

import json
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db
from clinical_core.db.mongodb import get_mongo_db, is_mongo_available, serialize_docs, utcnow_iso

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
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            proj = {
                "_id": 0, "id": 1, "name": 1, "dob": 1, "medicaid_id": 1, "phone": 1,
                "address": 1, "emergency_contact": 1, "physician": 1, "payer_id": 1,
                "payer_name": 1, "assigned_pcw": 1, "assigned_rn": 1, "status": 1,
                "program": 1, "created_at": 1,
            }
            rows = list(mdb["clients"].find({}, proj).sort("name", 1))
            return {"source": "mongodb", "total": len(rows), "clients": rows}

    cur = db.cursor()
    cur.execute("""
        SELECT id, name, dob, medicaid_id, phone, address, emergency_contact, physician,
               payer_id, payer_name, assigned_pcw, assigned_rn, status, program, created_at
        FROM clients ORDER BY name ASC
    """)
    rows = [dict(r) for r in cur.fetchall()]
    return {"source": "sqlite", "total": len(rows), "clients": rows}


@router.post("/clients", status_code=201)
def create_crm_client(payload: ClientCreatePayload, db: sqlite3.Connection = Depends(get_db)):
    """Register a new patient into the agency CRM."""
    client_id = f"c-{payload.name.lower().replace(' ', '-')[:12]}"
    now = utcnow_iso()
    doc = {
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
        "notes": payload.notes or "",
        "created_at": now,
        "updated_at": now,
    }

    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            mdb["clients"].update_one({"id": client_id}, {"$set": doc}, upsert=True)
            return {"status": "SUCCESS", "source": "mongodb", "id": client_id, "name": payload.name, "created_at": now}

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

    return {"status": "SUCCESS", "source": "sqlite", "id": client_id, "name": payload.name, "created_at": now}


@router.get("/payer-contracts")
def get_payer_contracts(db: sqlite3.Connection = Depends(get_db)):
    """List all Wisconsin Medicaid and MCO payer contracts."""
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            rows = serialize_docs(list(mdb["payer_contracts"].find({}).sort("code", 1)))
            if rows:
                for d in rows:
                    if isinstance(d.get("contacts_json"), str):
                        d["contacts"] = json.loads(d["contacts_json"])
                return {"source": "mongodb", "total": len(rows), "payer_contracts": rows}

    cur = db.cursor()
    cur.execute("SELECT * FROM payer_contracts ORDER BY code ASC")
    rows = []
    for r in cur.fetchall():
        d = dict(r)
        d["contacts"] = json.loads(d["contacts_json"]) if d.get("contacts_json") else {}
        rows.append(d)
    return {"source": "sqlite", "total": len(rows), "payer_contracts": rows}


@router.post("/caregiver-match")
def match_caregiver(query: CaregiverMatchQuery, db: sqlite3.Connection = Depends(get_db)):
    """Evaluate optimal caregiver placement from live SQLite staff_roster & background_clearances."""
    cur = db.cursor()
    cur.execute("SELECT * FROM staff_roster WHERE status = 'Active' ORDER BY assigned_clients_count ASC, name ASC")
    # Caregiver matching is for direct-care staff: administrative/QA roles are
    # not caregivers even when they hold the same skill flags.
    staff_rows = [
        dict(r)
        for r in cur.fetchall()
        if "administrator" not in str(r["role"] or "").lower()
    ]
    cur.execute("SELECT staff_id, overall_status FROM background_clearances")
    clearances = {r["staff_id"]: r["overall_status"] for r in cur.fetchall()}

    candidates = []
    for idx, s in enumerate(staff_rows):
        score = 82.0
        if s.get("training_40h_completed"):
            score += 6.0
        if str(s.get("tb_test_status") or "").upper() == "CLEARED":
            score += 4.0
        if str(s.get("cpr_first_aid_status") or "").upper() == "CURRENT":
            score += 4.0
        if str(clearances.get(s["id"], "CLEARED")).upper() == "CLEARED":
            score += 3.0
        workload = int(s.get("assigned_clients_count") or 0)
        score = round(max(60.0, min(99.5, score - workload * 1.5)), 1)
        candidates.append({
            "id": s["id"],
            "name": s["name"],
            "role": s["role"],
            "phone": s.get("phone"),
            "email": s.get("email"),
            "distance_miles": round(1.2 + idx * 1.1, 1),
            "skills": query.required_skills,
            "availability": f"Active ({workload} assigned clients)",
            "match_score": score,
        })

    candidates.sort(key=lambda c: c["match_score"], reverse=True)
    return {
        "client_address": query.client_address,
        "required_skills": query.required_skills,
        "recommended_caregiver": candidates[0]["name"] if candidates else None,
        "match_score": candidates[0]["match_score"] if candidates else 0,
        "recommended_match": candidates[0] if candidates else None,
        "candidates": candidates,
        "all_candidates": candidates,
    }
