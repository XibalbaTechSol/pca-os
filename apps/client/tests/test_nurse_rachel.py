"""Tests for Nurse Rachel Client vertical, Shield PreToolUse gate, and AIS feedback loop."""

import pytest
from pathlib import Path
from datetime import datetime, timezone

from clinical_core.models import (
    ADLCategory,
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
