"""Official State and Federal Forms Manager Router."""

import json
import uuid
import hashlib
import datetime
from typing import Any, Dict, List, Optional
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db
from clinical_core.models import FillablePDFFormType, ESignatureRecord
from clinical_core.pdf_engine import PDFFormBuilder

FORMS_DIR = Path("/home/xibalba/Projects/personal-care-agency-os/prototypes/forms")

FORM_FILE_MAP = {
    "F-11018": "f11018_pa_rf.pdf",
    "F-11133": "f11133_pcst.pdf",
    "F-11136": "f11136_pc_addendum.pdf",
    "F-11134": "f11134_provider_acknowledgement.pdf",
    "CMS-485": "cms485_plan_of_care.pdf",
    "F-11049": "f11049_client_rights.pdf",
    "F-82009": "f82009_hipaa_roi.pdf",
    "F-00180": "f00180_caregiver_bid.pdf",
    "F-11042": "f11042_pc_agency_request.pdf",
    "F-11075": "f11075_home_health_pa.pdf",
}

FORM_TYPE_MAP = {
    "F-11018": FillablePDFFormType.WI_PARF_F11018,
    "F-11133": FillablePDFFormType.WI_PCST_F11133,
    "F-11136": FillablePDFFormType.WI_PA_ADDENDUM_F11136,
    "F-11134": FillablePDFFormType.WI_PROVIDER_ACK_F11134,
    "CMS-485": FillablePDFFormType.CMS_485_PLAN_OF_CARE,
    "F-11049": FillablePDFFormType.WI_CLIENT_RIGHTS_F11049,
    "F-82009": FillablePDFFormType.WI_HIPAA_ROI_F82009,
    "F-00180": FillablePDFFormType.WI_CAREGIVER_BID_F00180,
    "F-11042": FillablePDFFormType.WI_PC_AGENCY_REQUEST_F11042,
    "F-11075": FillablePDFFormType.WI_HOME_HEALTH_PA_F11075,
}

router = APIRouter(prefix="/api/forms", tags=["Forms Manager"])

OFFICIAL_CATALOG = [
    {
        "id": "F-11018",
        "formNumber": "F-11018",
        "title": "Prior Authorization Request Form (PA/RF)",
        "authority": "Wisconsin DHS / ForwardHealth",
        "statutoryCitation": "Wis. Admin. Code § DHS 105.17 & § DHS 107.112",
        "processType": "121 (Personal Care Services)",
        "category": "Prior Authorization",
        "pages": 2,
        "fieldsCount": 119,
        "isFillable": True,
        "revisionDate": "05/2024",
        "sha256Seal": "0x11018b8f74a12ec8",
        "description": "Mandatory primary Prior Authorization request form required for all Title XIX Personal Care claims submitted to ForwardHealth."
    },
    {
        "id": "F-11133",
        "formNumber": "F-11133",
        "title": "Wisconsin Personal Care Screening Tool (PCST)",
        "authority": "Wisconsin DHS / ForwardHealth",
        "statutoryCitation": "Wis. Admin. Code § DHS 107.112",
        "processType": "Title XIX Personal Care Assessment",
        "category": "Prior Authorization",
        "pages": 11,
        "fieldsCount": 199,
        "isFillable": True,
        "revisionDate": "08/2023",
        "sha256Seal": "0x11133f9e990c441b",
        "description": "Official statutory assessment tool used by supervising Registered Nurses to calculate authorized weekly personal care hours and 15-minute T1019 units."
    },
    {
        "id": "F-11136",
        "formNumber": "F-11136",
        "title": "Prior Authorization Personal Care Addendum",
        "authority": "Wisconsin DHS / ForwardHealth",
        "statutoryCitation": "Wis. Admin. Code § DHS 105.17(1)",
        "processType": "Clinical Task Time Schedule",
        "category": "Prior Authorization",
        "pages": 4,
        "fieldsCount": 168,
        "isFillable": True,
        "revisionDate": "01/2022",
        "sha256Seal": "0x11136a7d21ef8841",
        "description": "Breaks down specific ADL task schedules (morning hygiene, transfers, dressing) and daily minutes performed by Personal Care Workers."
    },
    {
        "id": "CMS-485",
        "formNumber": "CMS-485",
        "title": "Home Health Certification and Plan of Care",
        "authority": "Centers for Medicare & Medicaid Services (CMS)",
        "statutoryCitation": "42 CFR § 484.60 & OMB 0938-0357",
        "processType": "Physician Plan of Care",
        "category": "Federal CMS",
        "pages": 1,
        "fieldsCount": 22,
        "isFillable": True,
        "revisionDate": "02/2020",
        "sha256Seal": "0x485f81e01a08332a",
        "description": "Federal 60-day home health and personal care certification detailing clinical diagnoses, discipline orders, safety precautions, and physician face-to-face attestation."
    },
    {
        "id": "F-11049",
        "formNumber": "F-11049",
        "title": "Wisconsin Client Rights & Personal Care Agreement",
        "authority": "Wisconsin DHS / Division of Medicaid Services",
        "statutoryCitation": "Wis. Admin. Code § DHS 105.17(3)",
        "processType": "Member Consent & Rights",
        "category": "Compliance & Rights",
        "pages": 4,
        "fieldsCount": 34,
        "isFillable": True,
        "revisionDate": "11/2022",
        "sha256Seal": "0x11049c3a44d1883c",
        "description": "Mandatory member disclosure outlining patient rights, grievance mechanisms, EVV data collection consent, and personal care service agreements."
    },
    {
        "id": "F-82009",
        "formNumber": "F-82009",
        "title": "Authorization for Disclosure of Health Information (HIPAA ROI)",
        "authority": "Wisconsin DHS / Legal & HIPAA Counsel",
        "statutoryCitation": "45 CFR § 164.508 & Wis. Stat. § 146.81-146.84",
        "processType": "Release of Information",
        "category": "Compliance & Rights",
        "pages": 1,
        "fieldsCount": 15,
        "isFillable": True,
        "revisionDate": "06/2023",
        "sha256Seal": "0x82009f4b912c44aa",
        "description": "Wisconsin-specific compliant HIPAA Release of Information authorizing inter-provider records exchange between hospitals, clinics, and personal care agencies."
    },
    {
        "id": "F-00180",
        "formNumber": "F-00180",
        "title": "Background Information Disclosure (BID)",
        "authority": "Wisconsin DHS / Division of Quality Assurance (DQA)",
        "statutoryCitation": "Wis. Stat. § 50.065 & Wis. Admin. Code DHS 12",
        "processType": "Caregiver Background Check",
        "category": "Caregiver & HR",
        "pages": 1,
        "fieldsCount": 12,
        "isFillable": True,
        "revisionDate": "04/2022",
        "sha256Seal": "0x00180e9a55f27711",
        "description": "Mandatory statutory background check disclosure required for every caregiver, PCW, and direct-care worker before client placement."
    }
]


class AutofillRequestPayload(BaseModel):
    form_id: str
    client_id: str = "c-arthur"
    custom_overrides: Optional[Dict[str, Any]] = None


@router.get("/catalog")
def get_forms_catalog():
    """Return the complete catalog of Wisconsin State and Federal fillable PDF forms."""
    return {"total": len(OFFICIAL_CATALOG), "catalog": OFFICIAL_CATALOG}


@router.get("")
def list_managed_forms(client_id: Optional[str] = None, db: sqlite3.Connection = Depends(get_db)):
    """List all rendered, sealed, or pending forms in the agency vault."""
    cur = db.cursor()
    if client_id:
        cur.execute("SELECT * FROM forms WHERE client_id = ? ORDER BY created_at DESC", (client_id,))
    else:
        cur.execute("SELECT * FROM forms ORDER BY created_at DESC")
    forms = [dict(r) for r in cur.fetchall()]
    return {"total": len(forms), "forms": forms}


@router.post("/autofill")
def autofill_form(payload: AutofillRequestPayload, db: sqlite3.Connection = Depends(get_db)):
    """Auto-populate an official form with EHR and CRM client data."""
    cur = db.cursor()
    cur.execute("SELECT * FROM clients WHERE id = ?", (payload.client_id,))
    client = cur.fetchone()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    catalog_entry = next((f for f in OFFICIAL_CATALOG if f["id"] == payload.form_id or f["formNumber"] == payload.form_id), None)
    title = catalog_entry["title"] if catalog_entry else f"Form {payload.form_id}"
    authority = catalog_entry["authority"] if catalog_entry else "Wisconsin DHS"

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    record_id = f"form-{payload.form_id.lower().replace('-', '_')}-{uuid.uuid4().hex[:8]}"

    fields = {
        "member_name": client["name"],
        "medicaid_id": client["medicaid_id"],
        "dob": client["dob"],
        "address": client["address"],
        "physician": client["physician"],
        "billing_provider": "Nurse Rachel Personal Care LLC (NPI 1928374650)",
        "authorized_units": 160,
        "weekly_hours": 40.0,
        "date_prepared": datetime.date.today().isoformat()
    }
    if payload.custom_overrides:
        fields.update(payload.custom_overrides)

    sha256 = "0x" + hashlib.sha256(json.dumps(fields, sort_keys=True).encode("utf-8")).hexdigest()[:20]

    cur.execute("""
        INSERT OR REPLACE INTO forms
        (id, form_number, title, authority, category, client_id, client_name,
         status, file_path, data_json, sha256_seal, signed_by, signed_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        record_id, payload.form_id, title, authority,
        catalog_entry.get("category", "Clinical"), payload.client_id, client["name"],
        "Autofilled", f"/forms/generated/{record_id}.pdf", json.dumps(fields),
        sha256, "Patricia Nolan, RN", now, now
    ))
    db.commit()

    return {
        "status": "SUCCESS",
        "form_id": record_id,
        "form_number": payload.form_id,
        "title": title,
        "client_name": client["name"],
        "fields_populated_count": len(fields),
        "sha256_seal": sha256,
        "created_at": now
    }


@router.post("/batch-generate")
def batch_generate_forms(client_id: str = "c-arthur", db: sqlite3.Connection = Depends(get_db)):
    """Generate all 5 core admission and prior auth forms in a single transaction."""
    core_forms = ["F-11018", "F-11133", "F-11136", "CMS-485", "F-11049"]
    generated = []
    for f_id in core_forms:
        res = autofill_form(AutofillRequestPayload(form_id=f_id, client_id=client_id), db)
        generated.append(res)
    return {
        "status": "SUCCESS",
        "client_id": client_id,
        "forms_generated_count": len(generated),
        "forms": generated
    }


@router.get("/template/{form_number}/pdf")
def get_template_pdf(form_number: str):
    """Serve the official blank state or federal AcroForm PDF file."""
    normalized_num = form_number.upper()
    filename = FORM_FILE_MAP.get(normalized_num)
    if not filename:
        raise HTTPException(status_code=404, detail=f"Official template {form_number} not found")

    file_path = FORMS_DIR / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail=f"File {filename} not found on server")

    pdf_bytes = file_path.read_bytes()
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"inline; filename={filename}",
            "Content-Type": "application/pdf",
        }
    )


def _build_official_payload(
    form_type: FillablePDFFormType,
    client: sqlite3.Row,
    signer_name: str,
    agency_profile: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """Map EHR database fields to exact official State/Federal AcroForm field trees,
    autopopulating from the Agency Profile."""
    c_name = client["name"]
    c_mid = client["medicaid_id"]
    c_dob = client["dob"]
    c_addr = client["address"]
    c_phys = client["physician"]
    today_str = datetime.date.today().isoformat()

    # Agency profile resolution (autopopulated from Agency Profile Settings)
    ap = agency_profile or {}
    a_name = ap.get("name") or ap.get("legalName") or "Lakeshore Health Services LLC"
    a_npi = ap.get("npi") or "1942008811"
    a_med_no = ap.get("medicaidProviderNo") or ap.get("medicaid_provider_no") or "1000849100"
    a_addr = ap.get("address") or "789 N Water St, Suite 400\nMilwaukee, WI 53202-4821"
    a_phone = ap.get("phone") or "(414) 555-0140"
    a_fax = ap.get("fax") or "(414) 555-0180"

    if form_type == FillablePDFFormType.WI_PARF_F11018:
        return PDFFormBuilder.build_f11018_parf_fields(
            billing_agency={"name": a_name, "provider_number": a_med_no, "phone": a_phone},
            member={"name": c_name, "mid": c_mid, "dob": c_dob, "address": c_addr},
            physician={"name": c_phys, "npi": "1487293012"},
            service_line={"hcpcs": "T1019", "mod1": "U1", "units": "160", "charge": 4992.00},
            diagnoses=[{"code": "M19.90", "desc": "Generalized Osteoarthritis"}],
            start_date="2026-11-01"
        )
    elif form_type == FillablePDFFormType.CMS_485_PLAN_OF_CARE:
        return {
            "1_patient_medicaid_no": c_mid,
            "2_start_of_care_date": "2026-11-01",
            "3_cert_period_from": "2026-11-01",
            "3_cert_period_to": "2026-12-30",
            "4_medical_record_no": f"MRN-{client['id']}",
            "5_provider_name_address": f"{a_name}\n{a_addr}\n{a_phone} (NPI {a_npi})",
            "6_patient_name_address": f"{c_name}\n{c_addr}\n{a_phone}",
            "7_date_of_birth": c_dob,
            "8_gender": "Male" if "Arthur" in c_name else "Female",
            "9_primary_icd10": "M19.90 Generalized Osteoarthritis",
            "10_secondary_icd10": "I48.91 Atrial Fibrillation / E11.9 T2DM",
            "11_medications": "Eliquis 5mg BID, Carbidopa-Levodopa 25-100mg TID, Lisinopril 10mg daily, Metformin 500mg BID",
            "12_functional_limitations": "High fall risk, gait instability, transfer assist required",
            "13_safety_measures": "Gait belt mandatory, shower bench, non-skid footwear, 2-person transfer assist",
            "14_discipline_orders": "T1019 Personal Care Worker 40.0 hrs/wk (160 units). RN Supervisory Visit q60d.",
            "15_goals_discharge_plan": "Maintain safe community residence, prevent fall-related institutionalization.",
            "16_physician_name_address": f"{c_phys}\nAurora Medical Group, Milwaukee, WI",
            "17_physician_npi": "1487293012",
        }
    elif form_type == FillablePDFFormType.WI_PCST_F11133:
        return {
            "Name – Screening Agency": a_name,
            "Phone Number – Screening Agency": a_phone,
            "Name – Screener (First Name, Middle Initial, Last Name)": signer_name,
            "Qualifications – Screener": "Registered Nurse (WI Lic #184920-30)",
            "Name and Title – Member (Title, First Name, Middle Initial, Last Name [Middle Initial and Title Optional])": c_name,
            "Address – Member (Street, City, State, Zip Code)": c_addr,
            "Date of Birth – Member": c_dob,
            "Gender – Member": "Male" if "Arthur" in c_name else "Female",
            "Living Situation – Member (Own Home or Apartment)": "Yes",
            "Screen Completion Date": today_str,
            "Allocated Weekly Hours": "40.0",
            "Allocated Weekly Units": "160",
        }
    elif form_type == FillablePDFFormType.WI_HIPAA_ROI_F82009:
        return {
            "member_name": c_name,
            "date_of_birth": c_dob,
            "forwardhealth_mid": c_mid,
            "member_address": c_addr,
            "member_phone": a_phone,
            "disclosing_entity": "Froedtert Hospital & Dr. Robert Chen, MD",
            "receiving_entity": a_name,
            "purpose_disclosure": "Coordination of Personal Care Services & Medicaid PA",
        }
    elif form_type == FillablePDFFormType.WI_PROVIDER_ACK_F11134:
        return {
            "Provider Number": a_npi,
            "Name — Member": c_name,
            "Member ID": c_mid,
            "Name — Personal Care Services Provider": a_name,
        }
    elif form_type == FillablePDFFormType.WI_CLIENT_RIGHTS_F11049:
        return {
            "Name - Member (Last, First, Middle Initial)": c_name,
            "Member Identification Number": c_mid,
            "Date of Birth - Member": c_dob,
        }
    elif form_type == FillablePDFFormType.WI_CAREGIVER_BID_F00180:
        return {
            "applicant_name": "Leon Portis",
            "applicant_dob": "1988-06-14",
            "applicant_address": "3210 W National Ave, Milwaukee, WI 53215",
            "employer_agency": a_name,
        }
    elif form_type == FillablePDFFormType.WI_PA_ADDENDUM_F11136:
        return {
            "f11136box1": c_name,
            "f11136box2": c_mid,
            "f11136box3": c_addr,
        }
    elif form_type == FillablePDFFormType.WI_PC_AGENCY_REQUEST_F11042:
        return {
            "Element 4 — Name — Member": c_name,
            "Element 3 — Member Identification Number": c_mid,
            "Element 5 — Billing Provider Number": a_npi,
            "Element 6 — Name — Billing Provider": a_name,
        }
    elif form_type == FillablePDFFormType.WI_HOME_HEALTH_PA_F11075:
        return {
            "Element 1 — Name — Member": c_name,
            "Element 3 — Date of Birth — Member": c_dob,
        }
    return {}


@router.get("/render-live")
def render_live_pdf(
    form_id: str = "F-11018",
    client_id: str = "c-arthur",
    signed: bool = True,
    signer_name: str = "Patricia Nolan, RN, BSN",
    signer_role: str = "Supervising Registered Nurse",
    agency_name: Optional[str] = None,
    agency_npi: Optional[str] = None,
    agency_medicaid_no: Optional[str] = None,
    agency_address: Optional[str] = None,
    agency_phone: Optional[str] = None,
    agency_fax: Optional[str] = None,
    db: sqlite3.Connection = Depends(get_db)
):
    """Dynamically render an official filled, signed, and cryptographically sealed PDF from official State/Federal templates,
    autopopulating from the configured Agency Profile and Client EHR."""
    cur = db.cursor()
    cur.execute("SELECT * FROM clients WHERE id = ?", (client_id,))
    client = cur.fetchone()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    form_type = FORM_TYPE_MAP.get(form_id.upper(), FillablePDFFormType.WI_PARF_F11018)
    sig_record = None
    if signed:
        sig_record = ESignatureRecord(
            signer_name=signer_name,
            signer_role=signer_role,
            signer_identifier=f"WI-RN-48192 / NPI {agency_npi or '1942008811'}",
            signed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
            signature_data="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxwYXRoIGQ9Ik0xMCAxMCBDIDIwIDIwLCA0MCAyMCwgNTAgMTAgWiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJibHVlIi8+PC9zdmc+",
            ip_address="127.0.0.1",
            did_fingerprint="did:xibalba:52f9ea21305aac4fd7ecdc32a14a861"
        )

    agency_profile = {
        "name": agency_name,
        "npi": agency_npi,
        "medicaidProviderNo": agency_medicaid_no,
        "address": agency_address,
        "phone": agency_phone,
        "fax": agency_fax,
    }

    # First attempt: Fill the authentic official state/federal AcroForm template
    try:
        official_fields = _build_official_payload(form_type, client, signer_name, agency_profile)
        pdf_bytes = PDFFormBuilder.fill_official_state_acroform(form_type, official_fields, sig_record)
        sha_seal = "0x" + hashlib.sha256(pdf_bytes).hexdigest()[:20]
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"inline; filename={form_id}_{client['name'].replace(' ', '_')}_Official_Sealed.pdf",
                "Content-Type": "application/pdf",
                "X-SHA256-Seal": sha_seal,
                "X-Official-Template": "TRUE",
                "X-Agency-Name": agency_name or "Lakeshore Health Services LLC",
            }
        )
    except Exception:
        # Fallback to generated canvas
        fields = {
            "member_name": client["name"],
            "patient_name": client["name"],
            "medicaid_id": client["medicaid_id"],
            "dob": client["dob"],
            "address": client["address"],
            "provider_name": f"{agency_name or 'Lakeshore Health Services LLC'} ({agency_address or '789 N Water St, Milwaukee, WI'})",
            "procedure_code": "T1019 Personal Care (15-min)",
            "requested_units": 160,
            "total_hours": 40.0,
            "attending_physician_name": client["physician"],
        }
        doc = PDFFormBuilder.create_document(
            document_id=f"LIVE-{form_id}-{client_id}",
            form_type=form_type,
            patient_id=client_id,
            agency_id="AGY-NURSERACHEL-WI",
            initial_fields=fields
        )
        if signed and sig_record:
            doc, pdf_bytes = PDFFormBuilder.apply_signature_and_seal(doc=doc, signature=sig_record)
        else:
            pdf_bytes = PDFFormBuilder.render_pdf_bytes(doc)

        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"inline; filename={form_id}_{client['name'].replace(' ', '_')}.pdf",
                "Content-Type": "application/pdf",
                "X-SHA256-Seal": doc.sha256_seal or "UNSIGNED"
            }
        )


@router.get("/{form_id}/pdf")
def get_form_pdf(form_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve rendered PDF for an existing form record or template."""
    cur = db.cursor()
    cur.execute("SELECT * FROM forms WHERE id = ?", (form_id,))
    form_row = cur.fetchone()
    if form_row:
        client_id = form_row["client_id"] or "c-arthur"
        form_number = form_row["form_number"]
        return render_live_pdf(form_id=form_number, client_id=client_id, signed=True, db=db)

    # Check if form_id matches catalog template
    if form_id.upper() in FORM_FILE_MAP:
        return get_template_pdf(form_id.upper())

    # Fallback to Arthur live render
    return render_live_pdf(form_id="F-11018", client_id="c-arthur", signed=True, db=db)

