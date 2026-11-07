"""Tests for Nurse Rachel Agency administrative bridge and tools."""

import pytest
from hermes_agency.bridge import AgencyCoordinator
from hermes_agency.tools.agency_tools import AgencyTools, CoSignRequest, RosterFilter


def test_agency_overview():
    coordinator = AgencyCoordinator(agency_did="did:integrity:agency_milwaukee_care_01")
    overview = coordinator.get_agency_overview()
    assert overview["total_active_patients"] >= 2
    assert overview["pending_alerts_count"] >= 1
    assert "WI_LTC_9901" in [p["patient_id"] for p in overview["roster_summary"]]


def test_supervisory_cosign():
    coordinator = AgencyCoordinator(agency_did="did:integrity:agency_milwaukee_care_01")
    res = coordinator.process_supervisory_cosign(
        escalation_id="ESC_E4A9C12B",
        supervising_rn_did="did:integrity:rn_sarah_miller_4401",
        clinical_instructions="Reviewed glucose spike; coordinated with physician for lab panel.",
    )
    assert res["status"] == "cosigned"
    assert res["ais_re_elevation_signal"] == "SENT_TO_ORACLE"


def test_medicaid_adl_summary():
    coordinator = AgencyCoordinator(agency_did="did:integrity:agency_milwaukee_care_01")
    summary = coordinator.tools.generate_medicaid_adl_summary("WI_LTC_9901")
    assert "Wisconsin DHS 105.17" in summary["compliance_standard"]
    assert summary["adls_delivered"]["bathing"] == 24


def test_audit_dhs_105_17_compliance():
    audit = AgencyTools.audit_dhs_105_17_compliance()
    assert audit["total_clients"] == 3
    assert audit["overdue_count"] >= 1
    assert audit["recoupment_risk_flag"] is True
    assert len(audit["action_required"]) >= 1


def test_burn_rate_analytics():
    analytics = AgencyTools.get_burn_rate_analytics()
    assert analytics["total_weekly_authorized_hours"] > 0
    assert analytics["overall_utilization_pct"] > 0
    assert analytics["estimated_weekly_uncaptured_revenue_usd"] > 0


def test_agency_preset_management():
    presets = AgencyTools.list_available_presets()
    assert "medicaid_ltc" in presets
    assert "private_duty" in presets
    assert "memory_care" in presets

    medicaid_config = AgencyTools.load_agency_preset("medicaid_ltc")
    assert medicaid_config.features.evv_tracking is True
    assert medicaid_config.features.supervisory_clock_sentinel is True

    private_duty_config = AgencyTools.load_agency_preset("private_duty")
    assert private_duty_config.features.evv_tracking is False
    assert private_duty_config.features.supervisory_clock_sentinel is False

    memory_care_config = AgencyTools.load_agency_preset("memory_care")
    assert memory_care_config.features.conversational_companion is False
    assert memory_care_config.features.vitals_monitoring is False


def test_generate_supervisory_dossier():
    dossier = AgencyTools.generate_supervisory_dossier("WI_LTC_9901")
    assert dossier.patient_id == "WI_LTC_9901"
    assert dossier.supervisory_window_days == 60
    assert dossier.adl_adherence_rate_pct > 90.0
    assert "dhs_105_17_checklist" in dossier.model_dump()
    assert dossier.dhs_105_17_checklist["direct_observation_of_care_documented"] is True


def test_agency_supply_depletion_alert():
    alert = AgencyTools.record_supply_depletion_alert({
        "patient_token": "TOKEN_WI_LTC_9901",
        "item_category": "gloves",
        "item_description": "Nitrile exam gloves Size M",
        "current_quantity_remaining": "Empty box",
        "urgency": "urgent_weekend_risk",
    })
    assert alert.agency_order_status == "DISPATCH_SCHEDULED"
    assert alert.item_category == "gloves"


def test_agency_sandata_alt_evv_export():
    alt_evv = AgencyTools.export_sandata_alt_evv_visit({
        "agency_npi": "1982736450",
        "client_medicaid_id": "0123456789",
        "total_minutes": 180,
        "verification_method": "voice_attestation",
    })
    assert alt_evv.agency_npi == "1982736450"
    assert alt_evv.billable_units == 12  # 180 mins / 15
    assert alt_evv.evv_claim_match_key.startswith("CLM_")
    assert alt_evv.aggregator_status == "VERIFIED"


def test_agency_visit_maintenance_audit_logging():
    record = AgencyTools.log_visit_maintenance({
        "visit_id": "VISIT_WI_2026_001",
        "original_clock_in": "2026-11-07T08:15:00Z",
        "adjusted_clock_in": "2026-11-07T08:00:00Z",
        "reason_code": "RC02",
        "justification_notes": "Caregiver forgot clock-in due to immediate assistance with patient transfer.",
        "modified_by_supervisor_did": "did:integrity:rn_supervisor_4401",
    })
    assert record.reason_code.value == "RC02"
    assert len(record.audit_hash) == 64
    assert "immediate assistance" in record.justification_notes


def test_list_and_track_pending_485_orders():
    orders = AgencyTools.list_pending_485_orders()
    assert len(orders) >= 2
    ord1 = orders[0]
    assert ord1.physician_npi == "1487293012"
    assert ord1.days_remaining == 26
    assert ord1.is_overdue is False
    assert ord1.efax_transmission_id == "FAX_TX_99201"


def test_dispatch_485_order_dual_channel():
    dispatched = AgencyTools.dispatch_485_order(
        order_id="485_ORD_TEST_99",
        delivery_method="dual_dispatch",
        fax_number="+1-414-555-8833",
        email="dr.smith@clinic.org",
    )
    assert dispatched.order_id == "485_ORD_TEST_99"
    assert dispatched.status.value in ["dispatched_esign", "dispatched_efax"]
    assert dispatched.days_remaining == 30
    assert len(dispatched.audit_trail_log) >= 1


def test_physician_esign_485_order():
    signed = AgencyTools.record_physician_esign(
        order_id="485_ORD_2026_01",
        signature_data="digital_canvas_stroke_data",
        signer_npi="1487293012",
    )
    assert signed.status.value == "signed_and_verified"
    assert signed.signed_at is not None
    assert signed.provider_signature_svg_or_hash.startswith("SIG_")


def test_referral_intake():
    referral = AgencyTools.create_referral_intake({
        "client_name_first": "Arthur",
        "client_name_last": "Pendleton",
        "client_medicaid_id": "0987654321",
        "source_type": "mco_care_manager",
        "referral_summary": "Referred by Inclusa MCO for 25 hours weekly personal care.",
    })
    assert referral.client_name_first == "Arthur"
    assert referral.client_medicaid_id == "0987654321"
    assert referral.eligibility_status == "VERIFIED_ELIGIBLE"
    assert referral.intake_status == "IN_CLINICAL_TRIAGE"


def test_pcst_assessment_calculation():
    assessment = AgencyTools.perform_pcst_assessment({
        "patient_id": "WI_LTC_9901",
        "adls": [
            {"category": "bathing", "assistance_level": "partial_physical", "times_per_day": 1, "days_per_week": 7},
            {"category": "dressing", "assistance_level": "partial_physical", "times_per_day": 1, "days_per_week": 7},
            {"category": "toileting", "assistance_level": "standby_prompt", "times_per_day": 3, "days_per_week": 7},
            {"category": "eating", "assistance_level": "independent", "times_per_day": 3, "days_per_week": 7},
        ],
    })
    assert assessment.computed_weekly_minutes > 0
    assert assessment.computed_weekly_hours > 0
    assert assessment.computed_t1019_weekly_units > 0
    assert assessment.recommended_supervisory_days == 60


def test_face_to_face_encounter_sentinel():
    # 1. Compliant encounter (4 days post SOC)
    f2f_compliant = AgencyTools.record_face_to_face_encounter({
        "patient_id": "WI_LTC_9901",
        "days_since_soc": 4,
    })
    assert f2f_compliant.is_within_statutory_window is True
    assert f2f_compliant.status == "COMPLIANT"

    # 2. Overdue encounter (> 30 days post SOC)
    f2f_overdue = AgencyTools.record_face_to_face_encounter({
        "patient_id": "WI_LTC_9901",
        "days_since_soc": 35,
    })
    assert f2f_overdue.is_within_statutory_window is False
    assert f2f_overdue.status == "OVERDUE_BILLING_HOLD"


def test_prior_authorization_packaging():
    pa = AgencyTools.submit_prior_authorization_package({
        "patient_id": "WI_LTC_9901",
        "client_medicaid_id": "0123456789",
        "requested_weekly_units": 100,  # 25 hrs/wk
    })
    assert pa.hcpcs_code == "T1019"
    assert pa.hcpcs_modifier == "U1"
    assert pa.approved_weekly_units == 100
    assert pa.approved_weekly_hours == 25.0
    assert pa.status.value == "approved"
    assert pa.forwardhealth_confirmation_number.startswith("WI_PA_CONF_")


def test_hospital_stay_hold_and_resumption():
    # 1. Hospital admission triggers inpatient hold
    stay = AgencyTools.mark_hospital_admission({
        "patient_id": "WI_LTC_9901",
        "facility_name": "Froedtert Hospital",
        "admission_date": "2026-11-01",
    })
    assert stay.inpatient_hold_active is True
    assert stay.post_discharge_reassessment_required is True

    # 2. Discharge resumes care
    resumed = AgencyTools.resume_after_hospital_discharge(stay, "2026-11-05")
    assert resumed.discharge_date == "2026-11-05"
    assert resumed.inpatient_hold_active is False
    assert "Scheduling RN reassessment visit" in resumed.clinical_notes


def test_client_discharge_and_archival():
    discharge = AgencyTools.process_client_discharge({
        "patient_id": "WI_LTC_9901",
        "discharge_reason": "snf_admission",
    })
    assert discharge.discharge_reason == "snf_admission"
    assert discharge.forwardhealth_pa_closed is True
    assert discharge.archive_retention_until == "2032-11-07"
    assert discharge.immutable_archive_hash.startswith("ARCH_")


def test_camera_document_capture_ocr():
    # Simulate snapping a physician prescription with device camera
    capture = AgencyTools.process_camera_document_capture({
        "patient_id": "WI_LTC_9901",
        "document_type": "physician_order_485",
        "raw_image_data": "BASE64_JPEG_CAMERA_FRAME_SNAPPED_BY_RN_4401",
    })
    assert capture.document_type.value == "physician_order_485"
    assert capture.extracted_entities["physician_npi"] == "1487293012"
    assert "Auto-populated CMS-485 order draft" in capture.clinical_action_derived
    assert len(capture.sha256_checksum) == 64
