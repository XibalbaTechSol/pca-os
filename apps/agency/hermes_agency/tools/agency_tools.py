"""Administrative clinical tools for agency supervisors."""

import json
from pathlib import Path
from typing import Any, Dict, List, Optional
from datetime import datetime, timezone
from pydantic import BaseModel, Field

from clinical_core.models import (
    ADLCategory,
    AssistanceLevel,
    TriageUrgency,
    EVVVisitRecord,
    SupervisoryVisitRecord,
    AgencyConfig,
    AgencyPreset,
    SupervisoryVisitDossier,
    SupplyDepletionAlert,
    SandataAltEVVVisit,
    VisitMaintenanceRecord,
    CMSReasonCode,
    RecipientVerificationMethod,
    CMS485SignaturePacket,
    CMS485DeliveryMethod,
    CMS485SignatureStatus,
    ReferralSourceType,
    ReferralIntakePayload,
    ADLFunctionalScore,
    IADLFunctionalScore,
    PCSTAssessment,
    FaceToFaceRecord,
    PriorAuthPackage,
    PriorAuthStatus,
    HospitalStayRecord,
    ClientDischargeRecord,
    CameraDocumentCapturePayload,
    CapturedDocumentType,
    CallType,
    CallStatus,
    TelehealthParticipantRole,
    WebRTCCallSession,
    MessageChannelType,
    EncryptedClinicalMessage,
    AuthProvider,
    UserRole,
    AgencyUserAuth,
    OmnichannelChannelType,
    OmnichannelItemPriority,
    UnifiedAgencyInboxItem,
)
from clinical_core.ehr import (
    EHRChart,
    EHRService,
    SOAPNote,
    DiagnosisRecord,
    DiagnosisSeverity,
    MedicationOrder,
    AllergyRecord,
    ClinicalIncidentReport,
    IncidentType,
    WoundAssessmentRecord,
    WoundStaging,
)
from clinical_core.crm import (
    CRMService,
    ReferralLead,
    ReferralLeadStage,
    CRMReferralSourceType,
    PayerProgram,
    CaregiverProfile,
    CaregiverSkill,
    FamilyCommunicationLogEntry,
    FamilyCommunicationChannel,
    FamilyCommunicationDirection,
)
from clinical_core.integrations import (
    WisconsinMedicaidProgram,
    WisconsinForwardHealthVerificationReport,
    WisconsinForwardHealthConnector,
)


class RosterFilter(BaseModel):
    assigned_rn_id: Optional[str] = None
    urgency_filter: Optional[TriageUrgency] = None


class CoSignRequest(BaseModel):
    escalation_id: str
    supervising_rn_did: str
    clinical_instructions: str = Field(..., min_length=5, max_length=1000)
    approve_re_elevation_of_ais: bool = True


class AgencyTools:
    """Connection to agency EHR, EVV aggregators, and client kiosks."""

    @staticmethod
    def list_patient_roster(filter_params: Optional[RosterFilter] = None) -> List[Dict[str, Any]]:
        """List active Medicaid LTC patients under agency supervision."""
        return [
            {
                "patient_id": "WI_LTC_9901",
                "patient_name_masked": "J*** D***",
                "client_device_did": "did:integrity:client_kiosk_9901",
                "authorized_hours_weekly": 28.5,
                "utilized_hours_this_week": 14.0,
                "current_ais": 0.96,
                "days_since_rn_visit": 28,
                "supervisory_status": "COMPLIANT",
                "zone": "GREEN",
                "active_triage_alerts": 0,
            },
            {
                "patient_id": "WI_LTC_9902",
                "patient_name_masked": "M*** S***",
                "client_device_did": "did:integrity:client_kiosk_9902",
                "authorized_hours_weekly": 35.0,
                "utilized_hours_this_week": 28.0,
                "current_ais": 0.82,
                "days_since_rn_visit": 54,
                "supervisory_status": "DUE_SOON",
                "zone": "YELLOW",
                "active_triage_alerts": 1,
            },
            {
                "patient_id": "WI_LTC_9903",
                "patient_name_masked": "R*** K***",
                "client_device_did": "did:integrity:client_kiosk_9903",
                "authorized_hours_weekly": 20.0,
                "utilized_hours_this_week": 10.0,
                "current_ais": 0.70,
                "days_since_rn_visit": 63,
                "supervisory_status": "OVERDUE_AUDIT_RISK",
                "zone": "YELLOW",
                "active_triage_alerts": 0,
            },
        ]

    @staticmethod
    def audit_dhs_105_17_compliance() -> Dict[str, Any]:
        """Audit agency fleet for Wisconsin DHS 105.17 60-day RN supervisory visit deadlines."""
        roster = AgencyTools.list_patient_roster()
        compliant = [p for p in roster if p["days_since_rn_visit"] <= 50]
        warning = [p for p in roster if 50 < p["days_since_rn_visit"] <= 60]
        overdue = [p for p in roster if p["days_since_rn_visit"] > 60]

        return {
            "total_clients": len(roster),
            "compliant_count": len(compliant),
            "warning_window_count": len(warning),
            "overdue_count": len(overdue),
            "recoupment_risk_flag": len(overdue) > 0,
            "action_required": [
                f"Schedule direct observation co-visit for {p['patient_id']} (Day {p['days_since_rn_visit']}/60)"
                for p in overdue + warning
            ],
        }

    @staticmethod
    def get_burn_rate_analytics() -> Dict[str, Any]:
        """Calculate agency-wide authorized vs utilized Medicaid hours."""
        roster = AgencyTools.list_patient_roster()
        total_authorized = sum(p["authorized_hours_weekly"] for p in roster)
        total_utilized = sum(p["utilized_hours_this_week"] for p in roster)
        utilization_rate = (total_utilized / total_authorized * 100.0) if total_authorized > 0 else 0.0

        return {
            "total_weekly_authorized_hours": total_authorized,
            "total_weekly_utilized_hours": total_utilized,
            "overall_utilization_pct": round(utilization_rate, 1),
            "uncaptured_authorized_hours": max(0.0, total_authorized - total_utilized),
            "estimated_weekly_uncaptured_revenue_usd": max(0.0, (total_authorized - total_utilized) * 32.50),
        }

    @staticmethod
    def review_pending_triage_alerts() -> List[Dict[str, Any]]:
        """Fetch pending escalations sent from client endpoints."""
        return [
            {
                "escalation_id": "ESC_E4A9C12B",
                "patient_id": "WI_LTC_9902",
                "urgency": "urgent",
                "clinical_summary": "Blood glucose recorded at 245 mg/dL; patient reported mild disorientation during morning breakfast ADL.",
                "dispatched_at": datetime.now(timezone.utc).isoformat(),
                "supervising_rn_required": True,
            }
        ]

    @staticmethod
    def cosign_caregiver_notes(request: CoSignRequest) -> Dict[str, Any]:
        """Supervising RN reviews and co-signs escalated caregiver notes."""
        return {
            "status": "cosigned",
            "escalation_id": request.escalation_id,
            "supervising_rn": request.supervising_rn_did,
            "cosigned_at": datetime.now(timezone.utc).isoformat(),
            "ais_re_elevation_signal": "SENT_TO_ORACLE" if request.approve_re_elevation_of_ais else "HELD",
        }

    @staticmethod
    def generate_medicaid_adl_summary(patient_id: str) -> Dict[str, Any]:
        """Generate Wisconsin DHS 105.17 personal care compliance report."""
        return {
            "patient_id": patient_id,
            "compliance_standard": "Wisconsin DHS 105.17 (Personal Care Services)",
            "period": "Last 30 Days",
            "adls_delivered": {
                "bathing": 24,
                "dressing": 30,
                "mobility_transfers": 60,
                "meal_prep": 30,
            },
            "unmet_needs_detected": 0,
            "physician_orders_on_file": True,
            "prior_authorization_valid": True,
        }

    @staticmethod
    def generate_supervisory_dossier(patient_id: str) -> SupervisoryVisitDossier:
        """Synthesize 60 days of clinical telemetry into an executive dossier for RN co-visits."""
        roster = AgencyTools.list_patient_roster()
        match = next((p for p in roster if p["patient_id"] == patient_id), None)
        days_since = match["days_since_rn_visit"] if match else 28
        status = match["supervisory_status"] if match else "COMPLIANT"

        return SupervisoryVisitDossier(
            patient_token=f"TOKEN_{patient_id}",
            patient_id=patient_id,
            supervisory_window_days=60,
            days_since_last_visit=days_since,
            compliance_status=status,
            total_scheduled_visits=60,
            completed_visits=58,
            adl_adherence_rate_pct=96.6,
            vitals_trend_summary="BP stable (mean 124/78 mmHg); 1 glucose spike to 245 mg/dL on Day 42 successfully resolved.",
            clinical_exceptions_count=2,
            unmet_needs_detected=[],
            recommended_care_plan_updates=[
                "Client independent with breakfast meal prep; suggest stepping down assistance level.",
                "Reinforce hydration prompts during afternoon shift."
            ],
            generated_at=datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def record_supply_depletion_alert(alert_data: Dict[str, Any]) -> SupplyDepletionAlert:
        """Log in-kiosk supply replenishment request for agency dispatch."""
        return SupplyDepletionAlert(
            patient_token=alert_data.get("patient_token", "TOKEN_UNKNOWN"),
            item_category=alert_data.get("item_category", "incontinence"),
            item_description=alert_data.get("item_description", "Adult briefs size Medium"),
            current_quantity_remaining=alert_data.get("current_quantity_remaining", "1 pack remaining"),
            urgency=alert_data.get("urgency", "routine"),
            reported_by_caregiver_id=alert_data.get("reported_by_caregiver_id", "PCW_AUTO"),
            reported_at=datetime.now(timezone.utc).isoformat(),
            agency_order_status="DISPATCH_SCHEDULED",
        )

    @staticmethod
    def export_sandata_alt_evv_visit(visit_params: Dict[str, Any]) -> SandataAltEVVVisit:
        """Export visit formatted for Wisconsin ForwardHealth Sandata Alternate EVV Aggregator."""
        duration_minutes = visit_params.get("total_minutes", 120)
        units = EVVVisitRecord.calculate_units(duration_minutes)

        return SandataAltEVVVisit(
            agency_npi=visit_params.get("agency_npi", "1982736450"),
            agency_medicaid_id=visit_params.get("agency_medicaid_id", "WI_MCD_100293"),
            client_medicaid_id=visit_params.get("client_medicaid_id", "0987654321"),
            caregiver_worker_id=visit_params.get("caregiver_worker_id", "PCW_MARIA_01"),
            service_date=visit_params.get("service_date", datetime.now(timezone.utc).strftime("%Y-%m-%d")),
            hcpcs_code="T1019",
            hcpcs_modifier="U1",
            clock_in_time=visit_params.get("clock_in_time", "2026-11-07T08:00:00Z"),
            clock_out_time=visit_params.get("clock_out_time", "2026-11-07T10:00:00Z"),
            call_in_latitude=visit_params.get("call_in_latitude", 43.0389),
            call_in_longitude=visit_params.get("call_in_longitude", -87.9065),
            call_out_latitude=visit_params.get("call_out_latitude", 43.0389),
            call_out_longitude=visit_params.get("call_out_longitude", -87.9065),
            geolocation_accuracy_meters=4.2,
            device_kiosk_did=visit_params.get("device_kiosk_did", "did:integrity:client_kiosk_9901"),
            total_minutes=duration_minutes,
            billable_units=units,
            verification_method=RecipientVerificationMethod(
                visit_params.get("verification_method", "digital_signature")
            ),
            aggregator_status="VERIFIED",
        )

    @staticmethod
    def log_visit_maintenance(edit_data: Dict[str, Any]) -> VisitMaintenanceRecord:
        """Log immutable CMS-compliant post-visit adjustment with standardized reason code."""
        import hashlib
        raw = f"{edit_data.get('visit_id')}|{edit_data.get('adjusted_clock_in')}|{edit_data.get('reason_code')}"
        audit_hash = hashlib.sha256(raw.encode()).hexdigest()

        return VisitMaintenanceRecord(
            visit_id=edit_data["visit_id"],
            original_clock_in=edit_data.get("original_clock_in", "2026-11-07T08:15:00Z"),
            original_clock_out=edit_data.get("original_clock_out", "2026-11-07T10:00:00Z"),
            adjusted_clock_in=edit_data.get("adjusted_clock_in", "2026-11-07T08:00:00Z"),
            adjusted_clock_out=edit_data.get("adjusted_clock_out", "2026-11-07T10:00:00Z"),
            reason_code=CMSReasonCode(edit_data.get("reason_code", "RC02")),
            justification_notes=edit_data.get(
                "justification_notes", "Caregiver arrived on time at 08:00; kiosk connection delayed 15 minutes."
            ),
            modified_by_supervisor_did=edit_data.get("modified_by_supervisor_did", "did:integrity:rn_supervisor_4401"),
            modified_at=datetime.now(timezone.utc).isoformat(),
            audit_hash=audit_hash,
        )

    @staticmethod
    def list_pending_485_orders() -> List[CMS485SignaturePacket]:
        """List active CMS-485 Plan of Care orders dispatched for physician signature."""
        return [
            CMS485SignaturePacket(
                order_id="485_ORD_2026_01",
                patient_id="WI_LTC_9901",
                patient_name_masked="J*** D***",
                certification_period="2026-11-01 to 2027-01-01",
                physician_name="Dr. Robert Chen, MD",
                physician_npi="1487293012",
                physician_fax_number="+1-414-555-0199",
                physician_email="dr.chen@milwaukeehealthclinic.org",
                delivery_method=CMS485DeliveryMethod.DUAL_DISPATCH,
                dispatched_at="2026-11-03T10:00:00Z",
                signature_due_date="2026-12-03T23:59:59Z",
                days_elapsed=4,
                status=CMS485SignatureStatus.DISPATCHED_ESIGN,
                efax_transmission_id="FAX_TX_99201",
                audit_trail_log=[
                    "2026-11-03T10:00:00Z: Dispatched via HIPAA-compliant eFax (ID: FAX_TX_99201)",
                    "2026-11-03T10:01:00Z: Secure provider e-sign link dispatched via encrypted SMS to clinic coordinator",
                    "2026-11-04T14:32:00Z: Provider opened e-sign packet from IP 198.51.100.22",
                ],
            ),
            CMS485SignaturePacket(
                order_id="485_ORD_2026_02",
                patient_id="WI_LTC_9902",
                patient_name_masked="M*** S***",
                certification_period="2026-10-15 to 2026-12-15",
                physician_name="Dr. Laura Bennett, MD",
                physician_npi="1928374650",
                physician_fax_number="+1-414-555-0244",
                physician_email="l.bennett@lakesideinternal.org",
                delivery_method=CMS485DeliveryMethod.EFAX,
                dispatched_at="2026-10-16T09:00:00Z",
                signature_due_date="2026-11-15T23:59:59Z",
                days_elapsed=22,
                status=CMS485SignatureStatus.DISPATCHED_EFAX,
                efax_transmission_id="FAX_TX_88192",
                audit_trail_log=[
                    "2026-10-16T09:00:00Z: Dispatched via eFax",
                    "2026-10-23T09:00:00Z: Automated Day 7 reminder eFax dispatched",
                    "2026-10-30T09:00:00Z: Automated Day 14 reminder eFax dispatched",
                ],
            ),
        ]

    @staticmethod
    def dispatch_485_order(
        order_id: str,
        delivery_method: str = "dual_dispatch",
        fax_number: Optional[str] = None,
        email: Optional[str] = None,
    ) -> CMS485SignaturePacket:
        """Trigger electronic 485 delivery via eFax and secure magic e-sign link."""
        method_enum = CMS485DeliveryMethod(delivery_method)
        now_iso = datetime.now(timezone.utc).isoformat()

        return CMS485SignaturePacket(
            order_id=order_id,
            patient_id="WI_LTC_9901",
            patient_name_masked="J*** D***",
            certification_period="2026-11-01 to 2027-01-01",
            physician_name="Dr. Robert Chen, MD",
            physician_npi="1487293012",
            physician_fax_number=fax_number or "+1-414-555-0199",
            physician_email=email or "dr.chen@milwaukeehealthclinic.org",
            delivery_method=method_enum,
            dispatched_at=now_iso,
            signature_due_date="2026-12-07T23:59:59Z",
            days_elapsed=0,
            status=CMS485SignatureStatus.DISPATCHED_ESIGN if method_enum != CMS485DeliveryMethod.EFAX else CMS485SignatureStatus.DISPATCHED_EFAX,
            efax_transmission_id=f"FAX_TX_{datetime.now().strftime('%M%S%f')[:8]}",
            audit_trail_log=[f"{now_iso}: Order {order_id} dispatched via {method_enum.value}"],
        )

    @staticmethod
    def record_physician_esign(order_id: str, signature_data: str, signer_npi: str) -> CMS485SignaturePacket:
        """Record physician electronic signature on CMS-485 with cryptographic attestation."""
        import hashlib
        now_iso = datetime.now(timezone.utc).isoformat()
        sig_hash = hashlib.sha256(f"{order_id}|{signer_npi}|{now_iso}|{signature_data}".encode()).hexdigest()

        return CMS485SignaturePacket(
            order_id=order_id,
            patient_id="WI_LTC_9901",
            patient_name_masked="J*** D***",
            physician_name="Dr. Robert Chen, MD",
            physician_npi=signer_npi,
            dispatched_at="2026-11-03T10:00:00Z",
            signature_due_date="2026-12-03T23:59:59Z",
            days_elapsed=4,
            status=CMS485SignatureStatus.SIGNED_AND_VERIFIED,
            signed_at=now_iso,
            provider_signature_svg_or_hash=f"SIG_{sig_hash[:16].upper()}",
            audit_trail_log=[
                f"{now_iso}: Certified electronic signature verified by Provider NPI: {signer_npi}",
                f"{now_iso}: CMS-485 Plan of Care transitioned to SIGNED_AND_VERIFIED (ForwardHealth Billing Hold Released).",
            ],
        )

    @staticmethod
    def list_available_presets() -> List[str]:
        """List operational agency presets available in hermes_agency/profiles/."""
        profiles_dir = Path(__file__).parent.parent / "profiles"
        if not profiles_dir.exists():
            return [p.value for p in AgencyPreset]
        return [f.stem for f in profiles_dir.glob("*.json")]

    @staticmethod
    def load_agency_preset(preset_name: str) -> AgencyConfig:
        """Load an AgencyConfig from the designated profile JSON, or fall back to code preset."""
        profiles_dir = Path(__file__).parent.parent / "profiles"
        profile_path = profiles_dir / f"{preset_name}.json"
        if profile_path.exists():
            with open(profile_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            return AgencyConfig(**data)
        
        # Fallback to standard presets defined in models
        preset_enum = AgencyPreset(preset_name)
        return AgencyConfig.from_preset(preset_enum)

    # =========================================================================
    # END-TO-END PATIENT LIFECYCLE TOOLS
    # =========================================================================

    @staticmethod
    def create_referral_intake(payload: Dict[str, Any]) -> ReferralIntakePayload:
        """Process referral intake from hospital, MCO care manager, ADRC, or family."""
        now_iso = datetime.now(timezone.utc).isoformat()
        return ReferralIntakePayload(
            referral_id=payload.get("referral_id", f"REF_{datetime.now().strftime('%y%m%d%H%M')}"),
            source_type=ReferralSourceType(payload.get("source_type", "hospital_discharge")),
            client_name_first=payload.get("client_name_first", "John"),
            client_name_last=payload.get("client_name_last", "Doe"),
            client_medicaid_id=payload.get("client_medicaid_id", "0123456789"),
            date_of_birth=payload.get("date_of_birth", "1952-04-12"),
            gender=payload.get("gender", "male"),
            address_line=payload.get("address_line", "123 Milwaukee St"),
            city=payload.get("city", "Milwaukee"),
            zip_code=payload.get("zip_code", "53202"),
            medicaid_program=payload.get("medicaid_program", "ForwardHealth Title XIX / Family Care"),
            eligibility_status=payload.get("eligibility_status", "VERIFIED_ELIGIBLE"),
            primary_diagnosis_icd10=payload.get("primary_diagnosis_icd10", "M19.90 (Osteoarthritis)"),
            referral_summary=payload.get("referral_summary", "Referred for personal care assistance post-fall."),
            uploaded_document_ids=payload.get("uploaded_document_ids", ["DOC_DISCHARGE_SUMMARY_PDF"]),
            intake_status="IN_CLINICAL_TRIAGE",
            created_at=now_iso,
        )

    @staticmethod
    def perform_pcst_assessment(assessment_data: Dict[str, Any]) -> PCSTAssessment:
        """Evaluate client functional needs under Wisconsin Form F-11133 and calculate T1019 units."""
        raw_adls = assessment_data.get("adls", [])
        adl_objs = [
            ADLFunctionalScore(
                category=ADLCategory(item.get("category", "bathing")),
                assistance_level=AssistanceLevel(item.get("assistance_level", "partial_physical")),
                times_per_day=item.get("times_per_day", 1),
                days_per_week=item.get("days_per_week", 7),
                clinical_rationale=item.get("clinical_rationale", "Observed dependency."),
            )
            for item in raw_adls
        ] if raw_adls else [
            ADLFunctionalScore(category=ADLCategory.BATHING, assistance_level=AssistanceLevel.PARTIAL_PHYSICAL),
            ADLFunctionalScore(category=ADLCategory.DRESSING, assistance_level=AssistanceLevel.STANDBY_PROMPT),
            ADLFunctionalScore(category=ADLCategory.EATING, assistance_level=AssistanceLevel.INDEPENDENT),
            ADLFunctionalScore(category=ADLCategory.MOBILITY, assistance_level=AssistanceLevel.PARTIAL_PHYSICAL),
            ADLFunctionalScore(category=ADLCategory.TRANSFERRING, assistance_level=AssistanceLevel.PARTIAL_PHYSICAL),
        ]

        iadl_objs = [
            IADLFunctionalScore(task_name="meal_prep", frequency_per_week=7, minutes_allocated_weekly=210)
        ]

        allocation = PCSTAssessment.calculate_pcst_units(adl_objs, iadl_objs)

        return PCSTAssessment(
            assessment_id=assessment_data.get("assessment_id", f"PCST_{datetime.now().strftime('%y%m%d%H%M')}"),
            patient_id=assessment_data.get("patient_id", "WI_LTC_9901"),
            evaluating_rn_did=assessment_data.get("evaluating_rn_did", "did:integrity:rn_sarah_miller_4401"),
            evaluation_date=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            adl_scores=adl_objs,
            iadl_scores=iadl_objs,
            has_medically_oriented_tasks=False,
            computed_weekly_minutes=allocation["total_weekly_minutes"],
            computed_weekly_hours=allocation["total_weekly_hours"],
            computed_t1019_weekly_units=allocation["t1019_weekly_units"],
            recommended_supervisory_days=60,
        )

    @staticmethod
    def record_face_to_face_encounter(f2f_data: Dict[str, Any]) -> FaceToFaceRecord:
        """Validate and log ACA § 6407 / 42 CFR § 440.70 30-day Face-to-Face encounter."""
        days_from_soc = f2f_data.get("days_since_soc", 4)
        status = "COMPLIANT" if days_from_soc <= 30 else "OVERDUE_BILLING_HOLD"

        return FaceToFaceRecord(
            f2f_record_id=f2f_data.get("f2f_record_id", f"F2F_{datetime.now().strftime('%y%m%d%H%M')}"),
            patient_id=f2f_data.get("patient_id", "WI_LTC_9901"),
            start_of_care_date=f2f_data.get("start_of_care_date", "2026-11-01"),
            encounter_date=f2f_data.get("encounter_date", "2026-11-05"),
            practitioner_name=f2f_data.get("practitioner_name", "Dr. Robert Chen, MD"),
            practitioner_npi=f2f_data.get("practitioner_npi", "1487293012"),
            practitioner_role=f2f_data.get("practitioner_role", "physician"),
            clinical_necessity_rationale=f2f_data.get(
                "clinical_necessity_rationale",
                "Patient evaluated in clinic for bilateral knee osteoarthritis; ambulatory deficits require daily personal care."
            ),
            is_verified=True,
            days_since_soc=days_from_soc,
            status=status,
        )

    @staticmethod
    def submit_prior_authorization_package(pa_data: Dict[str, Any]) -> PriorAuthPackage:
        """Assemble and track ForwardHealth Prior Authorization submission (Forms F-11018 & F-11096)."""
        now_iso = datetime.now(timezone.utc).isoformat()
        requested_units = pa_data.get("requested_weekly_units", 114)  # ~28.5 hrs
        return PriorAuthPackage(
            pa_number=pa_data.get("pa_number", f"PA_{datetime.now().strftime('%y%m%d%H%M')}"),
            patient_id=pa_data.get("patient_id", "WI_LTC_9901"),
            client_medicaid_id=pa_data.get("client_medicaid_id", "0123456789"),
            agency_npi=pa_data.get("agency_npi", "1982736450"),
            hcpcs_code="T1019",
            hcpcs_modifier="U1",
            requested_weekly_units=requested_units,
            approved_weekly_units=requested_units,
            approved_weekly_hours=round(requested_units * 15 / 60.0, 1),
            effective_start_date=pa_data.get("effective_start_date", "2026-11-01"),
            effective_end_date=pa_data.get("effective_end_date", "2027-10-31"),
            attached_pcst_id=pa_data.get("attached_pcst_id", "PCST_9901"),
            attached_485_order_id=pa_data.get("attached_485_order_id", "485_ORD_2026_01"),
            attached_f2f_record_id=pa_data.get("attached_f2f_record_id", "F2F_9901"),
            status=PriorAuthStatus.APPROVED,
            forwardhealth_confirmation_number=f"WI_PA_CONF_{datetime.now().strftime('%H%M%S')}",
            submitted_at=now_iso,
        )

    @staticmethod
    def mark_hospital_admission(stay_data: Dict[str, Any]) -> HospitalStayRecord:
        """Activate inpatient hospital stay hold (suspends EVV shifts to prevent illegal billing)."""
        return HospitalStayRecord(
            stay_id=stay_data.get("stay_id", f"HOSP_{datetime.now().strftime('%y%m%d%H%M')}"),
            patient_id=stay_data.get("patient_id", "WI_LTC_9901"),
            facility_name=stay_data.get("facility_name", "Froedtert Memorial Hospital"),
            admission_date=stay_data.get("admission_date", "2026-11-07"),
            inpatient_hold_active=True,
            post_discharge_reassessment_required=True,
            discharge_planning_social_worker=stay_data.get("discharge_planning_social_worker", "Karen Vance, MSW"),
            clinical_notes=stay_data.get("clinical_notes", "Admitted for observation post-fall. EVV shifts suspended per ForwardHealth rules."),
        )

    @staticmethod
    def resume_after_hospital_discharge(stay: HospitalStayRecord, discharge_date: str) -> HospitalStayRecord:
        """Record hospital discharge and prompt supervising RN for post-acute reassessment."""
        stay.discharge_date = discharge_date
        stay.inpatient_hold_active = False
        stay.clinical_notes += f" Discharged home on {discharge_date}. Scheduling RN reassessment visit."
        return stay

    @staticmethod
    def process_client_discharge(discharge_data: Dict[str, Any]) -> ClientDischargeRecord:
        """Execute client discharge, ForwardHealth PA closure, and 6-year HIPAA archival."""
        import hashlib
        now_iso = datetime.now(timezone.utc).isoformat()
        patient_id = discharge_data.get("patient_id", "WI_LTC_9901")
        reason = discharge_data.get("discharge_reason", "goals_achieved")
        
        archive_hash = hashlib.sha256(f"{patient_id}|{reason}|{now_iso}".encode()).hexdigest()

        return ClientDischargeRecord(
            discharge_id=discharge_data.get("discharge_id", f"DISC_{datetime.now().strftime('%y%m%d%H%M')}"),
            patient_id=patient_id,
            discharge_date=discharge_data.get("discharge_date", datetime.now(timezone.utc).strftime("%Y-%m-%d")),
            discharge_reason=reason,
            forwardhealth_pa_closed=True,
            archive_retention_until="2032-11-07",
            immutable_archive_hash=f"ARCH_{archive_hash[:16].upper()}",
        )

    @staticmethod
    def process_camera_document_capture(capture_data: Dict[str, Any]) -> CameraDocumentCapturePayload:
        """Process document image captured from device camera and execute Nurse Rachel OCR extraction."""
        return CameraDocumentCapturePayload.parse_document_with_agent(
            document_id=capture_data.get("document_id", f"CAM_{datetime.now().strftime('%y%m%d%H%M')}"),
            patient_id=capture_data.get("patient_id", "WI_LTC_9901"),
            document_type=CapturedDocumentType(capture_data.get("document_type", "physician_order_485")),
            raw_image_data=capture_data.get("raw_image_data", "IMAGE_DATA_BASE64_SIMULATED"),
            captured_by=capture_data.get("captured_by", "RN_SARAH_4401"),
        )

    @staticmethod
    def initiate_webrtc_call(call_data: Dict[str, Any]) -> WebRTCCallSession:
        """Initiate an end-to-end encrypted WebRTC telehealth or voice session."""
        now_iso = datetime.now(timezone.utc).isoformat()
        call_id = call_data.get("call_id", f"CALL_{datetime.now().strftime('%y%m%d%H%M%S')}")
        return WebRTCCallSession(
            call_id=call_id,
            room_id=f"ROOM_{call_id[-8:]}",
            call_type=CallType(call_data.get("call_type", "video_telehealth")),
            initiator_did=call_data.get("initiator_did", "did:integrity:rn_sarah"),
            initiator_name=call_data.get("initiator_name", "Sarah Miller, RN"),
            initiator_role=TelehealthParticipantRole(call_data.get("initiator_role", "nurse_case_manager")),
            recipient_did=call_data.get("recipient_did", "did:integrity:client_eleanor"),
            recipient_name=call_data.get("recipient_name", "Eleanor Jenkins"),
            recipient_role=TelehealthParticipantRole(call_data.get("recipient_role", "client")),
            patient_id=call_data.get("patient_id", "WI_LTC_9901"),
            status=CallStatus.CONNECTED,
            started_at=now_iso,
        )

    @staticmethod
    def complete_webrtc_call(session: WebRTCCallSession, duration_seconds: int, log_as_supervisory: bool = True) -> WebRTCCallSession:
        """Terminate call session and optionally credit towards Wisconsin DHS 105.17 supervisory clock."""
        session.end_call(duration=duration_seconds, log_as_supervisory=log_as_supervisory)
        return session

    @staticmethod
    def send_encrypted_clinical_message(msg_data: Dict[str, Any]) -> EncryptedClinicalMessage:
        """Dispatch a HIPAA-compliant E2EE message across the care team."""
        import hashlib
        now_iso = datetime.now(timezone.utc).isoformat()
        content = msg_data.get("content_text", "")
        checksum = hashlib.sha256(content.encode()).hexdigest()

        return EncryptedClinicalMessage(
            message_id=msg_data.get("message_id", f"MSG_{datetime.now().strftime('%y%m%d%H%M%S')}"),
            channel_type=MessageChannelType(msg_data.get("channel_type", "nurse_client_family")),
            patient_id=msg_data.get("patient_id", "WI_LTC_9901"),
            sender_did=msg_data.get("sender_did", "did:integrity:rn_sarah"),
            sender_name=msg_data.get("sender_name", "Sarah Miller, RN"),
            sender_role=TelehealthParticipantRole(msg_data.get("sender_role", "nurse_case_manager")),
            content_text=content,
            is_voice_memo=msg_data.get("is_voice_memo", False),
            voice_memo_duration_seconds=msg_data.get("voice_memo_duration_seconds"),
            timestamp=now_iso,
            sha256_checksum=checksum,
            read_receipt=True,
        )

    @staticmethod
    def verify_wisconsin_medicaid_insurance(inquiry_data: Dict[str, Any]) -> WisconsinForwardHealthVerificationReport:
        """Verify Title XIX (T19) or MAPP insurance coverage via ForwardHealth connector."""
        connector = WisconsinForwardHealthConnector(
            agency_npi=inquiry_data.get("agency_npi", "1992014820")
        )
        return connector.verify_insurance(
            member_medicaid_id=inquiry_data.get("member_medicaid_id", "9840218843"),
            member_dob=inquiry_data.get("member_dob", "1942-05-14"),
            first_name=inquiry_data.get("first_name", "Eleanor"),
            last_name=inquiry_data.get("last_name", "Jenkins"),
            check_mapp_premium=inquiry_data.get("check_mapp_premium", True),
        )

    @staticmethod
    def check_mapp_premium_status(member_id: str, agency_npi: str = "1992014820") -> Dict[str, Any]:
        """Check if MAPP member has paid current monthly premium to protect against claim recoupment."""
        connector = WisconsinForwardHealthConnector(agency_npi=agency_npi)
        return connector.verify_mapp_premium_status(member_medicaid_id=member_id)

    @staticmethod
    def authenticate_agency_user(auth_request: Dict[str, Any]) -> AgencyUserAuth:
        """Authenticate user via Google Workspace domain SSO or standard email/password."""
        import hashlib
        provider = AuthProvider(auth_request.get("auth_provider", "google_workspace"))
        email = auth_request.get("email", "rachel@lakeshorehealth.org")
        domain = email.split("@")[1] if "@" in email else None
        
        token = hashlib.sha256(f"{email}|{provider.value}|{datetime.now()}".encode()).hexdigest()

        return AgencyUserAuth(
            user_id=auth_request.get("user_id", f"USR_{token[:8].upper()}"),
            agency_id=auth_request.get("agency_id", "AGENCY_LAKESHORE_01"),
            email=email,
            full_name=auth_request.get("full_name", "Rachel Vance, RN, BSN"),
            role=UserRole(auth_request.get("role", "clinical_supervisor_rn")),
            auth_provider=provider,
            google_domain=domain if provider == AuthProvider.GOOGLE_WORKSPACE else None,
            google_subject_id="sub_google_9821038471" if provider == AuthProvider.GOOGLE_WORKSPACE else None,
            mfa_verified=True,
            session_token=f"sess_nurch_{token[:24]}",
            expires_at="2026-11-08T17:00:00Z",
        )

    @staticmethod
    def get_unified_communications_inbox(
        agency_id: str,
        channel_filter: Optional[OmnichannelChannelType] = None,
    ) -> List[UnifiedAgencyInboxItem]:
        """Fetch unified communications feed encompassing Email, Phone, Fax, Referrals, and Renewals."""
        items = [
            UnifiedAgencyInboxItem(
                item_id="INB_REF_01",
                agency_id=agency_id,
                patient_name="Arthur Kowalski",
                channel=OmnichannelChannelType.REFERRAL,
                priority=OmnichannelItemPriority.URGENT_ACTION_REQUIRED,
                title="New Inpatient Hospital Referral (Froedtert Memorial)",
                preview_snippet="Discharge planning referral for 32 hr/wk personal care. ForwardHealth T19 eligibility pending.",
                source_identifier="Froedtert Hospital Social Work (Karen Vance, MSW)",
                received_at="2026-11-07T14:30:00Z",
                metadata={"icd10": "M19.90", "t19_verified": False},
            ),
            UnifiedAgencyInboxItem(
                item_id="INB_FAX_02",
                agency_id=agency_id,
                patient_name="Eleanor M. Jenkins",
                channel=OmnichannelChannelType.FAX,
                priority=OmnichannelItemPriority.NORMAL,
                title="Signed CMS-485 Plan of Care Received via eFax",
                preview_snippet="Dr. Robert Chen, MD signed and returned CMS-485 with 30-day Face-to-Face attestation.",
                source_identifier="Fax: 414-555-0144 (Milwaukee Internal Medicine)",
                received_at="2026-11-07T12:15:00Z",
                metadata={"document_type": "CMS_485", "signed": True},
            ),
            UnifiedAgencyInboxItem(
                item_id="INB_PHONE_03",
                agency_id=agency_id,
                patient_name="Eleanor M. Jenkins",
                channel=OmnichannelChannelType.PHONE,
                priority=OmnichannelItemPriority.NORMAL,
                title="Voicemail from Family Guardian (Sarah Jenkins)",
                preview_snippet="Daughter called to confirm Thursday supervisory RN visit time and requested a brief care plan review.",
                source_identifier="Caller ID: (414) 555-0199",
                received_at="2026-11-07T11:00:00Z",
                metadata={"voicemail_seconds": 45, "caller": "Sarah Jenkins"},
            ),
            UnifiedAgencyInboxItem(
                item_id="INB_REN_04",
                agency_id=agency_id,
                patient_name="Arthur Kowalski",
                channel=OmnichannelChannelType.RENEWAL,
                priority=OmnichannelItemPriority.URGENT_ACTION_REQUIRED,
                title="Wisconsin ForwardHealth PA Renewal Sentinel (Day 305/365)",
                preview_snippet="Prior Auth #99214 expires in 60 days. PCST Form F-11133 reassessment required immediately.",
                source_identifier="ForwardHealth InterChange Gateway",
                received_at="2026-11-07T08:00:00Z",
                metadata={"pa_number": "PA_99214", "days_remaining": 60},
            ),
            UnifiedAgencyInboxItem(
                item_id="INB_EMAIL_05",
                agency_id=agency_id,
                patient_name="Lucia Ramirez",
                channel=OmnichannelChannelType.EMAIL,
                priority=OmnichannelItemPriority.NORMAL,
                title="ForwardHealth Remittance & Notice of Action Update",
                preview_snippet="Batch 271 eligibility update confirmed active MAPP premium paid through November 30.",
                source_identifier="provider-notices@forwardhealth.wi.gov",
                received_at="2026-11-07T07:30:00Z",
                metadata={"program": "MAPP", "premium_paid": True},
            ),
        ]

        if channel_filter:
            return [it for it in items if it.channel == channel_filter]
        return items

    # =========================================================================
    # MODULAR EHR (ELECTRONIC HEALTH RECORD) TOOLS
    # =========================================================================

    _ehr_service: Optional[EHRService] = None

    @classmethod
    def get_ehr_service(cls) -> EHRService:
        if cls._ehr_service is None:
            cls._ehr_service = EHRService()
        return cls._ehr_service

    @classmethod
    def create_or_update_patient_ehr_chart(cls, chart_payload: Dict[str, Any]) -> Dict[str, Any]:
        """Store or update a patient EHR chart with immutable SHA-256 seal."""
        ehr = cls.get_ehr_service()
        chart = EHRChart(**chart_payload)
        saved = ehr.save_chart(chart)
        return {
            "status": "success",
            "patient_id": saved.patient_id,
            "patient_name": f"{saved.first_name} {saved.last_name}",
            "integrity_seal": saved.integrity_seal_hash,
            "active_diagnoses_count": len(saved.active_diagnoses),
            "medications_count": len(saved.medications),
            "last_updated": saved.last_updated_at,
        }

    @classmethod
    def append_rn_soap_note(cls, patient_id: str, note_payload: Dict[str, Any]) -> Dict[str, Any]:
        """Record an RN signed SOAP progress note into the patient EHR."""
        ehr = cls.get_ehr_service()
        note = SOAPNote(**note_payload)
        saved_note = ehr.add_soap_note(patient_id, note)
        return {
            "status": "success",
            "note_id": saved_note.note_id,
            "patient_id": patient_id,
            "cryptographic_seal": saved_note.cryptographic_seal,
            "author_rn": saved_note.author_rn_name,
            "encounter_date": saved_note.encounter_date,
        }

    @classmethod
    def record_ehr_incident_report(cls, incident_payload: Dict[str, Any]) -> Dict[str, Any]:
        """Log a clinical incident and verify if Wisconsin DHS 105 state reporting is triggered."""
        ehr = cls.get_ehr_service()
        incident = ClinicalIncidentReport(**incident_payload)
        result = ehr.record_incident_report(incident)
        return result

    # =========================================================================
    # MODULAR CRM (CLIENT & CAREGIVER RELATIONSHIP MANAGEMENT) TOOLS
    # =========================================================================

    _crm_service: Optional[CRMService] = None

    @classmethod
    def get_crm_service(cls) -> CRMService:
        if cls._crm_service is None:
            cls._crm_service = CRMService()
        return cls._crm_service

    @classmethod
    def manage_referral_crm_lead(
        cls, lead_payload: Dict[str, Any], action: str = "create"
    ) -> Dict[str, Any]:
        """Manage intake lead lifecycle across the CRM funnel."""
        crm = cls.get_crm_service()
        if action == "create":
            lead = ReferralLead(**lead_payload)
            saved = crm.create_or_update_lead(lead)
            return {
                "status": "created",
                "lead_id": saved.lead_id,
                "client_name": saved.client_name,
                "stage": saved.stage.value,
                "payer_program": saved.payer_program.value,
                "source_org": saved.referral_source_org,
            }
        elif action == "transition":
            lead_id = lead_payload.get("lead_id", "")
            new_stage = ReferralLeadStage(lead_payload.get("new_stage", "eligibility_verified"))
            note = lead_payload.get("note")
            updated = crm.transition_lead_stage(lead_id, new_stage, note)
            return {
                "status": "transitioned",
                "lead_id": updated.lead_id,
                "new_stage": updated.stage.value,
                "latest_note": updated.notes[-1] if updated.notes else None,
            }
        else:
            lead_id = lead_payload.get("lead_id", "")
            lead = crm.get_lead(lead_id)
            if not lead:
                return {"status": "not_found", "lead_id": lead_id}
            return {"status": "found", "lead": lead.model_dump()}

    @classmethod
    def match_caregivers_for_client(
        cls, client_coords: tuple[float, float], needed_skills: List[str], hours_needed: int = 20
    ) -> List[Dict[str, Any]]:
        """Intelligently match nearby caregivers based on GPS proximity, credentials, and skills."""
        crm = cls.get_crm_service()
        skills = [CaregiverSkill(s) for s in needed_skills]
        evaluations = crm.match_caregivers(
            client_coords=client_coords,
            needed_skills=skills,
            hours_needed=hours_needed,
        )
        return [e.model_dump() for e in evaluations]

    @classmethod
    def log_family_crm_communication(cls, comm_payload: Dict[str, Any]) -> Dict[str, Any]:
        """Record an omnichannel touchpoint with a client's family or guardian."""
        crm = cls.get_crm_service()
        entry = FamilyCommunicationLogEntry(**comm_payload)
        saved = crm.log_family_communication(entry)
        return {
            "status": "success",
            "entry_id": saved.entry_id,
            "client_id": saved.client_id,
            "channel": saved.channel.value,
            "direction": saved.direction.value,
            "sentiment": saved.sentiment,
        }

    @classmethod
    def get_agency_pipeline_analytics(cls) -> Dict[str, Any]:
        """Fetch CRM intake pipeline metrics and caregiver capacity."""
        crm = cls.get_crm_service()
        return crm.get_pipeline_analytics()




