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
