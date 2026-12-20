"""Wisconsin Personal Care Screening Tool (PCST F-11133) Router."""

import datetime
import hashlib
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo import DESCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_doc, clean_docs, get_db, maybe_parse_json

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
def list_pcst_screens(db: Database = Depends(get_db)):
    """List all completed or pending PCST F-11133 screens."""
    screens = clean_docs(db["pcst_screens"].find({}).sort("created_at", DESCENDING))
    for s in screens:
        s["answers"] = maybe_parse_json(s.get("answers", s.get("answers_json")), {})
    return {"total": len(screens), "screens": screens}


@router.get("/{screen_id}")
def get_pcst_screen(screen_id: str, db: Database = Depends(get_db)):
    """Retrieve details for a specific PCST assessment."""
    row = db["pcst_screens"].find_one({"id": screen_id})
    if not row:
        raise HTTPException(status_code=404, detail="PCST screen not found")
    data = clean_doc(row)
    data["answers"] = maybe_parse_json(data.get("answers", data.get("answers_json")), {})
    return data


@router.post("", status_code=201)
def submit_pcst_screen(payload: PCSTSubmissionPayload, db: Database = Depends(get_db)):
    """Record a completed bedside RN PCST F-11133 assessment."""
    client = db["clients"].find_one({"id": payload.client_id}, {"_id": 0, "name": 1})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    client_name = client["name"]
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

    seal_raw = f"{screen_id}:{payload.client_id}:{total_hours}:{total_units}:{now}"
    sha256_seal = "0x" + hashlib.sha256(seal_raw.encode("utf-8")).hexdigest()[:20]

    db["pcst_screens"].replace_one(
        {"id": screen_id},
        {
            "id": screen_id,
            "client_id": payload.client_id,
            "client_name": client_name,
            "screener_name": payload.screener_name,
            "screen_date": datetime.date.today().isoformat(),
            "answers": payload.answers or {},
            "bathing_score": payload.bathing_score,
            "dressing_score": payload.dressing_score,
            "toileting_score": payload.toileting_score,
            "mobility_score": payload.mobility_score,
            "transfer_score": payload.transfer_score,
            "eating_score": payload.eating_score,
            "mots_hours": payload.mots_hours,
            "total_weekly_hours": total_hours,
            "total_weekly_units": total_units,
            "status": "Approved",
            "sha256_seal": sha256_seal,
            "created_at": now,
        },
        upsert=True,
    )

    return {
        "status": "SUCCESS",
        "screen_id": screen_id,
        "client_name": client_name,
        "total_weekly_hours": total_hours,
        "total_weekly_units": total_units,
        "sha256_seal": sha256_seal,
        "created_at": now,
    }


@router.post("/{screen_id}/transfer")
def transfer_pcst_to_state(screen_id: str, db: Database = Depends(get_db)):
    """Simulate Playwright-based robotic transfer of PCST F-11133 into ForwardHealth Portal."""
    screen = db["pcst_screens"].find_one({"id": screen_id})
    if not screen:
        raise HTTPException(status_code=404, detail="PCST screen not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    db["pcst_screens"].update_one(
        {"id": screen_id},
        {"$set": {"status": "ForwardHealth_Transferred"}},
    )

    return {
        "status": "SUCCESS",
        "screen_id": screen_id,
        "state_confirmation_number": f"FH-PCST-{datetime.datetime.now().strftime('%Y%m%d%H%M')}",
        "portal": "ForwardHealth Interchange Portal",
        "units_authorized": screen["total_weekly_units"],
        "transferred_at": now,
    }
