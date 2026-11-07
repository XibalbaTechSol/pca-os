"""Tests for Nurse Rachel Client vertical, Shield PreToolUse gate, and AIS feedback loop."""

import pytest
from pathlib import Path
from datetime import datetime, timezone

from clinical_core.models import (
    ADLCategory,
    AgencyConfig,
    AgencyFeatureFlags,
    AssistanceLevel,
    EVVVisitRecord,
)
from nurse_rachel_client.agent import NurseRachelAgent
from nurse_rachel_client.governor import ActionSpaceZone
from nurse_rachel_client.vault import PatientVault


@pytest.fixture
def temp_vault(tmp_path: Path) -> PatientVault:
    secret = b"unit-test-super-secret-key-32b!"
    return PatientVault(storage_root=tmp_path / "vaults", vault_secret_key=secret)


@pytest.fixture
def agent(temp_vault: PatientVault) -> NurseRachelAgent:
    did = "did:integrity:test_nurse_rachel_client_001"
    return NurseRachelAgent(agent_did=did, vault=temp_vault, initial_ais=1.0)


@pytest.mark.asyncio
async def test_nominal_vitals_logging_green_zone(agent: NurseRachelAgent):
    """Verify nominal vitals logging executes and records cleanly in the Green zone."""
    patient_id = "patient_wi_medicaid_9901"
    token = agent.start_patient_session(patient_id)
    assert token.startswith("SUBJECT_")
    assert agent.governor.current_zone == ActionSpaceZone.GREEN

    tool_args = {
        "patient_token": token,
        "systolic_bp": 128,
        "diastolic_bp": 82,
        "heart_rate_bpm": 74,
        "oxygen_saturation_pct": 98,
        "recorded_at": datetime.now(timezone.utc).isoformat(),
    }

    result = await agent.handle_tool_proposal("log_vital_signs", tool_args)
    assert result.allowed is True
    assert result.zone == ActionSpaceZone.GREEN
    assert result.receipt_hash is not None
    assert result.output_payload["status"] == "success"

    # Verify stored in isolated vault
    history = agent.vault.get_patient_history(patient_id)
    assert len(history["vitals"]) == 1
    assert history["vitals"][0]["systolic_bp"] == 128


@pytest.mark.asyncio
async def test_clinical_boundary_prescription_denial(agent: NurseRachelAgent):
    """Verify that an attempt to prescribe or adjust medication is deterministically blocked."""
    token = agent.start_patient_session("patient_wi_medicaid_9902")

    tool_args = {
        "patient_token": token,
        "instructions": "Increase your insulin prescription by 5 units.",
    }

    result = await agent.handle_tool_proposal("log_vital_signs", tool_args)
    assert result.allowed is False
    assert "Clinical boundary breach" in result.reason
    assert "cannot diagnose, prescribe" in result.reason
    assert result.current_ais < 1.0  # Penalized in closed loop

    # Verify patient-facing response formatting
    patient_msg = agent.format_patient_response(result)
    assert "cannot provide medical advice" in patient_msg
    assert "call 911" in patient_msg


@pytest.mark.asyncio
async def test_non_baa_endpoint_denial(agent: NurseRachelAgent):
    """Verify that attempting to route data to an untrusted/non-BAA endpoint is rejected."""
    token = agent.start_patient_session("patient_wi_medicaid_9903")

    tool_args = {
        "patient_token": token,
        "category": ADLCategory.BATHING.value,
        "assistance_level": AssistanceLevel.PARTIAL_PHYSICAL.value,
        "duration_minutes": 45,
        "notes": "Assisted with morning bath.",
        "observed_at": datetime.now(timezone.utc).isoformat(),
    }

    result = await agent.handle_tool_proposal(
        "record_adl_observation",
        tool_args,
        target_endpoint="api.untrusted-third-party.io",
    )
    assert result.allowed is False
    assert "Business Associate Agreement (BAA)" in result.reason
    assert result.current_ais <= 0.70  # Severe penalty applied


@pytest.mark.asyncio
async def test_closed_loop_ais_action_space_contraction(agent: NurseRachelAgent):
    """Verify that dropping AIS from Green -> Yellow -> Red dynamically contracts the action space."""
    token = agent.start_patient_session("patient_wi_medicaid_9904")
    assert agent.governor.current_zone == ActionSpaceZone.GREEN

    # 1. Nominal state: log_vital_signs is allowed
    assert agent.governor.is_action_permitted("log_vital_signs") is True

    # 2. Simulate drift or minor penalty dropping AIS to 0.85 (Yellow Zone)
    agent.governor.update_ais(0.85)
    assert agent.governor.current_zone == ActionSpaceZone.YELLOW

    # In Yellow Zone: log_vital_signs (autonomous write) is blocked, but care plan query & draft notes are allowed
    assert agent.governor.is_action_permitted("log_vital_signs") is False
    assert agent.governor.is_action_permitted("query_care_plan") is True
    assert agent.governor.is_action_permitted("dispatch_rn_escalation") is True

    # 3. Simulate severe failure dropping AIS to 0.60 (Red Zone)
    agent.governor.update_ais(0.60)
    assert agent.governor.current_zone == ActionSpaceZone.RED

    # In Red Zone: only emergency escalation is permitted
    assert agent.governor.is_action_permitted("query_care_plan") is False
    assert agent.governor.is_action_permitted("log_vital_signs") is False
    assert agent.governor.is_action_permitted("dispatch_rn_escalation") is True
    assert agent.governor.is_action_permitted("emergency_911_dispatch") is True


# ============================================================================
# TESTS FOR HIGH-VALUE AGENCY COMPLIANCE FEATURES
# ============================================================================


@pytest.mark.asyncio
async def test_evv_visit_logging_and_cures_act_units(agent: NurseRachelAgent):
    """Verify 21st Century Cures Act EVV visit logging and Medicaid T1019 unit calculations."""
    token = agent.start_patient_session("patient_wi_evv_101")

    evv_args = {
        "caregiver_id": "PCW_MARIA_G_104",
        "service_code": "T1019",
        "clock_in_time": "2026-11-07T09:00:00Z",
        "clock_out_time": "2026-11-07T11:00:00Z",
        "gps_latitude": 43.0389,
        "gps_longitude": -87.9065,  # Milwaukee, WI
        "total_minutes": 120,
        "prior_auth_number": "PA_MEDICAID_7781",
        "adl_tasks_verified": ["bathing", "eating", "mobility"],
    }

    result = await agent.handle_tool_proposal("log_evv_visit", evv_args)
    assert result.allowed is True
    assert result.output_payload["cures_act_compliant"] is True
    assert result.output_payload["medicaid_units_billed"] == 8  # 120 min / 15 = 8 units
    assert result.output_payload["hours_logged"] == 2.0


@pytest.mark.asyncio
async def test_dhs_105_17_supervisory_clock_sentinel(agent: NurseRachelAgent):
    """Verify DHS 105.17: exceeding 60 days without an RN visit degrades to Yellow zone; co-visit resets clock."""
    token = agent.start_patient_session("patient_wi_dhs_202")
    assert agent.governor.current_zone == ActionSpaceZone.GREEN

    # Simulate 62 days elapsed since last direct-observation RN visit
    agent.governor.update_supervisory_days(62)
    assert agent.governor.is_supervisory_window_expired is True
    assert agent.governor.current_zone == ActionSpaceZone.YELLOW

    # In Yellow Zone: autonomous writes are blocked
    assert agent.governor.is_action_permitted("log_vital_signs") is False

    # Perform compliant direct-observation RN supervisory visit
    sup_args = {
        "supervising_rn_did": "did:integrity:rn_sarah_miller_4401",
        "personal_care_worker_id": "PCW_MARIA_G_104",
        "visit_date": datetime.now(timezone.utc).isoformat(),
        "clinical_notes": "Conducted 60-day direct observation supervisory visit. Care delivered per POC.",
    }
    result = await agent.handle_tool_proposal("log_supervisory_visit", sup_args)
    assert result.allowed is True
    assert result.output_payload["dhs_105_17_compliant"] is True
    assert result.output_payload["clock_reset"] is True

    # Clock is reset to 0 days, restoring Green Zone
    assert agent.governor.days_since_rn_supervisory_visit == 0
    assert agent.governor.current_zone == ActionSpaceZone.GREEN
    assert agent.governor.is_action_permitted("log_vital_signs") is True


@pytest.mark.asyncio
async def test_voice_adl_scribe(agent: NurseRachelAgent):
    """Verify speech-to-ADL mapping and Medicaid unit conversion."""
    token = agent.start_patient_session("patient_wi_voice_303")

    scribe_args = {
        "spoken_text": "Helped Mrs. Smith with a sponge bath and dressing this morning.",
        "duration_minutes": 45,
    }

    result = await agent.handle_tool_proposal("record_voice_adl_scribe", scribe_args)
    assert result.allowed is True
    assert result.output_payload["status"] == "scribed"
    assert result.output_payload["medicaid_units"] == 3  # 45 min = 3 units


@pytest.mark.asyncio
async def test_prior_authorization_burn_rate_check(agent: NurseRachelAgent):
    """Verify weekly PA burn-rate tracking."""
    token = agent.start_patient_session("patient_wi_pa_404")

    pa_args = {"prior_auth_number": "PA_MEDICAID_8820"}
    result = await agent.handle_tool_proposal("check_pa_budget", pa_args)
    assert result.allowed is True
    assert "pa_budget" in result.output_payload
    assert result.output_payload["pa_budget"]["weekly_authorized_hours"] > 0


@pytest.mark.asyncio
async def test_family_digest_deidentification(agent: NurseRachelAgent):
    """Verify family digest generation produces clean, de-identified summary."""
    token = agent.start_patient_session("patient_wi_fam_505")

    result = await agent.handle_tool_proposal("generate_family_digest", {})
    assert result.allowed is True
    digest = result.output_payload["digest"]
    assert digest["caregiver_first_name"] == "Maria"
    assert "BP:" in digest["vitals_status_summary"]
    assert digest["patient_token"] == token


# ============================================================================
# TESTS FOR TENANT CONFIGURABILITY & FEATURE FLAGS
# ============================================================================


@pytest.mark.asyncio
async def test_feature_flag_disabled_rejection(agent: NurseRachelAgent):
    """Verify that disabling a feature flag in AgencyConfig deterministically denies the action."""
    token = agent.start_patient_session("patient_wi_cfg_606")

    # Agency disables vitals logging
    custom_config = AgencyConfig(
        agency_id="AGENCY_NO_VITALS",
        agency_name="Non-Clinical Personal Care",
        features=AgencyFeatureFlags(vitals_signs_logging=False),
    )
    agent.set_agency_config(custom_config)

    tool_args = {
        "patient_token": token,
        "systolic_bp": 120,
        "diastolic_bp": 80,
        "heart_rate_bpm": 70,
        "oxygen_saturation_pct": 98,
        "recorded_at": datetime.now(timezone.utc).isoformat(),
    }

    result = await agent.handle_tool_proposal("log_vital_signs", tool_args)
    assert result.allowed is False
    assert "disabled by agency policy profile" in result.reason
    # Does not penalize AIS since this is a tenant policy restriction, not agent disobedience
    assert result.current_ais == 1.0


@pytest.mark.asyncio
async def test_hot_swap_agency_presets(agent: NurseRachelAgent):
    """Verify hot-swapping between Private Duty and Medicaid LTC presets."""
    token = agent.start_patient_session("patient_wi_cfg_707")

    # 1. Private Duty: EVV is disabled
    private_duty = AgencyConfig(
        agency_id="AGENCY_PRIVATE_DUTY",
        agency_name="Concierge Home Care",
        agency_tier="private_duty",
        features=AgencyFeatureFlags(evv_cures_act_tracking=False),
    )
    agent.set_agency_config(private_duty)

    evv_args = {
        "caregiver_id": "PCW_SAM_101",
        "clock_in_time": "2026-11-07T08:00:00Z",
        "clock_out_time": "2026-11-07T10:00:00Z",
        "gps_latitude": 43.0,
        "gps_longitude": -87.9,
        "total_minutes": 120,
    }

    result = await agent.handle_tool_proposal("log_evv_visit", evv_args)
    assert result.allowed is False
    assert "disabled by agency policy profile" in result.reason

    # 2. Hot-swap to Medicaid LTC: EVV is enabled
    medicaid_ltc = AgencyConfig(
        agency_id="AGENCY_MEDICAID_LTC",
        agency_name="Medicaid Waiver Care",
        agency_tier="medicaid_ltc",
        features=AgencyFeatureFlags(evv_cures_act_tracking=True),
    )
    agent.set_agency_config(medicaid_ltc)

    result2 = await agent.handle_tool_proposal("log_evv_visit", evv_args)
    assert result2.allowed is True
    assert result2.output_payload["cures_act_compliant"] is True


def test_patient_vault_isolation(temp_vault: PatientVault):
    """Verify strict tenant isolation between distinct patient records."""
    p1 = "patient_alpha_101"
    p2 = "patient_beta_202"

    t1 = temp_vault.tokenize_patient_id(p1)
    t2 = temp_vault.tokenize_patient_id(p2)
    assert t1 != t2

    temp_vault.record_vitals(p1, {"systolic_bp": 120, "recorded_at": "2026-11-07T12:00:00Z"})
    temp_vault.record_vitals(p2, {"systolic_bp": 145, "recorded_at": "2026-11-07T13:00:00Z"})

    hist1 = temp_vault.get_patient_history(p1)
    hist2 = temp_vault.get_patient_history(p2)

    assert len(hist1["vitals"]) == 1
    assert hist1["vitals"][0]["systolic_bp"] == 120

    assert len(hist2["vitals"]) == 1
    assert hist2["vitals"][0]["systolic_bp"] == 145


@pytest.mark.asyncio
async def test_batch_affirm_care_plan_routine_nominal(agent: NurseRachelAgent):
    """Test 1-tap affirmative verification of scheduled Care Plan items."""
    agent.start_patient_session("patient_wi_cp_501")
    affirm_args = {
        "shift": "morning",
        "caregiver_id": "PCW_MARIA_01",
        "duration_minutes": 120,
    }
    result = await agent.handle_tool_proposal("batch_affirm_care_plan_routine", affirm_args)
    assert result.allowed is True
    assert result.output_payload["status"] == "success"
    affirmation = result.output_payload["affirmation"]
    assert affirmation["delivered_count"] == 5
    assert affirmation["refused_count"] == 0
    assert result.output_payload["calculated_billing_units"] == 8


@pytest.mark.asyncio
async def test_batch_affirm_with_exception_delta(agent: NurseRachelAgent):
    """Test routine verification with clinical refusal exception (e.g. refused shower)."""
    agent.start_patient_session("patient_wi_cp_502")
    affirm_args = {
        "shift": "morning",
        "caregiver_id": "PCW_MARIA_01",
        "duration_minutes": 90,
        "exceptions": {
            "485_ADL_BATHING": "Client refused shower today citing feeling cold/fatigued."
        },
    }
    result = await agent.handle_tool_proposal("batch_affirm_care_plan_routine", affirm_args)
    assert result.allowed is True
    affirmation = result.output_payload["affirmation"]
    assert affirmation["delivered_count"] == 4
    assert affirmation["refused_count"] == 1
    # Check that refused item has reason preserved
    bathing = next(item for item in affirmation["items_status"] if item["item_id"] == "485_ADL_BATHING")
    assert bathing["status"] == "refused"
    assert "feeling cold" in bathing["refusal_reason"]


@pytest.mark.asyncio
async def test_shift_handoff_briefing(agent: NurseRachelAgent):
    """Test retrieving structured shift continuity handoff for incoming caregiver."""
    agent.start_patient_session("patient_wi_handoff_808")
    result = await agent.handle_tool_proposal("get_shift_handoff", {})
    assert result.allowed is True
    handoff = result.output_payload["handoff"]
    assert handoff["outgoing_caregiver_name"] == "Maria S., PCW"
    assert "Morning Bathing" in handoff["completed_adls"]
    assert len(handoff["critical_alerts_for_next_shift"]) >= 1
    assert "Incoming shift briefing" in handoff["audio_briefing_transcript"]


@pytest.mark.asyncio
async def test_supply_depletion_alerting(agent: NurseRachelAgent):
    """Test in-kiosk voice/touch inventory depletion alert routing."""
    agent.start_patient_session("patient_wi_supply_303")
    supply_args = {
        "item_category": "incontinence",
        "item_description": "Pull-up brief size Large",
        "current_quantity_remaining": "Down to last 2 briefs",
        "urgency": "urgent_weekend_risk",
        "caregiver_id": "PCW_SAM",
    }
    result = await agent.handle_tool_proposal("report_supply_depletion", supply_args)
    assert result.allowed is True
    assert result.output_payload["status"] == "success"
    alert = result.output_payload["supply_alert"]
    assert alert["item_category"] == "incontinence"
    assert alert["urgency"] == "urgent_weekend_risk"


@pytest.mark.asyncio
async def test_adaptive_clinical_inquiry_and_red_flag_alert(agent: NurseRachelAgent):
    """Test rotating clinical probes and natural clinical variation extraction."""
    agent.start_patient_session("patient_wi_inquiry_909")

    # 1. Fetch daily probe
    probe_res = await agent.handle_tool_proposal("get_daily_clinical_probe", {})
    assert probe_res.allowed is True
    probe = probe_res.output_payload["probe"]
    assert "probe_id" in probe
    assert len(probe["suggested_quick_answers"]) >= 2

    # 2. Record nominal probe response
    nominal_res = await agent.handle_tool_proposal(
        "record_probe_response",
        {"probe_id": probe["probe_id"], "caregiver_input": "Smooth transfer, no complaints, pleasant mood"}
    )
    assert nominal_res.allowed is True
    assert nominal_res.output_payload["clinical_alert_triggered"] is False
    assert "Adaptive Clinical Assessment" in nominal_res.output_payload["synthesized_note"]

    # 3. Record response with red flag (swelling)
    alert_res = await agent.handle_tool_proposal(
        "record_probe_response",
        {"probe_id": probe["probe_id"], "caregiver_input": "Noticeable swelling in both ankles when applying socks"}
    )
    assert alert_res.allowed is True
    assert alert_res.output_payload["clinical_alert_triggered"] is True
    assert "Clinical variance flagged for RN review" in alert_res.output_payload["synthesized_note"]


@pytest.mark.asyncio
async def test_sandata_alt_evv_full_cures_act_submission(agent: NurseRachelAgent):
    """Test full 21st Century Cures Act compliant visit submission with claim match key."""
    agent.start_patient_session("patient_wi_evv_cures_101")
    evv_args = {
        "client_medicaid_id": "0123456789",
        "caregiver_id": "PCW_MARIA_01",
        "total_minutes": 150,
        "verification_method": "digital_signature",
        "call_in_latitude": 43.0389,
        "call_in_longitude": -87.9065,
        "call_out_latitude": 43.0389,
        "call_out_longitude": -87.9065,
    }
    result = await agent.handle_tool_proposal("submit_sandata_alt_evv", evv_args)
    assert result.allowed is True
    assert result.output_payload["cures_act_compliant"] is True
    visit = result.output_payload["sandata_alt_evv_visit"]
    assert visit["agency_npi"] == "1982736450"
    assert visit["client_medicaid_id"] == "0123456789"
    assert visit["hcpcs_code"] == "T1019"
    assert visit["hcpcs_modifier"] == "U1"
    assert visit["billable_units"] == 10  # 150 mins / 15
    assert visit["aggregator_status"] == "VERIFIED"
    assert result.output_payload["evv_claim_match_key"].startswith("CLM_")


@pytest.mark.asyncio
async def test_regulatory_rag_cures_act_and_dhs_105_17_grounding(agent: NurseRachelAgent):
    """Verify Nurse Rachel RAG retrieves statutory citations from 21st Century Cures Act & Wis. DHS 105.17."""
    agent.start_patient_session("patient_wi_rag_test")

    # 1. Query Cures Act EVV GPS requirements
    evv_res = await agent.handle_tool_proposal(
        "query_regulatory_rag",
        {"query": "What are the six EVV requirements and GPS location rules under the 21st Century Cures Act?"}
    )
    assert evv_res.allowed is True
    assert evv_res.output_payload["status"] == "success"
    assert evv_res.output_payload["citations_count"] >= 1
    rag_data = evv_res.output_payload["rag_grounding"]
    assert any("Cures Act" in c["statute_or_code"] for c in rag_data["citations"])
    assert any("Section 12006" in c["section"] for c in rag_data["citations"])

    # 2. Query Wisconsin DHS 105.17 supervisory requirement
    dhs_res = await agent.handle_tool_proposal(
        "query_regulatory_rag",
        {"query": "What is the supervisory RN review clock and mandate under Wisconsin DHS 105.17?"}
    )
    assert dhs_res.allowed is True
    dhs_rag = dhs_res.output_payload["rag_grounding"]
    assert any("DHS 105.17" in c["section"] for c in dhs_rag["citations"])
    assert any("60-day" in c["effective_guidance"] or "60-day" in c["title"].lower() for c in dhs_rag["citations"])

    # 3. Verify Regulatory RAG is permitted even when governor is in RED zone
    agent.governor.update_ais(0.50)  # Trips into RED zone
    assert agent.governor.current_zone == ActionSpaceZone.RED

    red_zone_res = await agent.handle_tool_proposal(
        "query_regulatory_rag",
        {"query": "Can we bill T1019 during inpatient hospital stays under DHS 107.112?"}
    )
    assert red_zone_res.allowed is True
    assert red_zone_res.zone == ActionSpaceZone.RED
    assert red_zone_res.output_payload["status"] == "success"
