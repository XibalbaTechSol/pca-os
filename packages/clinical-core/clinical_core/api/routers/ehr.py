"""Electronic Health Record (EHR) & e-MAR Router."""

import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_doc, clean_docs, get_db, maybe_parse_json

router = APIRouter(prefix="/api/ehr", tags=["EHR & Clinical Charting"])


class VitalsLogPayload(BaseModel):
    systolic_bp: Optional[int] = Field(None, ge=40, le=260)
    diastolic_bp: Optional[int] = Field(None, ge=20, le=160)
    heart_rate_bpm: Optional[int] = Field(None, ge=30, le=240)
    blood_glucose_mg_dl: Optional[int] = Field(None, ge=20, le=600)
    oxygen_saturation_pct: Optional[int] = Field(None, ge=50, le=100)
    temperature_fahrenheit: Optional[float] = Field(None, ge=90.0, le=108.0)
    recorded_by: str = "Dana Whitfield, PCW"
    notes: Optional[str] = None


class MedPassPayload(BaseModel):
    medication_name: str
    dose_schedule: str
    status: str = Field("TAKEN", pattern="^(TAKEN|REFUSED|HELD|PROMPTED)$")
    administered_by: str = "Dana Whitfield, PCW"
    notes: Optional[str] = None


class ClinicalVariancePayload(BaseModel):
    urgency: str = Field("URGENT", pattern="^(ROUTINE|URGENT|EMERGENCY)$")
    summary: str
    action_taken: str
    escalate_to_rn: bool = True


@router.get("/clients")
def list_ehr_clients(db: Database = Depends(get_db)):
    """List all client charts in the EHR."""
    rows = clean_docs(
        db["clients"]
        .find(
            {},
            {
                "_id": 0, "id": 1, "name": 1, "dob": 1, "medicaid_id": 1,
                "physician": 1, "assigned_pcw": 1, "assigned_rn": 1, "status": 1,
            },
        )
        .sort("name", ASCENDING)
    )
    return {"total": len(rows), "clients": rows}


@router.get("/{client_id}")
def get_client_chart(client_id: str, db: Database = Depends(get_db)):
    """Retrieve full clinical chart for a patient."""
    row = db["clients"].find_one({"id": client_id})
    if not row:
        raise HTTPException(status_code=404, detail="Client chart not found")

    chart = clean_doc(row)
    chart["diagnoses"] = maybe_parse_json(chart.get("diagnoses", chart.get("diagnoses_json")), [])
    chart["medications"] = maybe_parse_json(chart.get("medications", chart.get("medications_json")), [])
    chart["vitals"] = maybe_parse_json(chart.get("vitals", chart.get("vitals_json")), {})

    saved_files = clean_docs(
        db["vault_documents"]
        .find(
            {"client_id": client_id},
            {"_id": 0, "id": 1, "name": 1, "doc_type": 1, "source": 1, "file_hash": 1, "created_at": 1},
        )
        .sort("created_at", DESCENDING)
    )
    chart["savedFiles"] = saved_files
    return chart


@router.post("/{client_id}/vitals")
def log_vitals(client_id: str, payload: VitalsLogPayload, db: Database = Depends(get_db)):
    """Record clinical vitals with automated physiological boundaries."""
    row = db["clients"].find_one(
        {"id": client_id},
        {"_id": 0, "name": 1, "vitals": 1, "vitals_json": 1},
    )
    if not row:
        raise HTTPException(status_code=404, detail="Client not found")

    vitals = dict(maybe_parse_json(row.get("vitals", row.get("vitals_json")), {}) or {})
    if payload.systolic_bp and payload.diastolic_bp:
        vitals["bp"] = f"{payload.systolic_bp}/{payload.diastolic_bp} mmHg"
    if payload.heart_rate_bpm:
        vitals["hr"] = f"{payload.heart_rate_bpm} bpm"
    if payload.blood_glucose_mg_dl:
        vitals["glucose"] = f"{payload.blood_glucose_mg_dl} mg/dL"
    if payload.oxygen_saturation_pct:
        vitals["spo2"] = f"{payload.oxygen_saturation_pct}%"
    if payload.temperature_fahrenheit:
        vitals["temp"] = f"{payload.temperature_fahrenheit} °F"

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    vitals["last_updated"] = now

    db["clients"].update_one(
        {"id": client_id},
        {"$set": {"vitals": vitals, "updated_at": now}},
    )

    db["audit_logs"].insert_one({
        "id": f"log-{datetime.datetime.now().strftime('%M%S%f')[:10]}",
        "timestamp": now,
        "actor": payload.recorded_by,
        "action": "LOG_VITALS",
        "resource_type": "CLIENT_CHART",
        "resource_id": client_id,
        "details": vitals,
        "ip_address": "127.0.0.1",
    })

    return {"status": "SUCCESS", "client_id": client_id, "vitals": vitals, "updated_at": now}


@router.post("/{client_id}/med-pass")
def record_med_pass(client_id: str, payload: MedPassPayload, db: Database = Depends(get_db)):
    """Record medication administration or reminder prompt."""
    row = db["clients"].find_one({"id": client_id}, {"_id": 0, "name": 1})
    if not row:
        raise HTTPException(status_code=404, detail="Client not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    db["audit_logs"].insert_one({
        "id": f"log-med-{datetime.datetime.now().strftime('%M%S%f')[:10]}",
        "timestamp": now,
        "actor": payload.administered_by,
        "action": "MED_PASS",
        "resource_type": "E_MAR",
        "resource_id": client_id,
        "details": {
            "medication": payload.medication_name,
            "status": payload.status,
            "schedule": payload.dose_schedule,
            "notes": payload.notes,
        },
        "ip_address": "127.0.0.1",
    })

    return {
        "status": "SUCCESS",
        "client_name": row["name"],
        "medication": payload.medication_name,
        "dose_schedule": payload.dose_schedule,
        "recorded_status": payload.status,
        "timestamp": now,
    }


@router.post("/{client_id}/variance")
def record_clinical_variance(client_id: str, payload: ClinicalVariancePayload, db: Database = Depends(get_db)):
    """Record and escalate a clinical variance to the supervising Registered Nurse."""
    row = db["clients"].find_one({"id": client_id}, {"_id": 0, "name": 1, "assigned_rn": 1})
    if not row:
        raise HTTPException(status_code=404, detail="Client not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    escalation_id = f"esc-{datetime.datetime.now().strftime('%M%S%f')[:8]}"

    db["communications"].insert_one({
        "id": escalation_id,
        "channel": "messaging",
        "direction": "INTERNAL",
        "client_id": client_id,
        "client_name": row["name"],
        "sender": "Clinical Sentinel Alert",
        "recipient": row.get("assigned_rn") or "Patricia Nolan, RN",
        "subject": f"[{payload.urgency}] Clinical Variance: {row['name']}",
        "body": f"Variance Summary: {payload.summary}\nAction Taken: {payload.action_taken}",
        "metadata": {"urgency": payload.urgency},
        "status": "UNREAD",
        "created_at": now,
    })

    return {
        "status": "ESCALATED",
        "escalation_id": escalation_id,
        "patient": row["name"],
        "assigned_rn": row.get("assigned_rn"),
        "urgency": payload.urgency,
        "escalated_at": now,
    }
