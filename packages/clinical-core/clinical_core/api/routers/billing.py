"""Medicaid Billing & EDI Claims Router."""

import json
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db
from clinical_core.db import repository
from clinical_core.db.repository import MONGO_UNAVAILABLE
from clinical_core.integrations import claim_md_client
from clinical_core import drive as drive_core

router = APIRouter(prefix="/api/billing", tags=["Billing & Claims"])


class ClaimCreatePayload(BaseModel):
    client_id: str = "c-arthur"
    payer_id: str = "FWD-T19"
    evv_shift_ids: List[str] = Field(
        default_factory=list,
        description="IDs of completed, unbilled EVV shifts (from GET /billable-shifts) to bill. "
                    "When provided, service_date/service_code/units are derived from real shift "
                    "data and manual values below are ignored -- this is the real-EVV path.",
    )
    service_date: str = "2026-11-01"
    service_code: str = "T1019"
    units: int = Field(160, ge=1)
    rate: float = 5.84


@router.get("/billable-shifts")
def list_billable_shifts(client_id: Optional[str] = None, db: sqlite3.Connection = Depends(get_db)):
    """Completed EVV shifts not yet attached to any claim -- the real source
    for claim line items, instead of freeform manual unit entry."""
    query: Dict[str, Any] = {"status": "COMPLETED", "claim_id": None}
    if client_id:
        query["client_id"] = client_id
    docs = repository.find_docs("evv_shifts", query, sort=[("start_time", 1)])
    if docs is not None:
        return {"total": len(docs), "shifts": docs}
    cur = db.cursor()
    query_sql = "SELECT * FROM evv_shifts WHERE status = 'COMPLETED' AND claim_id IS NULL"
    params: list = []
    if client_id:
        query_sql += " AND client_id = ?"
        params.append(client_id)
    query_sql += " ORDER BY start_time ASC"
    cur.execute(query_sql, tuple(params))
    rows = [dict(r) for r in cur.fetchall()]
    return {"total": len(rows), "shifts": rows}


@router.get("/claims")
def list_claims(status: Optional[str] = None, client_id: Optional[str] = None, db: sqlite3.Connection = Depends(get_db)):
    """List all personal care claims in the ledger."""
    mongo_query: Dict[str, Any] = {}
    if status:
        mongo_query["status"] = status
    if client_id:
        mongo_query["client_id"] = client_id
    docs = repository.find_docs("claims", mongo_query, sort=[("created_at", -1)])
    if docs is not None:
        return {"total": len(docs), "claims": docs}
    cur = db.cursor()
    query = "SELECT * FROM claims WHERE 1=1"
    params = []
    if status:
        query += " AND status = ?"
        params.append(status)
    if client_id:
        query += " AND client_id = ?"
        params.append(client_id)
    query += " ORDER BY created_at DESC"
    cur.execute(query, tuple(params))
    rows = [dict(r) for r in cur.fetchall()]
    return {"total": len(rows), "claims": rows}


@router.get("/claims/{claim_id}")
def get_claim(claim_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve full details of a specific claim including EDI 837P string."""
    doc = repository.find_one("claims", {"$or": [{"id": claim_id}, {"claim_number": claim_id}]})
    if doc is MONGO_UNAVAILABLE:
        cur = db.cursor()
        cur.execute("SELECT * FROM claims WHERE id = ? OR claim_number = ?", (claim_id, claim_id))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Claim not found")
        data = dict(row)
    elif doc is None:
        raise HTTPException(status_code=404, detail="Claim not found")
    else:
        data = doc
    data["scrub_errors"] = json.loads(data["scrub_errors_json"]) if data.get("scrub_errors_json") else []
    try:
        data["demo_metadata"] = json.loads(data["demo_metadata_json"]) if data.get("demo_metadata_json") else None
    except Exception:
        data["demo_metadata"] = None
    return data


@router.post("/claims", status_code=201)
def create_claim(payload: ClaimCreatePayload, db: sqlite3.Connection = Depends(get_db)):
    """Generate a billable personal care claim.

    Previously accepted manually-entered units/service_date with no link to
    whether any EVV visit actually happened. When evv_shift_ids is provided,
    this now requires real COMPLETED, unclaimed shifts and derives the
    billed units from their actual recorded EVV data -- a claim can no
    longer be created for time nobody verifiably worked.
    """
    cur = db.cursor()
    cur.execute("SELECT name, medicaid_id FROM clients WHERE id = ?", (payload.client_id,))
    client = cur.fetchone()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    claim_num = f"CLM-2026-{datetime.datetime.now().strftime('%M%S')}"
    claim_id = f"claim-{claim_num.lower()}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    linked_shifts = []
    if payload.evv_shift_ids:
        placeholders = ",".join("?" for _ in payload.evv_shift_ids)
        cur.execute(
            f"SELECT * FROM evv_shifts WHERE id IN ({placeholders}) OR shift_id IN ({placeholders})",
            tuple(payload.evv_shift_ids) * 2,
        )
        linked_shifts = [dict(r) for r in cur.fetchall()]
        if len(linked_shifts) != len(payload.evv_shift_ids):
            raise HTTPException(status_code=404, detail="One or more evv_shift_ids not found.")
        for s in linked_shifts:
            if s["status"] != "COMPLETED":
                raise HTTPException(status_code=400, detail=f"Shift {s['shift_id']} is not COMPLETED.")
            if s["claim_id"]:
                raise HTTPException(status_code=409, detail=f"Shift {s['shift_id']} is already billed on claim {s['claim_id']}.")
            if s["client_id"] != payload.client_id:
                raise HTTPException(status_code=400, detail=f"Shift {s['shift_id']} belongs to a different client.")

        units = sum(s["units"] or 0 for s in linked_shifts)
        service_date = min(s["start_time"] for s in linked_shifts)[:10]
        service_code = linked_shifts[0]["service_code"] or payload.service_code
    else:
        units = payload.units
        service_date = payload.service_date
        service_code = payload.service_code

    billed_amt = round(units * payload.rate, 2)

    # Generate standard 5010 837P EDI segment
    date_str = datetime.datetime.now().strftime("%y%m%d%H%M")
    edi_str = (
        f"ISA*00*          *00*          *ZZ*NURSERACHEL    *ZZ*WIMCD          *{date_str[:6]}*{date_str[6:]}*^*00501*000009941*0*T*:~"
        f"GS*HC*NURSERACHEL*WIMCD*20{date_str[:6]}*{date_str[6:]}*1*X*005010X222A1~ST*837*0001*005010X222A1~"
        f"BHT*0019*00*{claim_num}*20{date_str[:6]}*{date_str[6:]}*CH~NM1*41*2*NURSE RACHEL PERSONAL CARE*****XX*1942008811~"
        f"CLM*{claim_num}*{billed_amt:.2f}***11::1*Y*A*Y*Y~"
        f"LX*1~SV1*HC:{service_code}*{billed_amt:.2f}*UN*{units}***1~"
        f"DTP*472*D8*{service_date.replace('-', '')}~SE*15*0001~GE*1*1~IEA*1*000009941~"
    )

    cur.execute("""
        INSERT INTO claims
        (id, claim_number, client_id, client_name, payer_id, payer_name, service_code,
         service_date, units, rate, billed_amount, status, scrub_status, scrub_errors_json,
         edi_837p, paid_amount, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        claim_id, claim_num, payload.client_id, client["name"], payload.payer_id,
        "Wisconsin Medicaid", service_code, service_date, units,
        payload.rate, billed_amt, "DRAFT", "UNSCRUBBED", "[]", edi_str, 0.0, now
    ))

    if linked_shifts:
        for s in linked_shifts:
            cur.execute("UPDATE evv_shifts SET claim_id = ? WHERE id = ?", (claim_id, s["id"]))

    db.commit()
    repository.sync_row(cur, "claims", claim_id)
    for s in linked_shifts:
        repository.sync_row(cur, "evv_shifts", s["id"])
    # Status is "DRAFT" here (previously "SUBMITTED" at this point, before the
    # claim had ever actually been transmitted anywhere). Real submission to
    # Claim.MD happens via POST /claims/{id}/submit below.

    return {
        "status": "CREATED",
        "claim_id": claim_id,
        "claim_number": claim_num,
        "client_name": client["name"],
        "units": units,
        "evv_backed": bool(linked_shifts),
        "linked_shift_count": len(linked_shifts),
        "billed_amount": billed_amt,
        "created_at": now
    }


@router.post("/claims/{claim_id}/scrub")
def scrub_claim(claim_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Run compliance scrubbing checks against this claim.

    Previously returned four hardcoded "PASSED" results for every claim --
    including literally claiming "EVV shifts align with exact 15-minute
    billing units" without ever querying the evv_shifts table. Now runs one
    real check (does the claim's billed units match the sum of its actually
    linked EVV shifts?) and honestly labels the other three as not
    implemented rather than fabricating a pass for checks this system has no
    real data source to perform (no ADT/inpatient-admission feed, no
    physician-order/F2F table, no PA weekly-cap table wired to claims yet).
    """
    cur = db.cursor()
    cur.execute("SELECT * FROM claims WHERE id = ? OR claim_number = ?", (claim_id, claim_id))
    claim = cur.fetchone()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    cur.execute("SELECT * FROM evv_shifts WHERE claim_id = ?", (claim["id"],))
    linked_shifts = [dict(r) for r in cur.fetchall()]
    evv_units_sum = sum(s["units"] or 0 for s in linked_shifts)

    if not linked_shifts:
        evv_check = {
            "check": "EVV-to-claim units match", "status": "NOT_APPLICABLE",
            "notes": "This claim has no linked EVV shifts (created via manual unit entry, "
                     "not the EVV-backed path) -- there is nothing to verify units against.",
        }
    elif evv_units_sum == claim["units"]:
        evv_check = {
            "check": "EVV-to-claim units match", "status": "PASSED",
            "notes": f"Billed units ({claim['units']}) match the sum of {len(linked_shifts)} linked EVV shift(s).",
        }
    else:
        evv_check = {
            "check": "EVV-to-claim units match", "status": "FAILED",
            "notes": f"Billed units ({claim['units']}) do NOT match linked EVV shift units sum ({evv_units_sum}).",
        }

    not_implemented = [
        {"check": "Wis. Admin. Code § DHS 107.112(4) Inpatient Hold", "status": "NOT_IMPLEMENTED",
         "notes": "No ADT/hospital-admission data source is wired into this system yet."},
        {"check": "Physician Face-to-Face Order (ACA § 6407)", "status": "NOT_IMPLEMENTED",
         "notes": "No physician-order/F2F table is linked to claims yet (referrals.f2f_status is free text)."},
        {"check": "ForwardHealth Prior Authorization Match", "status": "NOT_IMPLEMENTED",
         "notes": "No PA weekly-cap table is linked to claims yet."},
    ]

    scrub_results = [evv_check] + not_implemented
    overall = "FAILED" if evv_check["status"] == "FAILED" else ("INCOMPLETE" if not_implemented else "PASSED")

    cur.execute("UPDATE claims SET scrub_status = ?, scrub_errors_json = ? WHERE id = ?",
                (overall, json.dumps(scrub_results), claim["id"]))
    db.commit()
    repository.sync_row(cur, "claims", claim["id"])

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
def get_billing_kpis(db: sqlite3.Connection = Depends(get_db)):
    """Agency revenue cycle KPIs, computed from real claims data where
    possible. clean_claim_first_pass_pct is now the real percentage of
    scrubbed claims that PASSED; average_days_in_ar and
    medicaid_denial_rate_pct are reported as NOT_TRACKED (previously
    hardcoded 11.2 and 0.0 regardless of any real claim) since no payment-
    posting or denial-reason data source is wired into this system yet."""
    claims = repository.find_docs("claims")
    if claims is not None:
        total_billed = sum(float(c.get("billed_amount") or 0) for c in claims)
        total_paid = sum(float(c.get("paid_amount") or 0) for c in claims)
        count = len(claims)
        scrub_counts_m: Dict[str, int] = {}
        for c in claims:
            st = c.get("scrub_status")
            if st in ("PASSED", "FAILED", "INCOMPLETE"):
                scrub_counts_m[st] = scrub_counts_m.get(st, 0) + 1
        scrubbed_total_m = sum(scrub_counts_m.values())
        clean_claim_pct_m = round(100 * scrub_counts_m.get("PASSED", 0) / scrubbed_total_m, 1) if scrubbed_total_m else None
        return {
            "total_billed_amount": round(total_billed, 2),
            "total_paid_amount": round(total_paid, 2),
            "total_claims_count": count,
            "clean_claim_first_pass_pct": clean_claim_pct_m,
            "clean_claim_pct_note": "null means no claims have been scrubbed yet (POST /claims/{id}/scrub)" if clean_claim_pct_m is None else None,
            "average_days_in_ar": "NOT_TRACKED",
            "medicaid_denial_rate_pct": "NOT_TRACKED",
            "note": "average_days_in_ar and medicaid_denial_rate_pct require payment-posting/denial "
                    "data this system doesn't have yet -- reported honestly as untracked rather than "
                    "fabricated numbers.",
        }
    cur = db.cursor()
    cur.execute("SELECT SUM(billed_amount) AS total_billed, SUM(paid_amount) AS total_paid, COUNT(*) AS count FROM claims")
    res = cur.fetchone()
    total_billed = res["total_billed"] or 0.0
    total_paid = res["total_paid"] or 0.0

    cur.execute("SELECT scrub_status, COUNT(*) AS c FROM claims WHERE scrub_status IN ('PASSED','FAILED','INCOMPLETE') GROUP BY scrub_status")
    scrub_counts = {r["scrub_status"]: r["c"] for r in cur.fetchall()}
    scrubbed_total = sum(scrub_counts.values())
    clean_claim_pct = round(100 * scrub_counts.get("PASSED", 0) / scrubbed_total, 1) if scrubbed_total else None

    return {
        "total_billed_amount": round(total_billed, 2),
        "total_paid_amount": round(total_paid, 2),
        "total_claims_count": res["count"],
        "clean_claim_first_pass_pct": clean_claim_pct,
        "clean_claim_pct_note": "null means no claims have been scrubbed yet (POST /claims/{id}/scrub)" if clean_claim_pct is None else None,
        "average_days_in_ar": "NOT_TRACKED",
        "medicaid_denial_rate_pct": "NOT_TRACKED",
        "note": "average_days_in_ar and medicaid_denial_rate_pct require payment-posting/denial "
                "data this system doesn't have yet -- reported honestly as untracked rather than "
                "fabricated numbers.",
    }


@router.post("/claims/{claim_id}/submit")
def submit_claim(claim_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Actually transmit this claim's X12 837P to Claim.MD.

    Previously claims were marked "SUBMITTED" the moment they were created,
    with no transmission ever attempted. This is the real submission step --
    without CLAIM_MD_ACCOUNT_KEY configured, it honestly reports
    NOT_CONFIGURED and leaves the claim's status untouched rather than
    pretending it was sent.
    """
    cur = db.cursor()
    cur.execute("SELECT * FROM claims WHERE id = ? OR claim_number = ?", (claim_id, claim_id))
    claim = cur.fetchone()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    # Transmission envelope for the EDI data-movement window: the actual
    # request that would leave / did leave, with secrets never included.
    import datetime as _dt
    edi = claim["edi_837p"] or ""
    segments = [seg.strip() for seg in edi.replace("\n", "").split("~") if seg.strip()]
    transmission = {
        "at": _dt.datetime.now(_dt.timezone.utc).isoformat(),
        "method": "POST",
        "endpoint": "https://svc.claim.md/services/upload/ (Claim.MD 837P upload)",
        "payer_route": "Claim.MD -> Wisconsin ForwardHealth (Title XIX Medicaid)",
        "content_type": "multipart/form-data (X12 5010 837P file)",
        "auth": "AccountKey header (value never returned to the browser)",
        "request": {
            "claim_number": claim["claim_number"], "client_name": claim["client_name"],
            "payer": claim["payer_name"] if "payer_name" in claim.keys() else None,
            "service_code": claim["service_code"], "units": claim["units"],
            "billed_amount": claim["billed_amount"], "service_date": claim["service_date"],
            "edi_segment_count": len(segments), "edi_bytes": len(edi.encode()),
        },
        "edi_837p": edi,
        "segments": segments,
    }
    if str(claim["id"]).startswith("demo-") or str(claim["status"]).startswith("DEMO_"):
        transmission["mode"] = "MOCK"
        transmission["response"] = {
            "status": "DEMO_NOT_TRANSMITTED",
            "detail": "Simulated only — nothing was transmitted to Claim.MD or ForwardHealth.",
            "simulated_acknowledgments": [
                "TA1*000000001*000000001*000101*1200*A*000~ (SIMULATED interchange ack)",
                "AK1*HC*0001*005010X222A1~ AK9*A*1*1*1~ (SIMULATED 999 accepted)",
                "277CA claim acknowledgment: SIMULATED accepted for adjudication",
            ],
        }
        return {"status": "DEMO_NOT_TRANSMITTED", "claim_id": claim_id,
                "detail": "Demo/mock claim — submission is simulated only and nothing was transmitted to Claim.MD or ForwardHealth.",
                "transmission": transmission}
    result = claim_md_client.submit_x12_837(claim["edi_837p"])

    if result["status"] == "NOT_CONFIGURED":
        transmission["mode"] = "NOT_CONFIGURED"
        transmission["response"] = {"status": "NOT_CONFIGURED",
            "detail": "CLAIM_MD_ACCOUNT_KEY is not set — request was built but not sent."}
        return {**result, "claim_id": claim_id, "transmission": transmission}

    raw_xml = result.get("raw_body") if result["status"] == "ERROR" else json.dumps(result)
    new_status = "SUBMITTED" if result["status"] == "SUBMITTED" else "SUBMISSION_FAILED"

    cur.execute(
        "UPDATE claims SET status = ?, claim_md_status = ?, claim_md_raw_response = ? WHERE id = ?",
        (new_status, result["status"], raw_xml, claim["id"]),
    )
    db.commit()
    repository.sync_row(cur, "claims", claim["id"])

    transmission["mode"] = "LIVE"
    transmission["response"] = {k: result.get(k) for k in
        ("status", "accepted_count", "error_count", "claims", "errors")}
    return {
        "status": result["status"],
        "claim_id": claim_id,
        "transmission": transmission,
        "accepted_count": result.get("accepted_count"),
        "error_count": result.get("error_count"),
        "claims": result.get("claims"),
        "errors": result.get("errors"),
    }


@router.get("/claims/{claim_id}/raw")
def get_claim_raw_documents(claim_id: str, db: sqlite3.Connection = Depends(get_db)):
    """View the actual transmitted/received documents for a claim: the X12
    837P sent, and Claim.MD's raw acknowledgment (if it's been submitted).
    This is the "view claim forms and XML" surface -- the raw text, not a
    parsed summary."""
    fields = ["id", "claim_number", "status", "claim_md_status", "edi_837p", "claim_md_raw_response"]
    doc = repository.find_one("claims", {"$or": [{"id": claim_id}, {"claim_number": claim_id}]}, projection={f: 1 for f in fields})
    if doc is MONGO_UNAVAILABLE:
        cur = db.cursor()
        cur.execute(
            "SELECT id, claim_number, status, claim_md_status, edi_837p, claim_md_raw_response FROM claims "
            "WHERE id = ? OR claim_number = ?", (claim_id, claim_id),
        )
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Claim not found")
        return dict(row)
    if doc is None:
        raise HTTPException(status_code=404, detail="Claim not found")
    return {f: doc.get(f) for f in fields}


@router.get("/clearinghouse-status")
def clearinghouse_status():
    """Honest Claim.MD configuration state (never exposes the key)."""
    import os
    configured = bool(os.environ.get("CLAIM_MD_ACCOUNT_KEY"))
    return {
        "provider": "Claim.MD",
        "mock_mode": not configured,
        "mock_detail": ("MOCK clearinghouse mode: demo claims show the full pipeline "
                        "(submitted/ack/ERA/denial/appeal) without transmitting anything. "
                        "Real submission stays disabled until CLAIM_MD_ACCOUNT_KEY is set."),
        "configured": configured,
        "status": "CONFIGURED" if configured else "NOT_CONFIGURED",
        "detail": (
            "CLAIM_MD_ACCOUNT_KEY is set; 837P submission will transmit to Claim.MD. "
            "ForwardHealth trading-partner approval still needs confirmation with Claim.MD support."
            if configured else
            "CLAIM_MD_ACCOUNT_KEY is not set on the server. Claims can be scrubbed, previewed "
            "and exported as 837P files, but Submit will not transmit anywhere."
        ),
    }


def _claim_row(claim_id: str, db: sqlite3.Connection) -> Dict[str, Any]:
    doc = repository.find_one("claims", {"$or": [{"id": claim_id}, {"claim_number": claim_id}]})
    if doc is MONGO_UNAVAILABLE:
        cur = db.cursor()
        cur.execute("SELECT * FROM claims WHERE id = ? OR claim_number = ?", (claim_id, claim_id))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Claim not found")
        return dict(row)
    if doc is None:
        raise HTTPException(status_code=404, detail="Claim not found")
    return doc


@router.get("/claims/{claim_id}/export.837")
def export_claim_837(claim_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Download the stored X12 837P interchange for this claim."""
    from fastapi.responses import Response
    claim = _claim_row(claim_id, db)
    edi = claim.get("edi_837p") or ""
    if not edi:
        raise HTTPException(status_code=404, detail="No 837P EDI stored for this claim")
    # One segment per line for human inspection; segment terminator preserved.
    body = edi.replace("~", "~\n")
    return Response(
        content=body, media_type="application/edi-x12",
        headers={"Content-Disposition": f'attachment; filename="{claim.get("claim_number", claim_id)}.837"'},
    )


@router.get("/claims/{claim_id}/cms1500.pdf")
def claim_cms1500_pdf(claim_id: str, db: sqlite3.Connection = Depends(get_db)):
    """CMS-1500-style claim form facsimile generated from stored claim data.

    This is a readable preview of what the 837P carries -- NOT the official
    red-ink CMS-1500 form and not a submittable paper claim.
    """
    import io
    from fastapi.responses import Response
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.units import inch
    from reportlab.pdfgen import canvas

    claim = _claim_row(claim_id, db)
    cur = db.cursor()
    client = {}
    try:
        cur.execute("SELECT * FROM clients WHERE id = ?", (claim.get("client_id"),))
        row = cur.fetchone()
        client = dict(row) if row else {}
    except Exception:
        client = {}

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    W, H = letter
    y = H - 0.6 * inch
    def line(text, size=10, bold=False, dy=16, x=0.7 * inch):
        nonlocal y
        c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        c.drawString(x, y, str(text)[:110])
        y -= dy
    def field(label, value):
        line(f"{label}:  {value if value not in (None, '') else '—'}", 10, dy=18)

    line("CMS-1500 HEALTH INSURANCE CLAIM FORM — PREVIEW FACSIMILE", 13, True, 20)
    line("Generated from stored 837P claim data. Not the official red-ink form; not for paper submission.", 8, dy=26)
    field("1. Insurance type", "Medicaid (Title XIX)")
    field("1a. Insured's I.D. number", client.get("medicaid_id"))
    field("2. Patient's name", claim.get("client_name"))
    field("3. Patient's birth date", client.get("dob") or client.get("date_of_birth"))
    field("4. Insured's name", claim.get("client_name"))
    field("5. Patient's address", client.get("address"))
    field("9. Other insured", "—")
    field("11. Insured's policy/group", claim.get("payer_id"))
    field("11c. Insurance plan name", claim.get("payer_name"))
    y -= 6
    line("24. Service line", 11, True, 20)
    field("24A. Date(s) of service", claim.get("service_date"))
    field("24B. Place of service", "12 (Home)")
    field("24D. Procedure code", claim.get("service_code"))
    field("24F. Charges", f"${float(claim.get('billed_amount') or 0):,.2f}")
    field("24G. Units", claim.get("units"))
    field("24J. Rendering provider", "Personal Care Agency (see 837P NM1*82)")
    y -= 6
    line("Totals & billing provider", 11, True, 20)
    field("28. Total charge", f"${float(claim.get('billed_amount') or 0):,.2f}")
    field("29. Amount paid", f"${float(claim.get('paid_amount') or 0):,.2f}")
    paid = float(claim.get("paid_amount") or 0)
    billed = float(claim.get("billed_amount") or 0)
    field("Balance / adjustment (billed − paid)", f"${billed - paid:,.2f}" if paid else "— (no payment posted)")
    field("31. Signature / date", f"Electronic 837P · claim {claim.get('claim_number')} · status {claim.get('status')}")
    field("32. Service facility", "Client home (POS 12)")
    field("33. Billing provider", "Heritage Health Services LLC / Personal Care Agency OS")
    field("Scrub status", claim.get("scrub_status"))
    c.showPage()
    c.save()
    pdf_bytes = buf.getvalue()
    # Auto-file the generated claim PDF into the client's Drive folder.
    try:
        drive_core.auto_file(
            db, title=f"{claim.get('claim_number', claim_id)} CMS-1500 preview.pdf",
            category="Billing & Claims", source="837P Billing & Claims",
            source_ref=f"claim:{claim_id}:cms1500", entity_type="client",
            entity_id=claim.get("client_id"), entity_name=claim.get("client_name"),
            pdf_bytes=pdf_bytes, metadata={"claim_id": claim_id})
    except Exception:
        pass
    return Response(
        content=pdf_bytes, media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{claim.get("claim_number", claim_id)}-cms1500-preview.pdf"'},
    )


# ---------------------------------------------------------------------------
# Coding lookup, denial codes, ERA/remittance (demo-aware)
# ---------------------------------------------------------------------------

CODING_CATALOG = [
    {"code": "T1019", "system": "HCPCS", "description": "Personal care services, per 15 minutes",
     "unit": "15 min", "wi_medicaid": "Primary WI Medicaid personal care code (Title XIX); EVV required.",
     "typical_rate": 5.84},
    {"code": "S5125", "system": "HCPCS", "description": "Attendant care services, per 15 minutes",
     "unit": "15 min", "wi_medicaid": "Used by some MCO/Family Care programs; verify payer contract.",
     "typical_rate": 5.84},
    {"code": "T1004", "system": "HCPCS", "description": "Services of a qualified nursing aide, per 15 minutes",
     "unit": "15 min", "wi_medicaid": "Nurse aide services; check ForwardHealth provider handbook.",
     "typical_rate": None},
    {"code": "G0156", "system": "HCPCS", "description": "Home health aide services, per 15 minutes",
     "unit": "15 min", "wi_medicaid": "Home health benefit; distinct from personal care T1019.",
     "typical_rate": None},
    {"code": "T1020", "system": "HCPCS", "description": "Personal care services, per diem",
     "unit": "per diem", "wi_medicaid": "Per-diem variant; WI personal care normally bills T1019 units.",
     "typical_rate": None},
    {"code": "S5130", "system": "HCPCS", "description": "Homemaker service, NOS, per 15 minutes",
     "unit": "15 min", "wi_medicaid": "Homemaker tasks only; not a substitute for personal care.",
     "typical_rate": None},
]

DENIAL_CODES = [
    {"carc": "CO-16", "rarc": "N657", "meaning": "Claim lacks information needed for adjudication.",
     "fix": "Attach missing documentation (orders/F2F/CMS-485), correct, resubmit."},
    {"carc": "CO-29", "rarc": "N30", "meaning": "Time limit for filing has expired.",
     "fix": "Appeal with proof of timely filing (999 ack, clearinghouse report)."},
    {"carc": "CO-45", "rarc": None, "meaning": "Charge exceeds fee schedule/maximum allowable.",
     "fix": "Contractual adjustment; verify contracted rate, no patient billing."},
    {"carc": "CO-97", "rarc": "M15", "meaning": "Payment included in allowance for another service.",
     "fix": "Check duplicate DOS/units; corrected claim (frequency 7) if distinct."},
    {"carc": "CO-197", "rarc": "N54", "meaning": "Precertification/authorization absent.",
     "fix": "Obtain retro auth if allowed or confirm PA covers DOS/units, then rebill."},
    {"carc": "CO-18", "rarc": None, "meaning": "Exact duplicate claim/service.",
     "fix": "Void the duplicate; rebill only with corrected units/DOS if needed."},
    {"carc": "CO-109", "rarc": "N105", "meaning": "Claim not covered by this payer/contractor.",
     "fix": "Verify eligibility (270/271) and bill the correct payer/MCO."},
    {"carc": "PR-1", "rarc": None, "meaning": "Deductible amount (patient responsibility).",
     "fix": "Post to patient ledger per payer contract; Medicaid cost-share rules apply."},
]


@router.get("/coding-lookup")
def coding_lookup(q: str = ""):
    """HCPCS coding lookup for personal-care billing (reference data)."""
    ql = q.strip().lower()
    codes = [c for c in CODING_CATALOG
             if not ql or ql in c["code"].lower() or ql in c["description"].lower()]
    return {"total": len(codes), "codes": codes,
            "note": "Reference only — confirm current ForwardHealth/MCO fee schedule and handbook before billing."}


@router.get("/denial-codes")
def denial_codes():
    """Common CARC/RARC denial codes with fix guidance."""
    return {"total": len(DENIAL_CODES), "codes": DENIAL_CODES}


@router.get("/era")
def list_era_remittances(db: sqlite3.Connection = Depends(get_db)):
    """835 ERA/remittance postings (demo rows are labeled DEMO_*)."""
    cur = db.cursor()
    cur.execute(
        """CREATE TABLE IF NOT EXISTS era_remittances (
            id TEXT PRIMARY KEY, claim_id TEXT NOT NULL, payer_name TEXT NOT NULL,
            check_eft_number TEXT NOT NULL, billed_amount REAL NOT NULL,
            paid_amount REAL NOT NULL, adjustment_amount REAL NOT NULL DEFAULT 0.0,
            carc_code TEXT, rarc_code TEXT, status TEXT NOT NULL DEFAULT 'POSTED',
            posted_at TEXT NOT NULL)"""
    )
    db.commit()
    docs = repository.find_docs("era_remittances", {}, sort=[("posted_at", -1)])
    if docs is not None:
        rows = docs
    else:
        cur.execute("SELECT * FROM era_remittances ORDER BY posted_at DESC")
        rows = [dict(r) for r in cur.fetchall()]
    return {"total": len(rows), "remittances": rows,
            "demo": any(str(r.get("id", "")).startswith("demo-") for r in rows),
            "note": "DEMO_* rows are mock remittances — no payment was received."}
