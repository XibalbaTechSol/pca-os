"""Referrals and Intake Kanban Pipeline Router."""

import json
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db
from clinical_core.integrations import claim_md_client
from clinical_core.integrations.forwardhealth_edi import EDI270EligibilityInquiry

router = APIRouter(prefix="/api/referrals", tags=["Referrals & Intake"])

AGENCY_NPI = "1942008811"  # matches DEFAULT_AGENCY_PROFILE in prototypes/shared/os-state.js


class ReferralCreatePayload(BaseModel):
    name: str = Field(..., min_length=2)
    dob: Optional[str] = None
    medicaid_id: Optional[str] = None
    phone: Optional[str] = None
    referral_source: str = "Hospital Discharge Planner"
    assigned_rn: Optional[str] = "Patricia Nolan, RN"
    assigned_pcw: Optional[str] = "Unassigned"
    weekly_hours: float = 24.0
    stage: str = "referral"


class StageTransitionPayload(BaseModel):
    stage: str = Field(..., pattern="^(referral|verify_271|rn_assessment|f2f_roi|pa_compile|pa_approved)$")
    notes: Optional[str] = None


@router.get("")
def list_referrals(stage: Optional[str] = None, db: sqlite3.Connection = Depends(get_db)):
    """List all referrals, optionally filtered by pipeline stage."""
    cur = db.cursor()
    if stage:
        cur.execute("SELECT * FROM referrals WHERE stage = ? ORDER BY created_at DESC", (stage,))
    else:
        cur.execute("SELECT * FROM referrals ORDER BY created_at DESC")
    rows = [dict(r) for r in cur.fetchall()]
    return {"total": len(rows), "referrals": rows}


@router.get("/{referral_id}")
def get_referral(referral_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve details for a specific referral."""
    cur = db.cursor()
    cur.execute("SELECT * FROM referrals WHERE id = ?", (referral_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Referral {referral_id} not found")
    return dict(row)


@router.post("", status_code=201)
def create_referral(payload: ReferralCreatePayload, db: sqlite3.Connection = Depends(get_db)):
    """Create a new referral intake record."""
    ref_id = f"kb-{payload.name.lower().replace(' ', '-')[:12]}-{datetime.datetime.now().strftime('%M%S')}"
    client_id = f"c-{payload.name.lower().replace(' ', '-')[:12]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    weekly_units = int(payload.weekly_hours * 4)

    cur = db.cursor()
    cur.execute("""
        INSERT INTO referrals
        (id, client_id, name, dob, medicaid_id, phone, referral_source, stage,
         insurance_271_status, initial_assessment_date, f2f_status, roi_status,
         pa_number, weekly_hours, weekly_units, assigned_pcw, assigned_rn, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        ref_id, client_id, payload.name, payload.dob or "1950-01-01",
        payload.medicaid_id or "4490000000", payload.phone or "(414) 555-0100",
        payload.referral_source, payload.stage, "Pending 270/271 Run",
        "Unscheduled", "Due within 30d of Discharge", "ROI Needed", "Drafting",
        payload.weekly_hours, weekly_units, payload.assigned_pcw or "Unassigned",
        payload.assigned_rn or "Patricia Nolan, RN", now, now
    ))
    db.commit()

    return {"status": "SUCCESS", "id": ref_id, "client_id": client_id, "message": "Referral intake logged successfully"}


@router.put("/{referral_id}/stage")
def transition_stage(referral_id: str, payload: StageTransitionPayload, db: sqlite3.Connection = Depends(get_db)):
    """Advance or transition a referral through the Kanban stages."""
    cur = db.cursor()
    cur.execute("SELECT * FROM referrals WHERE id = ?", (referral_id,))
    ref = cur.fetchone()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute("UPDATE referrals SET stage = ?, updated_at = ? WHERE id = ?", (payload.stage, now, referral_id))
    db.commit()

    return {"status": "SUCCESS", "id": referral_id, "new_stage": payload.stage, "updated_at": now}


@router.post("/{referral_id}/verify-271")
def verify_271(referral_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Real-time EDI 270/271 ForwardHealth eligibility verification via Claim.MD.

    Previously this returned a hardcoded "VERIFIED · Title XIX Active ·
    $0 Copay" string for every referral regardless of input -- it never
    built an X12 270 or called any clearinghouse at all. It now builds a
    real X12 270 (EDI270EligibilityInquiry, already in forwardhealth_edi.py)
    and submits it through Claim.MD (claim_md_client.py). Without a real
    Claim.MD account configured (CLAIM_MD_ACCOUNT_KEY), this honestly
    reports NOT_VERIFIED instead of fabricating a pass.
    """
    cur = db.cursor()
    cur.execute("SELECT * FROM referrals WHERE id = ?", (referral_id,))
    ref = cur.fetchone()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    name_parts = (ref["name"] or "Unknown Member").split(" ", 1)
    first_name, last_name = (name_parts[0], name_parts[1]) if len(name_parts) > 1 else (name_parts[0], "")

    medicaid_id = (ref["medicaid_id"] or "").strip()
    dob = (ref["dob"] or "").strip()
    if len(medicaid_id) != 10 or not dob:
        status_str = "NOT_VERIFIED: referral is missing a 10-digit Medicaid ID or DOB"
        cur.execute("UPDATE referrals SET insurance_271_status = ?, updated_at = ? WHERE id = ?",
                    (status_str, now, referral_id))
        db.commit()
        return {"status": "MISSING_DATA", "referral_id": referral_id, "eligibility": status_str, "verified_at": now}

    inquiry = EDI270EligibilityInquiry(
        agency_npi=AGENCY_NPI, member_medicaid_id=medicaid_id,
        member_dob=dob, member_first_name=first_name, member_last_name=last_name,
    )
    x12_270 = inquiry.to_x12_5010_payload()
    claim_md_result = claim_md_client.check_eligibility_x12_270(x12_270)

    cmd_status = claim_md_result["status"]
    if cmd_status == "NOT_CONFIGURED":
        status_str = "NOT_VERIFIED: Claim.MD not configured (CLAIM_MD_ACCOUNT_KEY unset)"
    elif cmd_status == "RECEIVED_271":
        if claim_md_result["is_active_coverage"] is True:
            status_str = "VERIFIED · Active Coverage (real 271 via Claim.MD)"
        elif claim_md_result["is_active_coverage"] is False:
            status_str = "VERIFIED · INACTIVE Coverage (real 271 via Claim.MD)"
        else:
            status_str = "VERIFIED · Coverage status unclear from 271 (see raw_x12_271)"
    else:
        status_str = f"VERIFICATION_FAILED: {claim_md_result.get('detail', cmd_status)}"

    cur.execute("UPDATE referrals SET insurance_271_status = ?, updated_at = ?, x12_271_raw = ? WHERE id = ?",
                (status_str, now, claim_md_result.get("raw_x12_271"), referral_id))
    db.commit()

    return {
        "status": cmd_status,
        "referral_id": referral_id,
        "medicaid_id": medicaid_id,
        "eligibility": status_str,
        "x12_270_sent": x12_270,
        "claim_md_result": claim_md_result,
        "verified_at": now,
    }


@router.get("/{referral_id}/x12")
def get_referral_x12(referral_id: str, db: sqlite3.Connection = Depends(get_db)):
    """View the raw X12 271 eligibility response most recently received for
    this referral (persisted by verify-271). Returns null if verify-271 has
    never been run, or ran without Claim.MD configured."""
    cur = db.cursor()
    cur.execute("SELECT id, name, insurance_271_status, x12_271_raw, updated_at FROM referrals WHERE id = ?", (referral_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Referral not found")
    return dict(row)
