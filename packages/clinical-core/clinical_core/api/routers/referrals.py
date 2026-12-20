"""Referrals and Intake Kanban Pipeline Router."""

import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo import DESCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_doc, clean_docs, get_db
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
def list_referrals(stage: Optional[str] = None, db: Database = Depends(get_db)):
    """List all referrals, optionally filtered by pipeline stage."""
    query = {"stage": stage} if stage else {}
    rows = clean_docs(db["referrals"].find(query).sort("created_at", DESCENDING))
    return {"total": len(rows), "referrals": rows}


@router.get("/{referral_id}")
def get_referral(referral_id: str, db: Database = Depends(get_db)):
    """Retrieve details for a specific referral."""
    row = db["referrals"].find_one({"id": referral_id})
    if not row:
        raise HTTPException(status_code=404, detail=f"Referral {referral_id} not found")
    return clean_doc(row)


@router.post("", status_code=201)
def create_referral(payload: ReferralCreatePayload, db: Database = Depends(get_db)):
    """Create a new referral intake record."""
    ref_id = f"kb-{payload.name.lower().replace(' ', '-')[:12]}-{datetime.datetime.now().strftime('%M%S%f')[:8]}"
    client_id = f"c-{payload.name.lower().replace(' ', '-')[:12]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    weekly_units = int(payload.weekly_hours * 4)

    db["referrals"].insert_one({
        "id": ref_id,
        "client_id": client_id,
        "name": payload.name,
        "dob": payload.dob or "1950-01-01",
        "medicaid_id": payload.medicaid_id or "4490000000",
        "phone": payload.phone or "(414) 555-0100",
        "referral_source": payload.referral_source,
        "stage": payload.stage,
        "insurance_271_status": "Pending 270/271 Run",
        "initial_assessment_date": "Unscheduled",
        "f2f_status": "Due within 30d of Discharge",
        "roi_status": "ROI Needed",
        "pa_number": "Drafting",
        "weekly_hours": payload.weekly_hours,
        "weekly_units": weekly_units,
        "assigned_pcw": payload.assigned_pcw or "Unassigned",
        "assigned_rn": payload.assigned_rn or "Patricia Nolan, RN",
        "x12_271_raw": None,
        "created_at": now,
        "updated_at": now,
    })

    return {"status": "SUCCESS", "id": ref_id, "client_id": client_id, "message": "Referral intake logged successfully"}


@router.put("/{referral_id}/stage")
def transition_stage(referral_id: str, payload: StageTransitionPayload, db: Database = Depends(get_db)):
    """Advance or transition a referral through the Kanban stages."""
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    update_fields = {"stage": payload.stage, "updated_at": now}
    if payload.notes is not None:
        update_fields["notes"] = payload.notes
    res = db["referrals"].update_one({"id": referral_id}, {"$set": update_fields})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Referral not found")

    return {"status": "SUCCESS", "id": referral_id, "new_stage": payload.stage, "updated_at": now}


@router.post("/{referral_id}/verify-271")
def verify_271(referral_id: str, db: Database = Depends(get_db)):
    """Real-time EDI 270/271 ForwardHealth eligibility verification via Claim.MD."""
    ref = db["referrals"].find_one({"id": referral_id})
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    name_parts = (ref.get("name") or "Unknown Member").split(" ", 1)
    first_name, last_name = (name_parts[0], name_parts[1]) if len(name_parts) > 1 else (name_parts[0], "")

    medicaid_id = (ref.get("medicaid_id") or "").strip()
    dob = (ref.get("dob") or "").strip()
    if len(medicaid_id) != 10 or not dob:
        status_str = "NOT_VERIFIED: referral is missing a 10-digit Medicaid ID or DOB"
        db["referrals"].update_one(
            {"id": referral_id},
            {"$set": {"insurance_271_status": status_str, "updated_at": now}},
        )
        return {"status": "MISSING_DATA", "referral_id": referral_id, "eligibility": status_str, "verified_at": now}

    inquiry = EDI270EligibilityInquiry(
        agency_npi=AGENCY_NPI,
        member_medicaid_id=medicaid_id,
        member_dob=dob,
        member_first_name=first_name,
        member_last_name=last_name,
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

    db["referrals"].update_one(
        {"id": referral_id},
        {"$set": {
            "insurance_271_status": status_str,
            "updated_at": now,
            "x12_271_raw": claim_md_result.get("raw_x12_271"),
        }},
    )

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
def get_referral_x12(referral_id: str, db: Database = Depends(get_db)):
    """View the raw X12 271 eligibility response most recently received for this referral."""
    row = db["referrals"].find_one(
        {"id": referral_id},
        {"_id": 0, "id": 1, "name": 1, "insurance_271_status": 1, "x12_271_raw": 1, "updated_at": 1},
    )
    if not row:
        raise HTTPException(status_code=404, detail="Referral not found")
    return row
