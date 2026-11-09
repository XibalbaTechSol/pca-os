"""Electronic Health Record (EHR) & e-MAR Router."""

import json
import hashlib
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db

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
def list_ehr_clients(db: sqlite3.Connection = Depends(get_db)):
    """List all client charts in the EHR."""
    cur = db.cursor()
    cur.execute("SELECT id, name, dob, medicaid_id, physician, assigned_pcw, assigned_rn, status FROM clients ORDER BY name ASC")
    rows = [dict(r) for r in cur.fetchall()]
    return {"total": len(rows), "clients": rows}


@router.get("/{client_id}")
def get_client_chart(client_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve full clinical chart for a patient."""
    cur = db.cursor()
    cur.execute("SELECT * FROM clients WHERE id = ?", (client_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Client chart not found")

    chart = dict(row)
    chart["diagnoses"] = json.loads(chart["diagnoses_json"]) if chart.get("diagnoses_json") else []
    chart["medications"] = json.loads(chart["medications_json"]) if chart.get("medications_json") else []
    chart["vitals"] = json.loads(chart["vitals_json"]) if chart.get("vitals_json") else {}

    # Query vault documents
    cur.execute("SELECT id, name, doc_type, source, file_hash, created_at FROM vault_documents WHERE client_id = ? ORDER BY created_at DESC", (client_id,))
    chart["savedFiles"] = [dict(r) for r in cur.fetchall()]

    return chart


@router.post("/{client_id}/vitals")
def log_vitals(client_id: str, payload: VitalsLogPayload, db: sqlite3.Connection = Depends(get_db)):
    """Record clinical vitals with automated physiological boundaries."""
    cur = db.cursor()
    cur.execute("SELECT name, vitals_json FROM clients WHERE id = ?", (client_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Client not found")

    row_dict = dict(row)
    vitals = json.loads(row_dict["vitals_json"]) if row_dict.get("vitals_json") else {}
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

    vitals["last_updated"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    cur.execute("UPDATE clients SET vitals_json = ?, updated_at = ? WHERE id = ?", (json.dumps(vitals), now, client_id))
    
    # Write audit log
    cur.execute("""
        INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        f"log-{datetime.datetime.now().strftime('%M%S%f')[:10]}",
        now, payload.recorded_by, "LOG_VITALS", "CLIENT_CHART", client_id,
        json.dumps(vitals), "127.0.0.1"
    ))
    db.commit()

    return {"status": "SUCCESS", "client_id": client_id, "vitals": vitals, "updated_at": now}


@router.post("/{client_id}/med-pass")
def record_med_pass(client_id: str, payload: MedPassPayload, db: sqlite3.Connection = Depends(get_db)):
    """Record medication administration or reminder prompt."""
    cur = db.cursor()
    cur.execute("SELECT name FROM clients WHERE id = ?", (client_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Client not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    # Log med pass into audit log
    cur.execute("""
        INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        f"log-med-{datetime.datetime.now().strftime('%M%S%f')[:10]}",
        now, payload.administered_by, "MED_PASS", "E_MAR", client_id,
        json.dumps({
            "medication": payload.medication_name,
            "status": payload.status,
            "schedule": payload.dose_schedule,
            "notes": payload.notes
        }), "127.0.0.1"
    ))
    db.commit()

    return {
        "status": "SUCCESS",
        "client_name": row["name"],
        "medication": payload.medication_name,
        "dose_schedule": payload.dose_schedule,
        "recorded_status": payload.status,
        "timestamp": now
    }


@router.post("/{client_id}/variance")
def record_clinical_variance(client_id: str, payload: ClinicalVariancePayload, db: sqlite3.Connection = Depends(get_db)):
    """Record and escalate a clinical variance to the supervising Registered Nurse."""
    cur = db.cursor()
    cur.execute("SELECT name, assigned_rn FROM clients WHERE id = ?", (client_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Client not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    escalation_id = f"esc-{datetime.datetime.now().strftime('%M%S')}"

    # Insert into communications for the nurse inbox
    cur.execute("""
        INSERT INTO communications
        (id, channel, direction, client_id, client_name, sender, recipient, subject, body, metadata_json, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        escalation_id, "messaging", "INTERNAL", client_id, row["name"],
        "Clinical Sentinel Alert", row["assigned_rn"] or "Patricia Nolan, RN",
        f"[{payload.urgency}] Clinical Variance: {row['name']}",
        f"Variance Summary: {payload.summary}\nAction Taken: {payload.action_taken}",
        json.dumps({"urgency": payload.urgency}), "UNREAD", now
    ))
    db.commit()

    return {
        "status": "ESCALATED",
        "escalation_id": escalation_id,
        "patient": row["name"],
        "assigned_rn": row["assigned_rn"],
        "urgency": payload.urgency,
        "escalated_at": now
    }
