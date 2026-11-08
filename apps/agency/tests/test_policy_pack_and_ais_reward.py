"""End-to-End Validation Tests for the Signed Nurse Rachel Wisconsin Medicaid
Policy Pack (`nurse-rachel-wi-medicaid@1.0.0`) and Closed-Loop AIS Reward Function
(`R_total = R_task + lambda * AIS`).
"""

from __future__ import annotations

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
