"""Medicaid Billing & EDI Claims Router."""

import datetime
import json
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_doc, clean_docs, get_db, maybe_parse_json
from clinical_core.integrations import claim_md_client

router = APIRouter(prefix="/api/billing", tags=["Billing & Claims"])


class ClaimCreatePayload(BaseModel):
    client_id: str = "c-arthur"
    payer_id: str = "FWD-T19"
    evv_shift_ids: List[str] = Field(
        default_factory=list,
        description="IDs of completed, unbilled EVV shifts (from GET /billable-shifts) to bill.",
    )
    service_date: str = "2026-11-01"
    service_code: str = "T1019"
    units: int = Field(160, ge=1)
    rate: float = 5.84


@router.get("/billable-shifts")
def list_billable_shifts(client_id: Optional[str] = None, db: Database = Depends(get_db)):
    """Completed EVV shifts not yet attached to any claim."""
    query: Dict[str, Any] = {"status": "COMPLETED", "claim_id": None}
    if client_id:
        query["client_id"] = client_id
    rows = clean_docs(db["evv_shifts"].find(query).sort("start_time", ASCENDING))
    return {"total": len(rows), "shifts": rows}


@router.get("/claims")
def list_claims(status: Optional[str] = None, client_id: Optional[str] = None, db: Database = Depends(get_db)):
    """List all personal care claims in the ledger."""
    query: Dict[str, Any] = {}
    if status:
        query["status"] = status
    if client_id:
        query["client_id"] = client_id
    rows = clean_docs(db["claims"].find(query).sort("created_at", DESCENDING))
    for r in rows:
        r["scrub_errors"] = maybe_parse_json(r.get("scrub_errors", r.get("scrub_errors_json")), [])
    return {"total": len(rows), "claims": rows}


@router.get("/claims/{claim_id}")
def get_claim(claim_id: str, db: Database = Depends(get_db)):
    """Retrieve full details of a specific claim including EDI 837P string."""
    row = db["claims"].find_one({"$or": [{"id": claim_id}, {"claim_number": claim_id}]})
    if not row:
        raise HTTPException(status_code=404, detail="Claim not found")
    data = clean_doc(row)
    data["scrub_errors"] = maybe_parse_json(data.get("scrub_errors", data.get("scrub_errors_json")), [])
    return data


@router.post("/claims", status_code=201)
def create_claim(payload: ClaimCreatePayload, db: Database = Depends(get_db)):
    """Generate a billable personal care claim."""
    client = db["clients"].find_one({"id": payload.client_id}, {"_id": 0, "name": 1, "medicaid_id": 1})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    claim_num = f"CLM-2026-{datetime.datetime.now().strftime('%M%S%f')[:8]}"
    claim_id = f"claim-{claim_num.lower()}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    linked_shifts: List[Dict[str, Any]] = []
    if payload.evv_shift_ids:
        linked_shifts = list(
            db["evv_shifts"].find({
                "$or": [
                    {"id": {"$in": payload.evv_shift_ids}},
                    {"shift_id": {"$in": payload.evv_shift_ids}},
                ]
            })
        )
        if len(linked_shifts) != len(payload.evv_shift_ids):
            raise HTTPException(status_code=404, detail="One or more evv_shift_ids not found.")
        for s in linked_shifts:
            if s.get("status") != "COMPLETED":
                raise HTTPException(status_code=400, detail=f"Shift {s['shift_id']} is not COMPLETED.")
            if s.get("claim_id"):
                raise HTTPException(status_code=409, detail=f"Shift {s['shift_id']} is already billed on claim {s['claim_id']}.")
            if s.get("client_id") != payload.client_id:
                raise HTTPException(status_code=400, detail=f"Shift {s['shift_id']} belongs to a different client.")

        units = sum(s.get("units") or 0 for s in linked_shifts)
        service_date = min(s["start_time"] for s in linked_shifts)[:10]
        service_code = linked_shifts[0].get("service_code") or payload.service_code
    else:
        units = payload.units
        service_date = payload.service_date
        service_code = payload.service_code

    billed_amt = round(units * payload.rate, 2)

    date_str = datetime.datetime.now().strftime("%y%m%d%H%M")
    edi_str = (
        f"ISA*00*          *00*          *ZZ*NURSERACHEL    *ZZ*WIMCD          *{date_str[:6]}*{date_str[6:]}*^*00501*000009941*0*T*:~"
        f"GS*HC*NURSERACHEL*WIMCD*20{date_str[:6]}*{date_str[6:]}*1*X*005010X222A1~ST*837*0001*005010X222A1~"
        f"BHT*0019*00*{claim_num}*20{date_str[:6]}*{date_str[6:]}*CH~NM1*41*2*NURSE RACHEL PERSONAL CARE*****XX*1942008811~"
        f"CLM*{claim_num}*{billed_amt:.2f}***11::1*Y*A*Y*Y~"
        f"LX*1~SV1*HC:{service_code}*{billed_amt:.2f}*UN*{units}***1~"
        f"DTP*472*D8*{service_date.replace('-', '')}~SE*15*0001~GE*1*1~IEA*1*000009941~"
    )

    db["claims"].insert_one({
        "id": claim_id,
        "claim_number": claim_num,
        "client_id": payload.client_id,
        "client_name": client["name"],
        "payer_id": payload.payer_id,
        "payer_name": "Wisconsin Medicaid",
        "service_code": service_code,
        "service_date": service_date,
        "units": units,
        "rate": payload.rate,
        "billed_amount": billed_amt,
        "status": "DRAFT",
        "scrub_status": "UNSCRUBBED",
        "scrub_errors": [],
        "edi_837p": edi_str,
        "paid_amount": 0.0,
        "claim_md_status": None,
        "claim_md_raw_response": None,
        "created_at": now,
    })

    if linked_shifts:
        shift_ids = [s["id"] for s in linked_shifts]
        db["evv_shifts"].update_many({"id": {"$in": shift_ids}}, {"$set": {"claim_id": claim_id}})

    return {
        "status": "CREATED",
        "claim_id": claim_id,
        "claim_number": claim_num,
        "client_name": client["name"],
        "units": units,
        "evv_backed": bool(linked_shifts),
        "linked_shift_count": len(linked_shifts),
        "billed_amount": billed_amt,
        "created_at": now,
    }


@router.post("/claims/{claim_id}/scrub")
def scrub_claim(claim_id: str, db: Database = Depends(get_db)):
    """Run compliance scrubbing checks against this claim."""
    claim = db["claims"].find_one({"$or": [{"id": claim_id}, {"claim_number": claim_id}]})
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    linked_shifts = list(db["evv_shifts"].find({"claim_id": claim["id"]}))
    evv_units_sum = sum(s.get("units") or 0 for s in linked_shifts)

    if not linked_shifts:
        evv_check = {
            "check": "EVV-to-claim units match",
            "status": "NOT_APPLICABLE",
            "notes": "This claim has no linked EVV shifts (created via manual unit entry, "
                     "not the EVV-backed path) -- there is nothing to verify units against.",
        }
    elif evv_units_sum == claim["units"]:
        evv_check = {
            "check": "EVV-to-claim units match",
            "status": "PASSED",
            "notes": f"Billed units ({claim['units']}) match the sum of {len(linked_shifts)} linked EVV shift(s).",
        }
    else:
        evv_check = {
            "check": "EVV-to-claim units match",
            "status": "FAILED",
            "notes": f"Billed units ({claim['units']}) do NOT match linked EVV shift units sum ({evv_units_sum}).",
        }

    not_implemented = [
        {
            "check": "Wis. Admin. Code § DHS 107.112(4) Inpatient Hold",
            "status": "NOT_IMPLEMENTED",
            "notes": "No ADT/hospital-admission data source is wired into this system yet.",
        },
        {
            "check": "Physician Face-to-Face Order (ACA § 6407)",
            "status": "NOT_IMPLEMENTED",
            "notes": "No physician-order/F2F table is linked to claims yet (referrals.f2f_status is free text).",
        },
        {
            "check": "ForwardHealth Prior Authorization Match",
            "status": "NOT_IMPLEMENTED",
            "notes": "No PA weekly-cap table is linked to claims yet.",
        },
    ]

    scrub_results = [evv_check] + not_implemented
    overall = "FAILED" if evv_check["status"] == "FAILED" else ("INCOMPLETE" if not_implemented else "PASSED")

    db["claims"].update_one(
        {"id": claim["id"]},
        {"$set": {"scrub_status": overall, "scrub_errors": scrub_results}},
    )

    return {
        "status": overall,
        "claim_id": claim_id,
        "checks_run": len(scrub_results),
        "checks_actually_verified": 1,
        "results": scrub_results,
        "note": "Only the EVV-units check runs against real data. The other three checks "
                "require data sources this system doesn't have yet -- INCOMPLETE reflects "
                "that honestly instead of a fabricated 100% clean-claim rate.",
    }


@router.get("/kpis")
def get_billing_kpis(db: Database = Depends(get_db)):
    """Agency revenue cycle KPIs computed from live MongoDB claims data."""
    agg = list(db["claims"].aggregate([
        {
            "$group": {
                "_id": None,
                "total_billed": {"$sum": "$billed_amount"},
                "total_paid": {"$sum": "$paid_amount"},
                "count": {"$sum": 1},
            }
        }
    ]))
    if agg:
        total_billed = agg[0].get("total_billed") or 0.0
        total_paid = agg[0].get("total_paid") or 0.0
        total_count = agg[0].get("count") or 0
    else:
        total_billed, total_paid, total_count = 0.0, 0.0, 0

    scrub_agg = list(db["claims"].aggregate([
        {"$match": {"scrub_status": {"$in": ["PASSED", "FAILED", "INCOMPLETE"]}}},
        {"$group": {"_id": "$scrub_status", "c": {"$sum": 1}}},
    ]))
    scrub_counts = {r["_id"]: r["c"] for r in scrub_agg}
    scrubbed_total = sum(scrub_counts.values())
    clean_claim_pct = round(100 * scrub_counts.get("PASSED", 0) / scrubbed_total, 1) if scrubbed_total else None

    return {
        "total_billed_amount": round(total_billed, 2),
        "total_paid_amount": round(total_paid, 2),
        "total_claims_count": total_count,
        "clean_claim_first_pass_pct": clean_claim_pct,
        "clean_claim_pct_note": "null means no claims have been scrubbed yet (POST /claims/{id}/scrub)" if clean_claim_pct is None else None,
        "average_days_in_ar": "NOT_TRACKED",
        "medicaid_denial_rate_pct": "NOT_TRACKED",
        "note": "average_days_in_ar and medicaid_denial_rate_pct require payment-posting/denial "
                "data this system doesn't have yet -- reported honestly as untracked rather than "
                "fabricated numbers.",
    }


@router.post("/claims/{claim_id}/submit")
def submit_claim(claim_id: str, db: Database = Depends(get_db)):
    """Transmit this claim's X12 837P to Claim.MD."""
    claim = db["claims"].find_one({"$or": [{"id": claim_id}, {"claim_number": claim_id}]})
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    result = claim_md_client.submit_x12_837(claim.get("edi_837p", ""))

    if result["status"] == "NOT_CONFIGURED":
        return {**result, "claim_id": claim_id}

    raw_xml = result.get("raw_body") if result["status"] == "ERROR" else json.dumps(result)
    new_status = "SUBMITTED" if result["status"] == "SUBMITTED" else "SUBMISSION_FAILED"

    db["claims"].update_one(
        {"id": claim["id"]},
        {"$set": {
            "status": new_status,
            "claim_md_status": result["status"],
            "claim_md_raw_response": raw_xml,
        }},
    )

    return {
        "status": result["status"],
        "claim_id": claim_id,
        "accepted_count": result.get("accepted_count"),
        "error_count": result.get("error_count"),
        "claims": result.get("claims"),
        "errors": result.get("errors"),
    }


@router.get("/claims/{claim_id}/raw")
def get_claim_raw_documents(claim_id: str, db: Database = Depends(get_db)):
    """View the raw X12 837P and Claim.MD acknowledgment for a claim."""
    row = db["claims"].find_one(
        {"$or": [{"id": claim_id}, {"claim_number": claim_id}]},
        {"_id": 0, "id": 1, "claim_number": 1, "status": 1, "claim_md_status": 1, "edi_837p": 1, "claim_md_raw_response": 1},
    )
    if not row:
        raise HTTPException(status_code=404, detail="Claim not found")
    return row
