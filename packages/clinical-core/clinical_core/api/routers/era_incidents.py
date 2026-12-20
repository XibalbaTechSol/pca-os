"""835 ERA Remittance / A/R Aging & WI DHS 105.17 Incident / Grievance Reporting Router."""

import datetime
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from clinical_core.db.database import get_db

router = APIRouter(prefix="/api/revenue-safety", tags=["835 ERA Remittance & Incident Reporting"])


def _ensure_tables(cur: sqlite3.Cursor) -> None:
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS era_remittances (
            id TEXT PRIMARY KEY,
            claim_id TEXT NOT NULL,
            payer_name TEXT NOT NULL,
            check_eft_number TEXT NOT NULL,
            billed_amount REAL NOT NULL,
            paid_amount REAL NOT NULL,
            adjustment_amount REAL NOT NULL DEFAULT 0.0,
            carc_code TEXT,
            rarc_code TEXT,
            status TEXT NOT NULL DEFAULT 'POSTED',
            posted_at TEXT NOT NULL
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS incident_reports (
            id TEXT PRIMARY KEY,
            client_id TEXT NOT NULL,
            client_name TEXT NOT NULL,
            staff_id TEXT,
            staff_name TEXT,
            incident_type TEXT NOT NULL,
            severity TEXT NOT NULL DEFAULT 'MODERATE',
            description TEXT NOT NULL,
            immediate_action TEXT,
            rn_notified INTEGER NOT NULL DEFAULT 1,
            dhs_reportable INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'OPEN',
            escalation_deadline TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    cur.execute("SELECT COUNT(*) FROM incident_reports")
    if cur.fetchone()[0] == 0:
        now = datetime.datetime.now(datetime.timezone.utc)
        cur.execute(
            """
            INSERT INTO incident_reports
            (id, client_id, client_name, staff_id, staff_name, incident_type, severity,
             description, immediate_action, rn_notified, dhs_reportable, status, escalation_deadline, created_at)
            VALUES ('inc-seed-1', 'c-arthur', 'Arthur Pendelton', 'staff-dana', 'Dana Whitfield, PCW',
                    'Fall (No Injury)', 'MODERATE',
                    'Client slipped near bathroom rug during morning transfer. No head strike, vitals stable.',
                    'Assisted safely to chair, removed loose rug, notified Rachel Vance RN immediately.',
                    1, 0, 'RN_REVIEW', ?, ?)
            """,
            ((now + datetime.timedelta(hours=24)).isoformat(), now.isoformat()),
        )


class PostEraPayload(BaseModel):
    claim_id: str
    payer_name: str = "Wisconsin ForwardHealth Medicaid"
    check_eft_number: str = "EFT-WI-2026-88412"
    billed_amount: float = 256.80
    paid_amount: float = 256.80
    carc_code: Optional[str] = None
    rarc_code: Optional[str] = None


class CreateIncidentPayload(BaseModel):
    client_id: str
    staff_id: Optional[str] = None
    incident_type: str = Field(..., min_length=2)
    severity: str = Field("MODERATE", pattern="^(LOW|MODERATE|HIGH|CRITICAL)$")
    description: str = Field(..., min_length=5)
    immediate_action: str = ""
    dhs_reportable: bool = False


@router.get("/era")
def get_era_and_ar_aging(db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_tables(cur)
    db.commit()

    cur.execute("SELECT * FROM era_remittances ORDER BY posted_at DESC")
    eras = [dict(r) for r in cur.fetchall()]

    cur.execute("SELECT id, client_id, client_name, billed_amount, status, created_at FROM claims ORDER BY created_at DESC")
    claims = [dict(r) for r in cur.fetchall()]

    now = datetime.datetime.now(datetime.timezone.utc)
    buckets = {"0_30": 0.0, "31_60": 0.0, "61_90": 0.0, "90_plus": 0.0}
    for c in claims:
        if c.get("status") == "PAID":
            continue
        amt = float(c.get("billed_amount") or 0.0)
        try:
            dt = datetime.datetime.fromisoformat(str(c["created_at"]).replace("Z", "+00:00"))
            days = (now - dt).days
        except Exception:
            days = 10
        if days <= 30:
            buckets["0_30"] += amt
        elif days <= 60:
            buckets["31_60"] += amt
        elif days <= 90:
            buckets["61_90"] += amt
        else:
            buckets["90_plus"] += amt

    return {
        "total_posted_era": round(sum(float(e["paid_amount"]) for e in eras), 2),
        "ar_aging": {k: round(v, 2) for k, v in buckets.items()},
        "remittances": eras,
        "claims": claims,
    }


@router.post("/era", status_code=201)
def post_era_remittance(payload: PostEraPayload, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_tables(cur)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    era_id = f"era-{uuid.uuid4().hex[:8]}"
    adj = round(max(0.0, payload.billed_amount - payload.paid_amount), 2)
    status = "DENIED" if payload.paid_amount <= 0 else "PAID"
    cur.execute(
        """
        INSERT INTO era_remittances
        (id, claim_id, payer_name, check_eft_number, billed_amount, paid_amount,
         adjustment_amount, carc_code, rarc_code, status, posted_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            era_id, payload.claim_id, payload.payer_name, payload.check_eft_number,
            payload.billed_amount, payload.paid_amount, adj,
            payload.carc_code, payload.rarc_code, status, now,
        ),
    )
    cur.execute("UPDATE claims SET status = ? WHERE id = ?", (status, payload.claim_id))
    db.commit()
    return {"status": status, "era_id": era_id, "claim_id": payload.claim_id, "paid_amount": payload.paid_amount}


@router.get("/incidents")
def list_incidents(db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_tables(cur)
    db.commit()
    cur.execute("SELECT * FROM incident_reports ORDER BY created_at DESC")
    rows = [dict(r) for r in cur.fetchall()]
    return {"total": len(rows), "open_count": sum(1 for r in rows if r["status"] != "CLOSED"), "incidents": rows}


@router.post("/incidents", status_code=201)
def create_incident(payload: CreateIncidentPayload, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_tables(cur)
    cur.execute("SELECT name FROM clients WHERE id = ?", (payload.client_id,))
    c_row = cur.fetchone()
    client_name = c_row["name"] if c_row else payload.client_id

    staff_name = None
    if payload.staff_id:
        cur.execute("SELECT name FROM staff_roster WHERE id = ?", (payload.staff_id,))
        s_row = cur.fetchone()
        staff_name = s_row["name"] if s_row else payload.staff_id

    now_dt = datetime.datetime.now(datetime.timezone.utc)
    now = now_dt.isoformat()
    deadline = (now_dt + datetime.timedelta(hours=24)).isoformat()
    inc_id = f"inc-{uuid.uuid4().hex[:8]}"

    cur.execute(
        """
        INSERT INTO incident_reports
        (id, client_id, client_name, staff_id, staff_name, incident_type, severity,
         description, immediate_action, rn_notified, dhs_reportable, status, escalation_deadline, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'OPEN', ?, ?)
        """,
        (
            inc_id, payload.client_id, client_name, payload.staff_id, staff_name,
            payload.incident_type, payload.severity, payload.description.strip(),
            payload.immediate_action.strip(), 1 if payload.dhs_reportable else 0, deadline, now,
        ),
    )

    # Auto-log to Client EHR clinical_notes
    cur.execute(
        """
        INSERT INTO clinical_notes (id, client_id, note_type, author, title, body, created_at)
        VALUES (?, ?, 'Incident Report', 'Agency Safety Officer', ?, ?, ?)
        """,
        (
            f"note-inc-{uuid.uuid4().hex[:8]}",
            payload.client_id,
            f"INCIDENT ({payload.severity}): {payload.incident_type}",
            f"{payload.description.strip()}\nImmediate Action: {payload.immediate_action.strip() or 'RN Notified'}",
            now,
        ),
    )
    db.commit()
    cur.execute("SELECT * FROM incident_reports WHERE id = ?", (inc_id,))
    return {"status": "LOGGED", "incident": dict(cur.fetchone())}


@router.post("/incidents/{incident_id}/resolve")
def resolve_incident(incident_id: str, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_tables(cur)
    cur.execute("UPDATE incident_reports SET status = 'CLOSED' WHERE id = ?", (incident_id,))
    db.commit()
    return {"status": "CLOSED", "id": incident_id}
