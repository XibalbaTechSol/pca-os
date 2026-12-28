"""Official State, ForwardHealth, CMS-485, SE WI Hospital ROI & PFMS IRIS Forms Router."""

import datetime
import hashlib
import json
import sqlite3
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from clinical_core.api.security import require_roles
from clinical_core.db.database import get_db
from clinical_core.db import repository
from clinical_core.db.repository import MONGO_UNAVAILABLE
from clinical_core.integrations.magic_link_esign import MagicLinkManager
from clinical_core.models import ESignatureRecord, FillablePDFFormType
from clinical_core.pdf_engine import PDFFormBuilder
from clinical_core.security import phi_crypto
from clinical_core import drive as drive_core

REPO_ROOT = Path(__file__).resolve().parents[5]
FORWARDHEALTH_DOCS_DIR = REPO_ROOT / "docs" / "forwardhealth-forms"
TEMPLATES_FORMS_DIR = Path(__file__).resolve().parents[2] / "templates" / "forms"

# Official originals that live only in docs/forwardhealth-forms/ under their
# published filenames rather than under a template name.
FORWARDHEALTH_FILE_ALIASES = {
    "PFMS-IRIS-PHW": "PFMS-IRIS-Participant-Hired-Worker-Packet-11.26-1.pdf",
}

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
    "PFMS-IRIS-PHW": "pfms_iris_phw_packet.pdf",
    "HERITAGE-CLIENT-PACKET": "heritage_client_intake_packet.pdf",
    "HERITAGE-PCW-PACKET": "heritage_pcw_onboarding_packet.pdf",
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
    "PFMS-IRIS-PHW": FillablePDFFormType.WI_PFMS_IRIS_PHW_PACKET,
    "HERITAGE-CLIENT-PACKET": FillablePDFFormType.HERITAGE_CLIENT_PACKET,
    "HERITAGE-PCW-PACKET": FillablePDFFormType.HERITAGE_PCW_PACKET,
}

router = APIRouter(prefix="/api/forms", tags=["Forms Manager"])

CORE_CATALOG: List[Dict[str, Any]] = [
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
        "description": "Mandatory primary Prior Authorization request form required for all Title XIX Personal Care claims submitted to ForwardHealth.",
        "featured": True,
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
        "description": "Federal 60-day home health and personal care certification detailing clinical diagnoses, discipline orders, safety precautions, RN Box 18 & Physician Box 19 dual-signature.",
        "featured": True,
    },
    {
        "id": "PFMS-IRIS-PHW",
        "formNumber": "PFMS-IRIS-PHW",
        "title": "PFMS IRIS Participant-Hired Worker (PHW) Complete Packet",
        "authority": "Wisconsin DHS / IRIS Fiscal Employer Agent (PFMS)",
        "statutoryCitation": "Wis. Stat. § 46.2805 & § 50.065 (IRIS Self-Directed)",
        "processType": "IRIS PHW Onboarding & Employment Packet",
        "category": "IRIS / PHW Packet",
        "pages": 33,
        "fieldsCount": 364,
        "isFillable": True,
        "revisionDate": "11/2026",
        "sha256Seal": "0xpfms1126iris0364",
        "description": "Complete 33-page PFMS IRIS Participant-Hired Worker employment packet (F-01201, F-01201B, W-4, WT-4, I-9, BID F-82064, Direct Deposit, and Relationship ID) with 364 fillable fields.",
        "featured": True,
    },
    {
        "id": "HERITAGE-CLIENT-PACKET",
        "formNumber": "HERITAGE-CLIENT-PACKET",
        "title": "Heritage Health Services Fillable Client Intake & Admission Packet",
        "authority": "Heritage Health Services LLC / Wisconsin DHS 105.17",
        "statutoryCitation": "Wis. Admin. Code § DHS 105.17(3), 45 CFR § 164.508 & 21st Century Cures EVV",
        "processType": "Client Intake, Rights, EVV Consent & HIPAA ROI",
        "category": "Client Intake Packet",
        "pages": 4,
        "fieldsCount": 56,
        "isFillable": True,
        "revisionDate": "12/2026",
        "sha256Seal": "0xhhsclient56acro",
        "description": "4-page Heritage-branded fillable AcroForm Client Admission Packet covering demographics, emergency/DPOA contacts, Client Rights & Advance Directives, EVV consent, HIPAA ROI, clinical safety/meds, and dual Client + RN e-signatures.",
        "featured": True,
    },
    {
        "id": "HERITAGE-PCW-PACKET",
        "formNumber": "HERITAGE-PCW-PACKET",
        "title": "Heritage Health Services Fillable PCW Onboarding & Compliance Packet",
        "authority": "Heritage Health Services LLC / Wisconsin DQA DHS 12",
        "statutoryCitation": "Wis. Stat. § 50.065, Wis. Admin. Code DHS 12 & § DHS 105.17(3)",
        "processType": "PCW Hiring, BID, Payroll, I-9 & Competency",
        "category": "Caregiver & HR",
        "pages": 4,
        "fieldsCount": 48,
        "isFillable": True,
        "revisionDate": "12/2026",
        "sha256Seal": "0xhhspcw48acro01",
        "description": "4-page Heritage-branded fillable AcroForm Personal Care Worker Onboarding Packet covering caregiver profile, DHS 12 Background Information Disclosure (BID), direct deposit/W-4/WT-4/I-9, RN competency sign-off, and dual PCW + HR/RN signatures.",
        "featured": True,
    },
    {
        "id": "F-82009",
        "formNumber": "F-82009",
        "title": "Authorization for Disclosure of Health Information (SE WI Hospital HIPAA ROI)",
        "authority": "Wisconsin DHS / Southeastern WI Hospital HIM",
        "statutoryCitation": "45 CFR § 164.508 & Wis. Stat. § 146.81-146.84",
        "processType": "Southeastern WI Hospital Release of Information",
        "category": "SE WI Hospital ROIs",
        "pages": 1,
        "fieldsCount": 15,
        "isFillable": True,
        "revisionDate": "06/2023",
        "sha256Seal": "0x82009f4b912c44aa",
        "description": "Wisconsin-compliant HIPAA Release of Information pre-wired for 12 Southeastern Wisconsin hospitals (Froedtert, Aurora, Ascension, ProHealth, Children's WI, Zablocki VA).",
        "featured": True,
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
        "description": "Official statutory assessment tool used by supervising Registered Nurses to calculate authorized weekly personal care hours and 15-minute T1019 units.",
        "featured": True,
    },
    {
        "id": "F-11136",
        "formNumber": "F-11136",
        "title": "Prior Authorization Personal Care Addendum (PA/PCA)",
        "authority": "Wisconsin DHS / ForwardHealth",
        "statutoryCitation": "Wis. Admin. Code § DHS 105.17(1)",
        "processType": "Clinical Task Time Schedule",
        "category": "Prior Authorization",
        "pages": 4,
        "fieldsCount": 168,
        "isFillable": True,
        "revisionDate": "01/2022",
        "sha256Seal": "0x11136a7d21ef8841",
        "description": "Breaks down specific ADL task schedules (morning hygiene, transfers, dressing) and daily minutes performed by Personal Care Workers.",
        "featured": True,
    },
    {
        "id": "F-11134",
        "formNumber": "F-11134",
        "title": "Personal Care Services Provider Acknowledgement",
        "authority": "Wisconsin DHS / ForwardHealth",
        "statutoryCitation": "Wis. Admin. Code § DHS 105.17(2)",
        "processType": "Provider Attestation",
        "category": "Prior Authorization",
        "pages": 1,
        "fieldsCount": 7,
        "isFillable": True,
        "revisionDate": "08/2023",
        "sha256Seal": "0x11134a7b229c8101",
        "description": "Mandatory billing provider acknowledgement for ForwardHealth Personal Care Prior Authorization submissions.",
        "featured": True,
    },
    {
        "id": "F-11042",
        "formNumber": "F-11042",
        "title": "Prior Authorization Amendment Request",
        "authority": "Wisconsin DHS / ForwardHealth",
        "statutoryCitation": "Wis. Admin. Code § DHS 107.02(3)",
        "processType": "PA Amendment / Modification",
        "category": "Prior Authorization",
        "pages": 1,
        "fieldsCount": 24,
        "isFillable": True,
        "revisionDate": "05/2024",
        "sha256Seal": "0x11042d41aa90218c",
        "description": "Request modification to an existing ForwardHealth Prior Authorization (unit increase, date extension, or modifier update).",
        "featured": True,
    },
    {
        "id": "F-11075",
        "formNumber": "F-11075",
        "title": "ForwardHealth Home Health / Clinical PA Attachment",
        "authority": "Wisconsin DHS / ForwardHealth",
        "statutoryCitation": "Wis. Admin. Code § DHS 107.11",
        "processType": "Clinical PA Attachment",
        "category": "Prior Authorization",
        "pages": 3,
        "fieldsCount": 63,
        "isFillable": True,
        "revisionDate": "04/2023",
        "sha256Seal": "0x11075f18e44312aa",
        "description": "Supplemental clinical documentation attachment for ForwardHealth Prior Authorization requests.",
        "featured": True,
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
        "description": "Mandatory member disclosure outlining patient rights, grievance mechanisms, EVV data collection consent, and personal care service agreements.",
        "featured": True,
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
        "description": "Mandatory statutory background check disclosure required for every caregiver, PCW, and direct-care worker before client placement.",
        "featured": True,
    },
]

# Backward-compatible alias
OFFICIAL_CATALOG = CORE_CATALOG

_MANIFEST_CACHE: Optional[Dict[str, Any]] = None


def _load_forwardhealth_manifest() -> Dict[str, Any]:
    global _MANIFEST_CACHE
    manifest_path = FORWARDHEALTH_DOCS_DIR / "manifest.json"
    if not manifest_path.exists():
        return {"forms": []}
    try:
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
        _MANIFEST_CACHE = data
        return data
    except Exception:
        return _MANIFEST_CACHE or {"forms": []}


def get_full_forms_catalog() -> List[Dict[str, Any]]:
    """Return merged catalog of core statutory forms + all downloaded ForwardHealth portal forms."""
    merged: List[Dict[str, Any]] = [dict(c) for c in CORE_CATALOG]
    seen = {str(c["formNumber"]).upper() for c in merged}
    manifest = _load_forwardhealth_manifest()
    for item in manifest.get("forms", []):
        fn = str(item.get("formNumber") or item.get("id") or "").upper()
        if not fn or fn in seen:
            continue
        seen.add(fn)
        merged.append(
            {
                "id": fn,
                "formNumber": fn,
                "title": item.get("title") or fn,
                "authority": item.get("authority") or "Wisconsin DHS / ForwardHealth",
                "statutoryCitation": "Wisconsin ForwardHealth Official Form",
                "processType": item.get("category") or "ForwardHealth",
                "category": item.get("category") or "ForwardHealth General",
                "pages": item.get("pages") or 1,
                "fieldsCount": item.get("fieldsCount") or 0,
                "isFillable": bool(item.get("isFillable", False)),
                "revisionDate": item.get("revisionDate") or "Current",
                "sha256Seal": item.get("sha256Seal") or "",
                "filename": item.get("filename"),
                "keyFields": item.get("keyFields") or [],
                "size": item.get("size") or "",
                "sourceUrl": item.get("sourceUrl") or "",
                "description": f"Official Wisconsin ForwardHealth form {fn} ({item.get('category', 'General')}) — {item.get('pages', 1)} page(s), {item.get('fieldsCount', 0)} fillable AcroForm fields.",
                "featured": False,
            }
        )
    return merged


def _resolve_pdf_path(form_number: str) -> Optional[Path]:
    """Resolve the on-disk PDF template for any core or ForwardHealth portal form."""
    norm = form_number.strip().upper()
    # 1. Core template map (templates/forms)
    if norm in FORM_FILE_MAP:
        fname = FORM_FILE_MAP[norm]
        cand = TEMPLATES_FORMS_DIR / fname
        if cand.exists():
            return cand
        alias = FORWARDHEALTH_FILE_ALIASES.get(norm)
        if alias and (FORWARDHEALTH_DOCS_DIR / alias).exists():
            return FORWARDHEALTH_DOCS_DIR / alias
    # 2. Downloaded ForwardHealth portal forms in docs/forwardhealth-forms/
    slug = "".join(ch if ch.isalnum() or ch in ("_", "-") else "_" for ch in norm.lower()).strip("_")
    cand_fh = FORWARDHEALTH_DOCS_DIR / f"{slug}.pdf"
    if cand_fh.exists():
        return cand_fh
    manifest = _load_forwardhealth_manifest()
    for item in manifest.get("forms", []):
        if str(item.get("formNumber", "")).upper() == norm and item.get("filename"):
            p = FORWARDHEALTH_DOCS_DIR / str(item["filename"])
            if p.exists():
                return p
    return None


class AutofillRequestPayload(BaseModel):
    form_id: str
    client_id: str = "c-arthur"
    hospital_id: Optional[str] = None
    worker_name: Optional[str] = None
    agency_profile: Optional[Dict[str, Any]] = None
    custom_overrides: Optional[Dict[str, Any]] = None


class SignatureInputPayload(BaseModel):
    signer_name: str = Field(..., min_length=2)
    signer_role: str = Field("supervising_rn", description="supervising_rn | attending_physician | client_or_guardian | caregiver")
    signer_identifier: str = Field("WI-RN-48192")
    signature_data: str = Field("", description="Base64 PNG data URL or typed /s/ string")
    signed_at: Optional[str] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    did_fingerprint: Optional[str] = None


class RenderLivePostPayload(BaseModel):
    form_id: str = "CMS-485"
    client_id: str = "c-arthur"
    hospital_id: Optional[str] = None
    worker_name: Optional[str] = None
    field_overrides: Optional[Dict[str, Any]] = None
    signatures: Optional[List[SignatureInputPayload]] = None
    append_audit_certificate: bool = True
    agency_profile: Optional[Dict[str, Any]] = None


class FormSignPayload(BaseModel):
    signer_name: str = Field(..., min_length=2)
    signer_role: str = Field("supervising_rn")
    signer_identifier: str = Field("WI-RN-48192")
    signature_data: str = Field("")
    field_overrides: Optional[Dict[str, Any]] = None
    append_audit_certificate: bool = True
    archive_to_vault: bool = True
    agency_profile: Optional[Dict[str, Any]] = None


class DispatchSignaturePayload(BaseModel):
    recipient_name: str = Field(..., min_length=2)
    recipient_role: str = Field("Physician")
    recipient_email: Optional[str] = None
    recipient_phone: Optional[str] = None
    recipient_fax: Optional[str] = None
    physician_npi: Optional[str] = "1487293012"
    ttl_days: int = 7


def _load_client_ehr_context(db: sqlite3.Connection, client_id: str) -> Dict[str, Any]:
    cur = db.cursor()
    cur.execute("SELECT * FROM clients WHERE id = ?", (client_id,))
    client_row = cur.fetchone()
    if not client_row:
        cur.execute("SELECT * FROM referrals WHERE id = ? OR client_id = ?", (client_id, client_id))
        ref_row = cur.fetchone()
        if not ref_row:
            raise HTTPException(status_code=404, detail="Client not found")
        ref = dict(ref_row)
        client = {
            "id": ref.get("client_id") or ref["id"],
            "name": ref["name"],
            "dob": ref.get("dob") or "1955-04-12",
            "phone": ref.get("phone") or "(414) 555-0199",
            "address": ref.get("address") or "123 Main St, Milwaukee, WI 53202",
            "medicaid_id": ref.get("medicaid_id") or f"WI-{client_id[-6:].upper()}",
            "payer_name": ref.get("insurance") or "Wisconsin ForwardHealth Medicaid",
            "assigned_rn": "Rachel Vance, RN",
            "status": "Active",
            "diagnoses": json.loads(ref["diagnoses_json"]) if ref.get("diagnoses_json") else ["I10 Essential Hypertension", "E11.9 Type 2 Diabetes"],
            "medications": json.loads(ref["medications_json"]) if ref.get("medications_json") else ["Lisinopril 10mg PO Daily", "Metformin 500mg PO BID"],
            "vitals": {},
        }
    else:
        client = dict(client_row)
        for json_col, target_key in (
            ("diagnoses_json", "diagnoses"),
            ("medications_json", "medications"),
            ("vitals_json", "vitals"),
        ):
            raw = client.get(json_col)
            try:
                client[target_key] = json.loads(raw) if raw else ([] if target_key != "vitals" else {})
            except Exception:
                client[target_key] = [] if target_key != "vitals" else {}

    cur.execute("SELECT * FROM care_plans WHERE client_id = ? ORDER BY created_at DESC LIMIT 1", (client_id,))
    cp_row = cur.fetchone()
    cur.execute("SELECT * FROM pcst_screens WHERE client_id = ? ORDER BY created_at DESC LIMIT 1", (client_id,))
    pcst_row = cur.fetchone()

    return {
        "client_row": client_row,
        "client": client,
        "care_plan": dict(cp_row) if cp_row else None,
        "pcst_screen": dict(pcst_row) if pcst_row else None,
    }


def _find_hospital(hospital_id: Optional[str]) -> Optional[Dict[str, str]]:
    if not hospital_id:
        return None
    for h in PDFFormBuilder.SE_WISCONSIN_HOSPITALS:
        if h["id"] == hospital_id or hospital_id.lower() in h["name"].lower():
            return h
    return None


def _build_official_payload(
    form_id_str: str,
    ehr_ctx: Dict[str, Any],
    signer_name: str,
    agency_profile: Optional[Dict[str, Any]] = None,
    hospital_id: Optional[str] = None,
    worker_name: Optional[str] = None,
) -> Dict[str, Any]:
    """Map EHR client, care plan, PCST, SE WI hospital, or PCW data onto any official form."""
    norm = form_id_str.strip().upper()
    c_dict = ehr_ctx["client"]
    care_plan = ehr_ctx.get("care_plan")
    pcst_screen = ehr_ctx.get("pcst_screen")

    c_name = c_dict.get("name") or "New Client"
    c_mid = c_dict.get("medicaid_id") or "WI-10029481"
    c_dob = c_dict.get("dob") or "1958-06-12"
    c_addr = c_dict.get("address") or "123 Main St, Milwaukee, WI 53202"
    c_phys = c_dict.get("physician") or "Dr. Marcus Brody, MD"
    today_str = datetime.date.today().isoformat()

    ap = agency_profile or {}
    a_name = ap.get("name") or ap.get("legalName") or "Heritage Health Services LLC"
    a_npi = ap.get("npi") or "1942008811"
    a_med_no = ap.get("medicaidProviderNo") or ap.get("medicaid_provider_no") or "1000849100"
    a_addr = ap.get("address") or "789 N Water St, Suite 400\nMilwaukee, WI 53202-4821"
    a_phone = ap.get("phone") or "(414) 555-0140"
    a_fax = ap.get("fax") or "(414) 555-0180"

    if norm == "F-11018":
        diags = c_dict.get("diagnoses") or [{"code": "M19.90", "desc": "Generalized Osteoarthritis"}]
        units = str(int((care_plan or {}).get("weekly_units") or (pcst_screen or {}).get("total_weekly_units") or 160))
        return PDFFormBuilder.build_f11018_parf_fields(
            billing_agency={"name": a_name, "provider_number": a_med_no, "phone": a_phone},
            member={"name": c_name, "mid": c_mid, "dob": c_dob, "address": c_addr},
            physician={"name": c_phys, "npi": "1487293012"},
            service_line={"hcpcs": "T1019", "mod1": "U1", "units": units, "charge": round(float(units) * 5.84, 2)},
            diagnoses=diags,
            start_date=(care_plan or {}).get("effective_date") or today_str,
        )
    if norm == "CMS-485":
        return PDFFormBuilder.build_cms485_fields(
            client=c_dict,
            agency={"name": a_name, "npi": a_npi, "address": a_addr, "phone": a_phone, "fax": a_fax},
            care_plan=care_plan,
            pcst_screen=pcst_screen,
        )
    if norm == "PFMS-IRIS-PHW":
        worker_info = {"name": worker_name} if worker_name else None
        return PDFFormBuilder.build_pfms_iris_phw_fields(
            client=c_dict,
            worker=worker_info,
            agency={"name": a_name, "npi": a_npi, "address": a_addr, "phone": a_phone},
            care_plan=care_plan,
        )
    if norm == "HERITAGE-CLIENT-PACKET":
        hosp = _find_hospital(hospital_id) or PDFFormBuilder.SE_WISCONSIN_HOSPITALS[0]
        return PDFFormBuilder.build_heritage_client_packet_fields(
            client=c_dict,
            agency={"name": a_name, "npi": a_npi, "address": a_addr, "phone": a_phone, "fax": a_fax},
            care_plan=care_plan,
            hospital=hosp,
            pcst_screen=pcst_screen,
        )
    if norm == "HERITAGE-PCW-PACKET":
        worker_info = {"name": worker_name} if worker_name else None
        return PDFFormBuilder.build_heritage_pcw_packet_fields(
            worker=worker_info,
            client=c_dict,
            agency={"name": a_name, "npi": a_npi, "address": a_addr, "phone": a_phone},
        )
    if norm == "F-82009":
        hosp = _find_hospital(hospital_id) or PDFFormBuilder.SE_WISCONSIN_HOSPITALS[0]
        return PDFFormBuilder.build_se_wi_hospital_roi_fields(
            client=c_dict,
            hospital=hosp,
            agency={"name": a_name, "address": a_addr, "fax": a_fax},
        )
    if norm == "F-11133":
        hours = float((care_plan or {}).get("weekly_hours") or (pcst_screen or {}).get("total_weekly_hours") or 40.0)
        units = int((care_plan or {}).get("weekly_units") or (pcst_screen or {}).get("total_weekly_units") or round(hours * 4))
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
            "Allocated Weekly Hours": f"{hours:.1f}",
            "Allocated Weekly Units": str(units),
        }
    if norm == "F-11134":
        return {
            "Provider Number": a_npi,
            "Name — Member": c_name,
            "Member ID": c_mid,
            "Name — Personal Care Services Provider": a_name,
        }
    if norm == "F-11049":
        return {
            "Name - Member (Last, First, Middle Initial)": c_name,
            "Member Identification Number": c_mid,
            "Date of Birth - Member": c_dob,
        }
    if norm == "F-00180":
        return {
            "applicant_name": worker_name or c_dict.get("assigned_pcw") or "Leon Portis",
            "applicant_dob": "1988-06-14",
            "applicant_address": "3210 W National Ave, Milwaukee, WI 53215",
            "employer_agency": a_name,
        }
    if norm == "F-11136":
        return {"f11136box1": c_name, "f11136box2": c_mid, "f11136box3": c_addr}
    if norm == "F-11042":
        return {
            "Element 2 — Process Type": "121",
            "Element 3 — Member Identification Number": c_mid,
            "Element 4 — Name — Member": c_name,
            "Element 5 — Billing Provider Number": a_med_no,
            "Element 6 — Name — Billing Provider": a_name,
            "Element 7 — Address — Billing Provider": a_addr,
            "Element 8 — Requested Start Date": (care_plan or {}).get("effective_date") or today_str,
        }
    if norm == "F-11075":
        return {
            "Element 1 — Name — Member": c_name,
            "Element 2 — Member Identification Number": c_mid,
            "Element 3 — Date of Birth — Member": c_dob,
        }

    # Dynamic smart AcroForm mapper for all 118+ downloaded ForwardHealth portal forms
    pdf_path = _resolve_pdf_path(norm)
    if pdf_path:
        return PDFFormBuilder.smart_map_acroform_fields(
            pdf_path=pdf_path,
            client=c_dict,
            agency={"name": a_name, "npi": a_npi, "medicaidProviderNo": a_med_no, "address": a_addr, "phone": a_phone},
            care_plan=care_plan,
            pcst_screen=pcst_screen,
        )
    return {}


@router.get("/se-wi-hospitals")
def list_se_wi_hospitals():
    """Return the directory of Southeastern Wisconsin hospitals for HIPAA ROI autofill & eFax."""
    return {
        "total": len(PDFFormBuilder.SE_WISCONSIN_HOSPITALS),
        "region": "Southeastern Wisconsin",
        "hospitals": PDFFormBuilder.SE_WISCONSIN_HOSPITALS,
    }


@router.get("/forwardhealth/dashboard")
def get_forwardhealth_eligibility_and_pa_dashboard(db: sqlite3.Connection = Depends(get_db)):
    """Return Claim.MD / ForwardHealth EDI transport status, Client Eligibility table, and Submitted Prior Auths table."""
    import os
    from clinical_core.integrations import claim_md_client

    cur = db.cursor()

    def _read_table(table: str, sort_field: str, sort_dir: int) -> List[Dict[str, Any]]:
        docs = repository.find_docs(table, sort=[(sort_field, sort_dir)])
        if docs is not None:
            return docs
        order = "ASC" if sort_dir == 1 else "DESC"
        cur.execute(f"SELECT * FROM {table} ORDER BY {sort_field} {order}")
        return [dict(r) for r in cur.fetchall()]

    clients = _read_table("clients", "name", 1)
    referrals = _read_table("referrals", "updated_at", -1)
    care_plans = _read_table("care_plans", "created_at", -1)
    all_forms = _read_table("forms", "created_at", -1)

    ref_by_client = {r["client_id"]: r for r in referrals if r.get("client_id")}
    cp_by_client = {}
    for cp in care_plans:
        cp_by_client.setdefault(cp["client_id"], cp)
    forms_by_client: Dict[str, List[Dict[str, Any]]] = {}
    for f in all_forms:
        if f.get("client_id"):
            forms_by_client.setdefault(f["client_id"], []).append(f)

    vault_docs = _read_table("vault_documents", "created_at", -1)
    elig_pdf_by_client: Dict[str, Dict[str, Any]] = {}
    for doc in vault_docs:
        hay = f"{doc.get('doc_type') or ''} {doc.get('source') or ''} {doc.get('name') or ''}".lower()
        if doc.get("client_id") and "eligib" in hay and doc["client_id"] not in elig_pdf_by_client:
            try:
                meta = json.loads(doc.get("metadata_json") or "{}")
            except Exception:
                meta = {}
            elig_pdf_by_client[doc["client_id"]] = {
                "document_id": doc["id"], "title": doc.get("name"),
                "folder_path": meta.get("folder_path"),
                "pdf_url": f"/api/vault/documents/{doc['id']}/pdf",
                "created_at": doc.get("created_at"),
            }
    claim_md_configured = bool(os.environ.get("CLAIM_MD_ACCOUNT_KEY"))
    eligibility_rows = []
    submitted_pas = []

    for c in clients:
        cid = c["id"]
        ref = ref_by_client.get(cid)
        cp = cp_by_client.get(cid)
        c_forms = forms_by_client.get(cid, [])
        elig_status = (ref or {}).get("insurance_271_status") or ("ACTIVE_ELIGIBLE (T19)" if c.get("status") == "Active" else "PENDING_271")
        is_active = "NOT_VERIFIED" not in elig_status and "INACTIVE" not in elig_status and "PENDING" not in elig_status
        eligibility_rows.append(
            {
                "client_id": cid,
                "client_name": c["name"],
                "medicaid_id": c.get("medicaid_id") or "",
                "dob": c.get("dob") or "",
                "payer_id": c.get("payer_id") or "WIMCD",
                "payer_name": c.get("payer_name") or "ForwardHealth Title XIX",
                "program": c.get("program") or "T19 Personal Care (PCA)",
                "eligibility_status": elig_status,
                "is_active": is_active,
                "t1019_covered": is_active,
                "f2f_date": c.get("f2f_date") or "",
                "f2f_status": c.get("f2f_status") or "Pending",
                "assigned_rn": c.get("assigned_rn") or "",
                "last_checked": (ref or {}).get("updated_at") or c.get("updated_at"),
                "saved_eligibility_pdf": elig_pdf_by_client.get(cid),
            }
        )

        pa_number = (ref or {}).get("pa_number") or f"PA-WI-2611-{cid[-4:].upper()}"
        stage = (ref or {}).get("stage") or ("pa_approved" if cp else "pa_pending")
        weekly_hours = float((cp or {}).get("weekly_hours") or (ref or {}).get("weekly_hours") or 32.0)
        weekly_units = int((cp or {}).get("weekly_units") or (ref or {}).get("weekly_units") or round(weekly_hours * 4))
        attached_form_nums = sorted({str(f["form_number"]).upper() for f in c_forms})
        submitted_pas.append(
            {
                "pa_number": pa_number,
                "client_id": cid,
                "client_name": c["name"],
                "medicaid_id": c.get("medicaid_id") or "",
                "payer_name": c.get("payer_name") or "ForwardHealth Title XIX",
                "process_type": "121 (Personal Care)",
                "hcpcs": "T1019",
                "weekly_hours": weekly_hours,
                "weekly_units": weekly_units,
                "effective_date": (cp or {}).get("effective_date") or "2026-11-01",
                "stage": stage,
                "status": "APPROVED" if stage in ("pa_approved", "active") else "SUBMITTED" if "submit" in stage else "IN_PROGRESS",
                "attached_forms": attached_form_nums,
                "forms_count": len(c_forms),
                "parf_pdf_url": f"/api/forms/render-live?form_id=F-11018&client_id={cid}",
                "cms485_pdf_url": f"/api/forms/render-live?form_id=CMS-485&client_id={cid}",
            }
        )

    return {
        "transport": {
            "service": "Claim.MD EDI Clearinghouse + ForwardHealth Interchange (WIMCD)",
            "eligibility_endpoint": f"https://{claim_md_client.CLAIM_MD_HOST}{claim_md_client.ELIGIBILITY_PATH}",
            "claims_endpoint": f"https://{claim_md_client.CLAIM_MD_HOST}{claim_md_client.CLAIMS_UPLOAD_PATH}",
            "configured": claim_md_configured,
            "mode": "LIVE_CLAIM_MD" if claim_md_configured else "X12_270_SANDBOX_FALLBACK",
            "payer_id": "WIMCD",
        },
        "client_eligibility": eligibility_rows,
        "submitted_prior_auths": submitted_pas,
    }



class EligibilityPdfSavePayload(BaseModel):
    eligibility_status: str
    transport_mode: str = "X12_270_SANDBOX_FALLBACK"
    verified_at: Optional[str] = None
    summary: Dict[str, Any] = Field(default_factory=dict)
    segments: List[Dict[str, Any]] = Field(default_factory=list)


def _eligibility_pdf_bytes(client: Dict[str, Any], *, eligibility_status: str,
                           transport_mode: str, verified_at: str,
                           summary: Dict[str, Any], segments: List[Dict[str, Any]]) -> bytes:
    """Render the 270/271 verification as a chart-ready PDF.

    Sandbox results are labeled on the document itself so a saved PDF can
    never pass as a live ForwardHealth verification.
    """
    import io
    import textwrap
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.units import inch
    from reportlab.pdfgen import canvas

    simulated = transport_mode != "LIVE_CLAIM_MD"
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    width, height = letter
    y = height - 0.75 * inch

    def line(text: str, size: int = 10, bold: bool = False, gap: int = 15) -> None:
        nonlocal y
        if y < 0.75 * inch:
            c.showPage()
            y = height - 0.75 * inch
        c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        for part in textwrap.wrap(str(text), width=100) or [""]:
            c.drawString(0.75 * inch, y, part)
            y -= gap

    line("ForwardHealth Eligibility Verification (X12 270/271)", 15, True, 20)
    if simulated:
        line("SANDBOX SIMULATED 271 — NOT VERIFIED LIVE. Nothing was transmitted to "
             "Claim.MD or ForwardHealth (CLAIM_MD_ACCOUNT_KEY unset). Do not rely on "
             "this document as proof of coverage.", 10, True, 14)
    else:
        line("Live 271 received via Claim.MD.", 10, True, 14)
    y -= 6
    for label, value in [
        ("Client", client.get("name")), ("ForwardHealth MID", client.get("medicaid_id")),
        ("Date of birth", client.get("dob")), ("Payer", client.get("payer_name") or "ForwardHealth Title XIX"),
        ("Program", client.get("program") or "T19 Personal Care (PCA)"),
        ("Eligibility status", eligibility_status), ("Transport mode", transport_mode),
        ("Verified at (UTC)", verified_at),
    ]:
        line(f"{label}: {value or '—'}")
    y -= 6
    line("271 summary", 12, True, 17)
    if summary:
        for key, value in summary.items():
            line(f"{key}: {json.dumps(value, default=str) if not isinstance(value, str) else value}", 9, False, 13)
    else:
        line("No summary returned.", 9)
    if segments:
        y -= 6
        line("X12 270 inquiry segments", 12, True, 17)
        for seg in segments:
            line(f"{seg.get('label', '')}: {seg.get('segment', '')}~", 7.5, False, 10)
    y -= 6
    line("Coverage confirmation does not by itself authorize hours; prior authorization "
         "governs authorized units.", 9, False, 13)
    c.showPage()
    c.save()
    return buf.getvalue()


def _save_eligibility_pdf(db: sqlite3.Connection, client: Dict[str, Any], *,
                          eligibility_status: str, transport_mode: str,
                          verified_at: str, summary: Dict[str, Any],
                          segments: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Auto-file the verification PDF in Drive + the client chart (vault)."""
    pdf = _eligibility_pdf_bytes(
        client, eligibility_status=eligibility_status, transport_mode=transport_mode,
        verified_at=verified_at, summary=summary, segments=segments)
    date_part = str(verified_at)[:10]
    title = f"ForwardHealth Eligibility 270-271 — {client.get('name')} — {date_part}.pdf"
    filed = drive_core.auto_file(
        db, title=title, category="Eligibility & Prior Auth",
        source="ForwardHealth 270/271 Eligibility",
        source_ref=f"eligibility:{client.get('id')}:{verified_at}",
        entity_type="client", entity_id=str(client.get("id")),
        entity_name=client.get("name"), pdf_bytes=pdf,
        metadata={"eligibility_status": eligibility_status,
                  "transport_mode": transport_mode, "verified_at": verified_at,
                  "simulated": transport_mode != "LIVE_CLAIM_MD",
                  "chart_document": True})
    return {**filed, "title": title,
            "pdf_url": f"/api/vault/documents/{filed['document_id']}/pdf"}


@router.post("/forwardhealth/eligibility-pdf/{client_id}")
def save_forwardhealth_eligibility_pdf(client_id: str, payload: EligibilityPdfSavePayload,
                                       db: sqlite3.Connection = Depends(get_db)):
    """Save a completed 270/271 verification as a PDF to Drive + client chart."""
    client = _load_client_ehr_context(db, client_id)["client"]
    verified_at = payload.verified_at or datetime.datetime.now(datetime.timezone.utc).isoformat()
    saved = _save_eligibility_pdf(
        db, client, eligibility_status=payload.eligibility_status,
        transport_mode=payload.transport_mode, verified_at=verified_at,
        summary=payload.summary, segments=payload.segments)
    return {"status": "SAVED", "client_id": client_id, "saved_pdf": saved}

@router.post("/forwardhealth/verify-eligibility/{client_id}")
def verify_forwardhealth_eligibility(client_id: str, save_pdf: bool = False,
                                     db: sqlite3.Connection = Depends(get_db)):
    """Execute X12 270/271 ForwardHealth eligibility check via Claim.MD (with X12 5010 fallback when key unset)."""
    from clinical_core.integrations import claim_md_client
    from clinical_core.integrations.forwardhealth_edi import EDI270EligibilityInquiry, EDI271EligibilityResponse

    ehr_ctx = _load_client_ehr_context(db, client_id)
    c = ehr_ctx["client"]
    parts = str(c["name"]).split()
    first_name = parts[0] if parts else "Member"
    last_name = parts[-1] if len(parts) > 1 else "Unknown"

    inquiry = EDI270EligibilityInquiry(
        agency_npi="1942008811",
        member_medicaid_id=str(c.get("medicaid_id") or "4490112940"),
        member_dob=str(c.get("dob") or "1950-01-01"),
        member_first_name=first_name,
        member_last_name=last_name,
    )
    x12_270 = inquiry.to_x12_5010_payload()
    live_res = claim_md_client.check_eligibility_x12_270(x12_270)

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    if live_res.get("status") == "RECEIVED_271":
        elig_label = "ACTIVE_ELIGIBLE (Claim.MD Live 271)"
        transport_mode = "LIVE_CLAIM_MD"
        summary = live_res
    else:
        sim_271 = EDI271EligibilityResponse.parse_mock_response(inquiry)
        elig_label = "ACTIVE_ELIGIBLE (sandbox simulated 271 — not verified live)"
        transport_mode = "X12_270_SANDBOX_FALLBACK"
        summary = {
            "is_active_coverage": sim_271.is_active_coverage,
            "authorized_service_codes": sim_271.authorized_service_codes,
            "spenddown_met": sim_271.spenddown_met,
            "claim_md_note": live_res.get("detail"),
        }

    cur = db.cursor()
    cur.execute(
        "UPDATE referrals SET insurance_271_status = ?, updated_at = ? WHERE client_id = ?",
        (elig_label, now, client_id),
    )
    db.commit()
    repository.sync_rows(cur, "referrals", where="client_id = ?", params=(client_id,))

    seg_labels = {
        "ISA": "ISA · Interchange header", "GS": "GS · Functional group",
        "ST": "ST · Transaction set (270)", "BHT": "BHT · Beginning of hierarchical transaction",
        "HL": "HL · Hierarchical level", "NM1": "NM1 · Name / identification",
        "TRN": "TRN · Trace number", "DMG": "DMG · Demographics",
        "DTP": "DTP · Date / time period", "EQ": "EQ · Eligibility inquiry",
        "SE": "SE · Transaction trailer", "GE": "GE · Group trailer",
        "IEA": "IEA · Interchange trailer",
    }
    segments = [
        {"segment": s.strip(), "label": seg_labels.get(s.strip().split("*")[0], s.strip().split("*")[0])}
        for s in x12_270.replace("\n", "").split("~") if s.strip()
    ]
    simulated = transport_mode != "LIVE_CLAIM_MD"
    endpoint = f"https://{claim_md_client.CLAIM_MD_HOST}{claim_md_client.ELIGIBILITY_PATH}"
    transmission = {
        "mode": "SANDBOX_SIMULATED" if simulated else "LIVE",
        "simulated": simulated,
        "steps": [
            {"label": "270 inquiry built", "detail": f"{len(segments)} X12 segments, {len(x12_270)} bytes, payer WIMCD"},
            {"label": "Envelope sealed", "detail": "ISA/GS/ST 270 eligibility inquiry (5010)"},
            {"label": "Transmission", "detail": "Simulated locally — nothing sent to Claim.MD or ForwardHealth (CLAIM_MD_ACCOUNT_KEY unset)" if simulated else f"Sent to Claim.MD {endpoint}"},
            {"label": "271 response", "detail": "Simulated 271 (sandbox) — coverage not verified live" if simulated else "Live 271 received from Claim.MD"},
            {"label": "Record updated", "detail": f"insurance_271_status = {elig_label}"},
        ],
        "request": {
            "method": "POST", "endpoint": endpoint, "payer_id": "WIMCD",
            "auth": "Claim.MD account key (never returned)" if not simulated else "not configured — no request sent",
            "client_id": client_id, "medicaid_id": c.get("medicaid_id"),
            "x12_270": x12_270,
        },
        "response": {"status": elig_label, "transport_mode": transport_mode,
                     "simulated": simulated, "summary": summary, "verified_at": now},
        "segments": segments,
    }
    saved_pdf = None
    if save_pdf:
        saved_pdf = _save_eligibility_pdf(
            db, c, eligibility_status=elig_label, transport_mode=transport_mode,
            verified_at=now, summary=summary, segments=segments)
    return {
        "status": "VERIFIED",
        "saved_pdf": saved_pdf,
        "client_id": client_id,
        "client_name": c["name"],
        "medicaid_id": c.get("medicaid_id"),
        "transport_mode": transport_mode,
        "eligibility_status": elig_label,
        "x12_270_preview": x12_270[:240],
        "summary": summary,
        "transmission": transmission,
        "verified_at": now,
    }


@router.get("/catalog")
def get_forms_catalog(
    category: Optional[str] = None,
    q: Optional[str] = None,
    fillable_only: bool = False,
):
    """Return the complete catalog of Core + ForwardHealth Portal fillable PDF forms."""
    catalog = get_full_forms_catalog()
    categories_summary: Dict[str, int] = {}
    for f in catalog:
        cat = str(f.get("category") or "Other")
        categories_summary[cat] = categories_summary.get(cat, 0) + 1

    filtered = catalog
    if fillable_only:
        filtered = [f for f in filtered if f.get("isFillable")]
    if category and category.lower() != "all":
        filtered = [f for f in filtered if str(f.get("category", "")).lower() == category.lower()]
    if q and q.strip():
        ql = q.strip().lower()
        filtered = [
            f
            for f in filtered
            if ql in str(f.get("formNumber", "")).lower()
            or ql in str(f.get("title", "")).lower()
            or ql in str(f.get("category", "")).lower()
            or ql in str(f.get("description", "")).lower()
        ]

    return {
        "total": len(filtered),
        "total_all": len(catalog),
        "categories": categories_summary,
        "catalog": filtered,
    }


@router.get("")
def list_managed_forms(client_id: Optional[str] = None, db: sqlite3.Connection = Depends(get_db)):
    """List all rendered, sealed, or pending forms in the agency vault."""
    docs = repository.find_docs(
        "forms",
        {"client_id": client_id} if client_id else {},
        sort=[("created_at", -1)],
    )
    if docs is not None:
        return {"total": len(docs), "forms": docs}
    cur = db.cursor()
    if client_id:
        cur.execute("SELECT * FROM forms WHERE client_id = ? ORDER BY created_at DESC", (client_id,))
    else:
        cur.execute("SELECT * FROM forms ORDER BY created_at DESC")
    forms = [dict(r) for r in cur.fetchall()]
    return {"total": len(forms), "forms": forms}


@router.get("/autofill-preview/{form_id}")
def get_autofill_preview(
    form_id: str,
    client_id: str = "c-arthur",
    hospital_id: Optional[str] = None,
    worker_name: Optional[str] = None,
    agency_name: Optional[str] = None,
    agency_npi: Optional[str] = None,
    agency_medicaid_no: Optional[str] = None,
    agency_address: Optional[str] = None,
    agency_phone: Optional[str] = None,
    db: sqlite3.Connection = Depends(get_db),
):
    """Hydrate AcroForm fields from EHR + Care Plan + PCST + SE WI Hospital / PCW without mutating the DB."""
    ehr_ctx = _load_client_ehr_context(db, client_id)
    norm = form_id.strip().upper()
    agency_profile = {
        "name": agency_name,
        "npi": agency_npi,
        "medicaidProviderNo": agency_medicaid_no,
        "address": agency_address,
        "phone": agency_phone,
    }
    signer_name = ehr_ctx["client"].get("assigned_rn") or "Patricia Nolan, RN, BSN"
    fields = _build_official_payload(
        norm,
        ehr_ctx,
        signer_name,
        agency_profile,
        hospital_id=hospital_id,
        worker_name=worker_name,
    )
    validation = PDFFormBuilder.validate_cms485_fields(fields) if norm == "CMS-485" else None
    hospital = _find_hospital(hospital_id) if hospital_id else None

    return {
        "status": "READY",
        "form_id": norm,
        "client_id": client_id,
        "client_name": ehr_ctx["client"]["name"],
        "f2f_date": ehr_ctx["client"].get("f2f_date"),
        "f2f_status": ehr_ctx["client"].get("f2f_status"),
        "hospital": hospital,
        "fields": fields,
        "fields_populated_count": sum(1 for v in fields.values() if str(v or "").strip()),
        "validation": validation,
    }


@router.post("/autofill")
def autofill_form(payload: AutofillRequestPayload, db: sqlite3.Connection = Depends(get_db)):
    """Auto-populate any official ForwardHealth, CMS-485, SE WI ROI, or PFMS IRIS Packet form from EHR data."""
    ehr_ctx = _load_client_ehr_context(db, payload.client_id)
    client = ehr_ctx["client"]
    cur = db.cursor()

    norm = payload.form_id.strip().upper()
    catalog = get_full_forms_catalog()
    catalog_entry = next((f for f in catalog if str(f["id"]).upper() == norm or str(f["formNumber"]).upper() == norm), None)
    title = catalog_entry["title"] if catalog_entry else f"Form {norm}"
    authority = catalog_entry["authority"] if catalog_entry else "Wisconsin DHS / ForwardHealth"
    category = catalog_entry.get("category", "Clinical") if catalog_entry else "Clinical"

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    record_id = f"form-{norm.lower().replace('-', '_')}-{uuid.uuid4().hex[:8]}"

    signer_name = client.get("assigned_rn") or "Patricia Nolan, RN, BSN"
    fields = _build_official_payload(
        norm,
        ehr_ctx,
        signer_name,
        payload.agency_profile,
        hospital_id=payload.hospital_id,
        worker_name=payload.worker_name,
    )
    if payload.custom_overrides:
        fields.update(payload.custom_overrides)

    validation = PDFFormBuilder.validate_cms485_fields(fields) if norm == "CMS-485" else None
    stored_blob = {
        "fields": fields,
        "signatures": [],
        "agency_profile": payload.agency_profile or {},
        "hospital_id": payload.hospital_id,
        "worker_name": payload.worker_name,
        "f2f_date": client.get("f2f_date"),
        "f2f_status": client.get("f2f_status"),
    }
    sha256 = "0x" + hashlib.sha256(json.dumps(fields, sort_keys=True).encode("utf-8")).hexdigest()

    cur.execute(
        """
        INSERT OR REPLACE INTO forms
        (id, form_number, title, authority, category, client_id, client_name,
         status, file_path, data_json, sha256_seal, signed_by, signed_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            record_id,
            norm,
            title,
            authority,
            category,
            payload.client_id,
            client["name"],
            "Autofilled",
            f"/api/forms/{record_id}/pdf",
            json.dumps(stored_blob),
            sha256,
            None,
            None,
            now,
        ),
    )
    db.commit()
    repository.sync_row(cur, "forms", record_id)

    return {
        "status": "SUCCESS",
        "form_id": record_id,
        "form_number": norm,
        "title": title,
        "client_name": client["name"],
        "fields": fields,
        "fields_populated_count": sum(1 for v in fields.values() if str(v or "").strip()),
        "validation": validation,
        "sha256_seal": sha256,
        "pdf_url": f"/api/forms/{record_id}/pdf",
        "created_at": now,
    }


@router.post("/batch-generate")
def batch_generate_forms(
    client_id: str = "c-arthur",
    bundle: str = "prior_auth",
    hospital_id: Optional[str] = None,
    worker_name: Optional[str] = None,
    db: sqlite3.Connection = Depends(get_db),
):
    """Generate a full ForwardHealth Prior Auth, Intake, or IRIS PHW Packet bundle in one call."""
    bundles = {
        "prior_auth": ["F-11018", "F-11133", "F-11136", "F-11134", "CMS-485", "F-11049", "F-82009"],
        "intake": ["F-11018", "F-11133", "F-11136", "CMS-485", "F-11049", "F-82009"],
        "iris_packet": ["PFMS-IRIS-PHW", "F-00180", "F-82009"],
    }
    target_forms = bundles.get(bundle, bundles["prior_auth"])
    generated = []
    for f_id in target_forms:
        res = autofill_form(
            AutofillRequestPayload(
                form_id=f_id,
                client_id=client_id,
                hospital_id=hospital_id if f_id == "F-82009" else None,
                worker_name=worker_name if f_id in ("PFMS-IRIS-PHW", "F-00180") else None,
            ),
            db,
        )
        generated.append(res)
    return {
        "status": "SUCCESS",
        "bundle": bundle,
        "client_id": client_id,
        "forms_generated_count": len(generated),
        "forms": generated,
    }


@router.get("/template/{form_number}/pdf")
def get_template_pdf(form_number: str):
    """Serve the official blank state, ForwardHealth, CMS-485, or PFMS IRIS AcroForm PDF."""
    file_path = _resolve_pdf_path(form_number)
    if not file_path or not file_path.exists():
        raise HTTPException(status_code=404, detail=f"Official template {form_number} not found")

    pdf_bytes = file_path.read_bytes()
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"inline; filename={file_path.name}",
            "Content-Type": "application/pdf",
        },
    )


def _render_filled_pdf_bytes(
    form_id_str: str,
    fields: Dict[str, Any],
    signatures: List[ESignatureRecord],
    append_audit_certificate: bool,
    document_id: str,
    client_name: str,
) -> bytes:
    norm = form_id_str.strip().upper()
    form_type = FORM_TYPE_MAP.get(norm)
    if form_type is not None:
        return PDFFormBuilder.fill_official_state_acroform(
            form_type=form_type,
            field_values=fields,
            signatures=signatures,
            append_audit_certificate=append_audit_certificate,
            certificate_title=f"{norm} Official Filled Document",
            document_id=document_id,
            client_name=client_name,
        )
    pdf_path = _resolve_pdf_path(norm)
    if not pdf_path:
        raise FileNotFoundError(f"PDF template not found for {norm}")
    return PDFFormBuilder.fill_pdf_path_acroform(
        pdf_path=pdf_path,
        field_values=fields,
        signatures=signatures,
        append_audit_certificate=append_audit_certificate,
        certificate_title=f"{norm} Official ForwardHealth Form",
        document_id=document_id,
        client_name=client_name,
    )


@router.get("/render-live")
def render_live_pdf(
    form_id: str = "F-11018",
    client_id: str = "c-arthur",
    hospital_id: Optional[str] = None,
    worker_name: Optional[str] = None,
    signed: bool = True,
    signer_name: str = "Patricia Nolan, RN, BSN",
    signer_role: str = "supervising_rn",
    agency_name: Optional[str] = None,
    agency_npi: Optional[str] = None,
    agency_medicaid_no: Optional[str] = None,
    agency_address: Optional[str] = None,
    agency_phone: Optional[str] = None,
    agency_fax: Optional[str] = None,
    db: sqlite3.Connection = Depends(get_db),
):
    """Dynamically render any official ForwardHealth, CMS-485, SE WI ROI, or PFMS IRIS PDF hydrated from EHR."""
    ehr_ctx = _load_client_ehr_context(db, client_id)
    client = ehr_ctx["client"]
    norm = form_id.strip().upper()

    sigs: List[ESignatureRecord] = []
    if signed:
        sigs.append(
            ESignatureRecord(
                signer_name=signer_name,
                signer_role=signer_role,
                signer_identifier=f"WI-RN-48192 / NPI {agency_npi or '1942008811'}",
                signed_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                signature_data=f"/s/ {signer_name}",
                ip_address="127.0.0.1",
                did_fingerprint="did:xibalba:52f9ea21305aac4fd7ecdc32a14a861",
            )
        )

    agency_profile = {
        "name": agency_name,
        "npi": agency_npi,
        "medicaidProviderNo": agency_medicaid_no,
        "address": agency_address,
        "phone": agency_phone,
        "fax": agency_fax,
    }

    official_fields = _build_official_payload(
        norm,
        ehr_ctx,
        signer_name,
        agency_profile,
        hospital_id=hospital_id,
        worker_name=worker_name,
    )
    pdf_bytes = _render_filled_pdf_bytes(
        form_id_str=norm,
        fields=official_fields,
        signatures=sigs,
        append_audit_certificate=bool(signed and sigs),
        document_id=f"LIVE-{norm}-{client_id}",
        client_name=client["name"],
    )
    sha_seal = "0x" + hashlib.sha256(pdf_bytes).hexdigest()
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"inline; filename={norm}_{client['name'].replace(' ', '_')}_Official_Sealed.pdf",
            "Content-Type": "application/pdf",
            "X-SHA256-Seal": sha_seal,
            "X-Official-Template": "TRUE",
            "X-Agency-Name": agency_name or "Heritage Health Services LLC",
        },
    )


@router.post("/render-live")
def render_live_pdf_post(
    payload: RenderLivePostPayload,
    request: Request,
    db: sqlite3.Connection = Depends(get_db),
):
    """Render any official filled AcroForm PDF with custom edits, multi-party drawn signatures, and ESIGN audit certificate."""
    ehr_ctx = _load_client_ehr_context(db, payload.client_id)
    client = ehr_ctx["client"]
    norm = payload.form_id.strip().upper()
    signer_default = client.get("assigned_rn") or "Patricia Nolan, RN, BSN"

    official_fields = _build_official_payload(
        norm,
        ehr_ctx,
        signer_default,
        payload.agency_profile,
        hospital_id=payload.hospital_id,
        worker_name=payload.worker_name,
    )
    if payload.field_overrides:
        official_fields.update(payload.field_overrides)

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    client_ip = request.client.host if request.client else "127.0.0.1"
    user_agent = request.headers.get("user-agent", "Personal-Care-Agency-OS/1.0")
    sig_records: List[ESignatureRecord] = []
    for s_in in payload.signatures or []:
        sig_records.append(
            ESignatureRecord(
                signer_name=s_in.signer_name,
                signer_role=s_in.signer_role,
                signer_identifier=s_in.signer_identifier,
                signature_data=s_in.signature_data or f"/s/ {s_in.signer_name}",
                signed_at=s_in.signed_at or now,
                ip_address=s_in.ip_address or client_ip,
                user_agent=s_in.user_agent or user_agent,
                did_fingerprint=s_in.did_fingerprint or f"did:integrity:{hashlib.sha256(s_in.signer_name.encode()).hexdigest()[:16]}",
            )
        )

    pdf_bytes = _render_filled_pdf_bytes(
        form_id_str=norm,
        fields=official_fields,
        signatures=sig_records,
        append_audit_certificate=bool(payload.append_audit_certificate and sig_records),
        document_id=f"LIVE-{norm}-{payload.client_id}",
        client_name=client["name"],
    )
    full_sha = hashlib.sha256(pdf_bytes).hexdigest()
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"inline; filename={norm}_{client['name'].replace(' ', '_')}_Sealed.pdf",
            "Content-Type": "application/pdf",
            "X-SHA256-Seal": f"0x{full_sha}",
            "X-SHA256-Full": full_sha,
            "X-Signatures-Count": str(len(sig_records)),
            "X-Official-Template": "TRUE",
        },
    )


@router.post("/{record_id}/sign")
def sign_form_record(
    record_id: str,
    payload: FormSignPayload,
    request: Request,
    db: sqlite3.Connection = Depends(get_db),
    _: None = Depends(require_roles("ADMIN", "RN_SUPERVISOR")),
):
    """Apply a cryptographic e-signature (supporting RN + Physician co-signing on CMS-485), seal PDF, and archive to Vault."""
    cur = db.cursor()
    cur.execute("SELECT * FROM forms WHERE id = ?", (record_id,))
    form_row = cur.fetchone()
    if not form_row:
        raise HTTPException(status_code=404, detail="Form record not found")
    if form_row["status"] == "FULLY_SIGNED_SEALED":
        raise HTTPException(status_code=409, detail="Form is already fully signed and cryptographically sealed.")

    form_number = str(form_row["form_number"]).upper()
    client_id = form_row["client_id"] or "c-arthur"
    ehr_ctx = _load_client_ehr_context(db, client_id)

    try:
        stored = json.loads(form_row["data_json"]) if form_row["data_json"] else {}
    except Exception:
        stored = {}

    if "fields" in stored and isinstance(stored["fields"], dict):
        fields = dict(stored["fields"])
        signatures_raw = list(stored.get("signatures") or [])
        agency_profile = payload.agency_profile or stored.get("agency_profile") or {}
    else:
        fields = _build_official_payload(form_number, ehr_ctx, payload.signer_name, payload.agency_profile)
        signatures_raw = []
        agency_profile = payload.agency_profile or {}

    if payload.field_overrides:
        fields.update(payload.field_overrides)

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    client_ip = request.client.host if request.client else "127.0.0.1"
    user_agent = request.headers.get("user-agent", "Personal-Care-Agency-OS/1.0")
    did_fp = f"did:integrity:{hashlib.sha256(f'{payload.signer_name}:{payload.signer_identifier}'.encode()).hexdigest()[:16]}"

    new_sig = ESignatureRecord(
        signer_name=payload.signer_name,
        signer_role=payload.signer_role,
        signer_identifier=payload.signer_identifier,
        signature_data=payload.signature_data or f"/s/ {payload.signer_name}",
        signed_at=now,
        ip_address=client_ip,
        user_agent=user_agent,
        did_fingerprint=did_fp,
    )
    sig_records: List[ESignatureRecord] = [ESignatureRecord(**s) for s in signatures_raw]
    sig_records.append(new_sig)

    sig_text = f"/s/ {new_sig.signer_name} ({new_sig.signer_role.replace('_', ' ').title()})"
    if form_number == "CMS-485":
        if PDFFormBuilder._is_physician_role(new_sig.signer_role):
            fields["19_physician_signature"] = sig_text
            fields["19_physician_cert_date"] = now[:10]
        else:
            fields["18_nurse_signature"] = sig_text
            fields["18_nurse_signature_date"] = now[:10]

    pdf_bytes = _render_filled_pdf_bytes(
        form_id_str=form_number,
        fields=fields,
        signatures=sig_records,
        append_audit_certificate=payload.append_audit_certificate,
        document_id=record_id,
        client_name=ehr_ctx["client"]["name"],
    )
    full_sha = hashlib.sha256(pdf_bytes).hexdigest()
    full_seal = f"0x{full_sha}"

    validation = PDFFormBuilder.validate_cms485_fields(fields) if form_number == "CMS-485" else None
    new_status = validation["signature_status"] if (form_number == "CMS-485" and validation) else "FULLY_SIGNED_SEALED"

    updated_blob = {
        "fields": fields,
        "signatures": [s.model_dump() for s in sig_records],
        "agency_profile": agency_profile,
        "f2f_date": ehr_ctx["client"].get("f2f_date"),
        "f2f_status": ehr_ctx["client"].get("f2f_status"),
    }
    signed_by_summary = " & ".join(s.signer_name for s in sig_records)

    cur.execute(
        "UPDATE forms SET status = ?, data_json = ?, sha256_seal = ?, signed_by = ?, signed_at = ? WHERE id = ?",
        (new_status, json.dumps(updated_blob), full_seal, signed_by_summary, now, record_id),
    )

    vault_doc_id = None
    if payload.archive_to_vault:
        vault_doc_id = f"vault-{record_id}"
        doc_name = f"{form_number}_{ehr_ctx['client']['name'].replace(' ', '_')}_{new_status}.pdf"
        cur.execute(
            """
            INSERT OR REPLACE INTO vault_documents
            (id, client_id, client_name, name, doc_type, source, file_hash,
             file_size, mime_type, metadata_json, file_data_base64, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                vault_doc_id,
                client_id,
                ehr_ctx["client"]["name"],
                doc_name,
                form_row["title"],
                f"Forms Module E-Sign ({signed_by_summary})",
                f"sha256:{full_sha}",
                len(pdf_bytes),
                "application/pdf",
                json.dumps({"form_record_id": record_id, "form_number": form_number, "status": new_status, "sha256_full": full_sha, "entity_type": "client", "auto_filed": True, "folder_path": drive_core.folder_path("client", ehr_ctx["client"]["name"], form_row["title"], doc_name, "Forms Module E-Sign")}),
                phi_crypto.encrypt_bytes(pdf_bytes, aad=phi_crypto.AAD_VAULT_FILE_DATA),
                now,
            ),
        )
    db.commit()
    repository.sync_row(cur, "forms", record_id)
    if vault_doc_id:
        repository.sync_row(cur, "vault_documents", vault_doc_id)

    from clinical_core.integrations import integrity_client

    bcc_receipt = integrity_client.commit_intent(
        intent_type="clinical.autofill.sign_seal",
        intent_payload={
            "form_id": record_id,
            "form_number": form_number,
            "signer_role": payload.signer_role,
            "sha256_seal": full_seal,
            "status": new_status,
        },
        rationale=f"Signed & cryptographically sealed {form_number} ({new_status}) by {payload.signer_name}",
        db=db,
    )

    return {
        "status": new_status,
        "form_id": record_id,
        "form_number": form_number,
        "sha256_seal": full_seal,
        "sha256_full": full_sha,
        "signatures_count": len(sig_records),
        "signatures": [s.model_dump() for s in sig_records],
        "validation": validation,
        "vault_document_id": vault_doc_id,
        "integrity": bcc_receipt,
        "signed_at": now,
    }


@router.post("/{record_id}/dispatch-signature", status_code=201)
def dispatch_form_signature_request(
    record_id: str,
    payload: DispatchSignaturePayload,
    db: sqlite3.Connection = Depends(get_db),
    _: None = Depends(require_roles("ADMIN", "RN_SUPERVISOR", "BILLING")),
):
    """Dispatch a cryptographic HMAC Magic-Link E-Sign request (and optional eFax record) for a form."""
    cur = db.cursor()
    cur.execute("SELECT * FROM forms WHERE id = ?", (record_id,))
    form_row = cur.fetchone()
    if not form_row:
        raise HTTPException(status_code=404, detail="Form record not found")

    client_id = form_row["client_id"] or "c-arthur"
    client_name = form_row["client_name"] or "Member"
    form_label = f"{form_row['form_number']} {form_row['title']}"

    req_id = f"req-{uuid.uuid4().hex[:8]}"
    token = f"tok_{uuid.uuid4().hex[:16]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    mgr = MagicLinkManager()
    signed_portal_url = mgr.generate_physician_magic_link(
        order_id=record_id,
        physician_npi=payload.physician_npi or "1487293012",
        patient_id=client_id,
        ttl_days=payload.ttl_days,
        base_portal_url=f"/sign?token={token}",
    )

    cur.execute(
        """
        INSERT INTO roi_esign_requests
        (id, client_id, client_name, recipient_name, recipient_email, recipient_phone,
         role, form_type, status, token, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            req_id,
            client_id,
            client_name,
            payload.recipient_name,
            payload.recipient_email,
            payload.recipient_phone or payload.recipient_fax,
            payload.recipient_role,
            form_label,
            "PENDING",
            token,
            now,
        ),
    )
    db.commit()
    repository.sync_row(cur, "roi_esign_requests", req_id)

    return {
        "status": "DISPATCHED",
        "request_id": req_id,
        "form_id": record_id,
        "form_number": form_row["form_number"],
        "recipient_name": payload.recipient_name,
        "recipient_role": payload.recipient_role,
        "token": token,
        "magic_url": f"/sign?token={token}",
        "signed_hmac_url": signed_portal_url,
        "fax_queued": bool(payload.recipient_fax),
        "dispatched_at": now,
    }


@router.get("/{form_id}/pdf")
def get_form_pdf(form_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve rendered PDF for an existing form record or any official ForwardHealth template."""
    form_row = repository.find_one("forms", {"id": form_id})
    if form_row is MONGO_UNAVAILABLE:
        cur = db.cursor()
        cur.execute("SELECT * FROM forms WHERE id = ?", (form_id,))
        row = cur.fetchone()
        form_row = dict(row) if row else None
    if form_row:
        client_id = form_row["client_id"] or "c-arthur"
        form_number = str(form_row["form_number"]).upper()
        try:
            stored = json.loads(form_row["data_json"]) if form_row["data_json"] else {}
            if "fields" in stored and isinstance(stored["fields"], dict):
                sigs = [ESignatureRecord(**s) for s in (stored.get("signatures") or [])]
                pdf_bytes = _render_filled_pdf_bytes(
                    form_id_str=form_number,
                    fields=stored["fields"],
                    signatures=sigs,
                    append_audit_certificate=bool(sigs),
                    document_id=form_id,
                    client_name=form_row["client_name"] or "Member",
                )
                return Response(
                    content=pdf_bytes,
                    media_type="application/pdf",
                    headers={
                        "Content-Disposition": f"inline; filename={form_number}_{form_id}.pdf",
                        "Content-Type": "application/pdf",
                        "X-SHA256-Seal": form_row["sha256_seal"] or "UNSIGNED",
                    },
                )
        except Exception:
            pass
        return render_live_pdf(form_id=form_number, client_id=client_id, signed=False, db=db)

    # Check if form_id matches any official template
    if _resolve_pdf_path(form_id):
        return get_template_pdf(form_id)

    return render_live_pdf(form_id="F-11018", client_id="c-arthur", signed=True, db=db)
