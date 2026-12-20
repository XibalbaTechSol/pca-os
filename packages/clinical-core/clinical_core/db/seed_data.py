"""Idempotent MongoDB seed data for Personal Care Agency OS.

Pre-populates Wisconsin Medicaid LTC census members, payer contracts,
EVV shifts, claims, vault documents, staff clearances, contacts,
default agency settings, and all 35 Stitch Clinical Dark UI screen entries.
"""

from __future__ import annotations

import datetime
import json
from pathlib import Path
from typing import Any, Dict, List

from pymongo.database import Database


def _now() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def _upsert_many(db: Database, collection: str, docs: List[Dict[str, Any]], key: str = "id") -> None:
    col = db[collection]
    for doc in docs:
        col.replace_one({key: doc[key]}, doc, upsert=True)


SCREEN_BINDINGS: Dict[str, Dict[str, Any]] = {
    "01-referrals": {"primaryCollection": "referrals", "apiEndpoints": ["/api/referrals", "/api/referrals/{id}/stage", "/api/referrals/{id}/verify-271"]},
    "02-care-maximizer": {"primaryCollection": "care_plans", "apiEndpoints": ["/api/care-maximizer/questions", "/api/care-maximizer/calculate"]},
    "03-pcst-gateway": {"primaryCollection": "pcst_screens", "apiEndpoints": ["/api/pcst", "/api/pcst/{id}/transfer"]},
    "04-forms-manager": {"primaryCollection": "forms", "apiEndpoints": ["/api/forms/catalog", "/api/forms/autofill", "/api/forms/batch-generate"]},
    "05-nurse-rachel-ai": {"primaryCollection": "nurse_rachel_chat_log", "apiEndpoints": ["/api/nurse-rachel/chat", "/api/nurse-rachel/history"]},
    "06-ehr": {"primaryCollection": "clients", "apiEndpoints": ["/api/ehr/c-arthur", "/api/crm/clients"]},
    "07-crm": {"primaryCollection": "payer_contracts", "apiEndpoints": ["/api/crm/payer-contracts", "/api/crm/clients", "/api/crm/caregiver-match"]},
    "08-vault": {"primaryCollection": "vault_documents", "apiEndpoints": ["/api/vault/documents", "/api/vault/verify-integrity"]},
    "09-roi-esign": {"primaryCollection": "roi_esign_requests", "apiEndpoints": ["/api/roi-esign", "/api/roi-esign/create"]},
    "10-contacts": {"primaryCollection": "contacts", "apiEndpoints": ["/api/contacts"]},
    "11-fax": {"primaryCollection": "communications", "apiEndpoints": ["/api/comms/logs?channel=fax", "/api/comms/fax/send"]},
    "12-email": {"primaryCollection": "communications", "apiEndpoints": ["/api/comms/logs?channel=email", "/api/comms/email/send"]},
    "13-voice": {"primaryCollection": "communications", "apiEndpoints": ["/api/comms/logs?channel=voice", "/api/comms/voice/call"]},
    "14-video": {"primaryCollection": "communications", "apiEndpoints": ["/api/comms/logs?channel=video", "/api/comms/video/room"]},
    "15-messaging": {"primaryCollection": "communications", "apiEndpoints": ["/api/comms/logs?channel=messaging", "/api/comms/messages/send"]},
    "16-billing": {"primaryCollection": "claims", "apiEndpoints": ["/api/billing/claims", "/api/billing/kpis", "/api/billing/billable-shifts"]},
    "17-eligibility": {"primaryCollection": "referrals", "apiEndpoints": ["/api/referrals", "/api/referrals/{id}/verify-271"]},
    "18-evv": {"primaryCollection": "evv_shifts", "apiEndpoints": ["/api/evv/shifts", "/api/evv/clock-in", "/api/evv/sandata-sync"]},
    "19-background": {"primaryCollection": "background_clearances", "apiEndpoints": ["/api/background/clearances", "/api/background/order-bid", "/api/background/sweep-oig-sam"]},
    "20-hr-security": {"primaryCollection": "staff_roster", "apiEndpoints": ["/api/hr/staff", "/api/hr/compliance-summary"]},
    "21-governance": {"primaryCollection": "governance_audits", "apiEndpoints": ["/api/governance/status", "/api/governance/deficiency-sweep", "/api/system/audit-logs"]},
    "22-npi-registry": {"primaryCollection": "contacts", "apiEndpoints": ["/api/npi/lookup", "/api/npi/search", "/api/contacts"]},
    "23-licensure": {"primaryCollection": "license_verifications", "apiEndpoints": ["/api/licensure", "/api/licensure/verify"]},
    "24-claims-documents": {"primaryCollection": "claims", "apiEndpoints": ["/api/billing/claims", "/api/referrals"]},
    "25-settings": {"primaryCollection": "agency_settings", "apiEndpoints": ["/api/system/settings", "/api/system/mongo-status"]},
    "wf-01-referral-intake-wizard": {"primaryCollection": "referrals", "apiEndpoints": ["/api/referrals", "/api/referrals/{id}/verify-271"]},
    "wf-02-acroform-pdf-studio": {"primaryCollection": "forms", "apiEndpoints": ["/api/forms/catalog", "/api/forms/autofill"]},
    "wf-03-ehr-patient-chart": {"primaryCollection": "clients", "apiEndpoints": ["/api/ehr/c-arthur", "/api/ehr/c-arthur/vitals", "/api/ehr/c-arthur/med-pass"]},
    "wf-04-day61-recoupment-rescue": {"primaryCollection": "claims", "apiEndpoints": ["/api/billing/claims", "/api/billing/kpis"]},
    "wf-05-evv-geofence-resolver": {"primaryCollection": "evv_shifts", "apiEndpoints": ["/api/evv/shifts", "/api/evv/reconcile", "/api/evv/sandata-sync"]},
    "wf-06-roi-cms485-packet-dispatch": {"primaryCollection": "roi_esign_requests", "apiEndpoints": ["/api/roi-esign", "/api/roi-esign/create", "/api/comms/fax/send"]},
    "wf-07-telehealth-ambient-scribe": {"primaryCollection": "communications", "apiEndpoints": ["/api/comms/video/room", "/api/field/rn/supervisory-visit"]},
    "wf-08-caregiver-id-ocr-doj": {"primaryCollection": "background_clearances", "apiEndpoints": ["/api/background/clearances", "/api/background/order-bid"]},
    "wf-09-dqa-surveyor-audit-binder": {"primaryCollection": "governance_audits", "apiEndpoints": ["/api/governance/status", "/api/governance/generate-dqa-binder"]},
    "wf-10-enterprise-sso-persona-gateway": {"primaryCollection": "agency_settings", "apiEndpoints": ["/api/system/settings"]},
}


def seed_default_data(db: Database) -> None:
    """Populate baseline clinical, operational, and compliance data into MongoDB."""
    now = _now()

    _upsert_many(db, "payer_contracts", [
        {
            "id": "payer-fwd-t19", "code": "FWD-T19",
            "name": "ForwardHealth Title XIX (Wisconsin Medicaid FFS)",
            "type": "Fee-For-Service (FFS)", "contract_number": "WI-DHS-T19-2026",
            "effective_dates": "2026-01-01 to 2027-12-31", "t1019_rate": "$5.84/unit ($23.36/hr)",
            "hourly_rate": 23.36, "unit_rate": 5.84,
            "clearinghouse": "ForwardHealth Interchange Portal (WICARE)",
            "payer_id": "WIMCD", "pa_form_required": "PA/RF (F-11018) + PCST (F-11133)",
            "status": "Active In-Network", "managed_care": 0,
            "contacts": {"providerServices": "1-800-947-9627", "ediHelpdesk": "1-866-908-1363", "paDept": "1-608-221-4746"},
        },
        {
            "id": "payer-mychoice", "code": "MYCHOICE",
            "name": "My Choice Wisconsin (Family Care / Partnership MCO)",
            "type": "Managed Care Organization (MCO)", "contract_number": "MCW-2026-PC88",
            "effective_dates": "2026-01-01 to 2027-12-31", "t1019_rate": "$6.15/unit ($24.60/hr)",
            "hourly_rate": 24.60, "unit_rate": 6.15,
            "clearinghouse": "Change Healthcare / Optum",
            "payer_id": "MCWI01", "pa_form_required": "MCW Integrated Care Plan + Provider Service Auth",
            "status": "Active Preferred Network", "managed_care": 1,
            "contacts": {"careManager": "Sarah Lindemann, BSW (414-287-7600)", "claimsInquiry": "claims@mychoicewi.org"},
        },
        {
            "id": "payer-inclusa", "code": "INCLUSA",
            "name": "Inclusa (Humana Long-Term Care Managed Care)",
            "type": "Managed Care Organization (MCO)", "contract_number": "INC-WI-502",
            "effective_dates": "2026-03-01 to 2028-02-28", "t1019_rate": "$6.08/unit ($24.32/hr)",
            "hourly_rate": 24.32, "unit_rate": 6.08,
            "clearinghouse": "Availity Clearinghouse",
            "payer_id": "INCLU", "pa_form_required": "Inclusa Member-Centered Plan + Addendum",
            "status": "Active In-Network", "managed_care": 1,
            "contacts": {"careManager": "David Vance, RN (715-422-9010)", "claimsInquiry": "ltcclaims@inclusa.org"},
        },
        {
            "id": "payer-lakeland", "code": "LAKELAND",
            "name": "Lakeland Care Inc. (Family Care MCO)",
            "type": "Managed Care Organization (MCO)", "contract_number": "LCI-LTC-410",
            "effective_dates": "2026-01-01 to 2026-12-31", "t1019_rate": "$5.95/unit ($23.80/hr)",
            "hourly_rate": 23.80, "unit_rate": 5.95,
            "clearinghouse": "Optum ClaimShuttle",
            "payer_id": "LAKEL", "pa_form_required": "LCI Member Care Plan + PCA Service Agreement",
            "status": "Active In-Network", "managed_care": 1,
            "contacts": {"careManager": "Jessica Miller, MSW (920-906-5100)", "claimsInquiry": "providerrelations@lakelandcareinc.com"},
        },
        {
            "id": "payer-icare", "code": "ICARE",
            "name": "iCare (Independent Care Health Plan / Humana SNP)",
            "type": "Special Needs Plan / Medicaid SSI", "contract_number": "IC-SNP-912",
            "effective_dates": "2026-01-01 to 2027-12-31", "t1019_rate": "$6.25/unit ($25.00/hr)",
            "hourly_rate": 25.00, "unit_rate": 6.25,
            "clearinghouse": "RelayHealth / Change Healthcare",
            "payer_id": "ICARE01", "pa_form_required": "iCare Special Needs Service Authorization",
            "status": "Active Preferred In-Network", "managed_care": 1,
            "contacts": {"careManager": "Robert Hayes, RN (414-223-4847)", "claimsInquiry": "claims@icarehealthplan.org"},
        },
    ])

    _upsert_many(db, "clients", [
        {
            "id": "c-arthur", "name": "Arthur Kowalski", "dob": "1938-07-29", "medicaid_id": "4490112940",
            "phone": "(414) 555-0184", "address": "1842 N Prospect Ave, Apt 8B, Milwaukee, WI 53202",
            "emergency_contact": "Walter Kowalski (Son / DPOA-HC) · (414) 555-0199",
            "physician": "Dr. Robert Chen, MD (NPI 1093847211 · Aurora Internal Med)",
            "payer_id": "FWD-T19", "payer_name": "ForwardHealth Title XIX Personal Care",
            "assigned_pcw": "Dana Whitfield, PCW", "assigned_rn": "Patricia Nolan, RN, BSN", "status": "Active",
            "program": "T19 Personal Care (PCA) · $0 Copay", "referral_source": "Aurora St. Luke's — Discharge Planning",
            "f2f_date": "2026-10-22", "f2f_status": "Verified (Dr. Chen · ACA §6407)",
            "diagnoses": [
                {"code": "M19.90", "desc": "Primary generalized osteoarthritis, bilateral knees & hips"},
                {"code": "I48.91", "desc": "Unspecified atrial fibrillation (on high-risk Eliquis anticoagulant)"},
                {"code": "E11.9", "desc": "Type 2 diabetes mellitus without complications"},
                {"code": "L89.152", "desc": "Pressure ulcer of sacral region, Stage 2"},
            ],
            "medications": [
                {"name": "Eliquis (apixaban) 5mg", "schedule": "BID (8 AM / 8 PM)", "alert": "HIGH-RISK ANTICOAGULANT: Electric razor only, gait belt mandatory, report any fall immediately."},
                {"name": "Metformin HCl 500mg", "schedule": "BID with meals", "alert": "Monitor diabetic meal intake & hydration."},
                {"name": "Lisinopril 20mg", "schedule": "Daily 8 AM", "alert": "Check orthostatic BP before standing transfers."},
            ],
            "vitals": {"bp": "132/78 mmHg", "hr": "74 bpm", "spo2": "97%", "weight": "178 lbs", "temp": "98.4 °F", "pain": "2/10 (Knees)"},
            "notes": "Member is an 88-year-old male with severe osteoarthritis, atrial fibrillation on Eliquis, and Stage 2 sacral pressure injury. Requires 40h/week (160 units/week) T1019 personal care.",
            "created_at": now, "updated_at": now,
        },
        {
            "id": "c-ellie", "name": "Eleanor Jenkins", "dob": "1943-02-11", "medicaid_id": "4490182731",
            "phone": "(414) 555-0115", "address": "2910 E Kenwood Blvd, Milwaukee, WI 53211",
            "emergency_contact": "Sarah Jenkins (Daughter / DPOA-HC) · (414) 555-0119",
            "physician": "Dr. Robert Chen, MD (NPI 1093847211)",
            "payer_id": "FWD-T19", "payer_name": "ForwardHealth Title XIX Personal Care",
            "assigned_pcw": "Leon Portis, PCW", "assigned_rn": "Patricia Nolan, RN, BSN", "status": "Active",
            "program": "T19 Personal Care (PCA)", "referral_source": "Froedtert Clinic — PCP Referral (Dr. Chen)",
            "f2f_date": "2026-10-14", "f2f_status": "Verified (Dr. Chen)",
            "diagnoses": [
                {"code": "I10", "desc": "Essential (primary) hypertension"},
                {"code": "M25.561", "desc": "Pain in right knee, mobility impairment"},
                {"code": "R26.81", "desc": "Unsteadiness on feet, high fall risk"},
            ],
            "medications": [
                {"name": "Amlodipine 5mg", "schedule": "Daily 9 AM", "alert": "Log morning BP prior to shower transfer."},
            ],
            "vitals": {"bp": "128/76 mmHg", "hr": "68 bpm", "spo2": "98%", "weight": "144 lbs", "temp": "98.2 °F", "pain": "1/10 (Right Knee)"},
            "notes": "Member is an 83-year-old female with gait unsteadiness and hypertension requiring daily assistance with bathing, dressing, and safe transfers (32 hrs/wk, 128 units/wk).",
            "created_at": now, "updated_at": now,
        },
        {
            "id": "c-robert", "name": "Robert Thorne", "dob": "1949-03-22", "medicaid_id": "4490331892",
            "phone": "(414) 555-0147", "address": "3420 S 27th St, Apt 304, Milwaukee, WI 53215",
            "emergency_contact": "Eileen Thorne (Spouse) · (414) 555-0149",
            "physician": "Dr. Patel, MD (NPI 1849201923)",
            "payer_id": "MYCHOICE", "payer_name": "My Choice Wisconsin MCO",
            "assigned_pcw": "Leon Portis, PCW", "assigned_rn": "Patricia Nolan, RN", "status": "Active",
            "program": "Family Care Partnership", "referral_source": "Milwaukee County ADRC",
            "f2f_date": "2026-10-28", "f2f_status": "Verified (Dr. Patel)",
            "diagnoses": [{"code": "G20", "desc": "Parkinson's disease without cognitive decline"}],
            "medications": [{"name": "Carbidopa/Levodopa 25/100", "schedule": "TID", "alert": "Strict on-time medication pass."}],
            "vitals": {"bp": "122/74 mmHg", "hr": "70 bpm", "spo2": "98%"},
            "notes": "Parkinson's tremors and bradykinesia requiring 30 hrs/wk personal care.",
            "created_at": now, "updated_at": now,
        },
        {
            "id": "c-maria", "name": "Maria Delgado", "dob": "1951-05-03", "medicaid_id": "4490774120",
            "phone": "(414) 555-0163", "address": "1224 W National Ave, Milwaukee, WI 53204",
            "emergency_contact": "Carlos Delgado (Son) · (414) 555-0165",
            "physician": "Dr. Gomez, MD (NPI 1402938102)",
            "payer_id": "FWD-T19", "payer_name": "ForwardHealth Title XIX Personal Care",
            "assigned_pcw": "Dana Whitfield, PCW", "assigned_rn": "Patricia Nolan, RN", "status": "Active",
            "program": "Title XIX FFS Active", "referral_source": "Sixteenth Street Community Health",
            "f2f_date": "2026-10-30", "f2f_status": "Verified (Dr. Gomez)",
            "diagnoses": [{"code": "I50.9", "desc": "Heart failure, unspecified"}],
            "medications": [{"name": "Furosemide 40mg", "schedule": "Daily AM", "alert": "Daily weight tracking."}],
            "vitals": {"bp": "136/82 mmHg", "hr": "78 bpm", "spo2": "96%"},
            "notes": "Heart failure member requiring 28 hrs/wk personal care.",
            "created_at": now, "updated_at": now,
        },
        {
            "id": "c-sam", "name": "Samuel Boateng", "dob": "1946-11-20", "medicaid_id": "4490551908",
            "phone": "(414) 555-0128", "address": "4815 W Capitol Dr, Milwaukee, WI 53216",
            "emergency_contact": "Kofi Boateng (Brother) · (414) 555-0130",
            "physician": "Dr. Roberts, MD (NPI 1928374610)",
            "payer_id": "FWD-T19", "payer_name": "ForwardHealth Title XIX Personal Care",
            "assigned_pcw": "Leon Portis, PCW", "assigned_rn": "Patricia Nolan, RN", "status": "Active",
            "program": "Title XIX PCS Active", "referral_source": "Aurora St. Luke's Cardiology",
            "f2f_date": "2026-10-18", "f2f_status": "Verified",
            "diagnoses": [{"code": "I25.10", "desc": "Atherosclerotic heart disease"}],
            "medications": [{"name": "Atorvastatin 40mg", "schedule": "Daily QHS"}],
            "vitals": {"bp": "130/80 mmHg", "hr": "72 bpm", "spo2": "97%"},
            "notes": "Cardiac rehab graduate requiring 24 hrs/wk personal care.",
            "created_at": now, "updated_at": now,
        },
    ])

    _upsert_many(db, "referrals", [
        {
            "id": "kb-evelyn", "client_id": "c-evelyn", "name": "Evelyn Vance", "dob": "1941-09-14",
            "medicaid_id": "4490918274", "phone": "(414) 555-0192",
            "referral_source": "Froedtert Hospital Discharge Planner", "stage": "referral",
            "insurance_271_status": "Pending 270/271 Run", "initial_assessment_date": "Unscheduled",
            "f2f_status": "Due within 30d of Discharge", "roi_status": "ROI Needed (Froedtert Discharge)",
            "pa_number": "Drafting", "weekly_hours": 24.0, "weekly_units": 96,
            "assigned_pcw": "Unassigned", "assigned_rn": "Patricia Nolan, RN",
            "created_at": now, "updated_at": now,
        },
        {
            "id": "kb-robert", "client_id": "c-robert", "name": "Robert Thorne", "dob": "1949-03-22",
            "medicaid_id": "4490331892", "phone": "(414) 555-0147",
            "referral_source": "Milwaukee County ADRC", "stage": "verify_271",
            "insurance_271_status": "VERIFIED · Title XIX + MAPP Paid-Thru 11/30/2026",
            "initial_assessment_date": "Scheduled Tomorrow 10:00 AM",
            "f2f_status": "Dr. Patel F2F Scheduled (Day 12/30)", "roi_status": "ROI E-Sign Sent to Client",
            "pa_number": "Pending Assessment", "weekly_hours": 30.0, "weekly_units": 120,
            "assigned_pcw": "Leon Portis, PCW", "assigned_rn": "Patricia Nolan, RN",
            "created_at": now, "updated_at": now,
        },
        {
            "id": "kb-maria", "client_id": "c-maria", "name": "Maria Delgado", "dob": "1951-05-03",
            "medicaid_id": "4490774120", "phone": "(414) 555-0163",
            "referral_source": "Sixteenth Street Community Health", "stage": "rn_assessment",
            "insurance_271_status": "VERIFIED · Title XIX FFS Active",
            "initial_assessment_date": "Today 1:30 PM (Bedside PCST F-11133)",
            "f2f_status": "Verified (Day 9/30 · Dr. Gomez)", "roi_status": "ROI Signed & Saved to EHR",
            "pa_number": "PA-2026-8841 (Compiling)", "weekly_hours": 28.0, "weekly_units": 112,
            "assigned_pcw": "Dana Whitfield, PCW", "assigned_rn": "Patricia Nolan, RN",
            "created_at": now, "updated_at": now,
        },
        {
            "id": "kb-sam", "client_id": "c-sam", "name": "Samuel Boateng", "dob": "1946-11-20",
            "medicaid_id": "4490551908", "phone": "(414) 555-0128",
            "referral_source": "Aurora St. Luke's Cardiology", "stage": "f2f_roi",
            "insurance_271_status": "VERIFIED · Title XIX PCS Active",
            "initial_assessment_date": "Completed (Score: 96 units/wk)",
            "f2f_status": "30-Day MD F2F Received (Day 18/30)", "roi_status": "Inbound Cardiology Records Saved to EHR",
            "pa_number": "PA-2026-8902 (Ready to Compile)", "weekly_hours": 24.0, "weekly_units": 96,
            "assigned_pcw": "Leon Portis, PCW", "assigned_rn": "Patricia Nolan, RN",
            "created_at": now, "updated_at": now,
        },
        {
            "id": "kb-arthur", "client_id": "c-arthur", "name": "Arthur Kowalski", "dob": "1938-07-29",
            "medicaid_id": "4490112940", "phone": "(414) 555-0184",
            "referral_source": "Aurora Sinai Post-Acute Discharge", "stage": "pa_compile",
            "insurance_271_status": "VERIFIED · Title XIX High-Acuity",
            "initial_assessment_date": "Completed (Maximized to 40h/wk)",
            "f2f_status": "Verified (Day 14/30 · Dr. Robert Chen, MD)", "roi_status": "Signed ROI & Discharge Summary in EHR",
            "pa_number": "PA-RF F-11018 #WI-994812 (Ready for Approval)", "weekly_hours": 40.0, "weekly_units": 160,
            "assigned_pcw": "Dana Whitfield, PCW", "assigned_rn": "Patricia Nolan, RN",
            "created_at": now, "updated_at": now,
        },
        {
            "id": "kb-ellie", "client_id": "c-ellie", "name": "Eleanor Jenkins", "dob": "1943-02-11",
            "medicaid_id": "4490182731", "phone": "(414) 555-0115",
            "referral_source": "Lakeshore Primary Care Geriatrics", "stage": "pa_approved",
            "insurance_271_status": "VERIFIED · Title XIX PCS Active",
            "initial_assessment_date": "Completed & Sealed in EHR",
            "f2f_status": "Verified & Sealed (Dr. Robert Chen, MD)", "roi_status": "All ROI & Consents Sealed in EHR",
            "pa_number": "PA APPROVED #FH-2026-774190", "weekly_hours": 32.0, "weekly_units": 128,
            "assigned_pcw": "Leon Portis, PCW", "assigned_rn": "Patricia Nolan, RN",
            "created_at": now, "updated_at": now,
        },
    ])

    _upsert_many(db, "care_plans", [
        {
            "id": "cp-arthur", "client_id": "c-arthur", "client_name": "Arthur Kowalski",
            "weekly_hours": 40.0, "weekly_units": 160, "t1019_hourly_rate": 23.36,
            "adls": [
                {"adl": "Bathing & Showering", "assistance": "Level 3 - Physical Weight Bearing / Shower Bench", "frequency": "Daily AM"},
                {"adl": "Dressing (Lower Body)", "assistance": "Level 3 - Compression Stockings & Shoes", "frequency": "Daily BID"},
                {"adl": "Mobility & Transfers", "assistance": "Level 3 - Gait Belt & Fall Precautions", "frequency": "Continuous"},
                {"adl": "Toileting & Continence", "assistance": "Level 2 - Peri-care & Barrier Cream for Sacral Stage 2", "frequency": "Daily TID"},
            ],
            "mots": [
                {"mot": "Eliquis Anticoagulant Sentinel", "schedule": "8 AM & 8 PM", "instructions": "Inspect for bruising or hematuria. Electric razor only."},
                {"mot": "Glucometer Check", "schedule": "AC Breakfast & Dinner", "instructions": "Target 90-140 mg/dL."},
                {"mot": "Orthostatic Blood Pressure", "schedule": "Pre-Transfer AM", "instructions": "Notify RN if SBP < 100 or HR > 110."},
            ],
            "supervising_rn": "Patricia Nolan, RN, BSN",
            "justification_narrative": "Medical necessity justification established under Wis. Admin. Code § DHS 107.112. 160 units/wk personal care prevents institutional nursing home placement.",
            "effective_date": "2026-11-01", "status": "Active", "created_at": now,
        },
        {
            "id": "cp-ellie", "client_id": "c-ellie", "client_name": "Eleanor Jenkins",
            "weekly_hours": 32.0, "weekly_units": 128, "t1019_hourly_rate": 23.36,
            "adls": [
                {"adl": "Bathing & Hygiene", "assistance": "Level 2 - Standby & Partial Physical", "frequency": "Daily AM"},
                {"adl": "Mobility & Ambulation", "assistance": "Level 2 - Rolling Walker Standby Guard", "frequency": "Continuous"},
            ],
            "mots": [{"mot": "Amlodipine BP Verification", "schedule": "Daily 9 AM", "instructions": "Log BP before shower."}],
            "supervising_rn": "Patricia Nolan, RN, BSN",
            "justification_narrative": "Established under Wis. Admin. Code § DHS 107.112. 128 units/wk approved by ForwardHealth PA #FH-2026-774190.",
            "effective_date": "2026-10-15", "status": "Active", "created_at": now,
        },
    ])

    _upsert_many(db, "pcst_screens", [
        {
            "id": "pcst-arthur", "client_id": "c-arthur", "client_name": "Arthur Kowalski",
            "screener_name": "Patricia Nolan, RN", "screen_date": "2026-11-08",
            "answers": {
                "bathing": 3, "dressing": 3, "toileting": 2, "mobility": 3, "transfer": 3, "eating": 1,
                "mot_eliquis": True, "mot_glucose": True, "hoyer_lift": False, "gait_belt": True,
                "skin_stage2": True, "justification": "High fall risk, Eliquis bleed precautions, Stage 2 sacrum",
            },
            "bathing_score": 3, "dressing_score": 3, "toileting_score": 2, "mobility_score": 3,
            "transfer_score": 3, "eating_score": 1, "mots_hours": 5.5,
            "total_weekly_hours": 40.0, "total_weekly_units": 160,
            "status": "Approved", "sha256_seal": "0x11133f9e441d8821990c", "created_at": now,
        },
        {
            "id": "pcst-ellie", "client_id": "c-ellie", "client_name": "Eleanor Jenkins",
            "screener_name": "Patricia Nolan, RN", "screen_date": "2026-10-14",
            "answers": {
                "bathing": 2, "dressing": 2, "toileting": 1, "mobility": 2, "transfer": 2, "eating": 0,
                "mot_amlodipine": True, "justification": "Gait unsteadiness, fall risk",
            },
            "bathing_score": 2, "dressing_score": 2, "toileting_score": 1, "mobility_score": 2,
            "transfer_score": 2, "eating_score": 0, "mots_hours": 2.5,
            "total_weekly_hours": 32.0, "total_weekly_units": 128,
            "status": "Approved", "sha256_seal": "0x11133a88c2019b772e01", "created_at": now,
        },
    ])

    _upsert_many(db, "evv_shifts", [
        {
            "id": "shift-auth-01", "shift_id": "SH-2026-901", "client_id": "c-arthur",
            "client_name": "Arthur Kowalski", "caregiver_id": "staff-dana", "caregiver_name": "Dana Whitfield, PCW",
            "service_code": "T1019", "start_time": "2026-11-08T08:00:00Z", "end_time": "2026-11-08T10:00:00Z",
            "duration_minutes": 120, "units": 8, "clock_in_lat": 43.0528, "clock_in_lng": -87.8920,
            "clock_out_lat": 43.0529, "clock_out_lng": -87.8921, "distance_ft": 64.0,
            "geofence_status": "IN_GEOFENCE", "status": "COMPLETED", "reason_code": "RC00",
            "notes": "Morning shower assistance, Eliquis morning prompt, Stage 2 sacral skin barrier cream applied.",
            "adls_completed": ["Bathing", "Dressing", "Transfer", "Medication Prompt"],
            "sandata_sync_status": "SYNCED", "claim_id": None, "created_at": now,
        },
        {
            "id": "shift-ellie-01", "shift_id": "SH-2026-902", "client_id": "c-ellie",
            "client_name": "Eleanor Jenkins", "caregiver_id": "staff-leon", "caregiver_name": "Leon Portis, PCW",
            "service_code": "T1019", "start_time": "2026-11-08T08:30:00Z", "end_time": "2026-11-08T10:30:00Z",
            "duration_minutes": 120, "units": 8, "clock_in_lat": 43.0760, "clock_in_lng": -87.8810,
            "clock_out_lat": 43.0761, "clock_out_lng": -87.8811, "distance_ft": 38.0,
            "geofence_status": "IN_GEOFENCE", "status": "COMPLETED", "reason_code": "RC00",
            "notes": "Morning hygiene and walker ambulation standby.",
            "adls_completed": ["Bathing", "Mobility", "Grooming"],
            "sandata_sync_status": "SYNCED", "claim_id": None, "created_at": now,
        },
        {
            "id": "shift-auth-active", "shift_id": "SH-2026-903", "client_id": "c-arthur",
            "client_name": "Arthur Kowalski", "caregiver_id": "staff-dana", "caregiver_name": "Dana Whitfield, PCW",
            "service_code": "T1019", "start_time": "2026-11-08T17:00:00Z", "end_time": None,
            "duration_minutes": 60, "units": 4, "clock_in_lat": 43.0528, "clock_in_lng": -87.8920,
            "clock_out_lat": None, "clock_out_lng": None, "distance_ft": 58.0,
            "geofence_status": "IN_GEOFENCE", "status": "ACTIVE", "reason_code": None,
            "notes": "Evening meal preparation and evening medication prompt.",
            "adls_completed": ["Meal Prep", "Medication Prompt"],
            "sandata_sync_status": "PENDING_CLOCKOUT", "claim_id": None, "created_at": now,
        },
    ])

    _upsert_many(db, "claims", [
        {
            "id": "claim-auth-01", "claim_number": "CLM-2026-9941", "client_id": "c-arthur",
            "client_name": "Arthur Kowalski", "payer_id": "FWD-T19",
            "payer_name": "ForwardHealth Title XIX Personal Care", "service_code": "T1019",
            "service_date": "2026-10-31", "units": 488, "rate": 5.84, "billed_amount": 2856.00,
            "status": "SUBMITTED", "scrub_status": "PASSED", "scrub_errors": [],
            "edi_837p": "ISA*00*          *00*          *ZZ*NURSERACHEL    *ZZ*WIMCD          *261108*1200*^*00501*000009941*0*T*:~GS*HC*NURSERACHEL*WIMCD*20261108*1200*1*X*005010X222A1~ST*837*0001*005010X222A1~BHT*0019*00*CLM20269941*20261108*1200*CH~NM1*41*2*NURSE RACHEL PERSONAL CARE*****XX*1928374650~PER*IC*BILLING DEPT*TE*4145550100~NM1*40*2*FORWARDHEALTH*****46*WIMCD~HL*1**20*1~NM1*85*2*NURSE RACHEL PERSONAL CARE*****XX*1928374650~N3*1000 N WATER ST STE 500~N4*MILWAUKEE*WI*53202~HL*2*1*22*0~SBR*P*18*******MC~NM1*IL*1*KOWALSKI*ARTHUR****MI*4490112940~N3*1842 N PROSPECT AVE APT 8B~N4*MILWAUKEE*WI*53202~DMG*D8*19380729*M~CLM*CLM20269941*2856.00***11::1*Y*A*Y*Y~HI*BK:M1990*BF:I4891*BF:E119*BF:L89152~LX*1~SV1*HC:T1019*2856.00*UN*488***1~DTP*472*D8*20261031~SE*28*0001~GE*1*1~IEA*1*000009941~",
            "paid_amount": 2856.00, "check_number": "EFT-8849201",
            "claim_md_raw_response": None, "claim_md_status": None, "created_at": now,
        },
        {
            "id": "claim-ellie-01", "claim_number": "CLM-2026-9942", "client_id": "c-ellie",
            "client_name": "Eleanor Jenkins", "payer_id": "FWD-T19",
            "payer_name": "ForwardHealth Title XIX Personal Care", "service_code": "T1019",
            "service_date": "2026-10-31", "units": 512, "rate": 5.84, "billed_amount": 2989.92,
            "status": "PAID", "scrub_status": "PASSED", "scrub_errors": [],
            "edi_837p": "ISA*00*          *00*          *ZZ*NURSERACHEL    *ZZ*WIMCD          *261108*1200*^*00501*000009942*0*T*:~GS*HC*NURSERACHEL*WIMCD*20261108*1200*1*X*005010X222A1~ST*837*0002*005010X222A1~BHT*0019*00*CLM20269942*20261108*1200*CH~NM1*41*2*NURSE RACHEL PERSONAL CARE*****XX*1928374650~NM1*40*2*FORWARDHEALTH*****46*WIMCD~HL*1**20*1~NM1*85*2*NURSE RACHEL PERSONAL CARE*****XX*1928374650~N3*1000 N WATER ST STE 500~N4*MILWAUKEE*WI*53202~HL*2*1*22*0~SBR*P*18*******MC~NM1*IL*1*JENKINS*ELEANOR****MI*4490182731~N3*2910 E KENWOOD BLVD~N4*MILWAUKEE*WI*53211~DMG*D8*19430211*F~CLM*CLM20269942*2989.92***11::1*Y*A*Y*Y~HI*BK:I10*BF:M25561*BF:R2681~LX*1~SV1*HC:T1019*2989.92*UN*512***1~DTP*472*D8*20261031~SE*28*0002~GE*1*1~IEA*1*000009942~",
            "paid_amount": 2989.92, "check_number": "EFT-8849202",
            "claim_md_raw_response": None, "claim_md_status": None, "created_at": now,
        },
    ])

    _upsert_many(db, "vault_documents", [
        {"id": "ehr-f1", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "name": "ROI_Aurora_Sinai_Discharge_Arthur_Kowalski.pdf", "doc_type": "HIPAA ROI (Signed)", "source": "E-Sign Received", "file_hash": "sha256:8a41f9210c441b89", "file_size": 42100, "mime_type": "application/pdf", "metadata": {"pages": 1}, "file_data_base64": None, "created_at": now},
        {"id": "ehr-f2", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "name": "Aurora_Sinai_30Day_F2F_Encounter_Dr_Chen.pdf", "doc_type": "Medical Records", "source": "Inbound Clinic eFax/ROI", "file_hash": "sha256:3c92b0994a12ec88", "file_size": 128400, "mime_type": "application/pdf", "metadata": {"pages": 3}, "file_data_base64": None, "created_at": now},
        {"id": "ehr-f3", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "name": "WI_PCST_F11133_Arthur_Kowalski_160u.pdf", "doc_type": "PCST F-11133", "source": "Nurse Rachel Auto-Fill", "file_hash": "sha256:7f12e4441d990c88", "file_size": 1120000, "mime_type": "application/pdf", "metadata": {"pages": 11}, "file_data_base64": None, "created_at": now},
        {"id": "ehr-f4", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "name": "ForwardHealth_PARF_F11018_Arthur_Kowalski_40hr.pdf", "doc_type": "PA/RF F-11018", "source": "TurboTax AI Maximizer", "file_hash": "sha256:9e88c1118b77a012", "file_size": 2450000, "mime_type": "application/pdf", "metadata": {"pages": 2}, "file_data_base64": None, "created_at": now},
        {"id": "ehr-f5", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "name": "CMS_485_Plan_Of_Care_Arthur_Kowalski.pdf", "doc_type": "CMS-485 Plan of Care", "source": "EHR+CRM Auto-Fill", "file_hash": "sha256:5b30a2772e4419aa", "file_size": 21500, "mime_type": "application/pdf", "metadata": {"pages": 1}, "file_data_base64": None, "created_at": now},
        {"id": "ehr-e1", "client_id": "c-ellie", "client_name": "Eleanor Jenkins", "name": "ForwardHealth_PA_Approved_Eleanor_Jenkins.pdf", "doc_type": "PA Approval Letter", "source": "ForwardHealth 278/EDI", "file_hash": "sha256:1d44a9883c1182ba", "file_size": 84500, "mime_type": "application/pdf", "metadata": {"pages": 2}, "file_data_base64": None, "created_at": now},
        {"id": "ehr-e2", "client_id": "c-ellie", "client_name": "Eleanor Jenkins", "name": "CMS_485_Signed_Dr_Chen_Eleanor_Jenkins.pdf", "doc_type": "CMS-485 Signed", "source": "MD Magic Link E-Sign", "file_hash": "sha256:6c01f2332a9941ff", "file_size": 22100, "mime_type": "application/pdf", "metadata": {"pages": 1}, "file_data_base64": None, "created_at": now},
        {"id": "ehr-e3", "client_id": "c-ellie", "client_name": "Eleanor Jenkins", "name": "WI_Client_Rights_EVV_Consent_Eleanor_Jenkins.pdf", "doc_type": "Client Rights F-11049", "source": "Client Portal E-Sign", "file_hash": "sha256:4a19d0882109cc44", "file_size": 619000, "mime_type": "application/pdf", "metadata": {"pages": 4}, "file_data_base64": None, "created_at": now},
    ])

    _upsert_many(db, "roi_esign_requests", [
        {"id": "req-001", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "recipient_name": "Walter Kowalski", "recipient_email": "walter.k@example.com", "recipient_phone": "(414) 555-0199", "role": "DPOA-HC", "form_type": "F-82009 HIPAA Release of Information", "status": "COMPLETED", "token": "tok_arthur_roi_8841", "signed_at": "2026-11-08T09:40:00Z", "signature_svg": "<svg height='40' width='120'><path d='M10 25 Q 30 5 60 20 T 110 25' stroke='blue' fill='none'/></svg>", "ip_address": "192.168.1.104", "created_at": now},
        {"id": "req-002", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "recipient_name": "Dr. Robert Chen, MD", "recipient_email": "dr.chen@aurora.org", "recipient_phone": "(414) 555-7020", "role": "Physician", "form_type": "CMS-485 Home Health Certification", "status": "COMPLETED", "token": "tok_chen_485_9941", "signed_at": "2026-11-08T10:15:00Z", "signature_svg": "<svg height='40' width='120'><path d='M10 20 Q 40 10 70 30 T 115 15' stroke='blue' fill='none'/></svg>", "ip_address": "10.200.4.15", "created_at": now},
        {"id": "req-003", "client_id": "c-robert", "client_name": "Robert Thorne", "recipient_name": "Eileen Thorne", "recipient_email": "eileen.thorne@example.com", "recipient_phone": "(414) 555-0149", "role": "Spouse", "form_type": "F-82009 HIPAA Release of Information", "status": "PENDING", "token": "tok_robert_roi_1190", "signed_at": None, "signature_svg": None, "ip_address": None, "created_at": now},
    ])

    _upsert_many(db, "staff_roster", [
        {"id": "staff-patricia", "name": "Patricia Nolan, RN, BSN", "role": "Supervising Registered Nurse", "email": "p.nolan@nurserachel.com", "phone": "(414) 555-0101", "training_40h_completed": 1, "tb_test_status": "CLEARED", "cpr_first_aid_status": "CURRENT", "assigned_clients_count": 142, "status": "Active", "created_at": now},
        {"id": "staff-dana", "name": "Dana Whitfield, PCW", "role": "Certified Personal Care Worker", "email": "d.whitfield@nurserachel.com", "phone": "(414) 555-0148", "training_40h_completed": 1, "tb_test_status": "CLEARED", "cpr_first_aid_status": "CURRENT", "assigned_clients_count": 4, "status": "Active", "created_at": now},
        {"id": "staff-leon", "name": "Leon Portis, PCW", "role": "Certified Personal Care Worker", "email": "l.portis@nurserachel.com", "phone": "(414) 555-0177", "training_40h_completed": 1, "tb_test_status": "CLEARED", "cpr_first_aid_status": "CURRENT", "assigned_clients_count": 5, "status": "Active", "created_at": now},
        {"id": "staff-marcus", "name": "Marcus Vance", "role": "Agency Administrator & QA Officer", "email": "m.vance@nurserachel.com", "phone": "(414) 555-0100", "training_40h_completed": 1, "tb_test_status": "CLEARED", "cpr_first_aid_status": "CURRENT", "assigned_clients_count": 0, "status": "Active", "created_at": now},
    ])

    _upsert_many(db, "background_clearances", [
        {"id": "bg-patricia", "staff_id": "staff-patricia", "name": "Patricia Nolan, RN, BSN", "role": "Supervising Registered Nurse", "bid_date": "2026-01-10", "doj_status": "CLEARED", "oig_status": "CLEARED", "sam_status": "CLEARED", "caregiver_registry_status": "CLEARED", "overall_status": "CLEARED", "cleared_date": "2026-01-12", "notes": "Wis. Stat. § 50.065 annual clearance passed with zero findings.", "created_at": now},
        {"id": "bg-dana", "staff_id": "staff-dana", "name": "Dana Whitfield, PCW", "role": "Personal Care Worker", "bid_date": "2026-02-15", "doj_status": "CLEARED", "oig_status": "CLEARED", "sam_status": "CLEARED", "caregiver_registry_status": "CLEARED", "overall_status": "CLEARED", "cleared_date": "2026-02-16", "notes": "DOJ criminal check + Caregiver Registry cleared.", "created_at": now},
        {"id": "bg-leon", "staff_id": "staff-leon", "name": "Leon Portis, PCW", "role": "Personal Care Worker", "bid_date": "2026-03-01", "doj_status": "CLEARED", "oig_status": "CLEARED", "sam_status": "CLEARED", "caregiver_registry_status": "CLEARED", "overall_status": "CLEARED", "cleared_date": "2026-03-03", "notes": "DOJ criminal check + Caregiver Registry cleared.", "created_at": now},
    ])

    _upsert_many(db, "contacts", [
        {"id": "cont-001", "name": "Dr. Robert Chen, MD", "category": "Physician", "role": "PCP & Internal Medicine", "organization": "Aurora Health Care", "phone": "(414) 555-7020", "fax": "(414) 555-7021", "email": "dr.chen@aurora.org", "address": "3003 W Good Hope Rd, Milwaukee, WI", "notes": "PCP for Arthur Kowalski & Eleanor Jenkins. Signed ACA §6407 F2F.", "created_at": now},
        {"id": "cont-002", "name": "Sarah Lindemann, BSW", "category": "Payer", "role": "Care Manager", "organization": "My Choice Wisconsin", "phone": "(414) 287-7600", "fax": "(414) 287-7601", "email": "s.lindemann@mychoicewi.org", "address": "10201 W Innovation Dr, Milwaukee, WI", "notes": "Family Care care management contact for Milwaukee county.", "created_at": now},
        {"id": "cont-003", "name": "ForwardHealth EDI Helpdesk", "category": "Payer", "role": "Clearinghouse Support", "organization": "Wisconsin DHS", "phone": "(866) 908-1363", "fax": "(608) 221-4746", "email": "wicare@forwardhealth.wi.gov", "address": "1 W Wilson St, Madison, WI", "notes": "Title XIX EDI 837P / 835 claims clearinghouse.", "created_at": now},
        {"id": "cont-004", "name": "Wisconsin DQA Southeastern Regional Office", "category": "Regulatory", "role": "State Surveyor", "organization": "WI DHS Division of Quality Assurance", "phone": "(414) 227-4000", "fax": "(414) 227-4001", "email": "dhsdqamilwaukee@dhs.wisconsin.gov", "address": "819 N 6th St, Milwaukee, WI", "notes": "Wis. Admin. Code § DHS 105.17 licensing and survey agency.", "created_at": now},
    ])

    _upsert_many(db, "communications", [
        {"id": "comm-001", "channel": "fax", "direction": "OUTBOUND", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "sender": "Nurse Rachel Medical Records", "recipient": "Dr. Robert Chen, MD (414-555-7021)", "subject": "CMS-485 Plan of Care Signature Request", "body": "Please review and sign enclosed CMS-485 certification for Arthur Kowalski.", "metadata": {"pages": 2, "transmission": "SUCCESS"}, "status": "DELIVERED", "created_at": now},
        {"id": "comm-002", "channel": "sms", "direction": "OUTBOUND", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "sender": "Nurse Rachel Care Team", "recipient": "(414) 555-0184", "subject": "Visit Reminder", "body": "Good morning Arthur! Your PCW Dana Whitfield is scheduled to arrive at 8:00 AM.", "metadata": {"sid": "SM88410291"}, "status": "DELIVERED", "created_at": now},
        {"id": "comm-003", "channel": "messaging", "direction": "INTERNAL", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "sender": "Patricia Nolan, RN", "recipient": "Dana Whitfield, PCW", "subject": "Arthur Eliquis Protocol Confirmation", "body": "Hi Dana, please ensure you check Arthur's morning vitals and report any bruising.", "metadata": {"thread": "th-arthur-care"}, "status": "DELIVERED", "created_at": now},
        {"id": "comm-004", "channel": "email", "direction": "OUTBOUND", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "sender": "Lakeshore Health Portal <care@lakeshorehealth.org>", "recipient": "Dr. Robert Chen, MD <dr.chen@aurora.org>", "subject": "30-Day F2F Follow-Up Packet", "body": "Attached is the verified F-11018 and CMS-485 certification packet for Arthur Kowalski.", "metadata": {"tls_encrypted": True}, "status": "DELIVERED", "created_at": now},
        {"id": "comm-005", "channel": "voice", "direction": "OUTBOUND", "client_id": "c-ellie", "client_name": "Eleanor Jenkins", "sender": "Lakeshore Automated Voice Dispatch", "recipient": "Sarah Jenkins ((414) 555-0119)", "subject": "60-Day RN Supervisory Visit Confirmation", "body": "VoIP call completed with Sarah Jenkins confirming Friday 10:00 AM RN visit. Duration: 2 min 44 sec.", "metadata": {"duration_seconds": 164, "codec": "Opus", "quality": "HD"}, "status": "COMPLETED", "created_at": now},
        {"id": "comm-006", "channel": "video", "direction": "OUTBOUND", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "sender": "Patricia Nolan, RN, BSN", "recipient": "Arthur Kowalski (Caregiver Present)", "subject": "60-Day RN Supervisory Telehealth Exam (DHS 105.17)", "body": "HIPAA WebRTC room provisioned for supervisory review & ambient scribe capture.", "metadata": {"room_id": "telehealth-c-arthur-0900", "session_url": "https://telehealth.nurserachel.com/room/telehealth-c-arthur-0900"}, "status": "READY", "created_at": now},
    ])

    seed_forms_and_licensure(db, now)

    _upsert_many(db, "governance_audits", [
        {
            "id": "gov-001", "audit_type": "DQA_ANNUAL_SURVEY",
            "title": "Wis. Admin. Code § DHS 105.17 Annual Survey Binder",
            "statutory_citation": "Wis. Admin. Code § DHS 105.17 & § DHS 107.112",
            "status": "COMPLIANT", "score": 100.0,
            "findings": [
                {"standard": "§ DHS 105.17(2)(b) 60-Day RN Supervisory Visits", "status": "PASSED", "compliance": "100%", "detail": "All 142 clients have documented in-home supervisory visits within 60 days."},
                {"standard": "§ DHS 105.17(3) Caregiver Criminal Background Clearances", "status": "PASSED", "compliance": "100%", "detail": "All 28 direct care workers cleared via DOJ BID F-00180 and OIG/SAM sweeps."},
                {"standard": "§ DHS 107.112 Inpatient Hold / Billing Quarantine", "status": "PASSED", "compliance": "100%", "detail": "Zero overlapping T1019 claims during hospital stays."},
                {"standard": "42 U.S.C. § 1396b(l) Sandata EVV Compliance", "status": "PASSED", "compliance": "99.4%", "detail": "All shifts verified within geofence or validated with CMS reason codes."},
            ],
            "packet_hash": "0xdqa10517f8841209cc441b89", "generated_at": now,
        },
    ])

    _upsert_many(db, "audit_logs", [
        {"id": "log-001", "timestamp": now, "actor": "Marcus Vance (Admin)", "action": "SYSTEM_INITIALIZE", "resource_type": "SYSTEM", "resource_id": "NURSE_RACHEL_OS", "details": {"status": "SUCCESS", "version": "4.2.0"}, "ip_address": "127.0.0.1"},
        {"id": "log-002", "timestamp": now, "actor": "Patricia Nolan, RN", "action": "PCST_SUBMITTED", "resource_type": "PCST", "resource_id": "pcst-arthur", "details": {"weeklyHours": 40.0, "units": 160}, "ip_address": "127.0.0.1"},
        {"id": "log-003", "timestamp": now, "actor": "Dana Whitfield, PCW", "action": "EVV_CLOCK_IN", "resource_type": "SHIFT", "resource_id": "shift-auth-01", "details": {"distance_ft": 64.0, "geofence": "MATCH"}, "ip_address": "127.0.0.1"},
    ])


def seed_forms_and_licensure(db: Database, now: str | None = None) -> None:
    """Idempotently seed baseline sealed forms and RN licensure verification records."""
    ts = now or _now()
    if db["forms"].count_documents({}) == 0:
        _upsert_many(db, "forms", [
            {
                "id": "form-f11018-arthur", "form_number": "F-11018",
                "title": "Prior Authorization Request Form (PA/RF)",
                "authority": "Wisconsin DHS / ForwardHealth", "category": "Prior Authorization",
                "client_id": "c-arthur", "client_name": "Arthur Kowalski",
                "status": "Sealed", "file_path": "/api/forms/render-live?form_id=F-11018&client_id=c-arthur",
                "data": {"member_name": "Arthur Kowalski", "medicaid_id": "4490112940", "authorized_units": 160, "weekly_hours": 40.0},
                "sha256_seal": "0x11018b8f74a12ec801ab", "signed_by": "Patricia Nolan, RN, BSN",
                "signed_at": ts, "created_at": ts,
            },
            {
                "id": "form-cms485-arthur", "form_number": "CMS-485",
                "title": "Home Health Certification and Plan of Care",
                "authority": "Centers for Medicare & Medicaid Services (CMS)", "category": "Federal CMS",
                "client_id": "c-arthur", "client_name": "Arthur Kowalski",
                "status": "Sealed", "file_path": "/api/forms/render-live?form_id=CMS-485&client_id=c-arthur",
                "data": {"member_name": "Arthur Kowalski", "medicaid_id": "4490112940", "physician": "Dr. Robert Chen, MD"},
                "sha256_seal": "0x485f81e01a08332a09cd", "signed_by": "Dr. Robert Chen, MD",
                "signed_at": ts, "created_at": ts,
            },
        ])
    if db["license_verifications"].count_documents({}) == 0:
        _upsert_many(db, "license_verifications", [
            {
                "id": "lic-patricia-wi-rn", "staff_id": "staff-patricia",
                "staff_name": "Patricia Nolan, RN, BSN", "license_type": "RN",
                "license_number": "94812-30", "license_state": "WI",
                "verification_source": "MANUAL_QUICKCONFIRM_OR_STATE_BOARD",
                "verified_by": "Marcus Vance (QA Officer)", "status": "ACTIVE",
                "expiration_date": "2028-02-28", "source_url": "https://www.nursys.com/",
                "notes": "Verified active Wisconsin RN license with zero discipline flags.",
                "verified_at": ts, "created_at": ts,
            },
        ])
    for comm in [
        {"id": "comm-004", "channel": "email", "direction": "OUTBOUND", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "sender": "Lakeshore Health Portal <care@lakeshorehealth.org>", "recipient": "Dr. Robert Chen, MD <dr.chen@aurora.org>", "subject": "30-Day F2F Follow-Up Packet", "body": "Attached is the verified F-11018 and CMS-485 certification packet for Arthur Kowalski.", "metadata": {"tls_encrypted": True}, "status": "DELIVERED", "created_at": ts},
        {"id": "comm-005", "channel": "voice", "direction": "OUTBOUND", "client_id": "c-ellie", "client_name": "Eleanor Jenkins", "sender": "Lakeshore Automated Voice Dispatch", "recipient": "Sarah Jenkins ((414) 555-0119)", "subject": "60-Day RN Supervisory Visit Confirmation", "body": "VoIP call completed with Sarah Jenkins confirming Friday 10:00 AM RN visit. Duration: 2 min 44 sec.", "metadata": {"duration_seconds": 164, "codec": "Opus", "quality": "HD"}, "status": "COMPLETED", "created_at": ts},
        {"id": "comm-006", "channel": "video", "direction": "OUTBOUND", "client_id": "c-arthur", "client_name": "Arthur Kowalski", "sender": "Patricia Nolan, RN, BSN", "recipient": "Arthur Kowalski (Caregiver Present)", "subject": "60-Day RN Supervisory Telehealth Exam (DHS 105.17)", "body": "HIPAA WebRTC room provisioned for supervisory review & ambient scribe capture.", "metadata": {"room_id": "telehealth-c-arthur-0900", "session_url": "https://telehealth.nurserachel.com/room/telehealth-c-arthur-0900"}, "status": "READY", "created_at": ts},
    ]:
        if db["communications"].count_documents({"channel": comm["channel"]}) == 0:
            db["communications"].replace_one({"id": comm["id"]}, comm, upsert=True)


def seed_agency_settings(db: Database) -> None:
    """Seed the default Lakeshore Health Services configuration document."""
    doc = {
        "id": "default",
        "legal_name": "Lakeshore Health Services LLC",
        "agency_code": "WI-PCA-44910",
        "medicaid_provider_no": "1000849100",
        "npi": "1942008811",
        "phone": "(414) 555-0140",
        "fax": "(414) 555-0180",
        "supervising_rn": "Patricia Nolan, RN, BSN · #94812-30",
        "address": "789 N Water St, Suite 400, Milwaukee, WI 53202",
        "sandata_endpoint": "https://api.sandata.com/interfaces/intake/visits/rest/api/v1.1",
        "claim_md_account": "CMD-WI-44910",
        "theme": "clinical-obsidian-dark",
        "active_persona": {
            "id": "agency-rn",
            "name": "Patricia Nolan, RN, BSN",
            "email": "pnolan@lakeshorehealth.org",
            "role": "Supervising RN Case Manager",
            "credential": "WI RN #94812 · NPI 1841290441",
            "did": "did:integrity:68fed1331613937555a59398223e8e87520a87dd",
        },
        "enabled_modules": [
            "referrals", "care-maximizer", "pcst-gateway", "forms-manager",
            "nurse-rachel-ai", "ehr", "crm", "vault", "roi-esign", "contacts",
            "fax", "email", "voice", "video", "messaging",
            "billing", "eligibility", "evv", "background", "hr-security",
            "governance", "npi-registry", "licensure", "claims-documents", "settings",
        ],
        "updated_at": _now(),
    }
    db["agency_settings"].replace_one({"id": "default"}, doc, upsert=True)


def seed_ui_screens(db: Database) -> None:
    """Seed all 35 Stitch Clinical Dark UI screen entries from manifest.json."""
    repo_root = Path(__file__).resolve().parents[4]
    manifest_path = repo_root / "prototypes" / "stitch-clinical-dark" / "manifest.json"
    if not manifest_path.exists():
        return

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    docs: List[Dict[str, Any]] = []
    for idx, entry in enumerate(manifest.get("screens", []), start=1):
        slug = entry["slug"]
        binding = SCREEN_BINDINGS.get(slug, {"primaryCollection": "clients", "apiEndpoints": ["/api/system/stats"]})
        docs.append({
            "slug": slug,
            "order": idx,
            "moduleId": entry.get("moduleId"),
            "category": entry.get("category"),
            "kind": entry.get("kind", "nav"),
            "title": entry.get("title"),
            "subtitle": entry.get("subtitle"),
            "badge": entry.get("badge"),
            "screenId": entry.get("screenId"),
            "width": entry.get("width", 2560),
            "height": entry.get("height", 2048),
            "htmlPath": f"./screens/{slug}/index.html",
            "screenshotPath": f"./screens/{slug}/screenshot.png",
            "primaryCollection": binding["primaryCollection"],
            "apiEndpoints": binding["apiEndpoints"],
        })

    if docs:
        _upsert_many(db, "ui_screens", docs, key="slug")
