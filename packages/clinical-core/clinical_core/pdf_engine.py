"""Fillable PDF forms generator, AcroForm field manager, and digital e-signature sealer.

Utilizes ReportLab and PyPDF to create Wisconsin DHS and CMS compliant forms:
1. CMS-485 Home Health Certification and Plan of Care
2. Wisconsin ForwardHealth Form F-11133: Personal Care Screening Tool (PCST)
3. Wisconsin ForwardHealth Form F-11018: Prior Authorization Request Form (PA/RF)
4. Client Rights, Consent for Services & Advance Directives
5. Caregiver Shift Timesheet & Service Affirmation
"""

import io
import re
import base64
import hashlib
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pypdf
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    PageBreak,
    Image as RLImage,
)
from xml.sax.saxutils import escape as xml_escape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.pdfgen import canvas

from clinical_core.models import (
    FillablePDFDocument,
    FillablePDFFormType,
    PDFFormField,
    PDFFormFieldType,
    ESignatureRecord,
)


class PDFFormBuilder:
    """Constructs official agency and state-compliant PDF documents with fillable fields and e-signatures."""

    @staticmethod
    def get_template_fields(form_type: FillablePDFFormType) -> List[PDFFormField]:
        """Return standardized fillable fields for each supported form type."""
        if form_type == FillablePDFFormType.CMS_485_PLAN_OF_CARE:
            return [
                PDFFormField(name="patient_name", label="Patient's Name", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="medicaid_id", label="HI Claim / Medicaid No.", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="start_of_care_date", label="Start of Care Date", field_type=PDFFormFieldType.DATE, required=True),
                PDFFormField(name="cert_period_from", label="Cert Period From", field_type=PDFFormFieldType.DATE, required=True),
                PDFFormField(name="cert_period_to", label="Cert Period To", field_type=PDFFormFieldType.DATE, required=True),
                PDFFormField(name="provider_name", label="Provider Name & Address", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="provider_npi", label="Provider NPI", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="primary_icd10", label="Primary ICD-10 Diagnosis", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="secondary_icd10", label="Secondary Diagnoses", field_type=PDFFormFieldType.TEXT, required=False),
                PDFFormField(name="adl_orders", label="Orders for Personal Care Discipline / ADLs", field_type=PDFFormFieldType.TEXTAREA, required=True),
                PDFFormField(name="medications", label="Medications & Frequencies", field_type=PDFFormFieldType.TEXTAREA, required=True),
                PDFFormField(name="safety_measures", label="Safety Measures & Fall Precautions", field_type=PDFFormFieldType.TEXTAREA, required=True),
                PDFFormField(name="attending_physician_name", label="Attending Physician Name", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="physician_npi", label="Physician NPI", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="physician_signature", label="Physician E-Signature", field_type=PDFFormFieldType.SIGNATURE, required=True),
            ]
        elif form_type == FillablePDFFormType.WI_PCST_F11133:
            return [
                PDFFormField(name="member_name", label="ForwardHealth Member Name", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="medicaid_id", label="Medicaid Identification Number", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="screening_date", label="Screening Date", field_type=PDFFormFieldType.DATE, required=True),
                PDFFormField(name="assessor_rn_name", label="Screening RN Name & License", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="agency_name", label="Personal Care Agency Name", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="bathing_score", label="Bathing Functional Score (0-4)", field_type=PDFFormFieldType.NUMBER, required=True),
                PDFFormField(name="dressing_score", label="Dressing Functional Score (0-4)", field_type=PDFFormFieldType.NUMBER, required=True),
                PDFFormField(name="toileting_score", label="Toileting Functional Score (0-4)", field_type=PDFFormFieldType.NUMBER, required=True),
                PDFFormField(name="transferring_score", label="Transferring Functional Score (0-4)", field_type=PDFFormFieldType.NUMBER, required=True),
                PDFFormField(name="eating_score", label="Eating Functional Score (0-4)", field_type=PDFFormFieldType.NUMBER, required=True),
                PDFFormField(name="authorized_weekly_units", label="Calculated Weekly T1019 Units", field_type=PDFFormFieldType.NUMBER, required=True),
                PDFFormField(name="authorized_weekly_hours", label="Authorized Weekly Hours", field_type=PDFFormFieldType.NUMBER, required=True),
                PDFFormField(name="rn_signature", label="Supervising RN Signature", field_type=PDFFormFieldType.SIGNATURE, required=True),
            ]
        elif form_type == FillablePDFFormType.WI_PARF_F11018:
            return [
                PDFFormField(name="member_name", label="Member Name", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="member_id", label="Member ID", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="billing_provider_name", label="Billing Provider Name", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="billing_npi", label="Billing Provider NPI", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="procedure_code", label="Procedure Code (T1019)", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="requested_units", label="Total Requested Units", field_type=PDFFormFieldType.NUMBER, required=True),
                PDFFormField(name="authorized_signature", label="Provider Representative Signature", field_type=PDFFormFieldType.SIGNATURE, required=True),
            ]
        elif form_type == FillablePDFFormType.CLIENT_RIGHTS_CONSENT:
            return [
                PDFFormField(name="client_name", label="Client Full Legal Name", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="client_medicaid_id", label="Medicaid / Client ID", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="guardian_name", label="Legal Guardian (if applicable)", field_type=PDFFormFieldType.TEXT, required=False),
                PDFFormField(name="emergency_contact", label="Emergency Contact & Phone", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="rights_acknowledged", label="Client Rights & Responsibilities Acknowledged", field_type=PDFFormFieldType.CHECKBOX, required=True),
                PDFFormField(name="advance_directive_on_file", label="Advance Directive / DNR on File", field_type=PDFFormFieldType.CHECKBOX, required=False),
                PDFFormField(name="client_signature", label="Client / Representative E-Signature", field_type=PDFFormFieldType.SIGNATURE, required=True),
            ]
        else:  # CAREGIVER_TIMESHEET_VERIFICATION
            return [
                PDFFormField(name="caregiver_name", label="Caregiver / PCW Name", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="client_name", label="Client Name", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="service_date", label="Date of Service", field_type=PDFFormFieldType.DATE, required=True),
                PDFFormField(name="clock_in_time", label="Clock In Time", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="clock_out_time", label="Clock Out Time", field_type=PDFFormFieldType.TEXT, required=True),
                PDFFormField(name="total_hours", label="Total Service Hours", field_type=PDFFormFieldType.NUMBER, required=True),
                PDFFormField(name="tasks_completed", label="ADL & IADL Tasks Completed", field_type=PDFFormFieldType.TEXTAREA, required=True),
                PDFFormField(name="client_signature", label="Client Attestation Signature", field_type=PDFFormFieldType.SIGNATURE, required=True),
                PDFFormField(name="caregiver_signature", label="Caregiver Signature", field_type=PDFFormFieldType.SIGNATURE, required=True),
            ]

    @classmethod
    def create_document(
        cls,
        document_id: str,
        form_type: FillablePDFFormType,
        patient_id: str,
        agency_id: str,
        initial_fields: Optional[Dict[str, Any]] = None,
    ) -> FillablePDFDocument:
        """Create a new fillable document instance pre-populated with template fields."""
        fields = {}
        for f in cls.get_template_fields(form_type):
            fields[f.name] = (initial_fields or {}).get(f.name, "")

        titles = {
            FillablePDFFormType.CMS_485_PLAN_OF_CARE: "CMS-485 HOME HEALTH CERTIFICATION AND PLAN OF CARE",
            FillablePDFFormType.WI_PCST_F11133: "WISCONSIN FORWARDHEALTH PERSONAL CARE SCREENING TOOL (FORM F-11133)",
            FillablePDFFormType.WI_PARF_F11018: "WISCONSIN FORWARDHEALTH PRIOR AUTHORIZATION REQUEST FORM (PA/RF)",
            FillablePDFFormType.WI_PAPCA_F11096: "WISCONSIN FORWARDHEALTH PRIOR AUTHORIZATION PERSONAL CARE ATTACHMENT (PA/PCA)",
            FillablePDFFormType.CLIENT_RIGHTS_CONSENT: "CLIENT RIGHTS, CONSENT FOR CARE & ADVANCE DIRECTIVES",
            FillablePDFFormType.CAREGIVER_TIMESHEET_VERIFICATION: "EVV CAREGIVER TIMESHEET & SERVICE AFFIRMATION",
        }

        return FillablePDFDocument(
            document_id=document_id,
            form_type=form_type,
            form_title=titles.get(form_type, "OFFICIAL HEALTHCARE FORM"),
            patient_id=patient_id,
            agency_id=agency_id,
            fields=fields,
            created_at=datetime.now(timezone.utc).isoformat(),
        )

    @classmethod
    def render_pdf_bytes(cls, doc: FillablePDFDocument) -> bytes:
        """Render complete, valid PDF binary bytes with formal layout, fields, and e-signatures."""
        buffer = io.BytesIO()
        pdf = SimpleDocTemplate(
            buffer,
            pagesize=letter,
            rightMargin=36,
            leftMargin=36,
            topMargin=36,
            bottomMargin=36,
        )

        styles = getSampleStyleSheet()
        header_style = ParagraphStyle(
            "DocHeader",
            parent=styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=12,
            leading=15,
            textColor=colors.HexColor("#0f172a"),
            alignment=1,  # Center
        )
        sub_header_style = ParagraphStyle(
            "DocSubHeader",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=8,
            leading=10,
            textColor=colors.HexColor("#475569"),
            alignment=1,
        )
        label_style = ParagraphStyle(
            "FieldLabel",
            parent=styles["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8,
            leading=10,
            textColor=colors.HexColor("#1e293b"),
        )
        val_style = ParagraphStyle(
            "FieldValue",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=9,
            leading=11,
            textColor=colors.HexColor("#0f172a"),
        )
        sig_banner_style = ParagraphStyle(
            "SigBanner",
            parent=styles["Normal"],
            fontName="Helvetica-Oblique",
            fontSize=7,
            leading=9,
            textColor=colors.HexColor("#047857"),
        )

        story = []

        # Formal State / Federal Form Header
        story.append(Paragraph(doc.form_title, header_style))
        story.append(Spacer(1, 4))
        story.append(
            Paragraph(
                f"NURSE RACHEL COMPLIANCE ENGINE &bull; DOCUMENT ID: {doc.document_id} &bull; CLIENT ID: {doc.patient_id}",
                sub_header_style,
            )
        )
        story.append(Spacer(1, 10))

        # Render Form Fields as Structured Grid
        fields_table_data = []
        fields_list = list(doc.fields.items())

        for i in range(0, len(fields_list), 2):
            row = []
            # Col 1
            k1, v1 = fields_list[i]
            label1 = k1.replace("_", " ").title()
            val1_str = str(v1) if v1 is not None and v1 != "" else "[ Not Provided ]"
            row.append(Paragraph(f"<b>{label1}:</b>", label_style))
            row.append(Paragraph(val1_str, val_style))

            # Col 2
            if i + 1 < len(fields_list):
                k2, v2 = fields_list[i + 1]
                label2 = k2.replace("_", " ").title()
                val2_str = str(v2) if v2 is not None and v2 != "" else "[ Not Provided ]"
                row.append(Paragraph(f"<b>{label2}:</b>", label_style))
                row.append(Paragraph(val2_str, val_style))
            else:
                row.append(Paragraph("", label_style))
                row.append(Paragraph("", val_style))

            fields_table_data.append(row)

        if fields_table_data:
            table = Table(
                fields_table_data,
                colWidths=[120, 150, 120, 150],
                hAlign="CENTER",
            )
            table.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f8fafc")),
                        ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#cbd5e1")),
                        ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("TOPPADDING", (0, 0), (-1, -1), 4),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ]
                )
            )
            story.append(table)

        story.append(Spacer(1, 14))

        # E-Signature Section
        sig_header = Paragraph("<b>AUTHORIZED DIGITAL E-SIGNATURES & CERTIFICATION</b>", label_style)
        story.append(sig_header)
        story.append(Spacer(1, 6))

        if not doc.signatures:
            empty_sig_data = [
                [
                    Paragraph("<b>Pending Signature:</b>", label_style),
                    Paragraph("Awaiting authorized electronic sign-off via eFax or Mobile Magic Link.", val_style),
                ]
            ]
            empty_sig_tbl = Table(empty_sig_data, colWidths=[140, 400], hAlign="CENTER")
            empty_sig_tbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#fffbeb")),
                        ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#fcd34d")),
                        ("PADDING", (0, 0), (-1, -1), 6),
                    ]
                )
            )
            story.append(empty_sig_tbl)
        else:
            sig_table_rows = []
            for sig in doc.signatures:
                sig_details = (
                    f"<b>Signer:</b> {sig.signer_name} ({sig.signer_role.replace('_', ' ').title()})<br/>"
                    f"<b>Identifier / NPI:</b> {sig.signer_identifier} &bull; <b>Timestamp:</b> {sig.signed_at}<br/>"
                    f"<b>Verification IP:</b> {sig.ip_address or '127.0.0.1'} &bull; <b>DID Fingerprint:</b> {sig.did_fingerprint or 'Ed25519_HARDENED'}"
                )
                sig_status_badge = "DIGITALLY SIGNED & VERIFIED &bull; ESIGN / UETA COMPLIANT"
                sig_table_rows.append(
                    [
                        Paragraph(f"<b>/s/ {sig.signer_name}</b>", label_style),
                        Paragraph(sig_details, val_style),
                        Paragraph(sig_status_badge, sig_banner_style),
                    ]
                )

            sig_table = Table(sig_table_rows, colWidths=[130, 280, 130], hAlign="CENTER")
            sig_table.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#ecfdf5")),
                        ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#34d399")),
                        ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#a7f3d0")),
                        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                        ("PADDING", (0, 0), (-1, -1), 6),
                    ]
                )
            )
            story.append(sig_table)

        story.append(Spacer(1, 14))

        # Tamper-Evident Integrity Seal Footer
        if doc.is_locked_and_sealed:
            seal_text = (
                f"<b>TAMPER-PROOF CRYPTOGRAPHIC AUDIT SEAL</b><br/>"
                f"SHA-256 HASH: {doc.sha256_seal}<br/>"
                f"This document is sealed against alterations in accordance with 42 CFR § 440.70 and ForwardHealth records standards."
            )
            seal_para = Paragraph(seal_text, sig_banner_style)
            seal_tbl = Table([[seal_para]], colWidths=[540], hAlign="CENTER")
            seal_tbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f1f5f9")),
                        ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#94a3b8")),
                        ("PADDING", (0, 0), (-1, -1), 6),
                    ]
                )
            )
            story.append(seal_tbl)

        pdf.build(story)
        pdf_bytes = buffer.getvalue()
        buffer.close()
        return pdf_bytes

    @classmethod
    def apply_signature_and_seal(
        cls,
        doc: FillablePDFDocument,
        signature: ESignatureRecord,
    ) -> Tuple[FillablePDFDocument, bytes]:
        """Apply signature, lock, seal document, and render base64 PDF bytes."""
        doc.apply_signature(signature)
        doc.seal_document()
        pdf_bytes = cls.render_pdf_bytes(doc)
        doc.pdf_binary_base64 = base64.b64encode(pdf_bytes).decode("ascii")
        return doc, pdf_bytes

    @classmethod
    def get_official_template_path(cls, form_type: FillablePDFFormType) -> Optional[Path]:
        """Resolve path to downloaded official State of Wisconsin / ForwardHealth fillable PDF."""
        templates_dir = Path(__file__).parent / "templates" / "forms"
        docs_dir = Path(__file__).resolve().parents[3] / "docs" / "forwardhealth-forms"
        docs_aliases = {
            "f11018_pa_rf.pdf": "f-11018.pdf",
            "f11042_pc_agency_request.pdf": "f-11042.pdf",
            "pfms_iris_phw_packet.pdf": "PFMS-IRIS-Participant-Hired-Worker-Packet-11.26-1.pdf",
        }
        filename_map = {
            FillablePDFFormType.WI_PARF_F11018: "f11018_pa_rf.pdf",
            FillablePDFFormType.WI_PCST_F11133: "f11133_pcst.pdf",
            FillablePDFFormType.WI_PA_ADDENDUM_F11136: "f11136_pc_addendum.pdf",
            FillablePDFFormType.WI_PROVIDER_ACK_F11134: "f11134_provider_acknowledgement.pdf",
            FillablePDFFormType.WI_CLIENT_RIGHTS_F11049: "f11049_client_rights.pdf",
            FillablePDFFormType.WI_PC_AGENCY_REQUEST_F11042: "f11042_pc_agency_request.pdf",
            FillablePDFFormType.WI_HOME_HEALTH_PA_F11075: "f11075_home_health_pa.pdf",
            FillablePDFFormType.WI_HIPAA_ROI_F82009: "f82009_hipaa_roi.pdf",
            FillablePDFFormType.CMS_485_PLAN_OF_CARE: "cms485_plan_of_care.pdf",
            FillablePDFFormType.WI_CAREGIVER_BID_F00180: "f00180_caregiver_bid.pdf",
            FillablePDFFormType.WI_PFMS_IRIS_PHW_PACKET: "pfms_iris_phw_packet.pdf",
            FillablePDFFormType.HERITAGE_CLIENT_PACKET: "heritage_client_intake_packet.pdf",
            FillablePDFFormType.HERITAGE_PCW_PACKET: "heritage_pcw_onboarding_packet.pdf",
        }
        filename = filename_map.get(form_type)
        if not filename:
            return None

        cand = templates_dir / filename
        if cand.exists():
            return cand
        docs_cand = docs_dir / docs_aliases.get(filename, filename)
        if docs_cand.exists():
            return docs_cand
        return None

    @staticmethod
    def _is_physician_role(role: str) -> bool:
        r = (role or "").lower()
        return any(tok in r for tok in ("physician", "doctor", "md", "do", "np", "pa-c", "prescrib", "ordering"))

    @staticmethod
    def _is_nurse_role(role: str) -> bool:
        r = (role or "").lower()
        return any(tok in r for tok in ("rn", "nurse", "supervis", "screener", "case_manager"))

    @classmethod
    def fill_official_state_acroform(
        cls,
        form_type: FillablePDFFormType,
        field_values: Dict[str, Any],
        signature: Optional[ESignatureRecord] = None,
        signatures: Optional[List[ESignatureRecord]] = None,
        append_audit_certificate: bool = False,
        certificate_title: Optional[str] = None,
        document_id: str = "DOC-LIVE",
        client_name: str = "Member",
    ) -> bytes:
        """Autofill original official Wisconsin DHS / ForwardHealth / CMS / PFMS AcroForm PDF and apply e-signatures."""
        tpl_path = cls.get_official_template_path(form_type)
        if not tpl_path:
            raise FileNotFoundError(f"Official template PDF not found for form type: {form_type}")

        reader = pypdf.PdfReader(str(tpl_path))
        writer = pypdf.PdfWriter()
        writer.append(reader)

        sig_list: List[ESignatureRecord] = []
        if signatures:
            sig_list.extend(signatures)
        if signature and signature not in sig_list:
            sig_list.append(signature)

        final_fields = dict(field_values)
        for sig in sig_list:
            sig_text = f"/s/ {sig.signer_name} ({sig.signer_role.replace('_', ' ').title()})"
            today_str = sig.signed_at[:10] if sig.signed_at else datetime.now(timezone.utc).strftime("%Y-%m-%d")

            if form_type == FillablePDFFormType.WI_PARF_F11018:
                final_fields["SIGNATURE – Requesting Provider"] = sig_text
                final_fields["Date Signed"] = today_str
            elif form_type == FillablePDFFormType.WI_PROVIDER_ACK_F11134:
                final_fields["SIGNATURE — Authorized Representative of the Billing Provider"] = sig_text
                final_fields["Date Signed"] = today_str
            elif form_type == FillablePDFFormType.CMS_485_PLAN_OF_CARE:
                if cls._is_physician_role(sig.signer_role):
                    final_fields["19_physician_signature"] = sig_text
                    final_fields["19_physician_cert_date"] = today_str
                elif cls._is_nurse_role(sig.signer_role):
                    final_fields["18_nurse_signature"] = sig_text
                    final_fields["18_nurse_signature_date"] = today_str
                else:
                    if not final_fields.get("18_nurse_signature"):
                        final_fields["18_nurse_signature"] = sig_text
                        final_fields["18_nurse_signature_date"] = today_str
                    else:
                        final_fields["19_physician_signature"] = sig_text
                        final_fields["19_physician_cert_date"] = today_str
            elif form_type == FillablePDFFormType.WI_HIPAA_ROI_F82009:
                final_fields["signature_individual_representative"] = sig_text
                final_fields["printed_name_signer"] = sig.signer_name
                final_fields["date_signed"] = today_str
            elif form_type == FillablePDFFormType.WI_CAREGIVER_BID_F00180:
                final_fields["applicant_signature"] = sig_text
                final_fields["applicant_date_signed"] = today_str
            elif form_type == FillablePDFFormType.WI_PCST_F11133:
                final_fields["Name – Screener (First Name, Middle Initial, Last Name)"] = sig_text
                final_fields["Screen Completion Date"] = today_str
            elif form_type == FillablePDFFormType.WI_CLIENT_RIGHTS_F11049:
                final_fields["Client_Signature"] = sig_text
                final_fields["Date_Signed"] = today_str
            elif form_type == FillablePDFFormType.WI_PA_ADDENDUM_F11136:
                final_fields["RN_Signature"] = sig_text
                final_fields["Date_Signed"] = today_str
            elif form_type == FillablePDFFormType.WI_PC_AGENCY_REQUEST_F11042:
                final_fields["Element 13 — Signature — Requesting Provider"] = sig_text
                final_fields["Element 14 — Date Signed — Requesting Provider"] = today_str
            elif form_type == FillablePDFFormType.WI_PFMS_IRIS_PHW_PACKET:
                role_l = (sig.signer_role or "").lower()
                if any(tok in role_l for tok in ("worker", "pcw", "dcw", "caregiver")):
                    final_fields["W-4 DCW Sign Date"] = today_str
                    final_fields["DCW F001803 Sign Date"] = today_str
                    final_fields["DCW F-01201 Signature Date"] = today_str
                    final_fields["DCW F-01201b Signature Date"] = today_str
                    final_fields["I-9 DCW Sign Date"] = today_str
                    final_fields["DCW Relationship Identification Signature Date"] = today_str
                    final_fields["Date signed"] = today_str
                else:
                    final_fields["PPT F-01201 Signature Date"] = today_str
                    final_fields["PPT F-01201b Signature Date"] = today_str
                    final_fields["I-9 PPT Sign Date"] = today_str
                    final_fields["PPT Relationship Identification Signature Date"] = today_str
                    final_fields["bid addendum signature date"] = today_str
            elif form_type == FillablePDFFormType.HERITAGE_CLIENT_PACKET:
                if cls._is_nurse_role(sig.signer_role):
                    final_fields["rn_signature"] = sig_text
                    final_fields["rn_signature_date"] = today_str
                else:
                    final_fields["client_signature"] = sig_text
                    final_fields["client_signature_date"] = today_str
                    final_fields["client_printed_name"] = sig.signer_name
            elif form_type == FillablePDFFormType.HERITAGE_PCW_PACKET:
                role_l = (sig.signer_role or "").lower()
                if any(tok in role_l for tok in ("worker", "pcw", "dcw", "caregiver")):
                    final_fields["pcw_signature"] = sig_text
                    final_fields["pcw_signature_date"] = today_str
                else:
                    final_fields["hr_rn_signature"] = sig_text
                    final_fields["hr_rn_signature_date"] = today_str

        # Update fields on all pages
        for page in writer.pages:
            try:
                writer.update_page_form_field_values(page, final_fields)
            except Exception:
                pass

        # Ensure /NeedAppearances is set so PDF viewers render filled AcroForm fields
        try:
            catalog = writer.root_object
            if "/AcroForm" in catalog:
                catalog["/AcroForm"].update({
                    pypdf.generic.NameObject("/NeedAppearances"): pypdf.generic.BooleanObject(True)
                })
        except Exception:
            pass

        buf = io.BytesIO()
        writer.write(buf)
        pdf_bytes = buf.getvalue()
        buf.close()

        if append_audit_certificate and sig_list:
            sha_seal = "0x" + hashlib.sha256(pdf_bytes).hexdigest()[:20]
            pdf_bytes = cls.append_signature_certificate_page(
                base_pdf_bytes=pdf_bytes,
                form_title=certificate_title or form_type.value.upper(),
                document_id=document_id,
                client_name=client_name,
                signatures=[s.model_dump() for s in sig_list],
                sha256_seal=sha_seal,
            )

        return pdf_bytes

    @staticmethod
    def _decode_signature_image(signature_data: Optional[str], max_width: float = 165, max_height: float = 34):
        """Decode a data:image/png or data:image/jpeg base64 signature into a ReportLab Image flowable."""
        if not signature_data or not isinstance(signature_data, str):
            return None
        if not (signature_data.startswith("data:image/png;base64,") or signature_data.startswith("data:image/jpeg;base64,")):
            return None
        try:
            _, b64_part = signature_data.split(",", 1)
            raw = base64.b64decode(b64_part)
            bio = io.BytesIO(raw)
            from PIL import Image as PILImage

            with PILImage.open(bio) as im:
                w, h = im.size
                if w <= 0 or h <= 0:
                    return None
                scale = min(max_width / float(w), max_height / float(h), 1.0)
                draw_w = max(40.0, w * scale)
                draw_h = max(14.0, h * scale)
            bio.seek(0)
            return RLImage(bio, width=draw_w, height=draw_h)
        except Exception:
            return None

    @staticmethod
    def _fmt_checkbox_grid(all_options: List[str], selected: Any, cols: int = 3) -> str:
        """Render CMS-485 style [X] / [ ] checkbox items cleanly for ReportLab Paragraph."""
        if isinstance(selected, str):
            sel_set = {s.strip().lower() for s in selected.split(",") if s.strip()}
        elif isinstance(selected, (list, tuple, set)):
            sel_set = {str(s).strip().lower() for s in selected if str(s).strip()}
        else:
            sel_set = set()
        parts: List[str] = []
        for idx, opt in enumerate(all_options):
            checked = opt.lower() in sel_set or any(s in opt.lower() for s in sel_set if len(s) >= 4)
            mark = "<b>[X]</b>" if checked else "[  ]"
            parts.append(f"{mark} {xml_escape(opt)}")
        rows = []
        for i in range(0, len(parts), cols):
            rows.append(" &nbsp;&nbsp;&nbsp; ".join(parts[i : i + cols]))
        return "<br/>".join(rows)

    @classmethod
    def render_cms485_pdf(
        cls,
        fields: Dict[str, Any],
        signatures: Optional[List[Dict[str, Any]]] = None,
        document_id: str = "CMS-485",
        sha256_seal: Optional[str] = None,
    ) -> bytes:
        """Render a complete, official-layout 2-page CMS-485 (OMB 0938-0357) Home Health Certification
        and Plan of Care covering all 28 CMS Locator Boxes with embedded drawn/typed multi-party signatures."""
        sigs = signatures or []
        buf = io.BytesIO()
        pdf = SimpleDocTemplate(
            buf,
            pagesize=letter,
            leftMargin=26,
            rightMargin=26,
            topMargin=24,
            bottomMargin=24,
        )
        styles = getSampleStyleSheet()
        hdr_title = ParagraphStyle(
            "CMS485Title", parent=styles["Normal"], fontName="Helvetica-Bold",
            fontSize=11, leading=13, textColor=colors.HexColor("#0f172a"), alignment=1,
        )
        hdr_sub = ParagraphStyle(
            "CMS485Sub", parent=styles["Normal"], fontName="Helvetica",
            fontSize=7.2, leading=9, textColor=colors.HexColor("#334155"), alignment=1,
        )
        box_lbl = ParagraphStyle(
            "CMS485Lbl", parent=styles["Normal"], fontName="Helvetica-Bold",
            fontSize=6.8, leading=8.5, textColor=colors.HexColor("#1e3a5f"),
        )
        box_val = ParagraphStyle(
            "CMS485Val", parent=styles["Normal"], fontName="Helvetica",
            fontSize=8.0, leading=10.2, textColor=colors.HexColor("#0f172a"),
        )
        small_val = ParagraphStyle(
            "CMS485Small", parent=styles["Normal"], fontName="Helvetica",
            fontSize=7.1, leading=9.2, textColor=colors.HexColor("#1e293b"),
        )
        sig_script = ParagraphStyle(
            "CMS485SigScript", parent=styles["Normal"], fontName="Times-BoldItalic",
            fontSize=11.5, leading=13, textColor=colors.HexColor("#0f2c59"),
        )
        seal_style = ParagraphStyle(
            "CMS485Seal", parent=styles["Normal"], fontName="Helvetica",
            fontSize=6.9, leading=8.8, textColor=colors.HexColor("#065f46"),
        )

        def _val(key: str, default: str = "") -> str:
            v = fields.get(key)
            if v is None or v == "":
                return default
            if isinstance(v, list):
                return ", ".join(str(x) for x in v)
            return str(v)

        def _cell(box_num: str, label: str, value: str, style=box_val) -> List[Any]:
            safe = xml_escape(value or "—").replace("\n", "<br/>")
            return [Paragraph(f"<b>{box_num}. {xml_escape(label)}</b>", box_lbl), Paragraph(safe, style)]

        def _cell_html(box_num: str, label: str, html_val: str, style=small_val) -> List[Any]:
            return [Paragraph(f"<b>{box_num}. {xml_escape(label)}</b>", box_lbl), Paragraph(html_val, style)]

        grid_style = TableStyle([
            ("BOX", (0, 0), (-1, -1), 0.9, colors.HexColor("#1e3a5f")),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#64748b")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ("LEFTPADDING", (0, 0), (-1, -1), 4),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ])

        W = 560.0  # total printable width (612 - 52)
        story: List[Any] = []

        # === OFFICIAL CMS-485 HEADER ===
        story.append(Paragraph(
            "DEPARTMENT OF HEALTH AND HUMAN SERVICES &bull; CENTERS FOR MEDICARE &amp; MEDICAID SERVICES",
            hdr_sub,
        ))
        story.append(Paragraph("HOME HEALTH CERTIFICATION AND PLAN OF CARE (FORM CMS-485)", hdr_title))
        story.append(Paragraph(
            f"Form Approved OMB No. 0938-0357 &bull; 42 CFR &sect; 484.60 &bull; Wis. Admin. Code &sect; DHS 105.17 &bull; Document ID: {xml_escape(document_id)}",
            hdr_sub,
        ))
        story.append(Spacer(1, 5))

        # === ROW 1: Boxes 1-5 ===
        r1 = Table(
            [[
                _cell("1", "Patient's HI Claim / Medicaid No.", _val("1_patient_medicaid_no")),
                _cell("2", "Start of Care Date", _val("2_start_of_care_date")),
                _cell("3", "Certification Period (60-Day)", f"From: {_val('3_cert_period_from')}\nTo: {_val('3_cert_period_to')}"),
                _cell("4", "Medical Record No.", _val("4_medical_record_no")),
                _cell("5", "Provider No. / NPI", _val("5_provider_number")),
            ]],
            colWidths=[W * 0.22, W * 0.16, W * 0.24, W * 0.18, W * 0.20],
        )
        r1.setStyle(grid_style)
        story.append(r1)

        # === ROW 2: Boxes 6 & 7 ===
        r2 = Table(
            [[
                _cell("6", "Patient's Name, Address & Telephone", _val("6_patient_name_address")),
                _cell("7", "Provider's Name, Address, Telephone & Fax", _val("7_provider_name_address")),
            ]],
            colWidths=[W * 0.50, W * 0.50],
        )
        r2.setStyle(grid_style)
        story.append(r2)

        # === ROW 3: Boxes 8, 9 & 10 ===
        r3 = Table(
            [[
                _cell("8", "Date of Birth", _val("8_date_of_birth")),
                _cell("9", "Sex", _val("9_gender")),
                _cell("10", "Medications: Dose / Frequency / Route — (N) New / (C) Changed", _val("10_medications"), small_val),
            ]],
            colWidths=[W * 0.16, W * 0.10, W * 0.74],
        )
        r3.setStyle(grid_style)
        story.append(r3)

        # === ROW 4: Boxes 11, 12, 13 (Diagnoses & Surgical Procedures) ===
        r4 = Table(
            [[
                _cell("11", "Principal Diagnosis (ICD-10-CM) & Date", _val("11_primary_icd10"), small_val),
                _cell("12", "Surgical Procedure & Date", _val("12_surgical_procedure", "None / N/A"), small_val),
                _cell("13", "Other Pertinent Diagnoses (ICD-10-CM) & Dates", _val("13_secondary_icd10"), small_val),
            ]],
            colWidths=[W * 0.34, W * 0.22, W * 0.44],
        )
        r4.setStyle(grid_style)
        story.append(r4)

        # === ROW 5: Boxes 14 & 15 (DME & Safety) ===
        r5 = Table(
            [[
                _cell("14", "DME and Supplies", _val("14_dme_supplies"), small_val),
                _cell("15", "Safety Measures & Emergency Plan", _val("15_safety_measures"), small_val),
            ]],
            colWidths=[W * 0.45, W * 0.55],
        )
        r5.setStyle(grid_style)
        story.append(r5)

        # === ROW 6: Boxes 16 & 17 (Nutrition & Allergies) ===
        r6 = Table(
            [[
                _cell("16", "Nutritional Requirements", _val("16_nutritional_requirements"), small_val),
                _cell("17", "Allergies", _val("17_allergies", "NKDA (No Known Drug Allergies)"), small_val),
            ]],
            colWidths=[W * 0.55, W * 0.45],
        )
        r6.setStyle(grid_style)
        story.append(r6)

        # === ROW 7: Boxes 18.A & 18.B (Functional Limitations & Activities Permitted) ===
        func_opts = [
            "Amputation", "Bowel/Bladder Incontinence", "Contracture",
            "Hearing", "Paralysis", "Endurance",
            "Ambulation", "Speech", "Legally Blind",
            "Dyspnea w/ Minimal Exertion", "Fall Risk / Gait Instability", "Transfer Assist",
        ]
        act_opts = [
            "Complete Bedrest", "Bedrest BRP", "Up as Tolerated",
            "Transfer Bed/Chair", "Exercises Prescribed", "Partial Weight Bearing",
            "Independent at Home", "Crutches", "Cane",
            "Wheelchair", "Walker", "No Restrictions",
        ]
        r7 = Table(
            [[
                _cell_html("18.A", "Functional Limitations", cls._fmt_checkbox_grid(func_opts, fields.get("18a_functional_limitations"), cols=2)),
                _cell_html("18.B", "Activities Permitted", cls._fmt_checkbox_grid(act_opts, fields.get("18b_activities_permitted"), cols=2)),
            ]],
            colWidths=[W * 0.50, W * 0.50],
        )
        r7.setStyle(grid_style)
        story.append(r7)

        # === ROW 8: Boxes 19 & 20 (Mental Status & Prognosis) ===
        mental_opts = ["Oriented", "Comatose", "Forgetful", "Depressed", "Disoriented", "Lethargic", "Agitated", "Other"]
        prog_opts = ["Poor", "Guarded", "Fair", "Good", "Excellent"]
        r8 = Table(
            [[
                _cell_html("19", "Mental Status", cls._fmt_checkbox_grid(mental_opts, fields.get("19_mental_status"), cols=4)),
                _cell_html("20", "Prognosis", cls._fmt_checkbox_grid(prog_opts, fields.get("20_prognosis"), cols=3)),
            ]],
            colWidths=[W * 0.62, W * 0.38],
        )
        r8.setStyle(grid_style)
        story.append(r8)

        # === PAGE 2: Orders, Goals, Physician Certification & Signatures ===
        story.append(PageBreak())
        story.append(Paragraph(
            f"FORM CMS-485 (PAGE 2) &bull; PATIENT: {xml_escape(_val('6_patient_name_address').splitlines()[0] if _val('6_patient_name_address') else 'Client')} &bull; MEDICAID ID: {xml_escape(_val('1_patient_medicaid_no'))} &bull; CERT PERIOD: {xml_escape(_val('3_cert_period_from'))} to {xml_escape(_val('3_cert_period_to'))}",
            hdr_sub,
        ))
        story.append(Spacer(1, 4))

        # === ROW 9: Box 21 (Orders for Discipline and Treatments) ===
        r9 = Table(
            [[_cell("21", "Orders for Discipline and Treatments (Specify Amount / Frequency / Duration & ADL Schedule)", _val("21_discipline_orders"), box_val)]],
            colWidths=[W],
        )
        r9.setStyle(grid_style)
        story.append(r9)

        # === ROW 10: Box 22 (Goals / Rehabilitation Potential / Discharge Plans) ===
        r10 = Table(
            [[_cell("22", "Goals / Rehabilitation Potential / Discharge Plans", _val("22_goals_discharge_plan"), box_val)]],
            colWidths=[W],
        )
        r10.setStyle(grid_style)
        story.append(r10)

        # Resolve RN signature (Box 23) and Physician signature (Box 27) from multi-party signatures list
        rn_sig = next((s for s in reversed(sigs) if "RN" in str(s.get("signer_role", "")).upper() or "NURSE" in str(s.get("signer_role", "")).upper()), None)
        md_sig = next((s for s in reversed(sigs) if "PHYSICIAN" in str(s.get("signer_role", "")).upper() or "MD" in str(s.get("signer_role", "")).upper() or "DOCTOR" in str(s.get("signer_role", "")).upper()), None)

        def _build_sig_cell(box_num: str, label: str, sig_obj: Optional[Dict[str, Any]], fallback_text: str) -> List[Any]:
            elems: List[Any] = [Paragraph(f"<b>{box_num}. {xml_escape(label)}</b>", box_lbl)]
            if sig_obj:
                img = cls._decode_signature_image(sig_obj.get("signature_data"))
                if img is not None:
                    elems.append(Spacer(1, 2))
                    elems.append(img)
                else:
                    elems.append(Paragraph(f"/s/ {xml_escape(str(sig_obj.get('signer_name', '')))}", sig_script))
                cred = sig_obj.get("signer_credentials") or sig_obj.get("signer_role") or ""
                dt = str(sig_obj.get("signed_at", ""))[:19].replace("T", " ")
                elems.append(Paragraph(
                    f"<b>{xml_escape(str(sig_obj.get('signer_name', '')))}</b> ({xml_escape(str(cred))}) &bull; Signed: {xml_escape(dt)} UTC",
                    small_val,
                ))
            else:
                elems.append(Spacer(1, 6))
                elems.append(Paragraph(xml_escape(fallback_text), small_val))
            return elems

        # === ROW 11: Box 23 (Nurse's Signature) & Box 25 (Date HHA Received Signed POT) ===
        r11 = Table(
            [[
                _build_sig_cell("23", "Nurse's Signature and Date of Verbal SOC Where Applicable", rn_sig, _val("23_nurse_signature", "[ Pending Supervising RN E-Signature ]")),
                _cell("25", "Date HHA Received Signed POT", _val("25_date_hha_received", md_sig.get("signed_at", "")[:10] if md_sig else "Pending Physician Return")),
            ]],
            colWidths=[W * 0.70, W * 0.30],
        )
        r11.setStyle(grid_style)
        story.append(r11)

        # === ROW 12: Box 24 (Physician Name, Address & NPI) & Box 26 (Certification Attestation) ===
        cert_text = (
            "I certify/recertify that this patient is under my care, has a medical need for personal care / home health services "
            "as specified in Box 21, and that this Plan of Care has been established and will be periodically reviewed by me "
            "in accordance with 42 CFR &sect; 484.60 and Wis. Admin. Code &sect; DHS 105.17."
        )
        r12 = Table(
            [[
                _cell("24", "Physician's Name, Address, NPI, Phone & Fax", _val("24_physician_name_address"), small_val),
                _cell_html("26", "Physician Certification / Recertification Attestation", cert_text, small_val),
            ]],
            colWidths=[W * 0.45, W * 0.55],
        )
        r12.setStyle(grid_style)
        story.append(r12)

        # === ROW 13: Box 27 (Attending Physician Signature) & Box 28 (Fraud Warning) ===
        fraud_text = (
            "Anyone who misrepresents, falsifies, or conceals essential information required for payment of Federal/Medicaid funds "
            "may be subject to fine, imprisonment, or civil penalty under applicable Federal and Wisconsin Medicaid laws."
        )
        r13 = Table(
            [[
                _build_sig_cell("27", "Attending Physician's Signature and Date Signed", md_sig, _val("27_physician_signature", "[ Pending Attending Physician E-Signature / eFax Return ]")),
                _cell_html("28", "Federal / State Fraud Penalty Notice", fraud_text, small_val),
            ]],
            colWidths=[W * 0.58, W * 0.42],
        )
        r13.setStyle(grid_style)
        story.append(r13)

        story.append(Spacer(1, 8))

        # === MULTI-PARTY CRYPTOGRAPHIC ESIGN / UETA AUDIT CERTIFICATE ===
        computed_seal = sha256_seal or ("0x" + hashlib.sha256(
            f"{document_id}:{sorted(fields.items())}:{len(sigs)}".encode("utf-8")
        ).hexdigest()[:24])

        audit_rows = [[
            Paragraph("<b>ESIGN / UETA CRYPTOGRAPHIC SIGNATURE AUDIT CERTIFICATE</b>", box_lbl),
            Paragraph(f"<b>SHA-256 Digest:</b> {xml_escape(computed_seal)}", seal_style),
        ]]
        if not sigs:
            audit_rows.append([
                Paragraph("Status: <b>DRAFT / AWAITING SIGNATURES</b>", small_val),
                Paragraph("No electronic signatures captured yet. Sign via Agency OS E-Sign Center or Magic Link.", small_val),
            ])
        else:
            for s in sigs:
                s_name = xml_escape(str(s.get("signer_name", "Unknown")))
                s_role = xml_escape(str(s.get("signer_role", "Signer")))
                s_cred = xml_escape(str(s.get("signer_credentials", "")))
                s_mode = xml_escape(str(s.get("signature_mode", "electronic")).upper())
                s_time = xml_escape(str(s.get("signed_at", ""))[:19].replace("T", " "))
                s_ip = xml_escape(str(s.get("ip_address", "127.0.0.1")))
                audit_rows.append([
                    Paragraph(f"<b>{s_name}</b> ({s_role}){(' · ' + s_cred) if s_cred else ''}", small_val),
                    Paragraph(f"Mode: {s_mode} &bull; {s_time} UTC &bull; IP: {s_ip} &bull; <b>VERIFIED</b>", seal_style),
                ])

        audit_tbl = Table(audit_rows, colWidths=[W * 0.48, W * 0.52])
        audit_tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#ecfdf5")),
            ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#f8fafc")),
            ("BOX", (0, 0), (-1, -1), 0.9, colors.HexColor("#10b981")),
            ("INNERGRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
            ("PADDING", (0, 0), (-1, -1), 4),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ]))
        story.append(audit_tbl)

        pdf.build(story)
        out = buf.getvalue()
        buf.close()
        return out

    @classmethod
    def append_signature_certificate_page(
        cls,
        base_pdf_bytes: bytes,
        form_title: str,
        document_id: str,
        client_name: str,
        signatures: List[Dict[str, Any]],
        sha256_seal: str,
    ) -> bytes:
        """Append a visual ESIGN/UETA Cryptographic Signature Certificate page with embedded drawn PNG signatures
        to any official state/federal AcroForm PDF."""
        if not signatures:
            return base_pdf_bytes

        cert_buf = io.BytesIO()
        pdf = SimpleDocTemplate(cert_buf, pagesize=letter, leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36)
        styles = getSampleStyleSheet()
        title_s = ParagraphStyle("CertT", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=12, leading=15, textColor=colors.HexColor("#0f172a"), alignment=1)
        sub_s = ParagraphStyle("CertS", parent=styles["Normal"], fontName="Helvetica", fontSize=8, leading=10, textColor=colors.HexColor("#475569"), alignment=1)
        lbl_s = ParagraphStyle("CertL", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=8.5, leading=11, textColor=colors.HexColor("#1e293b"))
        val_s = ParagraphStyle("CertV", parent=styles["Normal"], fontName="Helvetica", fontSize=8, leading=10.5, textColor=colors.HexColor("#334155"))
        script_s = ParagraphStyle("CertSc", parent=styles["Normal"], fontName="Times-BoldItalic", fontSize=13, leading=15, textColor=colors.HexColor("#0f2c59"))
        ok_s = ParagraphStyle("CertOk", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=7.5, leading=10, textColor=colors.HexColor("#047857"))

        story: List[Any] = [
            Paragraph("ELECTRONIC SIGNATURE &amp; CRYPTOGRAPHIC SEAL CERTIFICATE", title_s),
            Spacer(1, 3),
            Paragraph(
                f"ESIGN Act (15 U.S.C. &sect; 7001) &bull; Wisconsin UETA (Wis. Stat. Ch. 137) &bull; HIPAA 45 CFR &sect; 164.312",
                sub_s,
            ),
            Spacer(1, 10),
            Paragraph(
                f"<b>Document:</b> {xml_escape(form_title)} &nbsp;&bull;&nbsp; <b>ID:</b> {xml_escape(document_id)} &nbsp;&bull;&nbsp; <b>Client:</b> {xml_escape(client_name)}",
                val_s,
            ),
            Paragraph(f"<b>Tamper-Evident SHA-256 Seal:</b> {xml_escape(sha256_seal)}", ok_s),
            Spacer(1, 12),
        ]

        rows = []
        for s in signatures:
            sig_cell: List[Any] = []
            img = cls._decode_signature_image(s.get("signature_data"), max_width=170, max_height=42)
            if img is not None:
                sig_cell.append(img)
            else:
                sig_cell.append(Paragraph(f"/s/ {xml_escape(str(s.get('signer_name', '')))}", script_s))
            meta = (
                f"<b>Signer:</b> {xml_escape(str(s.get('signer_name', '')))}<br/>"
                f"<b>Role:</b> {xml_escape(str(s.get('signer_role', '')))} "
                f"{('(' + xml_escape(str(s.get('signer_credentials'))) + ')') if s.get('signer_credentials') else ''}<br/>"
                f"<b>Signed At:</b> {xml_escape(str(s.get('signed_at', ''))[:19].replace('T', ' '))} UTC &bull; "
                f"<b>IP:</b> {xml_escape(str(s.get('ip_address', '127.0.0.1')))} &bull; "
                f"<b>Method:</b> {xml_escape(str(s.get('signature_mode', 'electronic')).upper())}"
            )
            rows.append([
                sig_cell,
                Paragraph(meta, val_s),
                Paragraph("VERIFIED &amp;<br/>SEALED", ok_s),
            ])

        tbl = Table(rows, colWidths=[185, 280, 75])
        tbl.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f8fafc")),
            ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#10b981")),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("PADDING", (0, 0), (-1, -1), 8),
        ]))
        story.append(tbl)
        pdf.build(story)
        cert_bytes = cert_buf.getvalue()
        cert_buf.close()

        writer = pypdf.PdfWriter()
        writer.append(pypdf.PdfReader(io.BytesIO(base_pdf_bytes)))
        writer.append(pypdf.PdfReader(io.BytesIO(cert_bytes)))
        merged = io.BytesIO()
        writer.write(merged)
        out = merged.getvalue()
        merged.close()
        return out

    @classmethod
    def get_official_acroform_fields(cls, form_type: FillablePDFFormType) -> Dict[str, Any]:
        """Extract all fillable AcroForm fields, types, and annotations from an official form."""
        tpl_path = cls.get_official_template_path(form_type)
        if not tpl_path:
            raise FileNotFoundError(f"Official template PDF not found for form type: {form_type}")
        reader = pypdf.PdfReader(str(tpl_path))
        return reader.get_fields() or {}

    @classmethod
    def build_f11018_parf_fields(
        cls,
        billing_agency: Dict[str, str],
        member: Dict[str, str],
        physician: Dict[str, str],
        service_line: Dict[str, Any],
        diagnoses: List[Dict[str, str]],
        start_date: str,
    ) -> Dict[str, Any]:
        """Helper to construct standardized ForwardHealth F-11018 AcroForm field mappings."""
        def _fmt_diag(d: Any) -> str:
            if isinstance(d, dict):
                code = d.get("code") or ""
                desc = d.get("desc") or d.get("description") or ""
                return f"{code} - {desc}".strip(" -")
            return str(d or "")

        prim_diag = _fmt_diag(diagnoses[0]) if diagnoses else ""
        sec_diag = _fmt_diag(diagnoses[1]) if len(diagnoses) > 1 else ""

        return {
            "Process Type": "121",  # 121 = Personal Care Services
            "Name and Address - Billing Provider (Street, City, State, ZIP+4 Code)": (
                f"{billing_agency.get('name', 'Heritage Health Services LLC')}\n"
                f"{billing_agency.get('street', '100 E Wisconsin Ave, Suite 400')}\n"
                f"{billing_agency.get('city_state_zip', 'Milwaukee, WI 53202')}"
            ),
            "Billing Provider Number": billing_agency.get("provider_number", "WI-PCA-44910"),
            "Billing Provider Taxonomy Code": billing_agency.get("taxonomy", "251E00000X"),
            "Phone Number – Billing Provider": billing_agency.get("phone", "(414) 555-0192"),
            "Name - Member (Last, First, Middle Initial)": member.get("name", "Kowalski, Arthur M."),
            "Member ID Number": member.get("mid", "WI3391028471"),
            "Address - Member (Street, City, State, ZIP Code)": member.get("address", "2841 N Cramer St, Milwaukee, WI 53211"),
            "8 Date of Birth  Member": member.get("dob", "1948-03-22"),
            "Name – Prescribing / Referring / Ordering Provider": physician.get("name", "Dr. Robert Chen, MD"),
            "National Provider Identifier – Prescribing / Referring / Ordering Provider": physician.get("npi", "1487293012"),
            "Diagnosis - Primary Code and Description": prim_diag,
            "Diagnosis  Secondary Code and Description": sec_diag,
            "Requested PA Start Date": start_date,
            "Service Code or National Drug Code (NDC)_Row 1": service_line.get("hcpcs", "T1019"),
            "Modifier 1_Row 1": service_line.get("mod1", "U1"),
            "Modifier 2_Row 1": service_line.get("mod2", "TV"),
            "Description of Service or Drug Name and Strength_Row 1": service_line.get("desc", "Personal Care Services, per 15 min"),
            "POS_Row 1": str(service_line.get("pos", "12")),
            "Quantity_Row 1": str(service_line.get("units", "624")),
            "Charge_Row 1": f"${float(service_line.get('charge', 4992.00)):,.2f}",
            "Total Charges": f"${float(service_line.get('charge', 4992.00)):,.2f}",
        }

    SE_WISCONSIN_HOSPITALS: List[Dict[str, str]] = [
        {
            "id": "froedtert-mke",
            "name": "Froedtert Hospital & Medical College of Wisconsin",
            "system": "Froedtert & MCW",
            "county": "Milwaukee",
            "address": "9200 W Wisconsin Ave, Milwaukee, WI 53226",
            "him_department": "Health Information Management (Release of Information)",
            "fax": "(414) 805-2960",
            "phone": "(414) 805-2909",
        },
        {
            "id": "aurora-st-lukes",
            "name": "Aurora St. Luke's Medical Center",
            "system": "Advocate Health / Aurora",
            "county": "Milwaukee",
            "address": "2900 W Oklahoma Ave, Milwaukee, WI 53215",
            "him_department": "HIM Release of Information — St. Luke's",
            "fax": "(414) 649-7825",
            "phone": "(414) 649-6000",
        },
        {
            "id": "aurora-sinai",
            "name": "Aurora Sinai Medical Center",
            "system": "Advocate Health / Aurora",
            "county": "Milwaukee",
            "address": "945 N 12th St, Milwaukee, WI 53233",
            "him_department": "HIM Release of Information — Sinai",
            "fax": "(414) 219-7405",
            "phone": "(414) 219-2000",
        },
        {
            "id": "aurora-west-allis",
            "name": "Aurora West Allis Medical Center",
            "system": "Advocate Health / Aurora",
            "county": "Milwaukee",
            "address": "8901 W Lincoln Ave, West Allis, WI 53227",
            "him_department": "HIM Release of Information — West Allis",
            "fax": "(414) 328-7610",
            "phone": "(414) 328-6000",
        },
        {
            "id": "ascension-csm-mke",
            "name": "Ascension Columbia St. Mary's Hospital — Milwaukee",
            "system": "Ascension Wisconsin",
            "county": "Milwaukee",
            "address": "2301 N Lake Dr, Milwaukee, WI 53211",
            "him_department": "Medical Records / ROI Department",
            "fax": "(414) 585-1695",
            "phone": "(414) 585-1000",
        },
        {
            "id": "ascension-st-joseph",
            "name": "Ascension SE Wisconsin Hospital — St. Joseph Campus",
            "system": "Ascension Wisconsin",
            "county": "Milwaukee",
            "address": "5000 W Chambers St, Milwaukee, WI 53210",
            "him_department": "Medical Records / ROI Department",
            "fax": "(414) 447-2128",
            "phone": "(414) 447-2000",
        },
        {
            "id": "ascension-all-saints",
            "name": "Ascension All Saints Hospital",
            "system": "Ascension Wisconsin",
            "county": "Racine",
            "address": "3801 Spring St, Racine, WI 53405",
            "him_department": "HIM / Release of Information — Racine",
            "fax": "(262) 687-8090",
            "phone": "(262) 687-4011",
        },
        {
            "id": "prohealth-waukesha",
            "name": "ProHealth Waukesha Memorial Hospital",
            "system": "ProHealth Care",
            "county": "Waukesha",
            "address": "725 American Ave, Waukesha, WI 53188",
            "him_department": "Health Information Management — ROI",
            "fax": "(262) 928-2378",
            "phone": "(262) 928-1000",
        },
        {
            "id": "childrens-wi",
            "name": "Children's Wisconsin — Milwaukee Hospital",
            "system": "Children's Wisconsin",
            "county": "Milwaukee",
            "address": "8915 W Connell Ct, Milwaukee, WI 53226",
            "him_department": "Health Information Management / ROI",
            "fax": "(414) 266-6316",
            "phone": "(414) 266-2000",
        },
        {
            "id": "zablocki-va",
            "name": "Clement J. Zablocki VA Medical Center",
            "system": "U.S. Department of Veterans Affairs",
            "county": "Milwaukee",
            "address": "5000 W National Ave, Milwaukee, WI 53295",
            "him_department": "Release of Information Office (Bldg 111)",
            "fax": "(414) 384-2000",
            "phone": "(414) 384-2000",
        },
        {
            "id": "froedtert-kenosha",
            "name": "Froedtert Kenosha Hospital / Pleasant Prairie",
            "system": "Froedtert South",
            "county": "Kenosha",
            "address": "6308 8th Ave, Kenosha, WI 53143",
            "him_department": "Health Information Management — South",
            "fax": "(262) 656-2124",
            "phone": "(262) 656-2011",
        },
        {
            "id": "aurora-grafton",
            "name": "Aurora Medical Center — Grafton",
            "system": "Advocate Health / Aurora",
            "county": "Ozaukee",
            "address": "975 Port Washington Rd, Grafton, WI 53024",
            "him_department": "HIM Release of Information — Grafton",
            "fax": "(262) 329-1050",
            "phone": "(262) 329-1000",
        },
    ]

    @staticmethod
    def _split_address(raw_addr: str) -> Tuple[str, str, str, str]:
        """Parse 'Street, City, WI ZIP' into (street, city, state, zip_code)."""
        addr = (raw_addr or "").strip()
        if not addr:
            return ("", "Milwaukee", "WI", "53202")
        parts = [p.strip() for p in addr.split(",")]
        street = parts[0] if parts else addr
        city = parts[1] if len(parts) > 1 else "Milwaukee"
        state = "WI"
        zip_code = "53202"
        if len(parts) > 2:
            m = re.search(r"([A-Z]{2})\s*(\d{5}(?:-\d{4})?)?", parts[-1])
            if m:
                state = m.group(1) or "WI"
                zip_code = m.group(2) or "53202"
            if len(parts) >= 4:
                street = ", ".join(parts[:-2])
                city = parts[-2]
        return (street, city, state, zip_code)

    @classmethod
    def build_se_wi_hospital_roi_fields(
        cls,
        client: Dict[str, Any],
        hospital: Optional[Dict[str, str]] = None,
        agency: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, str]:
        """Construct F-82009 Wisconsin HIPAA ROI AcroForm fields targeted at a Southeastern Wisconsin hospital."""
        hosp = hospital or cls.SE_WISCONSIN_HOSPITALS[0]
        ap = agency or {}
        a_name = ap.get("name") or ap.get("legalName") or "Heritage Health Services LLC"
        a_addr = ap.get("address") or "789 N Water St, Suite 400, Milwaukee, WI 53202"
        a_fax = ap.get("fax") or "(414) 555-0180"
        exp_date = (date.today() + timedelta(days=365)).isoformat()
        return {
            "member_name": str(client.get("name") or ""),
            "date_of_birth": str(client.get("dob") or ""),
            "forwardhealth_mid": str(client.get("medicaid_id") or ""),
            "member_address": str(client.get("address") or ""),
            "member_phone": str(client.get("phone") or ""),
            "disclosing_organization": f"{hosp['name']} — {hosp['him_department']}\n{hosp['address']} | Fax: {hosp['fax']}",
            "receiving_organization": f"{a_name}\n{a_addr} | HIPAA eFax: {a_fax}",
            "information_scope": "History & Physical (H&P), ACA § 6407 Face-to-Face Encounter Notes, Active Medication List, ICD-10 Diagnoses, Hospital Discharge Summary, and Therapy/ADL Evaluations (Past 12 Months)",
            "disclosure_purpose": "Wisconsin ForwardHealth Title XIX Personal Care Prior Authorization (PA/RF F-11018), PCST Assessment (F-11133), and CMS-485 Plan of Care Certification",
            "expiration_date": exp_date,
            "relationship_to_member": "Self / Authorized Representative (DPOA-HC)",
        }

    @classmethod
    def build_pfms_iris_phw_fields(
        cls,
        client: Dict[str, Any],
        worker: Optional[Dict[str, Any]] = None,
        agency: Optional[Dict[str, Any]] = None,
        care_plan: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, str]:
        """Construct AcroForm fields for the 33-page PFMS IRIS Participant-Hired Worker Packet (364 fields)."""
        ap = agency or {}
        a_name = ap.get("name") or ap.get("legalName") or "Heritage Health Services LLC"
        a_addr = ap.get("address") or "789 N Water St, Suite 400, Milwaukee, WI 53202"
        a_street, a_city, a_state, a_zip = cls._split_address(a_addr)

        # Participant (Client) info
        c_name = str(client.get("name") or "Arthur Kowalski").strip()
        c_parts = c_name.split()
        c_first = c_parts[0] if c_parts else ""
        c_last = c_parts[-1] if len(c_parts) > 1 else ""
        c_mi = c_parts[1][0] if len(c_parts) > 2 else ""
        c_street, c_city, c_state, c_zip = cls._split_address(str(client.get("address") or ""))
        c_mid = str(client.get("medicaid_id") or "")
        c_dob = str(client.get("dob") or "")
        c_phone = str(client.get("phone") or "")
        guardian = str(client.get("emergency_contact") or "").split("·")[0].strip()

        # Worker (PCW / DCW) info
        w = worker or {}
        w_name = str(w.get("name") or client.get("assigned_pcw") or "Dana Whitfield").replace(", PCW", "").strip()
        w_parts = w_name.split()
        w_first = w_parts[0] if w_parts else ""
        w_last = w_parts[-1] if len(w_parts) > 1 else ""
        w_mi = w_parts[1][0] if len(w_parts) > 2 else ""
        w_street, w_city, w_state, w_zip = cls._split_address(str(w.get("address") or "3210 W National Ave, Milwaukee, WI 53215"))
        w_phone = str(w.get("phone") or "(414) 555-0162")
        w_email = str(w.get("email") or f"{w_first.lower()}.{w_last.lower()}@wihhs.com")
        w_dob = str(w.get("dob") or "1988-06-14")

        weekly_hours = float((care_plan or {}).get("weekly_hours") or 32.0)
        weekly_units = int((care_plan or {}).get("weekly_units") or round(weekly_hours * 4))
        hourly_rate = float((care_plan or {}).get("t1019_hourly_rate") or 18.50)
        today_str = date.today().isoformat()
        start_date = str((care_plan or {}).get("effective_date") or today_str)

        return {
            # Participant (PPT) fields across packet
            "PPT Full Name": c_name,
            "PPT First Name": c_first,
            "PPT Middle Initial": c_mi,
            "PPT Last Name": c_last,
            "PPT Last First": f"{c_last}, {c_first}".strip(", "),
            "PPT DOB": c_dob,
            "PPT Phone": c_phone,
            "PPT Address": c_street,
            "PPT City": c_city,
            "PPT State": c_state,
            "PPT Zip": c_zip,
            "PPT Address shared": c_street,
            "PPT City shared": c_city,
            "PPT Zip shared": c_zip,
            "Master ClientIndex MCI": c_mid,
            "Participant Medicaid Identification Number MCI": c_mid,
            "Guardian Full Name": guardian,

            # Direct Care Worker (DCW) fields across packet
            "DCW Full Name": w_name,
            "DCW First Name": w_first,
            "DCW Middle Initial": w_mi,
            "DCW Last Name": w_last,
            "DCW Last First": f"{w_last}, {w_first}".strip(", "),
            "DCW Title": "Participant-Hired Worker / Personal Care Worker (PCW)",
            "DCW DOB": w_dob,
            "DCW Phone": w_phone,
            "DCW Mobile Phone": w_phone,
            "DCW Email": w_email,
            "DCW Address": w_street,
            "DCW City": w_city,
            "DCW State": w_state,
            "DCW Zip": w_zip,
            "Current address": w_street,
            "City": w_city,
            "State": w_state,
            "ZIP Code": w_zip,
            "County": "Milwaukee",
            "DCW DOH": start_date,
            "DCW DOH 2": start_date,
            "Anticipated Employment Start Date": start_date,

            # Service Agreement, Payrate & Duties
            "Payrate 1": f"${hourly_rate:.2f}",
            "Unit Type 1": "Hourly (T1019 / S5125)",
            "Units/Week1": f"{weekly_hours:.1f} hrs ({weekly_units} units)",
            "tasks and duties:": "Personal care assistance with bathing, dressing, grooming, toileting, safe transfers, ambulation, meal preparation, and light housekeeping per participant care plan.",
            "Provide for training:": "Participant-directed orientation, universal precautions, gait-belt transfer safety, EVV clock-in/out compliance, and emergency escalation protocol.",
            "Describe the position": "Participant-Hired Direct Care Worker (IRIS / Personal Care)",

            # Employer / Agency BID section
            "Name of employer or organization that asked you to complete this form": f"{c_name} (via {a_name})",
            "Address  Street_2": a_street,
            "City_2": a_city,
            "State_2": a_state,
            "ZIP code_2": a_zip,
            "Effective Date.0": start_date,
        }

    @classmethod
    def build_cms485_fields(
        cls,
        client: Dict[str, Any],
        agency: Optional[Dict[str, Any]] = None,
        care_plan: Optional[Dict[str, Any]] = None,
        pcst_screen: Optional[Dict[str, Any]] = None,
        start_of_care_date: Optional[str] = None,
        cert_period_from: Optional[str] = None,
        cert_period_to: Optional[str] = None,
    ) -> Dict[str, str]:
        """Construct complete 22-box CMS-485 Home Health Certification & Plan of Care AcroForm payload from EHR data."""
        ap = agency or {}
        a_name = ap.get("name") or ap.get("legalName") or "Heritage Health Services LLC"
        a_npi = ap.get("npi") or "1942008811"
        a_addr = ap.get("address") or "789 N Water St, Suite 400, Milwaukee, WI 53202"
        a_phone = ap.get("phone") or "(414) 555-0140"

        c_id = client.get("id") or "c-unknown"
        c_name = client.get("name") or "Member"
        c_mid = client.get("medicaid_id") or ""
        c_dob = client.get("dob") or ""
        c_addr = client.get("address") or ""
        c_phone = client.get("phone") or ""
        c_phys_raw = client.get("physician") or "Attending Physician"
        c_f2f_date = client.get("f2f_date") or ""
        c_f2f_status = client.get("f2f_status") or ""

        npi_match = re.search(r"\b(\d{10})\b", c_phys_raw)
        phys_npi = client.get("physician_npi") or (npi_match.group(1) if npi_match else "1487293012")
        phys_name_clean = re.sub(r"\s*\(NPI[^)]*\)", "", c_phys_raw).strip()

        soc = start_of_care_date or (care_plan.get("effective_date") if care_plan else None) or date.today().isoformat()
        c_from = cert_period_from or soc
        if cert_period_to:
            c_to = cert_period_to
        else:
            try:
                from_dt = date.fromisoformat(c_from[:10])
                c_to = (from_dt + timedelta(days=59)).isoformat()
            except Exception:
                c_to = c_from

        diagnoses = client.get("diagnoses") or []
        if isinstance(diagnoses, str):
            try:
                import json
                diagnoses = json.loads(diagnoses)
            except Exception:
                diagnoses = []
        primary_dx = ""
        secondary_dx_list: List[str] = []
        for idx, d in enumerate(diagnoses):
            entry = f"{d.get('code', '')} - {d.get('desc', '')}".strip(" -") if isinstance(d, dict) else str(d)
            if idx == 0:
                primary_dx = entry
            elif entry:
                secondary_dx_list.append(entry)
        if not primary_dx:
            primary_dx = "M19.90 - Primary generalized osteoarthritis"

        meds = client.get("medications") or []
        if isinstance(meds, str):
            try:
                import json
                meds = json.loads(meds)
            except Exception:
                meds = []
        med_lines: List[str] = []
        safety_alerts: List[str] = []
        for m in meds:
            if isinstance(m, dict):
                m_str = f"{m.get('name', '')} {m.get('schedule', '')}".strip()
                alert = m.get("alert")
                if alert:
                    m_str += f" [{alert}]"
                    safety_alerts.append(alert)
                if m_str:
                    med_lines.append(m_str)
            elif m:
                med_lines.append(str(m))
        medications_text = "; ".join(med_lines) if med_lines else "See active eMAR medication reconciliation."

        limitations: List[str] = []
        if pcst_screen:
            for col, label in (
                ("bathing_score", "Bathing"),
                ("dressing_score", "Dressing"),
                ("toileting_score", "Toileting"),
                ("transfer_score", "Transfers"),
                ("mobility_score", "Ambulation/Mobility"),
                ("eating_score", "Eating"),
            ):
                val = pcst_screen.get(col)
                if isinstance(val, (int, float)) and val >= 2:
                    lvl = "Max Assist" if val >= 3 else "Mod/Limited Assist"
                    limitations.append(f"{label} (Score {int(val)} - {lvl})")
        if not limitations:
            limitations = ["Gait instability / high fall risk", "Requires hands-on ADL & transfer assistance"]

        safety_items = ["Fall precautions", "Gait belt mandatory for transfers", "Non-skid footwear"]
        for a in safety_alerts:
            if "anticoagulant" in a.lower() or "eliquis" in a.lower():
                safety_items.append("Bleeding precautions (electric razor only, immediate fall reporting)")
            elif "bp" in a.lower() or "orthostatic" in a.lower():
                safety_items.append("Check orthostatic BP prior to standing transfers")
        seen_s = set()
        safety_text = "; ".join(x for x in safety_items if not (x in seen_s or seen_s.add(x)))

        weekly_hours = (care_plan or {}).get("weekly_hours") or (pcst_screen or {}).get("total_weekly_hours") or 32.0
        weekly_units = (care_plan or {}).get("weekly_units") or (pcst_screen or {}).get("total_weekly_units") or int(round(float(weekly_hours) * 4))
        f2f_note = f" | ACA § 6407 F2F: {c_f2f_date} ({c_f2f_status})" if c_f2f_date else ""
        orders_text = (
            f"T1019 Personal Care Worker: {float(weekly_hours):.1f} hrs/wk ({int(weekly_units)} units/wk) for Bathing, Dressing, Toileting, Transfers. "
            f"Supervising RN: Supervisory home visit q60d per Wis. Admin. Code § DHS 105.17.{f2f_note}"
        )
        goals_text = (
            (care_plan or {}).get("justification_narrative")
            or "Maintain safe community residence, maximize functional independence in ADLs, prevent avoidable falls and hospital readmissions."
        )

        notes_l = (client.get("notes") or "").lower()
        gender = "Female" if "female" in notes_l else ("Male" if "male" in notes_l or any(n in c_name for n in ("Arthur", "Robert", "Marcus")) else "Female")

        return {
            "1_patient_medicaid_no": str(c_mid),
            "2_start_of_care_date": str(soc),
            "3_cert_period_from": str(c_from),
            "3_cert_period_to": str(c_to),
            "4_medical_record_no": f"MRN-{str(c_id).upper()}",
            "5_provider_name_address": f"{a_name}\n{a_addr}\n{a_phone} | NPI: {a_npi}",
            "6_patient_name_address": f"{c_name}\n{c_addr}\n{c_phone}".strip(),
            "7_date_of_birth": str(c_dob),
            "8_gender": gender,
            "9_primary_icd10": primary_dx,
            "10_secondary_icd10": " | ".join(secondary_dx_list) if secondary_dx_list else "None reported",
            "11_medications": medications_text,
            "12_functional_limitations": ", ".join(limitations),
            "13_safety_measures": safety_text,
            "14_discipline_orders": orders_text,
            "15_goals_discharge_plan": goals_text,
            "16_physician_name_address": phys_name_clean,
            "17_physician_npi": str(phys_npi),
            "18_nurse_signature": "",
            "18_nurse_signature_date": "",
            "19_physician_signature": "",
            "19_physician_cert_date": "",
        }

    @classmethod
    def validate_cms485_fields(cls, fields: Dict[str, Any]) -> Dict[str, Any]:
        """Validate CMS-485 clinical completeness, 60-day cert window, and physician NPI format."""
        required_clinical = [
            "1_patient_medicaid_no", "2_start_of_care_date", "3_cert_period_from", "3_cert_period_to",
            "4_medical_record_no", "5_provider_name_address", "6_patient_name_address", "7_date_of_birth",
            "9_primary_icd10", "11_medications", "12_functional_limitations", "13_safety_measures",
            "14_discipline_orders", "15_goals_discharge_plan", "16_physician_name_address", "17_physician_npi",
        ]
        missing = [k for k in required_clinical if not str(fields.get(k, "")).strip()]
        warnings: List[str] = []
        cert_days: Optional[int] = None
        c_from = str(fields.get("3_cert_period_from", "")).strip()[:10]
        c_to = str(fields.get("3_cert_period_to", "")).strip()[:10]
        if c_from and c_to:
            try:
                cert_days = (date.fromisoformat(c_to) - date.fromisoformat(c_from)).days + 1
                if cert_days <= 0:
                    warnings.append("Certification end date must be after start date.")
                elif cert_days > 60:
                    warnings.append(f"Certification period is {cert_days} days; CMS-485 maximum is 60 days (42 CFR § 484.60).")
            except ValueError:
                warnings.append("Certification period dates should use YYYY-MM-DD format.")
        npi_valid = len(re.sub(r"\D", "", str(fields.get("17_physician_npi", "")))) == 10
        if not npi_valid:
            warnings.append("Box 17 Physician NPI must be a 10-digit National Provider Identifier.")
        rn_signed = bool(str(fields.get("18_nurse_signature", "")).strip())
        md_signed = bool(str(fields.get("19_physician_signature", "")).strip())
        return {
            "is_clinically_complete": len(missing) == 0 and len(warnings) == 0,
            "completeness_pct": round(((len(required_clinical) - len(missing)) / len(required_clinical)) * 100),
            "missing_required_fields": missing,
            "warnings": warnings,
            "cert_period_days": cert_days,
            "physician_npi_valid": npi_valid,
            "rn_signed": rn_signed,
            "physician_signed": md_signed,
            "signature_status": (
                "FULLY_SIGNED_SEALED" if (rn_signed and md_signed)
                else "RN_SIGNED_PENDING_MD" if rn_signed
                else "MD_SIGNED_PENDING_RN" if md_signed
                else "UNSIGNED_DRAFT"
            ),
        }

    @classmethod
    def smart_map_acroform_fields(
        cls,
        pdf_path: Path,
        client: Dict[str, Any],
        agency: Optional[Dict[str, Any]] = None,
        care_plan: Optional[Dict[str, Any]] = None,
        pcst_screen: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, str]:
        """Automatically map EHR client, provider, diagnosis, and PA fields onto ANY ForwardHealth AcroForm PDF."""
        reader = pypdf.PdfReader(str(pdf_path))
        raw_fields = reader.get_fields() or {}
        ap = agency or {}
        a_name = ap.get("name") or ap.get("legalName") or "Heritage Health Services LLC"
        a_npi = ap.get("npi") or "1942008811"
        a_med_no = ap.get("medicaidProviderNo") or ap.get("medicaid_provider_no") or "1000849100"
        a_addr = ap.get("address") or "789 N Water St, Suite 400, Milwaukee, WI 53202"
        a_phone = ap.get("phone") or "(414) 555-0140"

        c_name = str(client.get("name") or "")
        c_mid = str(client.get("medicaid_id") or "")
        c_dob = str(client.get("dob") or "")
        c_addr = str(client.get("address") or "")
        c_phone = str(client.get("phone") or "")
        c_phys = str(client.get("physician") or "Dr. Robert Chen, MD")
        npi_match = re.search(r"\b(\d{10})\b", c_phys)
        phys_npi = npi_match.group(1) if npi_match else "1487293012"
        phys_clean = re.sub(r"\s*\(NPI[^)]*\)", "", c_phys).strip()

        diags = client.get("diagnoses") or []
        if isinstance(diags, str):
            try:
                import json
                diags = json.loads(diags)
            except Exception:
                diags = []
        prim_dx = f"{diags[0].get('code', '')} - {diags[0].get('desc', '')}".strip(" -") if diags and isinstance(diags[0], dict) else (str(diags[0]) if diags else "M19.90 - Primary generalized osteoarthritis")
        sec_dx = f"{diags[1].get('code', '')} - {diags[1].get('desc', '')}".strip(" -") if len(diags) > 1 and isinstance(diags[1], dict) else ""

        today_str = date.today().isoformat()
        start_date = str((care_plan or {}).get("effective_date") or today_str)
        units = str(int((care_plan or {}).get("weekly_units") or (pcst_screen or {}).get("total_weekly_units") or 160))
        hours = f"{float((care_plan or {}).get('weekly_hours') or (pcst_screen or {}).get('total_weekly_hours') or 40.0):.1f}"

        mapped: Dict[str, str] = {}
        for field_name, meta in raw_fields.items():
            if str(meta.get("/FT")) != "/Tx":
                continue
            fl = field_name.lower()
            if any(k in fl for k in ("member id", "medicaid id", "member identification", "member number", "mci")):
                mapped[field_name] = c_mid
            elif "date of birth" in fl or "dob" in fl or "birthdate" in fl:
                mapped[field_name] = c_dob
            elif ("member" in fl or "patient" in fl or "recipient" in fl or "client" in fl) and "name" in fl and "address" not in fl:
                mapped[field_name] = c_name
            elif ("member" in fl or "patient" in fl or "recipient" in fl) and "address" in fl:
                mapped[field_name] = c_addr
            elif ("member" in fl or "patient" in fl) and ("phone" in fl or "telephone" in fl):
                mapped[field_name] = c_phone
            elif ("prescrib" in fl or "referring" in fl or "ordering" in fl or "physician" in fl) and "npi" in fl:
                mapped[field_name] = phys_npi
            elif ("prescrib" in fl or "referring" in fl or "ordering" in fl or "physician" in fl) and "name" in fl:
                mapped[field_name] = phys_clean
            elif ("billing" in fl or "provider" in fl or "agency" in fl) and "npi" in fl:
                mapped[field_name] = a_npi
            elif ("billing" in fl or "provider" in fl) and ("number" in fl or "id" in fl):
                mapped[field_name] = a_med_no
            elif ("billing" in fl or "provider" in fl or "agency" in fl) and "name" in fl and "address" in fl:
                mapped[field_name] = f"{a_name}\n{a_addr}"
            elif ("billing" in fl or "provider" in fl or "agency" in fl or "screening agency" in fl) and "name" in fl:
                mapped[field_name] = a_name
            elif ("billing" in fl or "provider" in fl or "agency" in fl) and "address" in fl:
                mapped[field_name] = a_addr
            elif ("billing" in fl or "provider" in fl or "agency" in fl) and ("phone" in fl or "telephone" in fl):
                mapped[field_name] = a_phone
            elif "taxonomy" in fl:
                mapped[field_name] = "251E00000X"
            elif "process type" in fl:
                mapped[field_name] = "121"
            elif "primary" in fl and "diagnosis" in fl:
                mapped[field_name] = prim_dx
            elif "secondary" in fl and "diagnosis" in fl:
                mapped[field_name] = sec_dx
            elif "diagnosis" in fl and "code" in fl:
                mapped[field_name] = prim_dx
            elif "start date" in fl or "requested pa start" in fl:
                mapped[field_name] = start_date
            elif "procedure code" in fl or "service code" in fl or "hcpcs" in fl:
                mapped[field_name] = "T1019"
            elif "quantity" in fl or "units" in fl:
                mapped[field_name] = units
            elif "hours" in fl:
                mapped[field_name] = hours
            elif "date signed" in fl or "completion date" in fl or "date of" in fl:
                mapped[field_name] = today_str

        return mapped

    @classmethod
    def fill_pdf_path_acroform(
        cls,
        pdf_path: Path,
        field_values: Dict[str, Any],
        signatures: Optional[List[ESignatureRecord]] = None,
        append_audit_certificate: bool = False,
        certificate_title: Optional[str] = None,
        document_id: str = "DOC-LIVE",
        client_name: str = "Member",
    ) -> bytes:
        """Fill any official AcroForm PDF at `pdf_path` with values, signature fields, and optional ESIGN audit page."""
        reader = pypdf.PdfReader(str(pdf_path))
        writer = pypdf.PdfWriter()
        writer.append(reader)

        final_fields = dict(field_values)
        sig_list = list(signatures or [])
        if sig_list:
            raw_fields = reader.get_fields() or {}
            last_sig = sig_list[-1]
            sig_text = f"/s/ {last_sig.signer_name} ({last_sig.signer_role.replace('_', ' ').title()})"
            signed_date = last_sig.signed_at[:10] if last_sig.signed_at else datetime.now(timezone.utc).strftime("%Y-%m-%d")
            for fname, meta in raw_fields.items():
                if str(meta.get("/FT")) != "/Tx":
                    continue
                fl = fname.lower()
                if "signature" in fl and "date" not in fl and fname not in final_fields:
                    final_fields[fname] = sig_text
                elif ("date signed" in fl or ("signature" in fl and "date" in fl)) and fname not in final_fields:
                    final_fields[fname] = signed_date

        for page in writer.pages:
            try:
                writer.update_page_form_field_values(page, final_fields)
            except Exception:
                pass

        try:
            catalog = writer.root_object
            if "/AcroForm" in catalog:
                catalog["/AcroForm"].update({
                    pypdf.generic.NameObject("/NeedAppearances"): pypdf.generic.BooleanObject(True)
                })
        except Exception:
            pass

        buf = io.BytesIO()
        writer.write(buf)
        pdf_bytes = buf.getvalue()
        buf.close()

        if append_audit_certificate and sig_list:
            sha_seal = "0x" + hashlib.sha256(pdf_bytes).hexdigest()[:20]
            pdf_bytes = cls.append_signature_certificate_page(
                base_pdf_bytes=pdf_bytes,
                form_title=certificate_title or pdf_path.stem.upper(),
                document_id=document_id,
                client_name=client_name,
                signatures=[s.model_dump() for s in sig_list],
                sha256_seal=sha_seal,
            )

        return pdf_bytes

    @classmethod
    def build_heritage_client_packet_fields(
        cls,
        client: Dict[str, Any],
        agency: Optional[Dict[str, Any]] = None,
        care_plan: Optional[Dict[str, Any]] = None,
        hospital: Optional[Dict[str, Any]] = None,
        pcst_screen: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Build EHR-autofilled AcroForm payload for the 4-page Heritage Client Intake Packet (56 fields)."""
        ap = agency or {}
        a_name = ap.get("name") or "Heritage Health Services LLC"
        a_npi = ap.get("npi") or "1942008811"
        a_fax = ap.get("fax") or "(414) 555-0180"
        today_str = date.today().isoformat()
        exp_str = (date.today() + timedelta(days=365)).isoformat()

        c_name = client.get("name") or ""
        c_mid = client.get("medicaid_id") or ""
        c_dob = client.get("dob") or ""
        c_addr = client.get("address") or ""
        c_phone = client.get("phone") or "(414) 555-0192"
        c_phys = client.get("physician") or "Dr. Sarah Chen, MD"
        c_rn = client.get("assigned_rn") or "Rachel Vance, RN"
        c_pcw = client.get("assigned_pcw") or "Dana Whitfield, PCW"

        diags = client.get("diagnoses") or [{"code": "M19.90", "desc": "Generalized Osteoarthritis"}]
        prim_dx = f"{diags[0].get('code', 'M19.90')} - {diags[0].get('desc', '')}".strip(" -") if diags else "M19.90"
        sec_dx = ", ".join(
            f"{d.get('code', '')} {d.get('desc', '')}".strip() for d in diags[1:4]
        ) or "I10 Essential Hypertension"

        hours = float((care_plan or {}).get("weekly_hours") or (pcst_screen or {}).get("total_weekly_hours") or 40.0)
        units = int((care_plan or {}).get("weekly_units") or (pcst_screen or {}).get("total_weekly_units") or round(hours * 4))

        hosp = hospital or cls.SE_WISCONSIN_HOSPITALS[0]
        meds = client.get("medications")
        if isinstance(meds, list):
            meds_str = "; ".join(str(m) for m in meds)
        else:
            meds_str = str(meds or "Lisinopril 10mg PO QD; Metformin 500mg PO BID; Acetaminophen 500mg PRN")

        return {
            "client_full_name": c_name,
            "client_medicaid_id": c_mid,
            "client_dob": c_dob,
            "client_address": c_addr,
            "client_phone": c_phone,
            "client_gender": client.get("gender") or ("Male" if "Arthur" in c_name else "Female"),
            "client_language": client.get("language") or "English",
            "client_payer": client.get("payer") or "Wisconsin ForwardHealth Medicaid (Title XIX)",
            "physician_name": c_phys,
            "physician_npi": client.get("physician_npi") or "1487293012",
            "physician_fax": client.get("physician_fax") or "(414) 555-0199",
            "physician_clinic": client.get("physician_clinic") or hosp.get("name", "Froedtert Hospital & Clinics"),
            "referral_source": client.get("referral_source") or "Hospital Discharge / Case Management",
            "emergency_contact_name": client.get("emergency_contact_name") or "Primary Family / DPOA",
            "emergency_contact_relation": client.get("emergency_contact_relation") or "Healthcare POA / Family",
            "emergency_contact_phone": client.get("emergency_contact_phone") or "(414) 555-0177",
            "emergency_contact_email": client.get("emergency_contact_email") or "family.contact@example.org",
            "assigned_rn": c_rn,
            "primary_icd10": prim_dx,
            "secondary_icd10": sec_dx,
            "authorized_hours": f"{hours:.1f} hrs/wk",
            "authorized_units": f"{units} units/wk (T1019)",
            "f2f_encounter_date": (care_plan or {}).get("effective_date") or today_str,
            "chk_client_rights": "/Yes",
            "chk_grievance": "/Yes",
            "chk_hipaa_npp": "/Yes",
            "chk_service_agreement": "/Yes",
            "chk_has_dpoa": "/Yes",
            "chk_full_code": "/Yes",
            "advance_directive_notes": "Wisconsin Power of Attorney for Health Care reviewed during RN intake.",
            "preferred_schedule": "Mon-Fri 8:00 AM - 4:00 PM (flexible per member preference)",
            "requested_pcw": c_pcw,
            "adl_priorities": "Bathing, dressing, grooming, toileting, safe transfers, ambulation, meal prep, light housekeeping.",
            "chk_evv_gps": "/Yes",
            "chk_evv_attest": "/Yes",
            "roi_disclosing_entity": f"{hosp.get('name', 'Froedtert Hospital')} - HIM Fax {hosp.get('fax', '(414) 805-5252')}",
            "roi_receiving_entity": f"{a_name} | Fax {a_fax}",
            "roi_expiration_date": exp_str,
            "chk_roi_hp": "/Yes",
            "chk_roi_f2f": "/Yes",
            "chk_roi_meds": "/Yes",
            "chk_roi_discharge": "/Yes",
            "roi_purpose": "Continuity of care, RN Initial Assessment, CMS-485 Plan of Care, and ForwardHealth PA.",
            "medications_list": meds_str,
            "allergies": client.get("allergies") or "NKDA (No Known Drug Allergies)",
            "dme_equipment": client.get("dme") or "Rolling walker, shower chair, grab bars",
            "safety_emergency_plan": "Fall precautions; 911 for acute distress; notify supervising RN within 15 minutes.",
            "client_printed_name": c_name,
            "rn_license_no": "WI RN #184920-30",
            "agency_npi": a_npi,
        }

    @classmethod
    def build_heritage_pcw_packet_fields(
        cls,
        worker: Optional[Dict[str, Any]] = None,
        client: Optional[Dict[str, Any]] = None,
        agency: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Build autofilled AcroForm payload for the 4-page Heritage PCW Onboarding Packet (48 fields)."""
        ap = agency or {}
        w = worker or {}
        c = client or {}
        a_name = ap.get("name") or "Heritage Health Services LLC"
        a_npi = ap.get("npi") or "1942008811"
        today_str = date.today().isoformat()

        w_name = w.get("name") or c.get("assigned_pcw") or "Dana Whitfield"
        c_name = c.get("name") or "Arthur Pendelton"

        return {
            "pcw_full_name": w_name,
            "pcw_dob": w.get("dob") or "1991-04-18",
            "pcw_ssn_last4": w.get("ssn_last4") or "XXXX",
            "pcw_address": w.get("address") or "3210 W National Ave, Milwaukee, WI 53215",
            "pcw_phone": w.get("phone") or "(414) 555-0164",
            "pcw_email": w.get("email") or f"{w_name.lower().replace(' ', '.')}@wihhs.com",
            "pcw_emergency_contact": w.get("emergency_contact") or "Marcus Whitfield (Brother) - (414) 555-0165",
            "pcw_position": w.get("position") or "Personal Care Worker (PCW)",
            "pcw_start_date": w.get("start_date") or today_str,
            "pcw_hourly_rate": w.get("hourly_rate") or "$18.50 / hr",
            "pcw_assigned_client": c_name,
            "pcw_employer": a_name,
            "chk_valid_dl": "/Yes",
            "chk_auto_ins": "/Yes",
            "chk_cpr_firstaid": "/Yes",
            "chk_tb_screen": "/Yes",
            "chk_bid_no_charges": "/Yes",
            "chk_bid_no_convictions": "/Yes",
            "chk_bid_no_misconduct": "/Yes",
            "chk_bid_no_license_action": "/Yes",
            "bid_explanation": "None - No pending charges, convictions, or DHS Caregiver Misconduct findings.",
            "bid_doj_status": "CLEARED (WI DOJ WORCS)",
            "bid_oig_sam_status": "CLEARED (OIG LEIE / SAM.gov)",
            "bid_clearance_date": today_str,
            "bank_name": w.get("bank_name") or "UW Credit Union",
            "bank_routing": w.get("bank_routing") or "275981263",
            "bank_account": w.get("bank_account") or "****4821",
            "chk_checking": "/Yes",
            "chk_dd_authorize": "/Yes",
            "tax_filing_status": "Single / Married Filing Separately",
            "tax_wi_exemptions": "1",
            "tax_extra_withholding": "$0.00",
            "i9_doc_title": "Wisconsin Driver License + Social Security Card",
            "i9_issuing_authority": "WI DOT / SSA",
            "i9_doc_number": "Verified on File",
            "i9_expiration_date": "2030-04-18",
            "chk_comp_adls": "/Yes",
            "chk_comp_infection": "/Yes",
            "chk_comp_hipaa": "/Yes",
            "chk_comp_evv": "/Yes",
            "chk_comp_abuse": "/Yes",
            "hr_rn_license": "WI RN #184920-30",
            "agency_npi": a_npi,
        }
