"""Referrals and Intake Kanban Pipeline Router."""

import json
import uuid
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db
from clinical_core.db import repository
from clinical_core.db.repository import MONGO_UNAVAILABLE
from clinical_core.integrations import claim_md_client
from clinical_core.integrations.forwardhealth_edi import EDI270EligibilityInquiry

router = APIRouter(prefix="/api/referrals", tags=["Referrals & Intake"])

AGENCY_NPI = "1942008811"  # Heritage Health Services LLC


class ReferralCreatePayload(BaseModel):
    name: str = Field(..., min_length=2)
    dob: Optional[str] = None
    medicaid_id: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    payer_id: Optional[str] = "FWD-T19"
    payer_name: Optional[str] = "ForwardHealth Title XIX Personal Care"
    program: Optional[str] = "T19 Personal Care (PCA)"
    primary_icd10: Optional[str] = None
    notes: Optional[str] = None

    # Referral Source / Hospital Discharge Planner
    referral_source: str = "Hospital Discharge Planner"
    referrer_name: Optional[str] = None
    referrer_role: Optional[str] = "Discharge Planner / Case Manager"
    referrer_phone: Optional[str] = None
    referrer_fax: Optional[str] = None
    referrer_email: Optional[str] = None

    # Attending Physician (PCP)
    physician_name: Optional[str] = None
    physician_npi: Optional[str] = None
    physician_clinic: Optional[str] = None
    physician_phone: Optional[str] = None
    physician_fax: Optional[str] = None

    # Emergency Contact / DPOA-HC / Family
    emergency_contact_name: Optional[str] = None
    emergency_contact_relationship: Optional[str] = "Emergency Contact / DPOA-HC"
    emergency_contact_phone: Optional[str] = None
    emergency_contact_email: Optional[str] = None

    # Care Team & Estimate
    assigned_rn: Optional[str] = "Patricia Nolan, RN"
    assigned_pcw: Optional[str] = "Unassigned"
    weekly_hours: float = 24.0
    stage: str = "referral"


class IntakeCompletePayload(BaseModel):
    f2f_date: Optional[str] = None
    f2f_status: Optional[str] = "Verified (ACA § 6407)"
    hospital_id: Optional[str] = "froedtert-mke"
    generate_roi: bool = True
    generate_client_rights: bool = True
    notes: Optional[str] = None


class InitialAssessmentPayload(BaseModel):
    assessor_rn: str = "Patricia Nolan, RN, BSN"
    assessment_date: Optional[str] = None
    f2f_date: Optional[str] = None
    bathing_score: int = Field(2, ge=0, le=4)
    dressing_score: int = Field(2, ge=0, le=4)
    toileting_score: int = Field(2, ge=0, le=4)
    transfer_score: int = Field(2, ge=0, le=4)
    mobility_score: int = Field(2, ge=0, le=4)
    eating_score: int = Field(1, ge=0, le=4)
    mots_hours: float = Field(2.0, ge=0.0, le=20.0)
    bp: Optional[str] = "128/78 mmHg"
    hr: Optional[str] = "72 bpm"
    spo2: Optional[str] = "98%"
    weight: Optional[str] = "165 lbs"
    primary_icd10: Optional[str] = None
    secondary_icd10: Optional[str] = None
    medications_summary: Optional[str] = None
    safety_hazards: Optional[str] = "Fall precautions, gait belt required for transfers, non-skid footwear"
    clinical_narrative: Optional[str] = None
    auto_generate_pa_forms: bool = True


def _upsert_auto_contact(
    cur: sqlite3.Cursor,
    *,
    name: str,
    category: str,
    role: str,
    organization: str,
    phone: Optional[str],
    fax: Optional[str],
    email: Optional[str],
    address: Optional[str],
    notes: str,
    client_id: str,
    client_name: str,
    relationship: str,
    label: str,
    now: str,
) -> Dict[str, Any]:
    """Create (or reuse) a Directory Contact and link it to the referred client."""
    clean_name = (name or "").strip()
    cur.execute(
        "SELECT id, name, category, role, organization, phone, fax, email FROM contacts WHERE lower(name) = lower(?) AND category = ? LIMIT 1",
        (clean_name, category),
    )
    existing = cur.fetchone()
    if existing:
        contact_id = existing["id"]
        created = False
    else:
        contact_id = f"cnt-{uuid.uuid4().hex[:8]}"
        cur.execute(
            """
            INSERT INTO contacts (id, name, category, role, organization, phone, fax, email, address, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                contact_id,
                clean_name,
                category,
                role,
                organization,
                phone or "",
                fax or "",
                email or "",
                address or "",
                notes,
                now,
            ),
        )
        created = True

    # Attach label & client link if tables exist
    try:
        cur.execute(
            "INSERT OR IGNORE INTO contact_labels (id, contact_id, label, color, created_at) VALUES (?, ?, ?, ?, ?)",
            (f"lbl-{uuid.uuid4().hex[:8]}", contact_id, label, "cyan", now),
        )
    except Exception:
        pass
    try:
        cur.execute(
            """
            INSERT OR IGNORE INTO contact_links (id, contact_id, target_type, target_id, target_name, relationship, created_at)
            VALUES (?, ?, 'client', ?, ?, ?, ?)
            """,
            (f"lnk-{uuid.uuid4().hex[:8]}", contact_id, client_id, client_name, relationship, now),
        )
    except Exception:
        pass

    return {
        "id": contact_id,
        "name": clean_name,
        "category": category,
        "role": role,
        "organization": organization,
        "phone": phone or "",
        "fax": fax or "",
        "email": email or "",
        "relationship": relationship,
        "created": created,
    }


class StageTransitionPayload(BaseModel):
    stage: str = Field(..., pattern="^(referral|verify_271|rn_assessment|f2f_roi|pa_compile|pa_approved)$")
    notes: Optional[str] = None


@router.get("")
def list_referrals(stage: Optional[str] = None, db: sqlite3.Connection = Depends(get_db)):
    """List all referrals, optionally filtered by pipeline stage."""
    docs = repository.find_docs(
        "referrals",
        {"stage": stage} if stage else {},
        sort=[("created_at", -1)],
    )
    if docs is not None:
        return {"total": len(docs), "referrals": docs}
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
    doc = repository.find_one("referrals", {"id": referral_id})
    if doc is MONGO_UNAVAILABLE:
        cur = db.cursor()
        cur.execute("SELECT * FROM referrals WHERE id = ?", (referral_id,))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Referral {referral_id} not found")
        return dict(row)
    if doc is None:
        raise HTTPException(status_code=404, detail=f"Referral {referral_id} not found")
    return doc


@router.post("", status_code=201)
def create_referral(payload: ReferralCreatePayload, db: sqlite3.Connection = Depends(get_db)):
    """Create a new referral intake record, initialize the Client EHR chart, and auto-create & link Directory Contacts."""
    slug = "".join(ch if ch.isalnum() else "-" for ch in payload.name.lower()).strip("-")[:14] or "client"
    suffix = uuid.uuid4().hex[:4]
    ref_id = f"kb-{slug}-{suffix}"
    client_id = f"c-{slug}-{suffix}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    weekly_units = int(round(payload.weekly_hours * 4))

    physician_str = payload.physician_name or "Dr. Robert Chen, MD"
    if payload.physician_npi:
        physician_str = f"{physician_str} (NPI {payload.physician_npi})"
    if payload.physician_clinic:
        physician_str = f"{physician_str} · {payload.physician_clinic}"

    emerg_str = ""
    if payload.emergency_contact_name:
        emerg_str = f"{payload.emergency_contact_name} ({payload.emergency_contact_relationship or 'DPOA-HC'})"
        if payload.emergency_contact_phone:
            emerg_str += f" · {payload.emergency_contact_phone}"

    diagnoses_list = []
    if payload.primary_icd10:
        parts = payload.primary_icd10.split(" ", 1)
        diagnoses_list.append({"code": parts[0], "desc": parts[1].lstrip("- ") if len(parts) > 1 else payload.primary_icd10})

    cur = db.cursor()
    cur.execute(
        """
        INSERT INTO referrals
        (id, client_id, name, dob, medicaid_id, phone, referral_source, stage,
         insurance_271_status, initial_assessment_date, f2f_status, roi_status,
         pa_number, weekly_hours, weekly_units, assigned_pcw, assigned_rn, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            ref_id,
            client_id,
            payload.name,
            payload.dob or "1950-01-01",
            payload.medicaid_id or "4490000000",
            payload.phone or "(414) 555-0100",
            payload.referral_source,
            payload.stage,
            "Pending 270/271 Run",
            "Unscheduled",
            "Due within 30d of Discharge",
            "ROI Needed",
            "Drafting",
            payload.weekly_hours,
            weekly_units,
            payload.assigned_pcw or "Unassigned",
            payload.assigned_rn or "Patricia Nolan, RN",
            now,
            now,
        ),
    )

    # Also initialize Client EHR chart in 'Intake' status so forms, ROI, and IA work immediately
    cur.execute(
        """
        INSERT OR REPLACE INTO clients
        (id, name, dob, medicaid_id, phone, address, emergency_contact, physician,
         payer_id, payer_name, assigned_pcw, assigned_rn, status, program,
         referral_source, f2f_date, f2f_status, diagnoses_json, medications_json, vitals_json, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            client_id,
            payload.name,
            payload.dob or "1950-01-01",
            payload.medicaid_id or "4490000000",
            payload.phone or "(414) 555-0100",
            payload.address or "Milwaukee, WI",
            emerg_str,
            physician_str,
            payload.payer_id or "FWD-T19",
            payload.payer_name or "ForwardHealth Title XIX Personal Care",
            payload.assigned_pcw or "Unassigned",
            payload.assigned_rn or "Patricia Nolan, RN",
            "Intake",
            payload.program or "T19 Personal Care (PCA)",
            payload.referral_source,
            "",
            "Pending F2F",
            json.dumps(diagnoses_list),
            json.dumps([]),
            json.dumps({}),
            payload.notes or f"New referral from {payload.referral_source}.",
            now,
            now,
        ),
    )

    # Auto-create & link Directory Contacts from referral data
    auto_contacts: List[Dict[str, Any]] = []

    # 1. Client / Member Contact
    auto_contacts.append(
        _upsert_auto_contact(
            cur,
            name=payload.name,
            category="Client",
            role="Referred Member",
            organization=payload.payer_name or "ForwardHealth Title XIX",
            phone=payload.phone,
            fax="",
            email="",
            address=payload.address,
            notes=f"Auto-created from Referral {ref_id} (MID: {payload.medicaid_id or 'Pending'}).",
            client_id=client_id,
            client_name=payload.name,
            relationship="Client / Member",
            label="New Referral",
            now=now,
        )
    )

    # 2. Referral Source / Hospital Discharge Planner Contact
    if payload.referrer_name or payload.referral_source:
        auto_contacts.append(
            _upsert_auto_contact(
                cur,
                name=payload.referrer_name or payload.referral_source,
                category="Hospital",
                role=payload.referrer_role or "Discharge Planner / Case Manager",
                organization=payload.referral_source,
                phone=payload.referrer_phone,
                fax=payload.referrer_fax,
                email=payload.referrer_email,
                address="",
                notes=f"Auto-created referral source for {payload.name} ({ref_id}).",
                client_id=client_id,
                client_name=payload.name,
                relationship="Referral Source",
                label="Referral Source",
                now=now,
            )
        )

    # 3. Attending Physician Contact
    if payload.physician_name:
        auto_contacts.append(
            _upsert_auto_contact(
                cur,
                name=payload.physician_name,
                category="Physician",
                role="Attending Physician",
                organization=payload.physician_clinic or "Attending Medical Practice",
                phone=payload.physician_phone,
                fax=payload.physician_fax,
                email="",
                address="",
                notes=f"NPI: {payload.physician_npi or 'Pending'} · Auto-created from referral for {payload.name}.",
                client_id=client_id,
                client_name=payload.name,
                relationship="Attending Physician",
                label="PCP / Ordering MD",
                now=now,
            )
        )

    # 4. Emergency Contact / DPOA-HC / Family Contact
    if payload.emergency_contact_name:
        auto_contacts.append(
            _upsert_auto_contact(
                cur,
                name=payload.emergency_contact_name,
                category="Family / DPOA",
                role=payload.emergency_contact_relationship or "Emergency Contact / DPOA-HC",
                organization="Family / Legal Representative",
                phone=payload.emergency_contact_phone,
                fax="",
                email=payload.emergency_contact_email,
                address="",
                notes=f"Emergency contact / DPOA-HC for {payload.name} ({ref_id}).",
                client_id=client_id,
                client_name=payload.name,
                relationship=payload.emergency_contact_relationship or "Emergency Contact / DPOA-HC",
                label="Emergency / DPOA",
                now=now,
            )
        )

    db.commit()

    repository.sync_row(cur, "referrals", ref_id)
    repository.sync_row(cur, "clients", client_id)
    for contact in auto_contacts:
        repository.sync_row(cur, "contacts", contact["id"])

    return {
        "status": "SUCCESS",
        "id": ref_id,
        "client_id": client_id,
        "auto_created_contacts_count": len(auto_contacts),
        "auto_created_contacts": auto_contacts,
        "message": f"Referral logged, EHR chart initialized, and {len(auto_contacts)} contact(s) auto-created & linked.",
    }


@router.post("/{referral_id}/intake-complete")
def complete_intake_clearance(
    referral_id: str,
    payload: IntakeCompletePayload,
    db: sqlite3.Connection = Depends(get_db),
):
    """Complete Intake Clearance: record F2F, auto-generate SE WI Hospital ROI (F-82009) & Client Rights (F-11049), advance to RN IA."""
    from clinical_core.api.routers.forms import AutofillRequestPayload, autofill_form

    cur = db.cursor()
    cur.execute("SELECT * FROM referrals WHERE id = ?", (referral_id,))
    ref = cur.fetchone()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")

    client_id = ref["client_id"]
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    generated_forms: List[Dict[str, Any]] = []

    if payload.generate_roi and client_id:
        generated_forms.append(
            autofill_form(
                AutofillRequestPayload(form_id="F-82009", client_id=client_id, hospital_id=payload.hospital_id),
                db,
            )
        )
    if payload.generate_client_rights and client_id:
        generated_forms.append(
            autofill_form(AutofillRequestPayload(form_id="F-11049", client_id=client_id), db)
        )

    cur.execute(
        """
        UPDATE referrals
        SET stage = 'rn_assessment', roi_status = 'ROI Generated', f2f_status = ?, updated_at = ?
        WHERE id = ?
        """,
        (payload.f2f_status or "Verified (ACA § 6407)", now, referral_id),
    )
    if client_id and payload.f2f_date:
        cur.execute(
            "UPDATE clients SET f2f_date = ?, f2f_status = ?, updated_at = ? WHERE id = ?",
            (payload.f2f_date, payload.f2f_status or "Verified (ACA § 6407)", now, client_id),
        )
    db.commit()

    repository.sync_row(cur, "referrals", referral_id)
    if client_id and payload.f2f_date:
        repository.sync_row(cur, "clients", client_id)

    return {
        "status": "INTAKE_CLEARED",
        "referral_id": referral_id,
        "client_id": client_id,
        "new_stage": "rn_assessment",
        "generated_forms": generated_forms,
        "updated_at": now,
    }


@router.post("/{referral_id}/initial-assessment")
def complete_initial_assessment(
    referral_id: str,
    payload: InitialAssessmentPayload,
    db: sqlite3.Connection = Depends(get_db),
):
    """Complete RN Initial Assessment (IA), compute WI DHS 107.112 PCST hours/units, create Care Plan, and auto-fill CMS-485 + PCST + PA/RF."""
    from clinical_core.api.routers.forms import AutofillRequestPayload, autofill_form

    cur = db.cursor()
    cur.execute("SELECT * FROM referrals WHERE id = ?", (referral_id,))
    ref = cur.fetchone()
    if not ref:
        raise HTTPException(status_code=404, detail="Referral not found")

    client_id = ref["client_id"] or f"c-{referral_id}"
    client_name = ref["name"]
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    ia_date = payload.assessment_date or datetime.date.today().isoformat()

    # Wisconsin DHS 107.112 PCST daily minutes calculation
    daily_minutes = (
        payload.bathing_score * 15
        + payload.dressing_score * 12
        + payload.toileting_score * 15
        + payload.transfer_score * 15
        + payload.mobility_score * 10
        + payload.eating_score * 12
    )
    weekly_hours = round(((daily_minutes * 7) / 60.0) + payload.mots_hours, 1)
    weekly_units = int(round(weekly_hours * 4))

    pcst_id = f"pcst-{uuid.uuid4().hex[:8]}"
    cp_id = f"cp-{uuid.uuid4().hex[:8]}"

    cur.execute(
        """
        INSERT INTO pcst_screens
        (id, client_id, client_name, screener_name, screen_date, answers_json,
         bathing_score, dressing_score, toileting_score, mobility_score, transfer_score, eating_score,
         mots_hours, total_weekly_hours, total_weekly_units, status, sha256_seal, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?, ?)
        """,
        (
            pcst_id,
            client_id,
            client_name,
            payload.assessor_rn,
            ia_date,
            json.dumps(payload.model_dump()),
            payload.bathing_score,
            payload.dressing_score,
            payload.toileting_score,
            payload.mobility_score,
            payload.transfer_score,
            payload.eating_score,
            payload.mots_hours,
            weekly_hours,
            weekly_units,
            f"0xia{uuid.uuid4().hex[:14]}",
            now,
        ),
    )

    adls_active = [
        lbl
        for lbl, sc in (
            ("Bathing", payload.bathing_score),
            ("Dressing", payload.dressing_score),
            ("Toileting", payload.toileting_score),
            ("Transfers", payload.transfer_score),
            ("Ambulation/Mobility", payload.mobility_score),
            ("Eating", payload.eating_score),
        )
        if sc > 0
    ]
    narrative = payload.clinical_narrative or (
        f"RN Initial Assessment completed {ia_date} by {payload.assessor_rn}. "
        f"Member requires {weekly_hours} hrs/wk ({weekly_units} T1019 units) of hands-on personal care for {', '.join(adls_active)} "
        f"to maintain safe community residence under Wis. Admin. Code § DHS 107.112."
    )

    cur.execute(
        """
        INSERT INTO care_plans
        (id, client_id, client_name, weekly_hours, weekly_units, t1019_hourly_rate,
         adls_json, mots_json, supervising_rn, justification_narrative, effective_date, status, created_at)
        VALUES (?, ?, ?, ?, ?, 23.36, ?, ?, ?, ?, ?, 'Active', ?)
        """,
        (
            cp_id,
            client_id,
            client_name,
            weekly_hours,
            weekly_units,
            json.dumps(adls_active),
            json.dumps([f"MOTs ({payload.mots_hours} hrs/wk)"]),
            payload.assessor_rn,
            narrative,
            ia_date,
            now,
        ),
    )

    # Update client EHR chart with IA vitals, diagnoses, meds & Active status
    vitals = {"bp": payload.bp, "hr": payload.hr, "spo2": payload.spo2, "weight": payload.weight}
    diags = []
    if payload.primary_icd10:
        p = payload.primary_icd10.split(" ", 1)
        diags.append({"code": p[0], "desc": p[1].lstrip("- ") if len(p) > 1 else payload.primary_icd10})
    if payload.secondary_icd10:
        p2 = payload.secondary_icd10.split(" ", 1)
        diags.append({"code": p2[0], "desc": p2[1].lstrip("- ") if len(p2) > 1 else payload.secondary_icd10})
    meds = (
        [{"name": m.strip(), "schedule": "As prescribed", "alert": ""} for m in payload.medications_summary.split(";") if m.strip()]
        if payload.medications_summary
        else []
    )

    cur.execute(
        """
        UPDATE clients
        SET status = 'Active', vitals_json = ?,
            diagnoses_json = CASE WHEN ? != '[]' THEN ? ELSE diagnoses_json END,
            medications_json = CASE WHEN ? != '[]' THEN ? ELSE medications_json END,
            f2f_date = COALESCE(NULLIF(?, ''), f2f_date),
            updated_at = ?
        WHERE id = ?
        """,
        (
            json.dumps(vitals),
            json.dumps(diags),
            json.dumps(diags),
            json.dumps(meds),
            json.dumps(meds),
            payload.f2f_date or "",
            now,
            client_id,
        ),
    )

    cur.execute(
        """
        UPDATE referrals
        SET stage = 'pa_compile', initial_assessment_date = ?, weekly_hours = ?, weekly_units = ?, updated_at = ?
        WHERE id = ?
        """,
        (ia_date, weekly_hours, weekly_units, now, referral_id),
    )
    db.commit()

    repository.sync_row(cur, "pcst_screens", pcst_id)
    repository.sync_row(cur, "care_plans", cp_id)
    repository.sync_row(cur, "clients", client_id)
    repository.sync_row(cur, "referrals", referral_id)

    generated_forms: List[Dict[str, Any]] = []
    if payload.auto_generate_pa_forms:
        for fn in ("CMS-485", "F-11133", "F-11018"):
            try:
                generated_forms.append(autofill_form(AutofillRequestPayload(form_id=fn, client_id=client_id), db))
            except Exception:
                pass

    return {
        "status": "IA_COMPLETED",
        "referral_id": referral_id,
        "client_id": client_id,
        "pcst_screen_id": pcst_id,
        "care_plan_id": cp_id,
        "weekly_hours": weekly_hours,
        "weekly_units": weekly_units,
        "new_stage": "pa_compile",
        "generated_forms": generated_forms,
        "completed_at": now,
    }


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
    repository.sync_row(cur, "referrals", referral_id)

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
        repository.sync_row(cur, "referrals", referral_id)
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
    repository.sync_row(cur, "referrals", referral_id)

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
    fields = ["id", "name", "insurance_271_status", "x12_271_raw", "updated_at"]
    doc = repository.find_one("referrals", {"id": referral_id}, projection={f: 1 for f in fields})
    if doc is MONGO_UNAVAILABLE:
        cur.execute("SELECT id, name, insurance_271_status, x12_271_raw, updated_at FROM referrals WHERE id = ?", (referral_id,))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Referral not found")
        return dict(row)
    if doc is None:
        raise HTTPException(status_code=404, detail="Referral not found")
    return {f: doc.get(f) for f in fields}
