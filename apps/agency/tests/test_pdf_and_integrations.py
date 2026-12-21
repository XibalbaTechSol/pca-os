"""Unit tests for Fillable PDF Forms, E-Signatures, and Healthcare Data Pipelines."""

import pytest
from datetime import datetime, timezone

from clinical_core.models import (
    FillablePDFFormType,
    FillablePDFDocument,
    ESignatureRecord,
    SandataAltEVVVisit,
    CMSReasonCode,
    RecipientVerificationMethod,
)
from clinical_core.pdf_engine import PDFFormBuilder
from clinical_core.integrations.forwardhealth_edi import (
    EDI270EligibilityInquiry,
    EDI271EligibilityResponse,
)
from clinical_core.integrations.sandata_connector import SandataAltEVVConnector
from clinical_core.integrations.dual_channel_fax import (
    DualChannelFaxManager,
    InboundFaxWebhookPayload,
)
from clinical_core.integrations.magic_link_esign import MagicLinkManager
from clinical_core.integrations.adt_sentinel import (
    ADTSentinelProcessor,
    HL7ADTPayload,
)


def test_pdf_form_builder_cms485_generation_and_seal():
    """Verify CMS-485 creation, field population, PDF rendering, e-signature, and SHA-256 sealing."""
    initial_data = {
        "patient_name": "Eleanor M. Jenkins",
        "medicaid_id": "WI9840218843",
        "start_of_care_date": "2026-11-01",
        "cert_period_from": "2026-11-01",
        "cert_period_to": "2026-12-31",
        "provider_name": "Lakeshore Health Services LLC",
        "provider_npi": "1992014820",
        "primary_icd10": "M19.90 (Osteoarthritis of unspecified site)",
        "adl_orders": "Personal Care Worker assistance with Bathing, Dressing, Transfers 7 days/week",
        "medications": "Lisinopril 10mg daily, Metformin 500mg BID",
        "safety_measures": "Fall precautions, non-skid socks, shower chair",
        "attending_physician_name": "Dr. Robert Chen, MD",
        "physician_npi": "1487293012",
    }

    doc = PDFFormBuilder.create_document(
        document_id="DOC_485_2026_01",
        form_type=FillablePDFFormType.CMS_485_PLAN_OF_CARE,
        patient_id="WI9840218843",
        agency_id="AGENCY_LAKESHORE",
        initial_fields=initial_data,
    )

    assert doc.form_title == "CMS-485 HOME HEALTH CERTIFICATION AND PLAN OF CARE"
    assert doc.fields["patient_name"] == "Eleanor M. Jenkins"
    assert not doc.is_locked_and_sealed

    # Render initial PDF bytes without signature
    raw_pdf = PDFFormBuilder.render_pdf_bytes(doc)
    assert raw_pdf.startswith(b"%PDF")
    assert len(raw_pdf) > 1000

    # Apply Physician Electronic Signature
    sig = ESignatureRecord(
        signer_role="physician",
        signer_name="Dr. Robert Chen, MD",
        signer_identifier="NPI_1487293012",
        signature_data="DATA_URL_BASE64_SIMULATED_STROKES",
        signed_at=datetime.now(timezone.utc).isoformat(),
        ip_address="172.56.21.90",
        did_fingerprint="did:integrity:dr_chen_ed25519",
    )

    sealed_doc, signed_pdf_bytes = PDFFormBuilder.apply_signature_and_seal(doc, sig)

    assert sealed_doc.is_locked_and_sealed
    assert sealed_doc.sha256_seal is not None
    assert len(sealed_doc.sha256_seal) == 64
    assert sealed_doc.pdf_binary_base64 is not None
    assert signed_pdf_bytes.startswith(b"%PDF")

    # Tamper protection: cannot add signature once sealed
    with pytest.raises(ValueError, match="Cannot sign a locked and sealed PDF document"):
        sealed_doc.apply_signature(sig)


def test_pdf_form_builder_pcst_form_f11133():
    """Verify Wisconsin Form F-11133 (PCST) fillable form generation."""
    pcst_data = {
        "member_name": "Arthur Kowalski",
        "medicaid_id": "WI3391028471",
        "screening_date": "2026-11-04",
        "assessor_rn_name": "Rachel Vance, RN (WI-RN-48192)",
        "agency_name": "Lakeshore Health Services",
        "bathing_score": 3,
        "dressing_score": 3,
        "toileting_score": 2,
        "transferring_score": 2,
        "eating_score": 1,
        "authorized_weekly_units": 100,
        "authorized_weekly_hours": 25.0,
    }

    doc = PDFFormBuilder.create_document(
        document_id="DOC_PCST_9902",
        form_type=FillablePDFFormType.WI_PCST_F11133,
        patient_id="WI3391028471",
        agency_id="AGENCY_LAKESHORE",
        initial_fields=pcst_data,
    )

    pdf_bytes = PDFFormBuilder.render_pdf_bytes(doc)
    assert pdf_bytes.startswith(b"%PDF")
    assert len(pdf_bytes) > 1000


def test_forwardhealth_edi_270_271_pipeline():
    """Verify X12 270 generation and 271 eligibility response parsing."""
    inquiry = EDI270EligibilityInquiry(
        agency_npi="1992014820",
        member_medicaid_id="9840218843",
        member_dob="1942-05-14",
        member_first_name="Eleanor",
        member_last_name="Jenkins",
    )

    x12_text = inquiry.to_x12_5010_payload()
    assert "ISA*00*" in x12_text
    assert "NM1*IL*1*JENKINS*ELEANOR" in x12_text
    assert "9840218843" in x12_text

    response = EDI271EligibilityResponse.parse_mock_response(inquiry)
    assert response.is_active_coverage is True
    assert "T1019" in response.authorized_service_codes
    assert response.spenddown_met is True


def test_sandata_alt_evv_connector_transmission():
    """Verify Sandata Alt-EVV REST connector authentication and visit batch submission."""
    connector = SandataAltEVVConnector(
        provider_id="WI_PCA_44910",
        client_id="CLIENT_ID_SANDATA_SANDBOX",
        client_secret="CLIENT_SECRET_SECURE",
    )

    token = connector.authenticate()
    assert token.access_token.startswith("sandata_bearer_")

    visit = SandataAltEVVVisit(
        agency_npi="1982736450",
        client_medicaid_id="0123456789",
        caregiver_worker_id="PCW_BRENDA_102",
        service_date="2026-11-07",
        hcpcs_code="T1019",
        hcpcs_modifier="U1",
        clock_in_time="2026-11-07T08:00:00Z",
        clock_out_time="2026-11-07T10:00:00Z",
        call_in_latitude=43.0389,
        call_in_longitude=-87.9065,
        call_out_latitude=43.0389,
        call_out_longitude=-87.9065,
        device_kiosk_did="did:integrity:kiosk_01",
        total_minutes=120,
        billable_units=8,
        verification_method=RecipientVerificationMethod.VOICE_ATTESTATION,
    )

    result = connector.transmit_visit_batch([visit])
    assert result.status == "ACCEPTED"
    assert result.accepted_visits_count == 1
    assert len(result.sandata_confirmation_numbers) == 1
    assert result.evv_claim_match_keys[0].startswith("CLM_")


def test_dual_channel_fax_dispatch_and_inbound():
    """Verify cloud eFax dispatch generation and inbound signed fax webhook handling."""
    outbound = DualChannelFaxManager.dispatch_485_order_fax(
        physician_name="Dr. Robert Chen, MD",
        fax_number="414-555-0144",
        clinic_name="Milwaukee Internal Medicine Clinic",
        patient_id="WI_LTC_9901",
        pdf_bytes_base64="BASE64_PDF_PAYLOAD_DUMMY",
    )

    assert outbound.status == "DELIVERED_TO_CARRIER"
    assert outbound.barcode_tracking_id.startswith("TRK_FAX_")

    inbound = InboundFaxWebhookPayload(
        fax_id="FAX_IN_991823",
        from_fax_number="414-555-0144",
        pages_count=2,
        received_at="2026-11-07T17:15:00Z",
        raw_pdf_base64="SIGNED_PDF_BASE64_STREAM",
        detected_barcode_id=outbound.barcode_tracking_id,
    )

    receipt = DualChannelFaxManager.handle_inbound_signed_fax(inbound)
    assert receipt["auto_filed_to_vault"] is True
    assert receipt["tracking_id"] == outbound.barcode_tracking_id


def test_magic_link_esign_lifecycle():
    """Verify cryptographic single-use magic link generation, expiration, and validation."""
    mgr = MagicLinkManager(signing_secret="TEST_SECRET_KEY_12345")

    url = mgr.generate_physician_magic_link(
        order_id="ORD_485_01",
        physician_npi="1487293012",
        patient_id="WI_LTC_9901",
        ttl_days=7,
    )

    assert "order=ORD_485_01" in url
    assert "npi=1487293012" in url
    assert "sig=" in url

    # Parse query params from URL
    import urllib.parse
    parsed = urllib.parse.urlparse(url)
    params = urllib.parse.parse_qs(parsed.query)

    is_valid, err = mgr.validate_magic_link(
        order_id=params["order"][0],
        physician_npi=params["npi"][0],
        patient_id=params["patient"][0],
        expires_at_epoch=int(params["exp"][0]),
        provided_signature=params["sig"][0],
    )
    assert is_valid is True
    assert err is None

    # Test tampering
    tampered_valid, tampered_err = mgr.validate_magic_link(
        order_id="ORD_TAMPERED",
        physician_npi=params["npi"][0],
        patient_id=params["patient"][0],
        expires_at_epoch=int(params["exp"][0]),
        provided_signature=params["sig"][0],
    )
    assert tampered_valid is False
    assert "Invalid cryptographic token signature" in tampered_err


def test_adt_hospital_admission_sentinel():
    """Verify that incoming hospital admission triggers an automatic EVV shift freeze."""
    admit_event = HL7ADTPayload(
        message_type="ADT^A01",
        patient_medicaid_id="9840218843",
        patient_name="Eleanor M. Jenkins",
        hospital_name="Froedtert Memorial Hospital",
        admission_timestamp="2026-11-07T14:30:00Z",
    )

    result = ADTSentinelProcessor.process_adt_event(admit_event)
    assert result["action"] == "INPATIENT_HOLD_ACTIVATED"
    assert result["evv_shifts_frozen"] is True

    discharge_event = HL7ADTPayload(
        message_type="ADT^A03",
        patient_medicaid_id="9840218843",
        patient_name="Eleanor M. Jenkins",
        hospital_name="Froedtert Memorial Hospital",
        discharge_timestamp="2026-11-10T11:00:00Z",
    )

    discharge_result = ADTSentinelProcessor.process_adt_event(discharge_event)
    assert discharge_result["action"] == "HOSPITAL_DISCHARGE_LOGGED"
    assert discharge_result["reassessment_required"] is True


def test_webrtc_telehealth_and_encrypted_messaging_lifecycle():
    """Verify WebRTC video call session initiation, DHS 105.17 supervisory credit, and E2EE messaging."""
    from nurse_rachel_agency.tools.agency_tools import AgencyTools
    from clinical_core.models import CallStatus, CallType, TelehealthParticipantRole, MessageChannelType

    # 1. Initiate WebRTC Video Telehealth Session between Nurse Case Manager and Client
    call = AgencyTools.initiate_webrtc_call({
        "call_type": "video_telehealth",
        "initiator_name": "Rachel Vance, RN",
        "initiator_role": "nurse_case_manager",
        "recipient_name": "Eleanor Jenkins",
        "recipient_role": "client",
        "patient_id": "WI_LTC_9901",
    })

    assert call.status == CallStatus.CONNECTED
    assert call.call_type == CallType.VIDEO_TELEHEALTH
    assert call.room_id.startswith("ROOM_")
    assert call.e2ee_srtp_fingerprint.startswith("SHA-256")

    # 2. Complete Call and Credit 60-Day DHS 105.17 Supervisory Review
    completed = AgencyTools.complete_webrtc_call(call, duration_seconds=900, log_as_supervisory=True)
    assert completed.status == CallStatus.COMPLETED
    assert completed.duration_seconds == 900
    assert completed.supervisory_co_visit_logged is True
    assert completed.ended_at is not None

    # 3. Send Tri-Directional Encrypted Message between Nurse Case Manager and PCW
    msg = AgencyTools.send_encrypted_clinical_message({
        "channel_type": "nurse_pcw",
        "patient_id": "WI_LTC_9901",
        "sender_name": "Rachel Vance, RN",
        "sender_role": "nurse_case_manager",
        "content_text": "Brenda, please ensure Eleanor wears non-skid compression socks during morning ambulation.",
        "is_voice_memo": False,
    })

    assert msg.channel_type == MessageChannelType.NURSE_PCW
    assert msg.sender_role == TelehealthParticipantRole.NURSE_CASE_MANAGER
    assert len(msg.sha256_checksum) == 64
    assert msg.read_receipt is True


def test_wisconsin_t19_insurance_verification():
    """Verify Title XIX (T19) Standard Medicaid insurance coverage verification."""
    from nurse_rachel_agency.tools.agency_tools import AgencyTools
    from clinical_core.integrations import WisconsinMedicaidProgram

    report = AgencyTools.verify_wisconsin_medicaid_insurance({
        "agency_npi": "1992014820",
        "member_medicaid_id": "9840218843",
        "member_dob": "1942-05-14",
        "first_name": "Eleanor",
        "last_name": "Jenkins",
    })

    assert report.primary_program == WisconsinMedicaidProgram.T19_STANDARD
    assert report.t19_details.is_t19_active is True
    assert report.t19_details.t1019_personal_care_covered is True
    assert report.is_billable_for_t1019 is True
    assert report.eligibility_status == "ACTIVE_ELIGIBLE"
    assert report.forwardhealth_trace_number.startswith("FWD_TRC_")


def test_wisconsin_mapp_medicaid_purchase_plan_verification():
    """Verify MAPP (Medicaid Purchase Plan) insurance verification, monthly premium, and work tracking."""
    from nurse_rachel_agency.tools.agency_tools import AgencyTools
    from clinical_core.integrations import WisconsinMedicaidProgram

    # MAPP member test
    report = AgencyTools.verify_wisconsin_medicaid_insurance({
        "agency_npi": "1992014820",
        "member_medicaid_id": "3391028471",  # Ends in 71 -> MAPP profile
        "member_dob": "1955-08-20",
        "first_name": "Arthur",
        "last_name": "Kowalski",
    })

    assert report.primary_program == WisconsinMedicaidProgram.MAPP
    assert report.mapp_details is not None
    assert report.mapp_details.is_mapp_enrolled is True
    assert report.mapp_details.monthly_premium_amount == 25.0
    assert report.mapp_details.premium_paid_through_date == "2026-11-30"
    assert report.mapp_details.premium_past_due is False
    assert report.is_billable_for_t1019 is True

    # Check dedicated MAPP premium status check helper
    premium_status = AgencyTools.check_mapp_premium_status("3391028471")
    assert premium_status["is_mapp"] is True
    assert premium_status["premium_paid_current"] is True
    assert premium_status["t1019_billable"] is True


def test_agency_user_auth_via_auth0():
    """Verify Auth0-brokered identity representation (the only provider)."""
    from nurse_rachel_agency.tools.agency_tools import AgencyTools
    from clinical_core.models import AuthProvider, UserRole

    user = AgencyTools.authenticate_agency_user({
        "auth_provider": "auth0",
        "email": "rachel@lakeshorehealth.org",
        "full_name": "Rachel Vance, RN",
        "role": "clinical_supervisor_rn",
    })

    assert user.auth_provider == AuthProvider.AUTH0
    assert user.google_domain is None
    assert user.google_subject_id is None
    assert user.session_token.startswith("sess_nurch_")
    assert user.role == UserRole.CLINICAL_SUPERVISOR_RN


def test_unified_communications_inbox_omnichannel():
    """Verify unified omnichannel agency hub (Email, Phone, Fax, Referral, Renewal)."""
    from nurse_rachel_agency.tools.agency_tools import AgencyTools
    from clinical_core.models import OmnichannelChannelType

    # Fetch all items across all channels
    all_items = AgencyTools.get_unified_communications_inbox("AGENCY_LAKESHORE_01")
    assert len(all_items) == 5

    channels_present = {item.channel for item in all_items}
    assert OmnichannelChannelType.REFERRAL in channels_present
    assert OmnichannelChannelType.FAX in channels_present
    assert OmnichannelChannelType.PHONE in channels_present
    assert OmnichannelChannelType.RENEWAL in channels_present
    assert OmnichannelChannelType.EMAIL in channels_present

    # Test channel filtering for referrals
    referrals_only = AgencyTools.get_unified_communications_inbox(
        "AGENCY_LAKESHORE_01", channel_filter=OmnichannelChannelType.REFERRAL
    )
    assert len(referrals_only) == 1
    assert referrals_only[0].title == "New Inpatient Hospital Referral (Froedtert Memorial)"
    assert referrals_only[0].metadata["icd10"] == "M19.90"


def test_official_forwardhealth_f11018_acroform_autofill_and_esign():
    """Verify original State of Wisconsin ForwardHealth Form F-11018 (PA/RF) AcroForm filling & e-signing."""
    import pypdf
    import io

    billing_agency = {
        "name": "Heritage Health Services LLC",
        "street": "100 E Wisconsin Ave, Suite 400",
        "city_state_zip": "Milwaukee, WI 53202",
        "provider_number": "WI-PCA-44910",
        "taxonomy": "251E00000X",
        "phone": "(414) 555-0192",
    }
    member = {
        "name": "Kowalski, Arthur M.",
        "mid": "WI3391028471",
        "address": "2841 N Cramer St, Milwaukee, WI 53211",
        "dob": "1948-03-22",
    }
    physician = {
        "name": "Dr. Robert Chen, MD",
        "npi": "1487293012",
    }
    service_line = {
        "hcpcs": "T1019",
        "mod1": "U1",
        "mod2": "TV",
        "desc": "Personal Care Services, per 15 min",
        "pos": "12",
        "units": "624",
        "charge": 4992.00,
    }
    diagnoses = [
        {"code": "M19.90", "desc": "Osteoarthritis of unspecified site"},
        {"code": "I10", "desc": "Essential (primary) hypertension"},
    ]

    fields = PDFFormBuilder.build_f11018_parf_fields(
        billing_agency=billing_agency,
        member=member,
        physician=physician,
        service_line=service_line,
        diagnoses=diagnoses,
        start_date="2026-11-01",
    )

    sig = ESignatureRecord(
        signer_role="physician",
        signer_name="Dr. Robert Chen, MD",
        signer_identifier="NPI_1487293012",
        signature_data="DATA_URL_BASE64_SIMULATED_STROKES",
        signed_at="2026-11-01T10:00:00Z",
        ip_address="172.56.21.90",
        did_fingerprint="did:integrity:dr_chen_ed25519",
    )

    pdf_bytes = PDFFormBuilder.fill_official_state_acroform(
        form_type=FillablePDFFormType.WI_PARF_F11018,
        field_values=fields,
        signature=sig,
    )

    assert pdf_bytes.startswith(b"%PDF")
    assert len(pdf_bytes) > 2_000_000  # Original state form is ~2.5MB

    # Verify filled values can be read back by standard PDF parser
    reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
    read_fields = reader.get_fields() or {}

    assert read_fields.get("Process Type", {}).get("/V") == "121"
    assert read_fields.get("Billing Provider Number", {}).get("/V") == "WI-PCA-44910"
    assert read_fields.get("Member ID Number", {}).get("/V") == "WI3391028471"
    assert read_fields.get("Service Code or National Drug Code (NDC)_Row 1", {}).get("/V") == "T1019"
    assert "Dr. Robert Chen" in read_fields.get("SIGNATURE – Requesting Provider", {}).get("/V", "")


def test_official_forwardhealth_f11134_provider_acknowledgement_autofill_and_esign():
    """Verify original State of Wisconsin ForwardHealth Form F-11134 Provider Acknowledgement filling & e-signing."""
    import pypdf
    import io

    fields = {
        "Provider Number": "WI-PCA-44910",
        "Name — Personal Care Services Provider": "Heritage Health Services LLC",
        "Member ID": "WI3391028471",
        "Name — Member": "Arthur Kowalski",
    }

    sig = ESignatureRecord(
        signer_role="agency_administrator",
        signer_name="Rachel Vance, RN, BSN",
        signer_identifier="WI-RN-48192",
        signature_data="DATA_URL_BASE64_SIMULATED_STROKES",
        signed_at="2026-11-01T10:15:00Z",
        ip_address="172.56.21.90",
        did_fingerprint="did:integrity:rachel_admin_did",
    )

    pdf_bytes = PDFFormBuilder.fill_official_state_acroform(
        form_type=FillablePDFFormType.WI_PROVIDER_ACK_F11134,
        field_values=fields,
        signature=sig,
    )

    assert pdf_bytes.startswith(b"%PDF")
    assert len(pdf_bytes) > 30_000

    reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
    read_fields = reader.get_fields() or {}

    assert read_fields.get("Provider Number", {}).get("/V") == "WI-PCA-44910"
    assert read_fields.get("Member ID", {}).get("/V") == "WI3391028471"
    assert "Rachel Vance" in read_fields.get("SIGNATURE — Authorized Representative of the Billing Provider", {}).get("/V", "")


def test_pcst_playwright_gateway_calculation_and_generation():
    """Verify PCST gateway scoring algorithm, weekly T1019 units, and cryptographic record generation."""
    from clinical_core.integrations.pcst_playwright_bridge import (
        PCSTADLScores,
        PCSTPlaywrightGateway,
    )

    scores = PCSTADLScores(
        bathing=3,      # 50 min
        dressing=3,     # 35 min
        toileting=2,    # 30 min
        transferring=3, # 45 min
        mobility=2,     # 20 min
        eating=2,       # 20 min
        behaviors_bonus=True, # +3.5 hrs
        delegated_nursing_acts=["Catheter Care", "Bowel Program"], # +4.0 hrs
    )

    alloc = PCSTPlaywrightGateway.calculate_weekly_allocation(scores)
    # Daily minutes = 50 + 35 + 30 + 45 + 20 + 20 = 200 min/day
    # Weekly ADL hours = (200 * 7) / 60 = 23.333 hrs
    # With behaviors (+3.5) and delegated nursing (+4.0) = 30.833 -> 30.8 hrs
    assert alloc["daily_minutes"] == 200
    assert alloc["weekly_hours"] == 30.8
    assert alloc["weekly_units"] == 123  # 30.8 * 4 = 123.2 -> int 123

    record = PCSTPlaywrightGateway.generate_pcst(
        member_id="4490112940",
        member_name="Arthur Kowalski",
        agency_provider_number="WI-PCA-44910",
        agency_name="Heritage Health Services LLC",
        screener_rn_name="Patricia Nolan, RN",
        screener_license_number="WI-RN-48192",
        adl_scores=scores,
        screen_date="2026-11-01",
    )

    assert record.member_id == "4490112940"
    assert record.calculated_weekly_hours == 30.8
    assert record.calculated_weekly_units == 123
    assert record.status == "SEALED"
    assert record.sha256_seal is not None
    assert record.screen_id.startswith("WI-PCST-2026-")
    assert "Wis. Admin. Code § DHS 107.112" in record.medical_necessity_justification


def test_pcst_playwright_gateway_inter_agency_transfer():
    """Verify seamless inter-agency PCST transfer under Wis. Admin. Code § DHS 105.17 without re-screening."""
    from clinical_core.integrations.pcst_playwright_bridge import (
        PCSTADLScores,
        PCSTPlaywrightGateway,
        PCSTTransferRequest,
    )

    scores = PCSTADLScores(bathing=2, dressing=2, toileting=2, transferring=2, mobility=2, eating=1)
    screen = PCSTPlaywrightGateway.generate_pcst(
        member_id="3892019481",
        member_name="Eleanor Jenkins",
        agency_provider_number="WI-PCA-88201",
        agency_name="Lakeshore Home Health LLC",
        screener_rn_name="Sarah Miller, RN",
        screener_license_number="WI-RN-39102",
        adl_scores=scores,
        screen_date="2026-08-15",
    )

    transfer_req = PCSTTransferRequest(
        member_id="3892019481",
        originating_provider_number="WI-PCA-88201",
        originating_agency_name="Lakeshore Home Health LLC",
        receiving_provider_number="WI-PCA-44910",
        receiving_agency_name="Heritage Health Services LLC",
        screen_id=screen.screen_id,
        effective_transfer_date="2026-11-08",
        transfer_reason="client_choice_agency_change",
        supervising_rn_attestation="Patricia Nolan, RN attests that member remains clinically stable and active PCST screen is adopted under DHS 105.17.",
    )

    transfer_res = PCSTPlaywrightGateway.transfer_pcst(transfer_req, existing_screen=screen)

    assert transfer_res["transfer_status"] == "COMPLETED"
    assert transfer_res["rescreen_required"] is False
    assert transfer_res["originating_agency"]["provider_number"] == "WI-PCA-88201"
    assert transfer_res["receiving_agency"]["provider_number"] == "WI-PCA-44910"
    assert transfer_res["forwardhealth_edi_278_confirmation"].startswith("FH-XFER-278-")
    assert screen.status == "TRANSFERRED"
    assert screen.agency_provider_number == "WI-PCA-44910"
    assert len(screen.transfer_history) == 1


def test_pcst_playwright_gateway_export_acroform():
    """Verify PCST Form F-11133 official AcroForm population and sealing via the gateway."""
    import pypdf
    import io
    from clinical_core.integrations.pcst_playwright_bridge import (
        PCSTADLScores,
        PCSTPlaywrightGateway,
    )

    scores = PCSTADLScores(bathing=3, dressing=3, toileting=2, transferring=2, mobility=2, eating=1)
    screen = PCSTPlaywrightGateway.generate_pcst(
        member_id="4490112940",
        member_name="Arthur Kowalski",
        agency_provider_number="WI-PCA-44910",
        agency_name="Heritage Health Services LLC",
        screener_rn_name="Patricia Nolan, RN",
        screener_license_number="WI-RN-48192",
        adl_scores=scores,
        screen_date="2026-11-01",
    )

    sig = ESignatureRecord(
        signer_role="screener_rn",
        signer_name="Patricia Nolan, RN",
        signer_identifier="WI-RN-48192",
        signature_data="DATA_URL_BASE64_SIMULATED_STROKES",
        signed_at="2026-11-01T14:30:00Z",
        ip_address="172.56.21.90",
        did_fingerprint="did:integrity:nolan_rn_did",
    )

    pdf_bytes = PCSTPlaywrightGateway.export_pcst_acroform(screen, signature=sig)
    assert pdf_bytes.startswith(b"%PDF")
    assert len(pdf_bytes) > 500_000

    reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
    read_fields = reader.get_fields() or {}

    assert read_fields.get("Name – Screening Agency", {}).get("/V") == "Heritage Health Services LLC"
    assert read_fields.get("Billing Provider Number", {}).get("/V") == "WI-PCA-44910"
    assert read_fields.get("Specify member number", {}).get("/V") == "4490112940"
    assert "Patricia Nolan" in read_fields.get("Name – Screener (First Name, Middle Initial, Last Name)", {}).get("/V", "")


def test_all_ten_official_state_forms_are_fillable_acroforms():
    """Verify all 10 official Wisconsin DHS, ForwardHealth & CMS forms are verified fillable AcroForms."""
    forms_to_verify = [
        FillablePDFFormType.WI_PARF_F11018,
        FillablePDFFormType.WI_PCST_F11133,
        FillablePDFFormType.WI_PA_ADDENDUM_F11136,
        FillablePDFFormType.WI_PROVIDER_ACK_F11134,
        FillablePDFFormType.WI_CLIENT_RIGHTS_F11049,
        FillablePDFFormType.WI_PC_AGENCY_REQUEST_F11042,
        FillablePDFFormType.WI_HOME_HEALTH_PA_F11075,
        FillablePDFFormType.WI_HIPAA_ROI_F82009,
        FillablePDFFormType.CMS_485_PLAN_OF_CARE,
        FillablePDFFormType.WI_CAREGIVER_BID_F00180,
    ]

    total_acroform_fields = 0
    for form_type in forms_to_verify:
        fields = PDFFormBuilder.get_official_acroform_fields(form_type)
        assert len(fields) > 0, f"Form {form_type} has zero fillable fields!"
        total_acroform_fields += len(fields)

    assert total_acroform_fields >= 600, f"Expected >600 fields across 10 official forms, got {total_acroform_fields}"


def test_official_cms485_and_hipaa_roi_autofill_and_seal():
    """Verify fillable CMS-485 and Wisconsin HIPAA ROI (F-82009) autofill and e-signature."""
    import pypdf
    import io

    # 1. CMS-485 Plan of Care
    cms_fields = {
        "1_patient_medicaid_no": "WI4490112940",
        "2_start_of_care_date": "2026-11-01",
        "6_patient_name_address": "Arthur Kowalski, 2841 N Cramer St, Milwaukee WI 53211",
        "9_primary_icd10": "G20.A1 (Parkinsonism with postural instability)",
        "14_discipline_orders": "Personal Care Worker assistance with Bathing, Dressing, Transfers 7 days/wk (T1019)",
        "17_physician_npi": "1487293012",
    }
    cms_sig = ESignatureRecord(
        signer_role="physician",
        signer_name="Dr. Robert Chen, MD",
        signer_identifier="NPI_1487293012",
        signature_data="DATA_URL_BASE64_SIMULATED_STROKES",
        signed_at="2026-11-01T10:00:00Z",
        ip_address="172.56.21.90",
        did_fingerprint="did:integrity:chen_md_did",
    )
    cms_bytes = PDFFormBuilder.fill_official_state_acroform(
        form_type=FillablePDFFormType.CMS_485_PLAN_OF_CARE,
        field_values=cms_fields,
        signature=cms_sig,
    )
    assert cms_bytes.startswith(b"%PDF")
    r1 = pypdf.PdfReader(io.BytesIO(cms_bytes))
    read1 = r1.get_fields() or {}
    assert read1.get("1_patient_medicaid_no", {}).get("/V") == "WI4490112940"
    assert "Dr. Robert Chen" in read1.get("19_physician_signature", {}).get("/V", "")

    # 2. Wisconsin HIPAA ROI (F-82009)
    roi_fields = {
        "member_name": "Arthur Kowalski",
        "forwardhealth_mid": "4490112940",
        "disclosing_organization": "Froedtert & MCW Memorial Hospital",
        "receiving_organization": "Heritage Health Services LLC (WI-PCA-44910)",
        "disclosure_purpose": "Wisconsin Medicaid Title XIX Personal Care Assessment & Prior Authorization",
    }
    roi_sig = ESignatureRecord(
        signer_role="client",
        signer_name="Arthur Kowalski",
        signer_identifier="MID_4490112940",
        signature_data="DATA_URL_BASE64_SIMULATED_STROKES",
        signed_at="2026-11-01T11:00:00Z",
        ip_address="172.56.21.90",
        did_fingerprint="did:integrity:arthur_did",
    )
    roi_bytes = PDFFormBuilder.fill_official_state_acroform(
        form_type=FillablePDFFormType.WI_HIPAA_ROI_F82009,
        field_values=roi_fields,
        signature=roi_sig,
    )
    assert roi_bytes.startswith(b"%PDF")
    r2 = pypdf.PdfReader(io.BytesIO(roi_bytes))
    read2 = r2.get_fields() or {}
    assert read2.get("member_name", {}).get("/V") == "Arthur Kowalski"
    assert "Arthur Kowalski" in read2.get("signature_individual_representative", {}).get("/V", "")


def test_npi_registry_router_and_agency_profile_form_autopopulate():
    """Verify NPI Registry lookup/search/Luhn verification and Agency Profile live AcroForm autopopulation."""
    from fastapi.testclient import TestClient
    from clinical_core.api.server import app
    import pypdf
    import io

    client = TestClient(app)

    # 1. Lookup single NPI (Dr. Sarah Chen, MD - 1487920184)
    r_lookup = client.get("/api/npi/lookup?npi=1487920184")
    assert r_lookup.status_code == 200
    data_lookup = r_lookup.json()
    assert data_lookup["npi"] == "1487920184"
    assert "Sarah Chen" in data_lookup["provider_name"]

    # 2. Search NPI directory by organization/city
    r_search = client.get("/api/npi/search?query=Lakeshore&state=WI")
    assert r_search.status_code == 200
    data_search = r_search.json()
    assert data_search["total_results"] >= 1
    assert any(p["npi"] == "1942008811" for p in data_search["results"])

    # 3. Verify NPI Luhn check-digit (CMS 80840 prefix)
    r_verify = client.post("/api/npi/verify?npi=1942008811")
    assert r_verify.status_code == 200
    data_verify = r_verify.json()
    assert data_verify["is_valid_format"] is True
    assert data_verify["in_wisconsin_registry"] is True

    # 4. Live AcroForm render with custom Agency Profile overrides
    r_pdf = client.get(
        "/api/forms/render-live"
        "?form_id=F-11018"
        "&client_id=c-arthur"
        "&agency_name=Lakeshore+Personal+Care+LLC"
        "&agency_npi=1821094432"
        "&agency_medicaid_no=100088991"
    )
    assert r_pdf.status_code == 200
    assert r_pdf.content.startswith(b"%PDF")
    reader = pypdf.PdfReader(io.BytesIO(r_pdf.content))
    fields = reader.get_fields() or {}
    assert "Lakeshore Personal Care LLC" in fields.get("Name and Address - Billing Provider (Street, City, State, ZIP+4 Code)", {}).get("/V", "")
    assert fields.get("Billing Provider Number", {}).get("/V") == "100088991"


def test_cms485_builder_validation_and_dual_signature_audit_certificate():
    """Verify 22-box CMS-485 EHR builder, 60-day validation, role-aware RN+MD dual signing, and Page 2 ESIGN Audit Certificate."""
    import pypdf
    import io

    # 1x1 valid PNG data URL simulating canvas signature stroke
    sample_png_data_url = (
        "data:image/png;base64,"
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    )

    client_data = {
        "id": "c-arthur",
        "name": "Arthur Kowalski",
        "medicaid_id": "4490112940",
        "dob": "1938-07-29",
        "address": "1842 N Prospect Ave, Apt 8B, Milwaukee, WI 53202",
        "phone": "(414) 555-0184",
        "physician": "Dr. Robert Chen, MD (NPI 1093847211 · Aurora Internal Med)",
        "f2f_date": "2026-10-22",
        "f2f_status": "Verified (Dr. Chen · ACA §6407)",
        "diagnoses": [
            {"code": "M19.90", "desc": "Primary generalized osteoarthritis"},
            {"code": "I48.91", "desc": "Atrial fibrillation"},
        ],
        "medications": [
            {"name": "Eliquis 5mg", "schedule": "BID", "alert": "HIGH-RISK ANTICOAGULANT"},
            {"name": "Lisinopril 20mg", "schedule": "Daily", "alert": "Check orthostatic BP"},
        ],
    }
    pcst_data = {"bathing_score": 3, "dressing_score": 3, "transfer_score": 2, "total_weekly_hours": 40.0, "total_weekly_units": 160}
    care_plan_data = {"weekly_hours": 40.0, "weekly_units": 160, "effective_date": "2026-11-01"}

    fields = PDFFormBuilder.build_cms485_fields(
        client=client_data,
        care_plan=care_plan_data,
        pcst_screen=pcst_data,
    )
    assert fields["1_patient_medicaid_no"] == "4490112940"
    assert fields["3_cert_period_from"] == "2026-11-01"
    assert fields["3_cert_period_to"] == "2026-12-30"
    assert fields["17_physician_npi"] == "1093847211"
    assert "Eliquis 5mg" in fields["11_medications"]
    assert "Bleeding precautions" in fields["13_safety_measures"]
    assert "Bathing (Score 3 - Max Assist)" in fields["12_functional_limitations"]

    val = PDFFormBuilder.validate_cms485_fields(fields)
    assert val["is_clinically_complete"] is True
    assert val["completeness_pct"] == 100
    assert val["cert_period_days"] == 60
    assert val["physician_npi_valid"] is True
    assert val["signature_status"] == "UNSIGNED_DRAFT"

    # Negative validation check (>60 days & bad NPI)
    bad_fields = dict(fields)
    bad_fields["3_cert_period_to"] = "2027-02-15"
    bad_fields["17_physician_npi"] = "12345"
    bad_val = PDFFormBuilder.validate_cms485_fields(bad_fields)
    assert bad_val["is_clinically_complete"] is False
    assert bad_val["physician_npi_valid"] is False
    assert len(bad_val["warnings"]) >= 2

    # Step 1: RN signs Box 18 ONLY (must NOT fill or hardcode Box 19 physician!)
    rn_sig = ESignatureRecord(
        signer_role="supervising_rn",
        signer_name="Patricia Nolan, RN, BSN",
        signer_identifier="WI-RN-184920-30",
        signature_data=sample_png_data_url,
        signed_at="2026-11-01T09:00:00Z",
        ip_address="10.0.0.12",
        did_fingerprint="did:integrity:rn_nolan_ed25519",
    )
    rn_pdf = PDFFormBuilder.fill_official_state_acroform(
        form_type=FillablePDFFormType.CMS_485_PLAN_OF_CARE,
        field_values=fields,
        signatures=[rn_sig],
        append_audit_certificate=False,
    )
    r_rn = pypdf.PdfReader(io.BytesIO(rn_pdf))
    f_rn = r_rn.get_fields() or {}
    assert len(r_rn.pages) == 1
    assert "Patricia Nolan" in f_rn.get("18_nurse_signature", {}).get("/V", "")
    assert f_rn.get("19_physician_signature", {}).get("/V", "") == ""

    # Step 2: Physician co-signs Box 19 + append Page 2 ESIGN/UETA Audit Certificate
    md_sig = ESignatureRecord(
        signer_role="attending_physician",
        signer_name="Dr. Robert Chen, MD",
        signer_identifier="1093847211",
        signature_data=sample_png_data_url,
        signed_at="2026-11-01T14:30:00Z",
        ip_address="172.56.21.90",
        did_fingerprint="did:integrity:md_chen_ed25519",
    )
    dual_pdf = PDFFormBuilder.fill_official_state_acroform(
        form_type=FillablePDFFormType.CMS_485_PLAN_OF_CARE,
        field_values=fields,
        signatures=[rn_sig, md_sig],
        append_audit_certificate=True,
    )
    r_dual = pypdf.PdfReader(io.BytesIO(dual_pdf))
    f_dual = r_dual.get_fields() or {}
    assert len(r_dual.pages) == 2
    assert "Patricia Nolan" in f_dual.get("18_nurse_signature", {}).get("/V", "")
    assert "Dr. Robert Chen" in f_dual.get("19_physician_signature", {}).get("/V", "")
    cert_text = r_dual.pages[1].extract_text() or ""
    assert "ELECTRONIC SIGNATURE" in cert_text
    assert "CRYPTOGRAPHIC SEAL CERTIFICATE" in cert_text
    assert "Patricia Nolan" in cert_text
    assert "Dr. Robert Chen" in cert_text


def test_cms485_api_autofill_dual_sign_dispatch_and_vault_binary():
    """End-to-end API test for CMS-485 EHR autofill preview, record creation, RN+MD co-signing, magic-link dispatch, POST render-live, and vault PDF binary retrieval."""
    from fastapi.testclient import TestClient
    from clinical_core.api.server import app
    import pypdf
    import io

    client = TestClient(app)

    # 1. Live EHR autofill preview
    r_prev = client.get("/api/forms/autofill-preview/CMS-485?client_id=c-arthur")
    assert r_prev.status_code == 200
    prev_data = r_prev.json()
    assert prev_data["form_id"] == "CMS-485"
    assert prev_data["fields"]["1_patient_medicaid_no"] == "4490112940"
    assert prev_data["validation"]["is_clinically_complete"] is True

    # 2. Autofill & persist record
    r_auto = client.post(
        "/api/forms/autofill",
        json={
            "form_id": "CMS-485",
            "client_id": "c-arthur",
            "custom_overrides": {"15_goals_discharge_plan": "Maintain independent home living with 0 falls."},
        },
    )
    assert r_auto.status_code == 200
    auto_data = r_auto.json()
    record_id = auto_data["form_id"]
    assert auto_data["fields"]["15_goals_discharge_plan"] == "Maintain independent home living with 0 falls."

    # 3. RN signs Box 18 -> RN_SIGNED_PENDING_MD
    r_rn = client.post(
        f"/api/forms/{record_id}/sign",
        json={
            "signer_name": "Patricia Nolan, RN, BSN",
            "signer_role": "supervising_rn",
            "signer_identifier": "WI-RN-184920-30",
            "signature_data": "/s/ Patricia Nolan, RN, BSN",
        },
    )
    assert r_rn.status_code == 200
    rn_data = r_rn.json()
    assert rn_data["status"] == "RN_SIGNED_PENDING_MD"
    assert rn_data["signatures_count"] == 1

    # 4. Dispatch Physician Magic-Link E-Sign
    r_disp = client.post(
        f"/api/forms/{record_id}/dispatch-signature",
        json={
            "recipient_name": "Dr. Robert Chen, MD",
            "recipient_role": "Physician",
            "recipient_fax": "414-555-0144",
            "physician_npi": "1093847211",
        },
    )
    assert r_disp.status_code == 201
    disp_data = r_disp.json()
    assert disp_data["status"] == "DISPATCHED"
    assert disp_data["fax_queued"] is True
    assert "sig=" in disp_data["signed_hmac_url"]

    # 5. Physician co-signs Box 19 -> FULLY_SIGNED_SEALED + archived to vault
    r_md = client.post(
        f"/api/forms/{record_id}/sign",
        json={
            "signer_name": "Dr. Robert Chen, MD",
            "signer_role": "attending_physician",
            "signer_identifier": "1093847211",
            "signature_data": "/s/ Dr. Robert Chen, MD",
        },
    )
    assert r_md.status_code == 200
    md_data = r_md.json()
    assert md_data["status"] == "FULLY_SIGNED_SEALED"
    assert md_data["signatures_count"] == 2
    vault_doc_id = md_data["vault_document_id"]
    assert vault_doc_id is not None

    # 6. Tamper protection: signing a fully sealed form returns 409
    r_dup = client.post(
        f"/api/forms/{record_id}/sign",
        json={
            "signer_name": "Unauthorized Signer",
            "signer_role": "attending_physician",
            "signer_identifier": "0000000000",
        },
    )
    assert r_dup.status_code == 409

    # 7. Vault serves exact sealed 2-page PDF binary
    r_vault = client.get(f"/api/vault/documents/{vault_doc_id}/pdf")
    assert r_vault.status_code == 200
    assert r_vault.headers.get("X-Vault-Source") == "SEALED_BINARY"
    v_reader = pypdf.PdfReader(io.BytesIO(r_vault.content))
    assert len(v_reader.pages) == 2

    # 8. POST /api/forms/render-live with custom overrides + signatures
    r_post_pdf = client.post(
        "/api/forms/render-live",
        json={
            "form_id": "CMS-485",
            "client_id": "c-arthur",
            "field_overrides": {"13_safety_measures": "Custom Fall Mat & Gait Belt Protocol"},
            "signatures": [
                {
                    "signer_name": "Patricia Nolan, RN",
                    "signer_role": "supervising_rn",
                    "signer_identifier": "WI-RN-184920-30",
                    "signature_data": "/s/ Patricia Nolan, RN",
                }
            ],
            "append_audit_certificate": True,
        },
    )
    assert r_post_pdf.status_code == 200
    assert r_post_pdf.headers.get("X-Signatures-Count") == "1"
    p_reader = pypdf.PdfReader(io.BytesIO(r_post_pdf.content))
    assert len(p_reader.pages) == 2
    p_fields = p_reader.get_fields() or {}
    assert p_fields.get("13_safety_measures", {}).get("/V") == "Custom Fall Mat & Gait Belt Protocol"







