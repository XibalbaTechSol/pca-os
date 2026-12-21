"""Shared ontology gates: conforming records pass, missing axes are reported."""

from clinical_core.agent.ontology import (
    validate_clinical_encounter,
    validate_memory_record,
)


def test_clinical_encounter_conforms():
    result = validate_clinical_encounter(
        {
            "id": "SH-1",
            "client_id": "c-arthur",
            "consent_basis": "evv-cures-act-consent",
            "policy_pack": "nurse-rachel-wi-medicaid",
            "started_at": "2026-12-20T09:00:00+00:00",
        }
    )
    assert result["conforms"] is True
    assert result["reasons"] == []


def test_clinical_encounter_requires_patient_consent_and_start():
    result = validate_clinical_encounter({"id": "SH-2"})
    assert result["conforms"] is False
    messages = " ".join(r["message"].lower() for r in result["reasons"])
    assert "patient" in messages
    assert "consent" in messages
    assert "start time" in messages


def test_memory_record_conforms_on_all_five_axes():
    result = validate_memory_record(
        {
            "id": "mem-1",
            "memory_type": "semantic",
            "epistemic_class": "fact",
            "lifecycle_status": "active",
            "visibility": "private",
            "namespace_id": "nurse-rachel",
            "tenant_id": "heritage-health",
            "content_hash": "a" * 64,
        }
    )
    assert result["conforms"] is True


def test_memory_record_reports_missing_axes():
    result = validate_memory_record({"id": "mem-2", "content_hash": "not-a-hash"})
    assert result["conforms"] is False
    messages = " ".join(r["message"].lower() for r in result["reasons"])
    assert "epistemic class" in messages
    assert "lifecycle status" in messages
    assert "visibility scope" in messages
    assert "namespace" in messages
    assert "tenant" in messages
