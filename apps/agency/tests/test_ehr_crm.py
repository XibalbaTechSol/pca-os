"""Unit tests for Modular EHR & CRM engines in Nurse Rachel."""

import pytest
from datetime import datetime, timezone

from nurse_rachel_agency.tools.agency_tools import AgencyTools
from clinical_core.ehr import (
    AdvanceDirectiveType,
    AllergyRecord,
    AllergySeverity,
    ClinicalIncidentReport,
    DiagnosisRecord,
    DiagnosisSeverity,
    EHRChart,
    EHRService,
    IncidentType,
    MedicationOrder,
    MedicationRoute,
    SOAPNote,
    WoundAssessmentRecord,
    WoundStaging,
)
from clinical_core.crm import (
    CaregiverProfile,
    CaregiverSkill,
    CRMReferralSourceType,
    CRMService,
    FamilyCommunicationChannel,
    FamilyCommunicationDirection,
    FamilyCommunicationLogEntry,
    PayerProgram,
    ReferralLead,
    ReferralLeadStage,
)


def test_ehr_chart_lifecycle_and_sealing():
    """Verify EHR chart creation, cryptographic sealing, and clinical updates."""
    ehr = EHRService()

    chart = EHRChart(
        patient_id="PAT_WI_4401",
        first_name="Eleanor",
        last_name="Jenkins",
        date_of_birth="1948-03-15",
        gender="female",
        wisconsin_medicaid_id="WI9840218843",
        social_security_last4="4412",
        residential_address="2420 N Terrace Ave, Milwaukee, WI 53211",
        contact_phone="(414) 555-0144",
        advance_directive=AdvanceDirectiveType.DNR,
        supervising_rn="Rachel Vance, RN, BSN",
        attending_physician="Dr. Robert Chen, MD",
        clinic_name="Milwaukee Internal Medicine Associates",
        active_diagnoses=[
            DiagnosisRecord(
                icd10_code="M19.90",
                description="Primary osteoarthritis of unspecified site",
                severity=DiagnosisSeverity.PRIMARY,
            ),
            DiagnosisRecord(
                icd10_code="I10",
                description="Essential (primary) hypertension",
                severity=DiagnosisSeverity.SECONDARY,
            ),
        ],
        medications=[
            MedicationOrder(
                order_id="MED_01",
                medication_name="Lisinopril",
                dosage="10 mg",
                route=MedicationRoute.ORAL,
                frequency="Once daily in morning",
                prescribing_physician="Dr. Robert Chen, MD",
                indication="Hypertension",
                start_date="2026-01-10",
            ),
            MedicationOrder(
                order_id="MED_02",
                medication_name="Apixaban (Eliquis)",
                dosage="5 mg",
                route=MedicationRoute.ORAL,
                frequency="Twice daily",
                prescribing_physician="Dr. Robert Chen, MD",
                indication="Atrial fibrillation",
                start_date="2026-02-01",
                is_high_risk=True,  # Anticoagulant high risk flag
            ),
        ],
        allergies=[
            AllergyRecord(
                allergen="Penicillin",
                severity=AllergySeverity.SEVERE_ANAPHYLACTIC,
                manifestation="Facial angioedema and hives",
            )
        ],
    )

    saved_chart = ehr.save_chart(chart)
    assert saved_chart.integrity_seal_hash.startswith("SEAL_EHR_")

    # 1. Add SOAP Note
    soap = SOAPNote(
        note_id="SOAP_9901",
        patient_id="PAT_WI_4401",
        author_rn_name="Rachel Vance, RN",
        author_rn_license="WI-RN-88412",
        author_did="did:integrity:rachel_vance_rn",
        subjective="Client reports feeling less knee stiffness; daughter reports good sleep.",
        objective="BP 126/80 mmHg, HR 72, SpO2 98%. Observed steady transfer with 2-wheeled walker.",
        assessment="Client demonstrating improved transfer stability under current T1019 care plan.",
        plan="Continue 28.5 hrs/wk personal care. Next 60-day supervisory visit scheduled for Dec 15.",
    )
    saved_note = ehr.add_soap_note("PAT_WI_4401", soap)
    assert saved_note.cryptographic_seal.startswith("SIG_SOAP_")
    assert len(saved_chart.soap_notes) == 1

    # 2. Add Wound Assessment
    wound = WoundAssessmentRecord(
        wound_id="WOUND_01",
        anatomic_location="Sacrum",
        staging=WoundStaging.STAGE_2,
        length_cm=1.2,
        width_cm=0.8,
        depth_cm=0.1,
        drainage_amount="scant serous",
        wound_bed_appearance="100% pink granulation tissue",
        periwound_skin="Mild erythema, non-blanchable",
        current_dressing_plan="Cleanse with NS, apply barrier film and hydrocolloid Q3D",
        evaluator_rn="Rachel Vance, RN",
    )
    saved_wound = ehr.add_wound_assessment("PAT_WI_4401", wound)
    assert saved_wound.anatomic_location == "Sacrum"

    # 3. Medication Reconciliation
    reconciled = ehr.reconcile_medications(
        "PAT_WI_4401", saved_chart.medications, reconciling_rn="Rachel Vance, RN"
    )
    assert reconciled["status"] == "reconciled"
    assert "Apixaban (Eliquis)" in reconciled["high_risk_medications_flagged"]

    # 4. Incident Report (Fall)
    incident = ClinicalIncidentReport(
        incident_id="INC_2026_01",
        patient_id="PAT_WI_4401",
        incident_type=IncidentType.HOSPITAL_TRANSPORT_911,
        occurred_at=datetime.now(timezone.utc).isoformat(),
        location_in_home="Living room near doorway",
        description_of_event="Client tripped over throw rug during unassisted transfer; 911 summoned for evaluation.",
        immediate_actions_taken="PCW assisted client to safe resting position, called 911 and agency RN.",
        vitals_post_incident={"bp": "138/84", "pulse": 88},
        injuries_observed="Contusion on left elbow; no suspected fracture.",
        rn_notified_at=datetime.now(timezone.utc).isoformat(),
        physician_notified=True,
        family_guardian_notified=True,
        root_cause_analysis="Throw rug created trip hazard; client attempted transfer without call bell.",
        preventive_care_plan_updates="Throw rug removed from home; walker placed in direct reach of favorite chair.",
        filed_by_name="Brenda Thorne, PCW",
        filed_by_role="Personal Care Worker",
    )
    inc_res = ehr.record_incident_report(incident)
    assert inc_res["status"] == "incident_recorded"
    assert inc_res["state_reportable"] is True  # 911 hospital transport triggers state reporting

    # 5. Longitudinal Summary
    summary = ehr.get_clinical_summary("PAT_WI_4401")
    assert summary["patient_name"] == "Eleanor Jenkins"
    assert summary["active_diagnoses_count"] == 2
    assert summary["active_wounds_tracked"] == 1
    assert summary["reported_incidents_count"] == 1


def test_crm_referral_pipeline_and_lead_lifecycle():
    """Verify CRM referral lead intake, funnel stage transitions, and pipeline analytics."""
    crm = CRMService()

    lead = ReferralLead(
        lead_id="LEAD_2026_99",
        client_name="Arthur Kowalski",
        date_of_birth="1955-08-20",
        phone="(414) 555-0199",
        email="arthur.k@gmail.com",
        address="1840 S 68th St",
        city="West Allis",
        zip_code="53214",
        payer_program=PayerProgram.WISCONSIN_MAPP,
        medicaid_member_id="0987654321",
        referral_source_type=CRMReferralSourceType.HOSPITAL_DISCHARGE_PLANNER,
        referral_source_org="Froedtert Hospital Discharge Planning",
        referral_source_contact="Karen Vance, MSW",
        estimated_weekly_hours=32.0,
        stage=ReferralLeadStage.NEW_INQUIRY,
    )

    created = crm.create_or_update_lead(lead)
    assert created.stage == ReferralLeadStage.NEW_INQUIRY

    # Advance stage to eligibility verified
    t1 = crm.transition_lead_stage(
        "LEAD_2026_99",
        ReferralLeadStage.ELIGIBILITY_VERIFIED,
        note="EDI 271 verified active MAPP coverage with zero delinquent premium.",
    )
    assert t1.stage == ReferralLeadStage.ELIGIBILITY_VERIFIED
    assert len(t1.notes) == 1

    # Advance stage to active admitted
    t2 = crm.transition_lead_stage(
        "LEAD_2026_99",
        ReferralLeadStage.ACTIVE_ADMITTED,
        note="CMS-485 signed, Prior Auth approved, PCW scheduled.",
    )
    assert t2.stage == ReferralLeadStage.ACTIVE_ADMITTED

    # Check Pipeline Analytics
    analytics = crm.get_pipeline_analytics()
    assert analytics["total_leads"] == 1
    assert analytics["active_admitted"] == 1
    assert analytics["overall_conversion_rate_pct"] == 100.0


def test_caregiver_gps_and_skill_matching():
    """Verify intelligent caregiver matching based on GPS distance, certifications, and skills."""
    crm = CRMService()

    # Worker 1: Close (Milwaukee, 2 miles), has Dementia & Hoyer skills
    crm.register_caregiver(
        CaregiverProfile(
            caregiver_id="PCW_01",
            name="Maria Santos, PCW",
            phone="(414) 555-1111",
            email="maria@agency.com",
            skills=[CaregiverSkill.DEMENTIA_ALZHEIMERS, CaregiverSkill.HOYER_TRANSFER],
            spoken_languages=["English", "Spanish"],
            latitude=43.0450,
            longitude=-87.9000,
            service_radius_miles=15.0,
            max_weekly_hours=40,
            assigned_weekly_hours=15,  # 25 hrs available
            wi_background_check_cleared=True,
            tb_test_current=True,
            evv_compliance_score=0.99,
        )
    )

    # Worker 2: Far (Racine, ~25 miles), lacks Hoyer skill
    crm.register_caregiver(
        CaregiverProfile(
            caregiver_id="PCW_02",
            name="John Miller, PCW",
            phone="(262) 555-2222",
            email="john@agency.com",
            skills=[CaregiverSkill.DIABETIC_MEAL_PREP],
            spoken_languages=["English"],
            latitude=42.7261,
            longitude=-87.7829,
            service_radius_miles=10.0,  # Radius too small to reach Milwaukee
            max_weekly_hours=40,
            assigned_weekly_hours=20,
            wi_background_check_cleared=True,
            tb_test_current=True,
        )
    )

    # Client in Milwaukee looking for Dementia + Hoyer transfer, 20 hours/wk
    client_coords = (43.0389, -87.9065)
    needed_skills = [CaregiverSkill.DEMENTIA_ALZHEIMERS, CaregiverSkill.HOYER_TRANSFER]

    matches = crm.match_caregivers(
        client_coords=client_coords,
        needed_skills=needed_skills,
        needed_language="English",
        hours_needed=20,
    )

    assert len(matches) == 1  # Worker 2 is filtered out due to service radius
    best_match = matches[0]
    assert best_match.caregiver_id == "PCW_01"
    assert best_match.recommended is True
    assert best_match.match_score_pct >= 90.0
    assert len(best_match.skills_matched) == 2
    assert len(best_match.missing_skills) == 0


def test_family_communication_log():
    """Verify family communications logging in the CRM."""
    crm = CRMService()

    entry = FamilyCommunicationLogEntry(
        entry_id="COMM_01",
        client_id="PAT_WI_4401",
        family_member_name="Sarah Jenkins",
        relationship="Daughter / Guardian",
        channel=FamilyCommunicationChannel.PHONE_CALL,
        direction=FamilyCommunicationDirection.INBOUND,
        summary="Daughter called to discuss physical therapy schedule and confirmed satisfaction with morning shifts.",
        sentiment="positive",
        logged_by_user="Rachel Vance, RN",
    )

    saved = crm.log_family_communication(entry)
    assert saved.entry_id == "COMM_01"

    logs = crm.get_family_communications("PAT_WI_4401")
    assert len(logs) == 1
    assert logs[0].sentiment == "positive"
