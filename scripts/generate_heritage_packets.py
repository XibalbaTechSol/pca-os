#!/usr/bin/env python3
"""Generate fillable AcroForm PDFs for Heritage Health Services LLC:
1. heritage_client_intake_packet.pdf (4 pages, interactive AcroForm fields)
2. heritage_pcw_onboarding_packet.pdf (4 pages, interactive AcroForm fields)

Branded in Heritage Navy (#0A1F3A) & Gold (#C9A84C) with real PDF AcroForm
textfields and checkboxes editable in any PDF viewer and autofillable via pypdf.
"""

from pathlib import Path
import shutil
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

NAVY = colors.HexColor("#0A1F3A")
NAVY_LIGHT = colors.HexColor("#132D50")
GOLD = colors.HexColor("#C9A84C")
CREAM = colors.HexColor("#FAFAF8")
BORDER = colors.HexColor("#CBD5E1")
MUTED = colors.HexColor("#475569")
INK = colors.HexColor("#0F172A")

W, H = letter  # 612 x 792 pt


def _draw_header(c: canvas.Canvas, title: str, subtitle: str, page_num: int, total_pages: int) -> float:
    c.setFillColor(NAVY)
    c.rect(0, H - 72, W, 72, stroke=0, fill=1)
    c.setFillColor(GOLD)
    c.rect(0, H - 75, W, 3, stroke=0, fill=1)

    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 13)
    c.drawString(36, H - 30, "HERITAGE HEALTH SERVICES LLC")
    c.setFillColor(GOLD)
    c.setFont("Helvetica-Bold", 8.5)
    c.drawString(36, H - 44, "HOW PERSONAL CARE SHOULD BE  •  WIHHS.COM  •  SOUTHEASTERN WISCONSIN")
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 10.5)
    c.drawString(36, H - 62, title)

    c.setFillColor(colors.HexColor("#E6CFA0"))
    c.setFont("Helvetica", 8)
    c.drawRightString(W - 36, H - 30, f"Page {page_num} of {total_pages}")
    c.drawRightString(W - 36, H - 44, subtitle)

    # Footer
    c.setStrokeColor(BORDER)
    c.setLineWidth(0.5)
    c.line(36, 36, W - 36, 36)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 7.5)
    c.drawString(36, 24, "Heritage Health Services LLC • Wis. Admin. Code § DHS 105.17 & § DHS 107.112 • HIPAA 45 CFR § 164.312")
    c.drawRightString(W - 36, 24, "Fillable AcroForm PDF • ESIGN / UETA Compliant")
    return H - 96


def _section_bar(c: canvas.Canvas, y: float, label: str) -> float:
    c.setFillColor(NAVY_LIGHT)
    c.rect(36, y - 16, W - 72, 18, stroke=0, fill=1)
    c.setFillColor(GOLD)
    c.rect(36, y - 16, 4, 18, stroke=0, fill=1)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 9)
    c.drawString(46, y - 10.5, label)
    return y - 28


def _text_field(c: canvas.Canvas, name: str, label: str, x: float, y: float, width: float, height: float = 18, multiline: bool = False):
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 7.8)
    c.drawString(x, y + height + 3, label)
    flags = "multiline" if multiline else ""
    c.acroForm.textfield(
        name=name,
        tooltip=label,
        x=x,
        y=y,
        width=width,
        height=height,
        borderColor=BORDER,
        fillColor=CREAM,
        textColor=INK,
        borderWidth=0.75,
        fontName="Helvetica",
        fontSize=9,
        fieldFlags=flags,
    )


def _checkbox_field(c: canvas.Canvas, name: str, label: str, x: float, y: float):
    c.acroForm.checkbox(
        name=name,
        tooltip=label,
        x=x,
        y=y,
        size=12,
        borderColor=NAVY,
        fillColor=CREAM,
        textColor=NAVY,
        borderWidth=1,
        buttonStyle="check",
    )
    c.setFillColor(INK)
    c.setFont("Helvetica", 8.5)
    c.drawString(x + 18, y + 2.5, label)


def build_client_intake_packet(dest: Path) -> None:
    c = canvas.Canvas(str(dest), pagesize=letter)
    c.setTitle("Heritage Health Services LLC — Fillable Client Admission & Intake Packet")
    c.setAuthor("Heritage Health Services LLC")

    # ── PAGE 1: CLIENT DEMOGRAPHICS, PAYER, PHYSICIAN & DPOA ──
    y = _draw_header(c, "CLIENT ADMISSION & INTAKE PACKET", "Section 1: Demographics & Care Team", 1, 4)
    y = _section_bar(c, y, "1. CLIENT / FORWARDHEALTH MEMBER DEMOGRAPHICS")
    _text_field(c, "client_full_name", "Client Full Legal Name", 36, y - 22, 260)
    _text_field(c, "client_medicaid_id", "ForwardHealth Medicaid ID (10-Digit)", 310, y - 22, 140)
    _text_field(c, "client_dob", "Date of Birth (YYYY-MM-DD)", 462, y - 22, 114)
    y -= 48
    _text_field(c, "client_address", "Home Street Address, City, State, ZIP", 36, y - 22, 340)
    _text_field(c, "client_phone", "Primary Telephone", 388, y - 22, 188)
    y -= 48
    _text_field(c, "client_gender", "Gender", 36, y - 22, 110)
    _text_field(c, "client_language", "Primary Language", 158, y - 22, 130)
    _text_field(c, "client_payer", "Medicaid Program / MCO Payer", 300, y - 22, 276)
    y -= 56

    y = _section_bar(c, y, "2. ATTENDING PHYSICIAN & REFERRAL SOURCE")
    _text_field(c, "physician_name", "Attending Physician (MD / DO / NP)", 36, y - 22, 240)
    _text_field(c, "physician_npi", "Physician 10-Digit NPI", 288, y - 22, 120)
    _text_field(c, "physician_fax", "Physician Clinic Fax", 420, y - 22, 156)
    y -= 48
    _text_field(c, "physician_clinic", "Physician Clinic / Health System & Address", 36, y - 22, 300)
    _text_field(c, "referral_source", "Referral Source / Hospital Discharge Planner", 348, y - 22, 228)
    y -= 56

    y = _section_bar(c, y, "3. EMERGENCY CONTACT / LEGAL GUARDIAN / DPOA-HC")
    _text_field(c, "emergency_contact_name", "Emergency Contact / DPOA-HC Full Name", 36, y - 22, 240)
    _text_field(c, "emergency_contact_relation", "Relationship / Legal Authority", 288, y - 22, 150)
    _text_field(c, "emergency_contact_phone", "Telephone", 450, y - 22, 126)
    y -= 48
    _text_field(c, "emergency_contact_email", "Email Address (for Portal & Magic-Link E-Sign)", 36, y - 22, 280)
    _text_field(c, "assigned_rn", "Assigned Supervising RN (Heritage Health)", 328, y - 22, 248)
    y -= 56

    y = _section_bar(c, y, "4. CLINICAL SUMMARY & INITIAL CARE PLAN ALLOCATION")
    _text_field(c, "primary_icd10", "Primary ICD-10-CM Diagnosis", 36, y - 22, 260)
    _text_field(c, "secondary_icd10", "Secondary Diagnoses", 308, y - 22, 268)
    y -= 48
    _text_field(c, "authorized_hours", "Estimated / Authorized Weekly T1019 Hours", 36, y - 22, 170)
    _text_field(c, "authorized_units", "Weekly 15-Min T1019 Units", 218, y - 22, 150)
    _text_field(c, "f2f_encounter_date", "ACA § 6407 Face-to-Face Date", 380, y - 22, 196)
    c.showPage()

    # ── PAGE 2: CLIENT RIGHTS, ADVANCE DIRECTIVES & SERVICE AGREEMENT ──
    y = _draw_header(c, "CLIENT RIGHTS & PERSONAL CARE SERVICE AGREEMENT", "Section 2: Wis. Admin. Code § DHS 105.17(3)", 2, 4)
    y = _section_bar(c, y, "5. WISCONSIN CLIENT RIGHTS & RESPONSIBILITIES ACKNOWLEDGMENT")
    c.setFillColor(INK)
    c.setFont("Helvetica", 8.5)
    c.drawString(36, y - 4, "By checking each box below, the Member or Authorized Representative acknowledges receipt and review of:")
    y -= 24
    _checkbox_field(c, "chk_client_rights", "Wisconsin Client Rights & Responsibilities Handbook (Wis. Admin. Code § DHS 105.17(3))", 40, y)
    y -= 22
    _checkbox_field(c, "chk_grievance", "Agency Grievance & Complaint Escalation Procedure (including Wisconsin DQA Hotline)", 40, y)
    y -= 22
    _checkbox_field(c, "chk_hipaa_npp", "HIPAA Notice of Privacy Practices (45 CFR § 164.520)", 40, y)
    y -= 22
    _checkbox_field(c, "chk_service_agreement", "Consent to Receive Personal Care Services (HCPCS T1019) from Heritage Health Services LLC", 40, y)
    y -= 34

    y = _section_bar(c, y, "6. ADVANCE DIRECTIVES & CODE STATUS DECLARATION")
    _checkbox_field(c, "chk_has_dpoa", "Activated Healthcare Power of Attorney (DPOA-HC) on file", 40, y - 6)
    _checkbox_field(c, "chk_has_living_will", "Wisconsin Living Will / Declaration to Physicians on file", 320, y - 6)
    y -= 26
    _checkbox_field(c, "chk_full_code", "Code Status: FULL CODE (Initiate 911 / CPR)", 40, y - 6)
    _checkbox_field(c, "chk_dnr", "Code Status: DNR (Original Wisconsin DNR Bracelet Verified)", 320, y - 6)
    y -= 48
    _text_field(c, "advance_directive_notes", "Advance Directive / Hospital Preference Notes", 36, y - 34, 540, height=40, multiline=True)
    y -= 62

    y = _section_bar(c, y, "7. PREFERRED PERSONAL CARE SCHEDULE & CAREGIVER PREFERENCES")
    _text_field(c, "preferred_schedule", "Preferred Days & Shift Times (e.g., Mon–Sun 8:00 AM – 12:00 PM)", 36, y - 22, 340)
    _text_field(c, "requested_pcw", "Requested Personal Care Worker (if family/known)", 388, y - 22, 188)
    y -= 56
    _text_field(c, "adl_priorities", "Key ADL & IADL Priorities (Bathing, Dressing, Transfers, Meal Prep, Hygiene)", 36, y - 48, 540, height=54, multiline=True)
    c.showPage()

    # ── PAGE 3: EVV CONSENT & HIPAA ROI (SOUTHEASTERN WISCONSIN HOSPITALS) ──
    y = _draw_header(c, "EVV GPS CONSENT & HIPAA RELEASE OF INFORMATION (ROI)", "Section 3: Cures Act § 12006 & 45 CFR § 164.508", 3, 4)
    y = _section_bar(c, y, "8. 21ST CENTURY CURES ACT § 12006 ELECTRONIC VISIT VERIFICATION (EVV) CONSENT")
    c.setFillColor(INK)
    c.setFont("Helvetica", 8.5)
    c.drawString(36, y - 4, "Wisconsin Medicaid requires Electronic Visit Verification (Sandata Alt-EVV) for all Personal Care (T1019) visits.")
    y -= 24
    _checkbox_field(c, "chk_evv_gps", "I consent to GPS-verified caregiver clock-in and clock-out at my residence for Medicaid EVV compliance.", 40, y)
    y -= 22
    _checkbox_field(c, "chk_evv_attest", "I consent to electronic / digital signature or voice attestation verifying services delivered each shift.", 40, y)
    y -= 36

    y = _section_bar(c, y, "9. HIPAA AUTHORIZATION FOR DISCLOSURE OF HEALTH INFORMATION (F-82009 ALIGNED)")
    _text_field(c, "roi_disclosing_entity", "Disclosing Hospital / Clinic (e.g., Froedtert, Aurora St. Luke's, Ascension, ProHealth)", 36, y - 34, 540, height=38, multiline=True)
    y -= 58
    _text_field(c, "roi_receiving_entity", "Receiving Agency", 36, y - 22, 350)
    _text_field(c, "roi_expiration_date", "ROI Expiration Date (1 Year)", 398, y - 22, 178)
    y -= 44
    _checkbox_field(c, "chk_roi_hp", "History & Physical (H&P) & Problem List", 40, y)
    _checkbox_field(c, "chk_roi_f2f", "ACA § 6407 Face-to-Face Encounter Notes", 310, y)
    y -= 22
    _checkbox_field(c, "chk_roi_meds", "Active Medication List & Allergies", 40, y)
    _checkbox_field(c, "chk_roi_discharge", "Hospital Discharge Summary & Therapy Evals", 310, y)
    y -= 42
    _text_field(c, "roi_purpose", "Purpose of Disclosure", 36, y - 22, 540)
    c.showPage()

    # ── PAGE 4: SAFETY PLAN, MEDICATIONS & SIGNATURES ──
    y = _draw_header(c, "HOME SAFETY PLAN, MEDICATIONS & ADMISSION SIGNATURES", "Section 4: Safety & ESIGN Attestation", 4, 4)
    y = _section_bar(c, y, "10. ACTIVE MEDICATIONS, ALLERGIES & HOME SAFETY PRECAUTIONS")
    _text_field(c, "medications_list", "Active Medications & High-Risk Alerts (e.g., Anticoagulants / Insulin)", 36, y - 54, 540, height=60, multiline=True)
    y -= 82
    _text_field(c, "allergies", "Known Drug / Food / Environmental Allergies", 36, y - 22, 260)
    _text_field(c, "dme_equipment", "DME / Mobility Aids (Walker, Gait Belt, Shower Bench)", 308, y - 22, 268)
    y -= 58
    _text_field(c, "safety_emergency_plan", "Home Safety Precautions & Emergency Evacuation Plan", 36, y - 48, 540, height=54, multiline=True)
    y -= 78

    y = _section_bar(c, y, "11. ELECTRONIC / WET SIGNATURES & AGENCY ATTESTATION")
    c.setFillColor(INK)
    c.setFont("Helvetica", 8.2)
    c.drawString(36, y - 4, "I certify that the information above is accurate and consent to admission under Heritage Health Services LLC.")
    y -= 36
    _text_field(c, "client_signature", "Client or Legal Representative Signature (/s/ or wet)", 36, y - 22, 360)
    _text_field(c, "client_signature_date", "Date Signed", 408, y - 22, 168)
    y -= 52
    _text_field(c, "client_printed_name", "Printed Name & Relationship (if Representative)", 36, y - 22, 540)
    y -= 56
    _text_field(c, "rn_signature", "Supervising RN Signature (Heritage Health Services LLC)", 36, y - 22, 360)
    _text_field(c, "rn_signature_date", "RN Date Signed", 408, y - 22, 168)
    y -= 52
    _text_field(c, "rn_license_no", "Wisconsin RN License Number", 36, y - 22, 240)
    _text_field(c, "agency_npi", "Agency NPI / Medicaid Provider #", 288, y - 22, 288)
    c.save()


def build_pcw_onboarding_packet(dest: Path) -> None:
    c = canvas.Canvas(str(dest), pagesize=letter)
    c.setTitle("Heritage Health Services LLC — Fillable PCW Onboarding & HR Packet")
    c.setAuthor("Heritage Health Services LLC")

    # ── PAGE 1: PCW DEMOGRAPHICS & EMPLOYMENT ──
    y = _draw_header(c, "PERSONAL CARE WORKER (PCW) ONBOARDING & HR PACKET", "Section 1: Applicant Profile & Employment", 1, 4)
    y = _section_bar(c, y, "1. PERSONAL CARE WORKER (PCW) DEMOGRAPHICS")
    _text_field(c, "pcw_full_name", "Applicant Full Legal Name", 36, y - 22, 260)
    _text_field(c, "pcw_dob", "Date of Birth (YYYY-MM-DD)", 308, y - 22, 130)
    _text_field(c, "pcw_ssn_last4", "SSN (Last 4 / Masked)", 450, y - 22, 126)
    y -= 48
    _text_field(c, "pcw_address", "Residential Street Address, City, State, ZIP", 36, y - 22, 340)
    _text_field(c, "pcw_phone", "Mobile Telephone (for Sandata EVV)", 388, y - 22, 188)
    y -= 48
    _text_field(c, "pcw_email", "Email Address", 36, y - 22, 270)
    _text_field(c, "pcw_emergency_contact", "Emergency Contact Name & Phone", 318, y - 22, 258)
    y -= 56

    y = _section_bar(c, y, "2. EMPLOYMENT TERMS & CLIENT ASSIGNMENT")
    _text_field(c, "pcw_position", "Position Title", 36, y - 22, 220)
    _text_field(c, "pcw_start_date", "Hire / Anticipated Start Date", 268, y - 22, 140)
    _text_field(c, "pcw_hourly_rate", "Hourly Pay Rate ($/hr)", 420, y - 22, 156)
    y -= 48
    _text_field(c, "pcw_assigned_client", "Assigned Client Name(s) & Medicaid ID", 36, y - 22, 310)
    _text_field(c, "pcw_employer", "Employer Agency", 358, y - 22, 218)
    y -= 42
    _checkbox_field(c, "chk_valid_dl", "Valid Wisconsin Driver's License Verified", 40, y)
    _checkbox_field(c, "chk_auto_ins", "Active Auto Liability Insurance on File", 310, y)
    y -= 24
    _checkbox_field(c, "chk_cpr_firstaid", "CPR / First Aid Certification Current", 40, y)
    _checkbox_field(c, "chk_tb_screen", "Baseline TB Screening Completed", 310, y)
    c.showPage()

    # ── PAGE 2: WISCONSIN CAREGIVER BID (F-00180 / DHS 12 ALIGNED) ──
    y = _draw_header(c, "WISCONSIN CAREGIVER BACKGROUND DISCLOSURE (BID)", "Section 2: Wis. Stat. § 50.065 & DHS 12", 2, 4)
    y = _section_bar(c, y, "3. STATUTORY BACKGROUND INFORMATION DISCLOSURE QUESTIONS")
    c.setFillColor(INK)
    c.setFont("Helvetica", 8.3)
    c.drawString(36, y - 4, "Check the box that accurately answers each statutory disclosure question required before client placement:")
    y -= 24
    _checkbox_field(c, "chk_bid_no_charges", "NO pending criminal charges against me in any jurisdiction", 40, y)
    y -= 22
    _checkbox_field(c, "chk_bid_no_convictions", "NO criminal convictions (felony or misdemeanor) in Wisconsin or any other state", 40, y)
    y -= 22
    _checkbox_field(c, "chk_bid_no_misconduct", "NO finding of client/patient abuse, neglect, or misappropriation on the WI Caregiver Registry", 40, y)
    y -= 22
    _checkbox_field(c, "chk_bid_no_license_action", "NO denial, restriction, or revocation of a healthcare credential or license", 40, y)
    y -= 44
    _text_field(c, "bid_explanation", "If any box above is unchecked, explain offenses, dates, and jurisdictions:", 36, y - 54, 540, height=60, multiline=True)
    y -= 82

    y = _section_bar(c, y, "4. AGENCY VERIFICATION & EXCLUSION CLEARANCES (HR USE)")
    _text_field(c, "bid_doj_status", "WI DOJ WORCS Status", 36, y - 22, 165)
    _text_field(c, "bid_oig_sam_status", "OIG LEIE / SAM.gov Status", 213, y - 22, 175)
    _text_field(c, "bid_clearance_date", "Clearance Verified Date", 400, y - 22, 176)
    c.showPage()

    # ── PAGE 3: DIRECT DEPOSIT, W-4 / WT-4 & I-9 SUMMARY ──
    y = _draw_header(c, "PAYROLL DIRECT DEPOSIT, TAX WITHHOLDING & I-9 VERIFICATION", "Section 3: Payroll & Employment Eligibility", 3, 4)
    y = _section_bar(c, y, "5. DIRECT DEPOSIT AUTHORIZATION")
    _text_field(c, "bank_name", "Financial Institution / Bank Name", 36, y - 22, 260)
    _text_field(c, "bank_routing", "9-Digit ABA Routing Number", 308, y - 22, 125)
    _text_field(c, "bank_account", "Account Number", 445, y - 22, 131)
    y -= 36
    _checkbox_field(c, "chk_checking", "Checking Account", 40, y)
    _checkbox_field(c, "chk_savings", "Savings Account", 200, y)
    _checkbox_field(c, "chk_dd_authorize", "I authorize Heritage Health Services LLC to deposit net payroll electronically.", 340, y)
    y -= 34

    y = _section_bar(c, y, "6. FEDERAL W-4 & WISCONSIN WT-4 TAX SUMMARY")
    _text_field(c, "tax_filing_status", "Filing Status (Single / Married / Head of Household)", 36, y - 22, 260)
    _text_field(c, "tax_wi_exemptions", "WI WT-4 Exemptions", 308, y - 22, 120)
    _text_field(c, "tax_extra_withholding", "Extra Withholding ($/pay period)", 440, y - 22, 136)
    y -= 56

    y = _section_bar(c, y, "7. FORM I-9 EMPLOYMENT ELIGIBILITY DOCUMENT RECORD")
    _text_field(c, "i9_doc_title", "Document Title (List A or List B + C)", 36, y - 22, 260)
    _text_field(c, "i9_issuing_authority", "Issuing Authority", 308, y - 22, 268)
    y -= 48
    _text_field(c, "i9_doc_number", "Document Number", 36, y - 22, 260)
    _text_field(c, "i9_expiration_date", "Expiration Date (if any)", 308, y - 22, 268)
    c.showPage()

    # ── PAGE 4: COMPETENCY, HIPAA, EVV & SIGNATURES ──
    y = _draw_header(c, "CLINICAL COMPETENCY, HIPAA & EVV COMPLIANCE ATTESTATION", "Section 4: Training & Signatures", 4, 4)
    y = _section_bar(c, y, "8. PERSONAL CARE WORKER TRAINING & COMPLIANCE ATTESTATIONS (WI DHS 105.17)")
    y -= 8
    _checkbox_field(c, "chk_comp_adls", "Competency verified in Bathing, Dressing, Hygiene, Transfers, Gait Belt & Fall Prevention", 40, y)
    y -= 22
    _checkbox_field(c, "chk_comp_infection", "Completed Universal Precautions, Hand Hygiene & Bloodborne Pathogens Training", 40, y)
    y -= 22
    _checkbox_field(c, "chk_comp_hipaa", "Signed HIPAA Confidentiality & PHI Protection Agreement (45 CFR § 164.312)", 40, y)
    y -= 22
    _checkbox_field(c, "chk_comp_evv", "Trained on Sandata Mobile EVV GPS Clock-In/Out & Task Attestation (21st Century Cures Act)", 40, y)
    y -= 22
    _checkbox_field(c, "chk_comp_abuse", "Completed Mandatory Abuse, Neglect & Misappropriation Reporting Training", 40, y)
    y -= 42

    y = _section_bar(c, y, "9. EMPLOYEE & SUPERVISING RN / HR SIGNATURES")
    c.setFillColor(INK)
    c.setFont("Helvetica", 8.2)
    c.drawString(36, y - 4, "I attest that all information in this PCW Onboarding Packet is true and complete under penalty of Wis. Stat. § 50.065.")
    y -= 36
    _text_field(c, "pcw_signature", "Personal Care Worker (PCW) Signature (/s/ or wet)", 36, y - 22, 360)
    _text_field(c, "pcw_signature_date", "Date Signed", 408, y - 22, 168)
    y -= 56
    _text_field(c, "hr_rn_signature", "Supervising RN / HR Verifier Signature (Heritage Health Services LLC)", 36, y - 22, 360)
    _text_field(c, "hr_rn_signature_date", "Date Verified", 408, y - 22, 168)
    y -= 52
    _text_field(c, "hr_rn_license", "Verifier RN License / HR Title", 36, y - 22, 260)
    _text_field(c, "agency_npi", "Agency NPI / Provider Number", 308, y - 22, 268)
    c.save()


def main() -> None:
    targets = [
        Path("/mnt/storage/xibalba/Projects/worktrees/personal-care-agency-os/openui-gaia/packages/clinical-core/clinical_core/templates/forms"),
        Path("/mnt/storage/xibalba/Projects/worktrees/personal-care-agency-os/openui-gaia/prototypes/forms"),
        Path("/mnt/storage/xibalba/Projects/worktrees/personal-care-agency-os/openui-gaia/docs"),
        Path("/home/xibalba/Projects/personal-care-agency-os/packages/clinical-core/clinical_core/templates/forms"),
        Path("/home/xibalba/Projects/personal-care-agency-os/docs"),
    ]
    primary = targets[0]
    primary.mkdir(parents=True, exist_ok=True)
    client_pdf = primary / "heritage_client_intake_packet.pdf"
    pcw_pdf = primary / "heritage_pcw_onboarding_packet.pdf"

    build_client_intake_packet(client_pdf)
    build_pcw_onboarding_packet(pcw_pdf)

    for d in targets[1:]:
        d.mkdir(parents=True, exist_ok=True)
        shutil.copy2(client_pdf, d / client_pdf.name)
        shutil.copy2(pcw_pdf, d / pcw_pdf.name)

    import pypdf
    for p in (client_pdf, pcw_pdf):
        r = pypdf.PdfReader(str(p))
        print(f"Generated {p.name}: {len(r.pages)} pages, {len(r.get_fields() or {})} fillable AcroForm fields, {p.stat().st_size} bytes")


if __name__ == "__main__":
    main()
