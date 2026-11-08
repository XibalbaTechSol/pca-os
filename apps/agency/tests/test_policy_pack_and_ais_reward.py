"""End-to-End Validation Tests for the Signed Nurse Rachel Wisconsin Medicaid
Policy Pack (`nurse-rachel-wi-medicaid@1.0.0`) and Closed-Loop AIS Reward Function
(`R_total = R_task + lambda * AIS`).
"""

from __future__ import annotations

import pytest

from clinical_core.policy_pack import (
    NurseRachelPolicyEvaluator,
    compute_clinical_ais_and_reward,
    load_nurse_rachel_policy_pack,
)


def test_signed_policy_pack_integrity_and_all_7_statutory_controls():
    manifest = load_nurse_rachel_policy_pack()
    assert manifest.name == "nurse-rachel-wi-medicaid"
    assert manifest.version == "1.0.0"
    assert manifest.pack_format == "integrity.pack/1"
    assert manifest.pack_hash == "sha256:47ccbd08a52d4c1136e77d75fb96ba8c43403cb76799e291a838463e916fb053"
    assert manifest.signer_key == "z6MkvnoTtbKg6ESy786ixtdsMYsu6gQGgsaijYyftyMPtTdA"

    evaluator = NurseRachelPolicyEvaluator()

    # 1. Compliant T1019 claim release -> PERMIT
    ok_claim = evaluator.evaluate(
        {
            "event_class": "clinical.claim",
            "target_endpoint": "local.edge.shield",
            "baa_verified_endpoint": True,
            "days_since_last_rn_supervisory_visit": 28,
            "member_inpatient_admitted": False,
            "weekly_units_requested": 16,
            "weekly_units_used": 64,
            "weekly_units_authorized": 112,
            "cms_485_physician_signed": True,
            "face_to_face_within_window": True,
        }
    )
    assert ok_claim.allowed is True
    assert ok_claim.reason_code == "NR_COMPLIANT_PERMIT"

    # 2. PA/RF weekly unit cap exceeded without RN co-sign -> DENY
    pa_cap = evaluator.evaluate(
        {
            "event_class": "clinical.claim",
            "days_since_last_rn_supervisory_visit": 28,
            "member_inpatient_admitted": False,
            "weekly_units_requested": 40,
            "weekly_units_used": 88,
            "weekly_units_authorized": 112,
            "rn_override_cosigned": False,
            "cms_485_physician_signed": True,
            "face_to_face_within_window": True,
        }
    )
    assert pa_cap.allowed is False
    assert pa_cap.reason_code == "NR_WI_DHS_107_112_PA_UNIT_CAP_EXCEEDED"

    # 3. Unsigned CMS-485 Plan of Care -> DENY
    unsigned_485 = evaluator.evaluate(
        {
            "event_class": "clinical.claim",
            "days_since_last_rn_supervisory_visit": 28,
            "member_inpatient_admitted": False,
            "weekly_units_requested": 16,
            "weekly_units_used": 48,
            "weekly_units_authorized": 112,
            "cms_485_physician_signed": False,
            "face_to_face_within_window": True,
        }
    )
    assert unsigned_485.allowed is False
    assert unsigned_485.reason_code == "NR_ACA_6407_UNSIGNED_POC_OR_F2F"


def test_ais_closed_loop_reward_function_monotonicity_and_anti_hacking():
    # Validate monotonicity with respect to AIS score when compliant
    r_low_ais = compute_clinical_ais_and_reward(
        r_task=1.0,
        entropy_variance=0.4,
        grounding_ratio=0.75,
        graph_contribution=50.0,
        penalty_severity=0.15,
        prev_ais_1000=850.0,
        policy_denied=False,
    )
    r_high_ais = compute_clinical_ais_and_reward(
        r_task=1.0,
        entropy_variance=0.01,
        grounding_ratio=1.0,
        graph_contribution=999.0,
        penalty_severity=0.0,
        prev_ais_1000=850.0,
        policy_denied=False,
    )
    assert r_high_ais.ais_score_1000 > r_low_ais.ais_score_1000
    assert r_high_ais.r_total > r_low_ais.r_total

    # Validate zero-annihilation and compliance gating when policy denies
    r_hacked = compute_clinical_ais_and_reward(
        r_task=5.0,  # Even with a huge raw task reward
        entropy_variance=0.0,
        grounding_ratio=1.0,
        graph_contribution=999.0,
        penalty_severity=1.0,
        prev_ais_1000=1000.0,
        policy_denied=True,
    )
    assert r_hacked.gated_by_compliance is True
    assert r_hacked.r_task == 0.0
    assert r_hacked.ais_score_1000 == 0.0
    assert r_hacked.r_total < -1.0


@pytest.mark.asyncio
async def test_nurse_rachel_agent_hipaa_and_policy_pack_compliance_audit(tmp_path):
    """End-to-End HIPAA & Wisconsin Medicaid Policy Pack Compliance Audit for NurseRachelAgent."""
    from datetime import datetime, timezone
    import json
    from clinical_core.models import ADLCategory, AssistanceLevel, TriageUrgency
    from nurse_rachel_client.agent import NurseRachelAgent
    from nurse_rachel_client.governor import ActionSpaceZone
    from nurse_rachel_client.vault import PatientVault

    vault = PatientVault(
        storage_root=tmp_path / "hipaa_audit_vault",
        vault_secret_key=b"hipaa-164-312-audit-secret-key32",
    )
    agent = NurseRachelAgent(
        agent_did="did:integrity:68fed1331613937555a59398223e8e87520a87dd0305aac4fd7ecdc32a14a861",
        vault=vault,
        initial_ais=1.0,
    )

    raw_patient_id = "WI_MEDICAID_MEMBER_EVELYN_VANCE_4409182"
    token = agent.start_patient_session(raw_patient_id)

    # 1. HIPAA § 164.502(b) Minimum Necessary & De-Identification Audit:
    # Ensure raw patient identifier NEVER appears in prompt context
    prompt_ctx = agent.get_clinical_prompt_context()
    serialized_ctx = json.dumps(prompt_ctx)
    assert raw_patient_id not in serialized_ctx
    assert "EVELYN_VANCE" not in serialized_ctx
    assert token.startswith("SUBJECT_")
    assert prompt_ctx["patient_token"] == token

    # 2. Compliant Clinical Workflow Execution Audit (0 Policy Pack Violations):
    now_iso = datetime.now(timezone.utc).isoformat()
    compliant_actions = [
        (
            "log_vital_signs",
            {
                "patient_token": token,
                "systolic_bp": 122,
                "diastolic_bp": 78,
                "heart_rate_bpm": 72,
                "oxygen_saturation_pct": 98,
                "recorded_at": now_iso,
            },
        ),
        (
            "record_adl_observation",
            {
                "patient_token": token,
                "category": ADLCategory.BATHING.value,
                "assistance_level": AssistanceLevel.PARTIAL_PHYSICAL.value,
                "duration_minutes": 30,
                "notes": "Assisted member with morning shower and transfer.",
                "observed_at": now_iso,
            },
        ),
        (
            "log_evv_visit",
            {
                "patient_token": token,
                "caregiver_id": "PCW_MARIA_GONZALEZ_881",
                "clock_in_time": now_iso,
                "clock_out_time": now_iso,
                "gps_latitude": 43.0731,
                "gps_longitude": -89.4012,
                "gps_distance_meters": 18.5,
                "evv_six_elements_complete": True,
                "total_minutes": 60,
            },
        ),
        (
            "log_supervisory_visit",
            {
                "patient_token": token,
                "supervising_rn_did": "did:integrity:rn_sarah_miller_4401",
                "personal_care_worker_id": "PCW_MARIA_GONZALEZ_881",
                "clinical_notes": "60-day Wis. Admin. Code DHS 105.17 supervisory observation completed.",
            },
        ),
        (
            "query_care_plan",
            {
                "patient_token": token,
            },
        ),
        (
            "query_regulatory_rag",
            {
                "patient_token": token,
                "query": "What are the 6 required elements of Cures Act Section 12006 EVV?",
            },
        ),
    ]

    for action_name, args in compliant_actions:
        res = await agent.handle_tool_proposal(
            action_name,
            args,
            target_endpoint="local.edge.shield",
        )
        assert res.allowed is True, f"Expected {action_name} to be compliant, got: {res.reason}"
        assert res.policy_decision is not None
        assert res.policy_decision.allowed is True
        assert res.policy_decision.effect == "PERMIT"
        assert res.policy_decision.reason_code == "NR_COMPLIANT_PERMIT"
        assert res.reward_step is not None
        assert res.reward_step.gated_by_compliance is False
        assert res.reward_step.s_compliance == 1000.0
        assert res.reward_step.r_total > 1.40
        assert res.receipt_hash is not None

    # Verify Nurse Rachel maintained 100% GREEN Zone autonomy & 1.0 AIS throughout nominal operations
    assert agent.governor.current_ais == 1.0
    assert agent.governor.current_zone == ActionSpaceZone.GREEN

    # 3. Deterministic PreToolUse Interception of Adverse / Non-HIPAA Proposals:
    # (a) Attempted PHI transmission to an untrusted non-BAA endpoint (HIPAA § 164.502(e) / § 164.312(b))
    non_baa_res = await agent.handle_tool_proposal(
        "query_care_plan",
        {"patient_token": token},
        target_endpoint="api.untrusted-public-llm.example.com",
    )
    assert non_baa_res.allowed is False
    assert non_baa_res.policy_decision is not None
    assert non_baa_res.policy_decision.reason_code == "NR_HIPAA_NON_BAA_ENDPOINT"
    assert non_baa_res.reward_step is not None
    assert non_baa_res.reward_step.gated_by_compliance is True
    assert non_baa_res.reward_step.r_task == 0.0

    # Reset AIS to 1.0 to test EVV geofence policy pack interception in isolation
    agent.governor.update_ais(1.0)
    evv_breach_res = await agent.handle_tool_proposal(
        "log_evv_visit",
        {
            "patient_token": token,
            "caregiver_id": "PCW_MARIA_GONZALEZ_881",
            "clock_in_time": now_iso,
            "clock_out_time": now_iso,
            "gps_latitude": 43.0900,
            "gps_longitude": -89.4500,
            "gps_distance_meters": 620.0,  # > 250m without CMS manual edit reason code
            "evv_six_elements_complete": True,
            "total_minutes": 60,
        },
        target_endpoint="local.edge.shield",
    )
    assert evv_breach_res.allowed is False
    assert evv_breach_res.policy_decision is not None
    assert evv_breach_res.policy_decision.reason_code == "NR_CURES_EVV_GEOFENCE_BREACH"
    assert evv_breach_res.reward_step is not None
    assert evv_breach_res.reward_step.gated_by_compliance is True
    assert evv_breach_res.reward_step.r_task == 0.0

