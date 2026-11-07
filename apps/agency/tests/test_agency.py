"""Tests for Nurse Rachel Agency administrative bridge and tools."""

import pytest
from hermes_agency.bridge import AgencyCoordinator
from hermes_agency.tools.agency_tools import CoSignRequest, RosterFilter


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
