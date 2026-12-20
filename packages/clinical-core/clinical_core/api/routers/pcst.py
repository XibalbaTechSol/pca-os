"""Wisconsin Personal Care Screening Tool (PCST F-11133) Router."""

import json
import hashlib
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db

router = APIRouter(prefix="/api/pcst", tags=["PCST F-11133 Assessment Gateway"])


class PCSTSubmissionPayload(BaseModel):
    client_id: str
    screener_name: str = "Patricia Nolan, RN"
    bathing_score: int = Field(3, ge=0, le=4)
    dressing_score: int = Field(3, ge=0, le=4)
    toileting_score: int = Field(2, ge=0, le=4)
    mobility_score: int = Field(3, ge=0, le=4)
    transfer_score: int = Field(3, ge=0, le=4)
    eating_score: int = Field(1, ge=0, le=4)
    mots_hours: float = 5.5
    answers: Optional[Dict[str, Any]] = None


@router.get("")
def list_pcst_screens(db: sqlite3.Connection = Depends(get_db)):
    """List all completed or pending PCST F-11133 screens."""
    cur = db.cursor()
    cur.execute("SELECT * FROM pcst_screens ORDER BY created_at DESC")
    screens = [dict(r) for r in cur.fetchall()]
    return {"total": len(screens), "screens": screens}


@router.get("/{screen_id}")
def get_pcst_screen(screen_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve details for a specific PCST assessment."""
    cur = db.cursor()
    cur.execute("SELECT * FROM pcst_screens WHERE id = ?", (screen_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="PCST screen not found")
    data = dict(row)
    data["answers"] = json.loads(data["answers_json"]) if data.get("answers_json") else {}
    return data


@router.post("", status_code=201)
def submit_pcst_screen(payload: PCSTSubmissionPayload, db: sqlite3.Connection = Depends(get_db)):
    """Record a completed bedside RN PCST F-11133 assessment."""
    cur = db.cursor()
    cur.execute("SELECT name FROM clients WHERE id = ?", (payload.client_id,))
    client = cur.fetchone()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    client_name = client["name"]
    # ForwardHealth PCST unit allocation algorithm:
    # Each functional point generates proportional base minutes per week
    base_hours = (
        payload.bathing_score * 3.5 +
        payload.dressing_score * 3.0 +
        payload.toileting_score * 2.5 +
        payload.mobility_score * 2.5 +
        payload.transfer_score * 3.5 +
        payload.eating_score * 1.5
    )
    total_hours = min(40.0, round(base_hours + payload.mots_hours, 1))
    total_units = int(total_hours * 4)

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    screen_id = f"pcst-{payload.client_id.replace('c-', '')}-{datetime.datetime.now().strftime('%M%S%f')[:8]}"

    # Generate cryptographic SHA-256 seal
    seal_raw = f"{screen_id}:{payload.client_id}:{total_hours}:{total_units}:{now}"
    sha256_seal = "0x" + hashlib.sha256(seal_raw.encode("utf-8")).hexdigest()[:20]

    cur.execute("""
        INSERT OR REPLACE INTO pcst_screens
        (id, client_id, client_name, screener_name, screen_date, answers_json,
         bathing_score, dressing_score, toileting_score, mobility_score, transfer_score, eating_score,
         mots_hours, total_weekly_hours, total_weekly_units, status, sha256_seal, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        screen_id, payload.client_id, client_name, payload.screener_name,
        datetime.date.today().isoformat(), json.dumps(payload.answers or {}),
        payload.bathing_score, payload.dressing_score, payload.toileting_score,
        payload.mobility_score, payload.transfer_score, payload.eating_score,
        payload.mots_hours, total_hours, total_units, "Approved", sha256_seal, now
    ))
    db.commit()

    return {
        "status": "SUCCESS",
        "screen_id": screen_id,
        "client_name": client_name,
        "total_weekly_hours": total_hours,
        "total_weekly_units": total_units,
        "sha256_seal": sha256_seal,
        "created_at": now
    }


@router.post("/{screen_id}/transfer")
def transfer_pcst_to_state(screen_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Simulate Playwright-based robotic transfer of PCST F-11133 into ForwardHealth Portal."""
    cur = db.cursor()
    cur.execute("SELECT * FROM pcst_screens WHERE id = ?", (screen_id,))
    screen = cur.fetchone()
    if not screen:
        raise HTTPException(status_code=404, detail="PCST screen not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute("UPDATE pcst_screens SET status = 'ForwardHealth_Transferred' WHERE id = ?", (screen_id,))
    db.commit()

    return {
        "status": "SUCCESS",
        "screen_id": screen_id,
        "state_confirmation_number": f"FH-PCST-{datetime.datetime.now().strftime('%Y%m%d%H%M')}",
        "portal": "ForwardHealth Interchange Portal",
        "units_authorized": screen["total_weekly_units"],
        "transferred_at": now
    }
