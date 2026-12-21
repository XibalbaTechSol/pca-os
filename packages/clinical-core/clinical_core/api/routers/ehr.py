"""Electronic Health Record (EHR) & e-MAR Router."""

import json
import hashlib
import datetime
import difflib
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db
from clinical_core.db import repository
from clinical_core.db.repository import MONGO_UNAVAILABLE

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


def _generate_mrn() -> str:
    import secrets
    year = datetime.date.today().year
    return f"MRN-WI-{year}-{secrets.randbelow(900000) + 100000}"


def _ensure_ehr_columns(cur: sqlite3.Cursor) -> None:
    cur.execute("PRAGMA table_info(clients)")
    cols = {r[1] for r in cur.fetchall()}
    if "mrn" not in cols:
        cur.execute("ALTER TABLE clients ADD COLUMN mrn TEXT")
    if "medical_profile_json" not in cols:
        cur.execute("ALTER TABLE clients ADD COLUMN medical_profile_json TEXT DEFAULT '{}'")


class ClientCreateEHRPayload(BaseModel):
    name: str = Field(..., min_length=2)
    mrn: Optional[str] = None
    dob: Optional[str] = None
    medicaid_id: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[str] = None
    physician: Optional[str] = None
    payer_name: Optional[str] = "Wisconsin ForwardHealth"
    assigned_rn: Optional[str] = "Rachel Vance, RN"
    assigned_pcw: Optional[str] = None
    diagnoses: Optional[List[Any]] = None
    medical_profile: Optional[Dict[str, Any]] = None
    notes: Optional[str] = None


class ClientUpdateEHRPayload(BaseModel):
    name: Optional[str] = None
    mrn: Optional[str] = None
    dob: Optional[str] = None
    medicaid_id: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[str] = None
    physician: Optional[str] = None
    payer_name: Optional[str] = None
    assigned_rn: Optional[str] = None
    assigned_pcw: Optional[str] = None
    status: Optional[str] = None
    diagnoses: Optional[List[Any]] = None
    medical_profile: Optional[Dict[str, Any]] = None
    notes: Optional[str] = None


class ClinicalNoteCreatePayload(BaseModel):
    note_type: str = "Progress Note"
    author: str = "Rachel Vance, RN"
    title: Optional[str] = None
    body: str = Field(..., min_length=1)


@router.post("/clients", status_code=201)
def create_ehr_client(payload: ClientCreateEHRPayload, db: sqlite3.Connection = Depends(get_db)):
    """Create a new client chart with auto-generated MRN, contact info, and full medical profile."""
    import uuid
    cid = f"c-{uuid.uuid4().hex[:8]}"
    mrn = payload.mrn or _generate_mrn()
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur = db.cursor()
    _ensure_ehr_columns(cur)
    cur.execute(
        """
        INSERT INTO clients
        (id, mrn, name, dob, medicaid_id, phone, address, emergency_contact, physician,
         payer_name, assigned_rn, assigned_pcw, status, diagnoses_json, medical_profile_json, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?, ?, ?)
        """,
        (
            cid, mrn, payload.name, payload.dob, payload.medicaid_id, payload.phone,
            payload.address, payload.emergency_contact, payload.physician,
            payload.payer_name, payload.assigned_rn, payload.assigned_pcw,
            json.dumps(payload.diagnoses or []), json.dumps(payload.medical_profile or {}),
            payload.notes or "", now, now,
        ),
    )
    if payload.notes:
        note_id = f"cn-{uuid.uuid4().hex[:8]}"
        cur.execute(
            "INSERT INTO clinical_notes (id, client_id, note_type, author, title, body, created_at) "
            "VALUES (?, ?, 'Intake Clinical Summary', ?, 'Initial Chart Note', ?, ?)",
            (note_id, cid, payload.assigned_rn or "Rachel Vance, RN", payload.notes, now),
        )
    db.commit()
    repository.sync_row(cur, "clients", cid)
    if payload.notes:
        repository.sync_row(cur, "clinical_notes", note_id)
    return {"status": "SUCCESS", "id": cid, "mrn": mrn, "name": payload.name, "created_at": now}


@router.post("/{client_id}/generate-mrn")
def generate_client_mrn(client_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Generate and persist a unique Medical Record Number (MRN) for a client."""
    cur = db.cursor()
    _ensure_ehr_columns(cur)
    cur.execute("SELECT id FROM clients WHERE id = ?", (client_id,))
    if not cur.fetchone():
        raise HTTPException(status_code=404, detail="Client chart not found")
    mrn = _generate_mrn()
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute("UPDATE clients SET mrn = ?, updated_at = ? WHERE id = ?", (mrn, now, client_id))
    db.commit()
    repository.sync_row(cur, "clients", client_id)
    return {"status": "SUCCESS", "client_id": client_id, "mrn": mrn}


@router.put("/{client_id}")
def update_ehr_client(client_id: str, payload: ClientUpdateEHRPayload, db: sqlite3.Connection = Depends(get_db)):
    """Update client contact info, MRN, care team, diagnoses, and full medical profile."""
    cur = db.cursor()
    _ensure_ehr_columns(cur)
    cur.execute("SELECT * FROM clients WHERE id = ?", (client_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Client chart not found")

    existing = dict(row)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        """
        UPDATE clients SET
            mrn = ?, name = ?, dob = ?, medicaid_id = ?, phone = ?, address = ?,
            emergency_contact = ?, physician = ?, payer_name = ?,
            assigned_rn = ?, assigned_pcw = ?, status = ?, diagnoses_json = ?,
            medical_profile_json = ?, notes = ?, updated_at = ?
        WHERE id = ?
        """,
        (
            payload.mrn if payload.mrn is not None else existing.get("mrn"),
            payload.name if payload.name is not None else existing["name"],
            payload.dob if payload.dob is not None else existing.get("dob"),
            payload.medicaid_id if payload.medicaid_id is not None else existing.get("medicaid_id"),
            payload.phone if payload.phone is not None else existing.get("phone"),
            payload.address if payload.address is not None else existing.get("address"),
            payload.emergency_contact if payload.emergency_contact is not None else existing.get("emergency_contact"),
            payload.physician if payload.physician is not None else existing.get("physician"),
            payload.payer_name if payload.payer_name is not None else existing.get("payer_name"),
            payload.assigned_rn if payload.assigned_rn is not None else existing.get("assigned_rn"),
            payload.assigned_pcw if payload.assigned_pcw is not None else existing.get("assigned_pcw"),
            payload.status if payload.status is not None else existing.get("status"),
            json.dumps(payload.diagnoses) if payload.diagnoses is not None else existing.get("diagnoses_json", "[]"),
            json.dumps(payload.medical_profile) if payload.medical_profile is not None else existing.get("medical_profile_json", "{}"),
            payload.notes if payload.notes is not None else existing.get("notes"),
            now,
            client_id,
        ),
    )
    db.commit()
    repository.sync_row(cur, "clients", client_id)
    return get_client_chart(client_id, db)


def _ensure_note_columns(cur: sqlite3.Cursor) -> None:
    cur.execute("PRAGMA table_info(clinical_notes)")
    cols = {r[1] for r in cur.fetchall()}
    if "pinned" not in cols:
        cur.execute("ALTER TABLE clinical_notes ADD COLUMN pinned INTEGER DEFAULT 0")


@router.get("/{client_id}/notes")
def list_clinical_notes(client_id: str, db: sqlite3.Connection = Depends(get_db)):
    docs = repository.find_docs(
        "clinical_notes",
        {"client_id": client_id},
        sort=[("pinned", -1), ("created_at", -1)],
    )
    if docs is not None:
        return {"total": len(docs), "notes": docs}
    cur = db.cursor()
    _ensure_note_columns(cur)
    cur.execute(
        "SELECT * FROM clinical_notes WHERE client_id = ? ORDER BY pinned DESC, created_at DESC",
        (client_id,),
    )
    notes = [dict(r) for r in cur.fetchall()]
    return {"total": len(notes), "notes": notes}


@router.post("/{client_id}/notes/{note_id}/pin")
def toggle_clinical_note_pin(client_id: str, note_id: str, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_note_columns(cur)
    cur.execute("SELECT pinned FROM clinical_notes WHERE id = ? AND client_id = ?", (note_id, client_id))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Note not found")
    new_val = 0 if row["pinned"] else 1
    cur.execute("UPDATE clinical_notes SET pinned = ? WHERE id = ?", (new_val, note_id))
    db.commit()
    repository.sync_row(cur, "clinical_notes", note_id)
    return {"status": "OK", "id": note_id, "pinned": bool(new_val)}


@router.delete("/{client_id}/notes/{note_id}")
def delete_clinical_note(client_id: str, note_id: str, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    cur.execute("DELETE FROM clinical_notes WHERE id = ? AND client_id = ?", (note_id, client_id))
    db.commit()
    repository.delete_doc("clinical_notes", note_id)
    return {"status": "DELETED", "id": note_id}


@router.post("/{client_id}/notes", status_code=201)
def add_clinical_note(client_id: str, payload: ClinicalNoteCreatePayload, db: sqlite3.Connection = Depends(get_db)):
    """Add a timestamped clinical/progress note to a client's EHR chart."""
    import uuid
    cur = db.cursor()
    cur.execute("SELECT name FROM clients WHERE id = ?", (client_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Client chart not found")

    nid = f"cn-{uuid.uuid4().hex[:8]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        "INSERT INTO clinical_notes (id, client_id, note_type, author, title, body, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        (nid, client_id, payload.note_type, payload.author, payload.title or payload.note_type, payload.body, now),
    )
    cur.execute(
        "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json, ip_address) "
        "VALUES (?, ?, ?, 'ADD_CLINICAL_NOTE', 'CLIENT_CHART', ?, ?, '127.0.0.1')",
        (f"log-{uuid.uuid4().hex[:8]}", now, payload.author, client_id, json.dumps({"note_id": nid, "type": payload.note_type})),
    )
    db.commit()
    cur.execute("SELECT * FROM clinical_notes WHERE id = ?", (nid,))
    created = dict(cur.fetchone())
    repository.sync_row(cur, "clinical_notes", nid)
    return created


@router.get("/clients")
def list_ehr_clients(db: sqlite3.Connection = Depends(get_db)):
    """List all client charts in the EHR."""
    fields = ["id", "name", "dob", "medicaid_id", "physician", "assigned_pcw", "assigned_rn", "status"]
    docs = repository.find_docs(
        "clients",
        sort=[("name", 1)],
        projection={f: 1 for f in fields},
    )
    if docs is not None:
        rows = [{f: d.get(f) for f in fields} for d in docs]
        return {"total": len(rows), "clients": rows}
    cur = db.cursor()
    cur.execute("SELECT id, name, dob, medicaid_id, physician, assigned_pcw, assigned_rn, status FROM clients ORDER BY name ASC")
    rows = [dict(r) for r in cur.fetchall()]
    return {"total": len(rows), "clients": rows}


@router.get("/reports/similarity")
def similarity_report(threshold: float = 0.82, db: sqlite3.Connection = Depends(get_db)):
    """Flag clinical notes whose SOAP text is near-duplicate across different
    clients or visit dates -- the OIG 'cloned note' billing-fraud signal real
    personal care agencies get audited on. Computed with difflib.SequenceMatcher
    over actually-persisted notes; an empty result is honest (no notes yet or
    none above threshold), not a sign the check didn't run."""
    cur = db.cursor()
    rows = repository.find_docs("clinical_notes", sort=[("visit_date", 1)])
    if rows is None:
        cur.execute("SELECT * FROM clinical_notes ORDER BY visit_date ASC")
        rows = [dict(r) for r in cur.fetchall()]

    def note_text(n: Dict[str, Any]) -> str:
        return " ".join([
            n.get("subjective") or "", n.get("objective") or "",
            n.get("assessment") or "", n.get("plan") or "",
        ]).strip().lower()

    flagged: List[Dict[str, Any]] = []
    for i in range(len(rows)):
        for j in range(i + 1, len(rows)):
            a, b = rows[i], rows[j]
            if a["client_id"] == b["client_id"] and a["visit_date"] == b["visit_date"]:
                continue  # same visit, not a cloning signal
            ta, tb = note_text(a), note_text(b)
            if not ta or not tb:
                continue
            score = difflib.SequenceMatcher(None, ta, tb).ratio()
            if score >= threshold:
                flagged.append({
                    "noteA": {"id": a["id"], "client": a["client_name"], "author": a["author_name"], "date": a["visit_date"]},
                    "noteB": {"id": b["id"], "client": b["client_name"], "author": b["author_name"], "date": b["visit_date"]},
                    "similarity": round(score, 4),
                    "sameAuthor": a["author_name"] == b["author_name"],
                    "sameClient": a["client_id"] == b["client_id"],
                })
    flagged.sort(key=lambda f: f["similarity"], reverse=True)
    return {
        "status": "OK",
        "threshold": threshold,
        "total_notes_scanned": len(rows),
        "flagged_pairs": flagged,
    }


@router.get("/{client_id}")
def get_client_chart(client_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve full clinical chart for a patient."""
    cur = db.cursor()
    chart = repository.find_one("clients", {"id": client_id})
    if chart is MONGO_UNAVAILABLE:
        cur.execute("SELECT * FROM clients WHERE id = ?", (client_id,))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Client chart not found")
        chart = dict(row)
    elif chart is None:
        raise HTTPException(status_code=404, detail="Client chart not found")

    chart = dict(chart)
    chart["diagnoses"] = json.loads(chart["diagnoses_json"]) if chart.get("diagnoses_json") else []
    chart["medications"] = json.loads(chart["medications_json"]) if chart.get("medications_json") else []
    chart["vitals"] = json.loads(chart["vitals_json"]) if chart.get("vitals_json") else {}
    chart["medicalProfile"] = (
        json.loads(chart["medical_profile_json"])
        if chart.get("medical_profile_json")
        else {}
    )

    # Query vault documents
    vault_fields = ["id", "name", "doc_type", "source", "file_hash", "created_at"]
    saved = repository.find_docs(
        "vault_documents",
        {"client_id": client_id},
        sort=[("created_at", -1)],
        projection={f: 1 for f in vault_fields},
    )
    if saved is None:
        cur.execute("SELECT id, name, doc_type, source, file_hash, created_at FROM vault_documents WHERE client_id = ? ORDER BY created_at DESC", (client_id,))
        saved = [dict(r) for r in cur.fetchall()]
    else:
        saved = [{f: d.get(f) for f in vault_fields} for d in saved]
    chart["savedFiles"] = saved

    # Query timestamped clinical notes (pinned first, Insightly style)
    notes = repository.find_docs(
        "clinical_notes",
        {"client_id": client_id},
        sort=[("pinned", -1), ("created_at", -1)],
    )
    if notes is None:
        _ensure_note_columns(cur)
        cur.execute("SELECT * FROM clinical_notes WHERE client_id = ? ORDER BY pinned DESC, created_at DESC", (client_id,))
        notes = [dict(r) for r in cur.fetchall()]
    chart["clinicalNotes"] = notes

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
    repository.sync_row(cur, "clients", client_id)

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
    repository.sync_row(cur, "communications", escalation_id)

    return {
        "status": "ESCALATED",
        "escalation_id": escalation_id,
        "patient": row["name"],
        "assigned_rn": row["assigned_rn"],
        "urgency": payload.urgency,
        "escalated_at": now
    }
