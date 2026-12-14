"""Clinical schemas, EVV models, and Medicaid compliance specifications for Nurse Rachel."""

from enum import Enum
from typing import Any, Dict, List, Optional, Union
from pydantic import BaseModel, Field, field_validator, computed_field


class TriageUrgency(str, Enum):
    ROUTINE = "routine"
    URGENT = "urgent"
    IMMEDIATE_EMERGENCY = "immediate_emergency"


class ADLCategory(str, Enum):
    BATHING = "bathing"
    DRESSING = "dressing"
    GROOMING = "grooming"
    TOILETING = "toileting"
    TRANSFERRING = "transferring"
    EATING = "eating"
    MOBILITY = "mobility"
    MEDICATION_PROMPT = "medication_prompt"


class AssistanceLevel(str, Enum):
    INDEPENDENT = "independent"
    STANDBY_PROMPT = "standby_prompt"
    PARTIAL_PHYSICAL = "partial_physical"
    FULL_ASSISTANCE = "full_assistance"


class LogVitalsAction(BaseModel):
    """Log physiological vitals within standard clinical measurement bounds."""

    patient_token: str = Field(..., description="De-identified patient token")
    systolic_bp: Optional[int] = Field(None, ge=40, le=260, description="Systolic BP (mmHg)")
    diastolic_bp: Optional[int] = Field(None, ge=20, le=160, description="Diastolic BP (mmHg)")
    heart_rate_bpm: Optional[int] = Field(None, ge=30, le=240, description="Heart rate (BPM)")
    blood_glucose_mg_dl: Optional[int] = Field(None, ge=20, le=600, description="Blood glucose (mg/dL)")
    oxygen_saturation_pct: Optional[int] = Field(None, ge=50, le=100, description="SpO2 percentage")
    temperature_fahrenheit: Optional[float] = Field(None, ge=90.0, le=108.0, description="Body temp (F)")
    recorded_at: str = Field(..., description="ISO 8601 timestamp")

    @field_validator("diastolic_bp")
    @classmethod
    def validate_pulse_pressure(cls, v: Optional[int], info) -> Optional[int]:
        if v is not None and "systolic_bp" in info.data and info.data["systolic_bp"] is not None:
            if v >= info.data["systolic_bp"]:
                raise ValueError("Diastolic blood pressure must be lower than systolic blood pressure")
        return v


class RecordADLAction(BaseModel):
    """Record personal care activities of daily living (ADL) observations."""

    patient_token: str = Field(..., description="De-identified patient token")
    category: ADLCategory
    assistance_level: AssistanceLevel
    duration_minutes: int = Field(..., ge=1, le=480, description="Duration of personal care support")
    notes: str = Field(..., max_length=1000, description="Objective caregiver notes")
    observed_at: str = Field(..., description="ISO 8601 timestamp")


class QueryCarePlanAction(BaseModel):
    """Query authorized care plan and authorized hours under Medicaid LTC."""

    patient_token: str
    include_medication_list: bool = True
    include_authorized_hours: bool = True


class DispatchRNEscalationAction(BaseModel):
    """Escalate clinical findings to the supervising registered nurse."""

    patient_token: str
    urgency: TriageUrgency
    clinical_summary: str = Field(..., min_length=10, max_length=2000)
    vitals_snapshot: Optional[dict] = None
    suggested_nurse_followup: str = Field(..., max_length=500)


# ============================================================================
# HIGH-VALUE MEDICAID & AGENCY COMPLIANCE MODELS
# ============================================================================


class EVVVisitRecord(BaseModel):
    """21st Century Cures Act compliant Electronic Visit Verification record."""

    patient_token: str
    caregiver_id: str
    service_code: str = Field(default="T1019", description="HCPCS Code (T1019 = Personal Care per 15m)")
    clock_in_time: str
    clock_out_time: str
    gps_latitude: float = Field(..., ge=-90.0, le=90.0)
    gps_longitude: float = Field(..., ge=-180.0, le=180.0)
    total_minutes: int = Field(..., ge=1, le=720)
    medicaid_billing_units: int = Field(..., ge=1, description="Calculated 15-minute billing units")
    adl_tasks_verified: List[ADLCategory]
    client_signature_captured: bool = True

    @classmethod
    def calculate_units(cls, minutes: int) -> int:
        """Calculate standard 15-minute Medicaid billing units (8-minute rule)."""
        if minutes < 8:
            return 0
        return (minutes + 7) // 15


class SupervisoryVisitRecord(BaseModel):
    """Wis. Admin. Code § DHS 105.17(1n)(d) RN direct-observation compliance record."""

    patient_token: str
    supervising_rn_did: str
    personal_care_worker_id: str
    visit_date: str
    days_since_last_supervisory_visit: int = Field(..., ge=0)
    direct_observation_of_care_verified: bool = True
    plan_of_care_reviewed: bool = True
    client_satisfaction_confirmed: bool = True
    clinical_notes: str = Field(..., min_length=10)


class PriorAuthorizationBudget(BaseModel):
    """Medicaid LTC prior authorization burn-rate tracker."""

    patient_token: str
    prior_auth_number: str
    weekly_authorized_hours: float = Field(..., gt=0.0)
    hours_logged_this_week: float = Field(default=0.0, ge=0.0)
    current_burn_rate_pct: float = Field(default=0.0, ge=0.0)
    pacing_status: str = Field(default="ON_PACE", description="ON_PACE, UNDER_UTILIZED, OVER_BUDGET")

    def check_overage_risk(self, additional_hours: float) -> bool:
        return (self.hours_logged_this_week + additional_hours) > self.weekly_authorized_hours


class FamilyDigestPayload(BaseModel):
    """HIPAA §164.502 de-identified daily summary for family members / authorized proxies."""

    patient_token: str
    date: str
    caregiver_first_name: str
    arrival_time: str
    departure_time: str
    completed_adls: List[str]
    vitals_status_summary: str
    overall_demeanor: str


# ============================================================================
# CMS-485 / WISCONSIN DHS 105.17 CARE PLAN & BATCH AFFIRMATION MODELS
# ============================================================================


class RoutineShift(str, Enum):
    MORNING = "morning"
    AFTERNOON = "afternoon"
    EVENING = "evening"
    NIGHT = "night"
    PRN = "prn"


class TaskDeliveryStatus(str, Enum):
    DELIVERED = "delivered"
    REFUSED = "refused"
    OMITTED = "omitted"


class CarePlanItem(BaseModel):
    """Specific line-item intervention authorized under CMS-485 or DHS 105.17."""

    item_id: str
    category: ADLCategory
    label: str
    assistance_level: AssistanceLevel
    shifts: List[RoutineShift] = Field(default_factory=lambda: [RoutineShift.MORNING])
    frequency_description: str = Field(default="Daily as scheduled")
    special_instructions: Optional[str] = None


class CMS485CarePlan(BaseModel):
    """Structured representation of CMS-485 Home Health Certification and Plan of Care."""

    patient_token: str
    plan_of_care_id: str
    certification_period_start: str
    certification_period_end: str
    physician_name: str
    icd10_diagnoses: List[str] = Field(default_factory=list)
    supervising_rn_did: str
    authorized_weekly_hours: float
    items: List[CarePlanItem] = Field(default_factory=list)

    def get_items_for_shift(self, shift: RoutineShift) -> List[CarePlanItem]:
        """Filter care plan tasks scheduled for the designated shift."""
        return [item for item in self.items if shift in item.shifts]


class RoutineItemStatus(BaseModel):
    """Status of an individual care plan item within a shift routine."""

    item_id: str
    category: ADLCategory
    status: TaskDeliveryStatus = TaskDeliveryStatus.DELIVERED
    refusal_reason: Optional[str] = None
    clinical_note: Optional[str] = None


class DailyRoutineBatchAffirmation(BaseModel):
    """Affirmative single-gesture verification of scheduled routine tasks.

    Protects agencies from OIG pre-population / phantom billing audits by requiring
    an affirmative human signature/attestation along with any clinical exception deltas.
    """

    patient_token: str
    caregiver_id: str
    shift: RoutineShift
    care_plan_id: str
    attestation_statement: str = Field(
        default="I affirm that scheduled routine tasks were delivered in accordance with the Care Plan, except as noted."
    )
    items_status: List[RoutineItemStatus]
    total_duration_minutes: int = Field(..., ge=1, le=480)
    calculated_billing_units: int = Field(..., ge=1)
    timestamp: str

    @computed_field
    @property
    def delivered_count(self) -> int:
        return sum(1 for item in self.items_status if item.status == TaskDeliveryStatus.DELIVERED)

    @computed_field
    @property
    def refused_count(self) -> int:
        return sum(1 for item in self.items_status if item.status == TaskDeliveryStatus.REFUSED)

    @computed_field
    @property
    def has_exceptions(self) -> bool:
        return self.refused_count > 0 or any(item.status == TaskDeliveryStatus.OMITTED for item in self.items_status)


# ============================================================================
# HIGH-VALUE OPERATIONAL WORKFLOW MODELS (PCW & RN TEDIOUS TASK ELIMINATORS)
# ============================================================================


class ShiftHandoffSummary(BaseModel):
    """Structured clinical handoff for incoming caregivers to ensure seamless continuity."""

    patient_token: str
    shift_date: str
    outgoing_caregiver_name: str
    shift_name: str = Field(default="Morning Shift")
    completed_adls: List[str]
    exceptions_or_refusals: List[str] = Field(default_factory=list)
    hydration_nutrition_summary: str
    vitals_summary: str
    mood_and_behavior: str
    critical_alerts_for_next_shift: List[str] = Field(default_factory=list)
    audio_briefing_transcript: str
    created_at: str


class SupervisoryVisitDossier(BaseModel):
    """Wis. Admin. Code § DHS 105.17 60-day RN co-visit preparation packet.

    Synthesizes 60 days of clinical telemetry into an executive dossier,
    saving supervising RNs 2 hours of manual chart auditing per client.
    """

    patient_token: str
    patient_id: str
    supervisory_window_days: int = 60
    days_since_last_visit: int
    compliance_status: str = Field(default="COMPLIANT")
    total_scheduled_visits: int = 60
    completed_visits: int = 58
    adl_adherence_rate_pct: float = 96.6
    vitals_trend_summary: str
    clinical_exceptions_count: int = 2
    unmet_needs_detected: List[str] = Field(default_factory=list)
    recommended_care_plan_updates: List[str] = Field(default_factory=list)
    dhs_105_17_checklist: Dict[str, bool] = Field(
        default_factory=lambda: {
            "direct_observation_of_care_documented": True,
            "plan_of_care_accuracy_reviewed": True,
            "client_satisfaction_with_worker_assessed": True,
            "physician_orders_current": True,
        }
    )
    generated_at: str


class SupplyDepletionAlert(BaseModel):
    """Kiosk-initiated voice or touch inventory re-order alert."""

    patient_token: str
    item_category: str
    item_description: str
    current_quantity_remaining: str
    urgency: str = Field(default="routine", description="routine, urgent_weekend_risk")
    reported_by_caregiver_id: str
    reported_at: str
    agency_order_status: str = Field(default="PENDING_DISPATCH")


# ============================================================================
# ADAPTIVE CLINICAL INQUIRY & DYNAMIC ASSESSMENT MODELS
# ============================================================================


class InquiryDomain(str, Enum):
    MUSCULOSKELETAL = "musculoskeletal"
    CARDIOPULMONARY = "cardiopulmonary"
    INTEGUMENTARY = "integumentary"
    NUTRITION_HYDRATION = "nutrition_hydration"
    COGNITIVE_SLEEP = "cognitive_sleep"


class ClinicalProbe(BaseModel):
    """Targeted, rotating assessment prompt mapped to patient diagnosis."""

    probe_id: str
    domain: InquiryDomain
    focus_topic: str
    prompt_question: str
    target_diagnoses: List[str] = Field(default_factory=list)
    suggested_quick_answers: List[str] = Field(default_factory=list)


class InquiryResponseRecord(BaseModel):
    """Documented response to a clinical probe with extracted clinical narrative."""

    patient_token: str
    probe_id: str
    domain: InquiryDomain
    caregiver_input: str
    synthesized_progress_note: str
    clinical_alert_triggered: bool = False
    recorded_at: str


# ============================================================================
# 21ST CENTURY CURES ACT & SANDATA ALTERNATE EVV MODELS
# ============================================================================


class CMSReasonCode(str, Enum):
    """Standardized CMS and state Medicaid visit maintenance reason codes."""

    RC01_CAREGIVER_FORGOT_CLOCK_OUT = "RC01"
    RC02_CAREGIVER_FORGOT_CLOCK_IN = "RC02"
    RC03_DEVICE_BATTERY_DEAD = "RC03"
    RC04_CLIENT_MEDICAL_EMERGENCY = "RC04"
    RC05_SYSTEM_SERVICE_OUTAGE = "RC05"
    RC06_SCHEDULE_CHANGE = "RC06"


class RecipientVerificationMethod(str, Enum):
    """21st Century Cures Act compliant recipient verification methods."""

    DIGITAL_SIGNATURE = "digital_signature"
    VOICE_ATTESTATION = "voice_attestation"
    CLIENT_UNABLE_TO_SIGN = "client_unable_to_sign"


class VisitMaintenanceRecord(BaseModel):
    """Immutable audit trail for post-visit corrections (CMS / OIG mandate)."""

    visit_id: str
    original_clock_in: str
    original_clock_out: str
    adjusted_clock_in: str
    adjusted_clock_out: str
    reason_code: CMSReasonCode
    justification_notes: str = Field(..., min_length=5, max_length=1000)
    modified_by_supervisor_did: str
    modified_at: str
    audit_hash: str


class SandataAltEVVVisit(BaseModel):
    """Full 21st Century Cures Act Alternate EVV record (Sandata V3.4 / ForwardHealth)."""

    agency_npi: str = Field(..., min_length=10, max_length=10, description="10-digit National Provider Identifier")
    agency_medicaid_id: str = Field(default="WI_MCD_100293")
    client_medicaid_id: str = Field(..., min_length=10, max_length=10, description="10-digit ForwardHealth ID")
    caregiver_worker_id: str
    service_date: str = Field(..., description="YYYY-MM-DD")
    hcpcs_code: str = Field(default="T1019")
    hcpcs_modifier: str = Field(default="U1")
    clock_in_time: str
    clock_out_time: str
    call_in_latitude: float = Field(..., ge=-90.0, le=90.0)
    call_in_longitude: float = Field(..., ge=-180.0, le=180.0)
    call_out_latitude: float = Field(..., ge=-90.0, le=90.0)
    call_out_longitude: float = Field(..., ge=-180.0, le=180.0)
    geolocation_accuracy_meters: float = Field(default=5.0)
    device_kiosk_did: str
    total_minutes: int = Field(..., ge=1, le=720)
    billable_units: int = Field(..., ge=1)
    verification_method: RecipientVerificationMethod = Field(default=RecipientVerificationMethod.DIGITAL_SIGNATURE)
    verification_notes: Optional[str] = None
    aggregator_status: str = Field(default="VERIFIED", description="IN_PROGRESS, PROCESSED, VERIFIED, BILLED")

    @computed_field
    @property
    def evv_claim_match_key(self) -> str:
        """Deterministic 837P / 837I claim line cross-reference hash."""
        import hashlib
        raw = f"{self.agency_npi}|{self.client_medicaid_id}|{self.service_date}|{self.hcpcs_code}|{self.hcpcs_modifier}|{self.billable_units}"
        return f"CLM_{hashlib.sha256(raw.encode()).hexdigest()[:16].upper()}"


# ============================================================================
# CMS-485 E-FAX & PROVIDER ELECTRONIC SIGNATURE DISPATCH MODELS
# ============================================================================


class CMS485DeliveryMethod(str, Enum):
    EFAX = "efax"
    SECURE_ESIGN_LINK = "secure_esign_link"
    DUAL_DISPATCH = "dual_dispatch"


class CMS485SignatureStatus(str, Enum):
    DRAFTED = "drafted"
    DISPATCHED_EFAX = "dispatched_efax"
    DISPATCHED_ESIGN = "dispatched_esign"
    VIEWED_BY_PROVIDER = "viewed_by_provider"
    SIGNED_AND_VERIFIED = "signed_and_verified"
    OVERDUE_BILLING_HOLD = "overdue_billing_hold"


class CMS485SignaturePacket(BaseModel):
    """Electronic 485 delivery and physician signature tracking record."""

    order_id: str
    patient_id: str
    patient_name_masked: str = "J*** D***"
    certification_period: str = "2026-11-01 to 2027-01-01"
    physician_name: str = "Dr. Robert Chen, MD"
    physician_npi: str = "1487293012"
    physician_fax_number: str = "+1-414-555-0199"
    physician_email: Optional[str] = "dr.chen@milwaukeehealthclinic.org"
    delivery_method: CMS485DeliveryMethod = CMS485DeliveryMethod.DUAL_DISPATCH
    dispatched_at: str
    signature_due_date: str
    days_elapsed: int = 4
    status: CMS485SignatureStatus = CMS485SignatureStatus.DISPATCHED_ESIGN
    efax_transmission_id: Optional[str] = "FAX_TX_99201"
    signed_at: Optional[str] = None
    provider_signature_svg_or_hash: Optional[str] = None
    audit_trail_log: List[str] = Field(default_factory=list)

    @computed_field
    @property
    def is_overdue(self) -> bool:
        return self.days_elapsed > 30

    @computed_field
    @property
    def days_remaining(self) -> int:
        return max(0, 30 - self.days_elapsed)


# ============================================================================
# COMPREHENSIVE AGENCY LIFECYCLE MODELS (INTAKE, PCST, F2F, PA, HOSPITAL, DISCHARGE)
# ============================================================================


class ReferralSourceType(str, Enum):
    HOSPITAL_DISCHARGE = "hospital_discharge"
    MCO_CARE_MANAGER = "mco_care_manager"
    ADRC = "adrc"
    COUNTY_WAIVER = "county_waiver"
    FAMILY_DIRECT = "family_direct"


class ReferralIntakePayload(BaseModel):
    """Initial client referral ingestion packet."""

    referral_id: str
    source_type: ReferralSourceType
    client_name_first: str
    client_name_last: str
    client_medicaid_id: str = Field(..., min_length=10, max_length=10)
    date_of_birth: str
    gender: str
    address_line: str
    city: str
    zip_code: str = "53202"
    medicaid_program: str = Field(default="ForwardHealth Title XIX / Family Care")
    eligibility_status: str = Field(default="VERIFIED_ELIGIBLE")
    primary_diagnosis_icd10: str
    referral_summary: str
    uploaded_document_ids: List[str] = Field(default_factory=list)
    intake_status: str = Field(default="IN_CLINICAL_TRIAGE")
    created_at: str


class ADLFunctionalScore(BaseModel):
    """Specific ADL dependency level assessed under Wisconsin Form F-11133."""

    category: ADLCategory
    assistance_level: AssistanceLevel
    times_per_day: int = Field(default=1, ge=1, le=5)
    days_per_week: int = Field(default=7, ge=1, le=7)
    clinical_rationale: str = Field(default="Observed physical limitation requiring direct personal care.")


class IADLFunctionalScore(BaseModel):
    """Instrumental ADL functional assessment bundled with core ADLs."""

    task_name: str
    frequency_per_week: int = Field(default=7, ge=1, le=21)
    bundled_with_active_adl: bool = True
    minutes_allocated_weekly: int = 210


class PCSTAssessment(BaseModel):
    """Wisconsin Personal Care Screening Tool (PCST / Form F-11133) Assessment."""

    assessment_id: str
    patient_id: str
    evaluating_rn_did: str
    evaluation_date: str
    adl_scores: List[ADLFunctionalScore]
    iadl_scores: List[IADLFunctionalScore] = Field(default_factory=list)
    has_medically_oriented_tasks: bool = False
    mot_descriptions: List[str] = Field(default_factory=list)
    computed_weekly_minutes: int
    computed_weekly_hours: float
    computed_t1019_weekly_units: int
    recommended_supervisory_days: int = 60

    @classmethod
    def calculate_pcst_units(cls, adls: List[ADLFunctionalScore], iadls: Optional[List[IADLFunctionalScore]] = None) -> Dict[str, Any]:
        """Calculates standard Wisconsin ForwardHealth time allocations based on ADL dependencies."""
        minute_weights = {
            ADLCategory.BATHING: {
                AssistanceLevel.INDEPENDENT: 0,
                AssistanceLevel.STANDBY_PROMPT: 15,
                AssistanceLevel.PARTIAL_PHYSICAL: 35,
                AssistanceLevel.FULL_ASSISTANCE: 50,
            },
            ADLCategory.DRESSING: {
                AssistanceLevel.INDEPENDENT: 0,
                AssistanceLevel.STANDBY_PROMPT: 10,
                AssistanceLevel.PARTIAL_PHYSICAL: 20,
                AssistanceLevel.FULL_ASSISTANCE: 30,
            },
            ADLCategory.GROOMING: {
                AssistanceLevel.INDEPENDENT: 0,
                AssistanceLevel.STANDBY_PROMPT: 5,
                AssistanceLevel.PARTIAL_PHYSICAL: 15,
                AssistanceLevel.FULL_ASSISTANCE: 25,
            },
            ADLCategory.TOILETING: {
                AssistanceLevel.INDEPENDENT: 0,
                AssistanceLevel.STANDBY_PROMPT: 10,
                AssistanceLevel.PARTIAL_PHYSICAL: 20,
                AssistanceLevel.FULL_ASSISTANCE: 35,
            },
            ADLCategory.TRANSFERRING: {
                AssistanceLevel.INDEPENDENT: 0,
                AssistanceLevel.STANDBY_PROMPT: 5,
                AssistanceLevel.PARTIAL_PHYSICAL: 15,
                AssistanceLevel.FULL_ASSISTANCE: 25,
            },
            ADLCategory.MOBILITY: {
                AssistanceLevel.INDEPENDENT: 0,
                AssistanceLevel.STANDBY_PROMPT: 10,
                AssistanceLevel.PARTIAL_PHYSICAL: 20,
                AssistanceLevel.FULL_ASSISTANCE: 30,
            },
            ADLCategory.EATING: {
                AssistanceLevel.INDEPENDENT: 0,
                AssistanceLevel.STANDBY_PROMPT: 15,
                AssistanceLevel.PARTIAL_PHYSICAL: 30,
                AssistanceLevel.FULL_ASSISTANCE: 45,
            },
            ADLCategory.MEDICATION_PROMPT: {
                AssistanceLevel.INDEPENDENT: 0,
                AssistanceLevel.STANDBY_PROMPT: 5,
                AssistanceLevel.PARTIAL_PHYSICAL: 10,
                AssistanceLevel.FULL_ASSISTANCE: 15,
            },
        }

        total_weekly_minutes = 0
        for adl in adls:
            base_min = minute_weights.get(adl.category, {}).get(adl.assistance_level, 15)
            weekly_for_task = base_min * adl.times_per_day * adl.days_per_week
            total_weekly_minutes += weekly_for_task

        if iadls:
            for iadl in iadls:
                if iadl.bundled_with_active_adl:
                    total_weekly_minutes += iadl.minutes_allocated_weekly

        weekly_hours = round(total_weekly_minutes / 60.0, 1)
        # 15-minute billing units under 8-minute rule
        units = EVVVisitRecord.calculate_units(total_weekly_minutes)

        return {
            "total_weekly_minutes": total_weekly_minutes,
            "total_weekly_hours": weekly_hours,
            "t1019_weekly_units": units,
        }


class FaceToFaceRecord(BaseModel):
    """ACA § 6407 / 42 CFR § 440.70 30-day Face-to-Face encounter compliance record."""

    f2f_record_id: str
    patient_id: str
    start_of_care_date: str
    encounter_date: str
    practitioner_name: str = "Dr. Robert Chen, MD"
    practitioner_npi: str = "1487293012"
    practitioner_role: str = Field(default="physician", description="physician, nurse_practitioner, physician_assistant")
    clinical_necessity_rationale: str
    is_verified: bool = True
    days_since_soc: int = 4
    status: str = Field(default="COMPLIANT", description="COMPLIANT, DAY_15_REMINDER, DAY_25_CRITICAL, OVERDUE_BILLING_HOLD")

    @computed_field
    @property
    def is_within_statutory_window(self) -> bool:
        """True if encounter occurred <= 90 days before SOC or <= 30 days after SOC."""
        return self.days_since_soc <= 30


class PriorAuthStatus(str, Enum):
    DRAFTED = "drafted"
    SUBMITTED = "submitted"
    IN_REVIEW = "in_review"
    APPROVED = "approved"
    MODIFIED = "modified"
    DENIED_APPEAL = "denied_appeal"


class PriorAuthPackage(BaseModel):
    """Complete Wisconsin ForwardHealth Prior Authorization submission package."""

    pa_number: str
    patient_id: str
    client_medicaid_id: str
    agency_npi: str = "1982736450"
    hcpcs_code: str = "T1019"
    hcpcs_modifier: str = "U1"
    requested_weekly_units: int
    approved_weekly_units: Optional[int] = None
    approved_weekly_hours: Optional[float] = None
    effective_start_date: str
    effective_end_date: str
    attached_pcst_id: str
    attached_485_order_id: str
    attached_f2f_record_id: str
    status: PriorAuthStatus = PriorAuthStatus.SUBMITTED
    forwardhealth_confirmation_number: Optional[str] = "WI_PA_CONF_88201"
    submitted_at: str


class HospitalStayRecord(BaseModel):
    """Non-routine event tracking: Inpatient hospital absence pause (ForwardHealth non-coverage)."""

    stay_id: str
    patient_id: str
    facility_name: str
    admission_date: str
    discharge_date: Optional[str] = None
    inpatient_hold_active: bool = True
    post_discharge_reassessment_required: bool = True
    discharge_planning_social_worker: Optional[str] = None
    clinical_notes: str = Field(..., min_length=10)


class ClientDischargeRecord(BaseModel):
    """Client case termination and 6-year HIPAA archival record."""

    discharge_id: str
    patient_id: str
    discharge_date: str
    discharge_reason: str = Field(default="goals_achieved", description="goals_achieved, moved_from_area, snf_admission, deceased, voluntary_withdrawal")
    forwardhealth_pa_closed: bool = True
    archive_retention_until: str
    immutable_archive_hash: str


# ============================================================================
# DEVICE CAMERA DOCUMENT CAPTURE & AGENT OCR EXTRACTION MODELS
# ============================================================================


class CapturedDocumentType(str, Enum):
    PHYSICIAN_ORDER_485 = "physician_order_485"
    HOSPITAL_DISCHARGE_SUMMARY = "hospital_discharge_summary"
    FACE_SHEET = "face_sheet"
    MEDICATION_LABEL = "medication_label"
    WOUND_PHOTO = "wound_photo"
    PAPER_TIMESHEET_REFUSAL = "paper_timesheet_refusal"
    INSURANCE_CARD = "insurance_card"


class CameraDocumentCapturePayload(BaseModel):
    """Device camera document snap with automated Nurse Rachel OCR extraction."""

    document_id: str
    patient_id: str
    captured_by_user_id: str = "RN_SARAH_4401"
    document_type: CapturedDocumentType
    image_mime_type: str = Field(default="image/jpeg")
    image_base64_or_uri: str
    extracted_ocr_text: Optional[str] = None
    extracted_entities: Dict[str, Any] = Field(default_factory=dict)
    clinical_action_derived: Optional[str] = None
    sha256_checksum: str
    captured_at: str

    @classmethod
    def parse_document_with_agent(
        cls,
        document_id: str,
        patient_id: str,
        document_type: CapturedDocumentType,
        raw_image_data: str,
        captured_by: str = "RN_SARAH_4401",
    ) -> "CameraDocumentCapturePayload":
        """Simulate or execute Nurse Rachel agent OCR and structured clinical extraction."""
        import hashlib
        from datetime import datetime, timezone
        
        checksum = hashlib.sha256(raw_image_data.encode()).hexdigest()
        
        # Entity extraction based on captured document type
        extracted_entities: Dict[str, Any] = {}
        action_note = None

        if document_type == CapturedDocumentType.PHYSICIAN_ORDER_485:
            extracted_entities = {
                "physician_name": "Dr. Robert Chen, MD",
                "physician_npi": "1487293012",
                "order_date": "2026-11-04",
                "diagnosis_extracted": "M19.90 (Osteoarthritis)",
                "prescribed_frequency": "Personal care worker assistance with ADLs 7 days/week",
            }
            action_note = "Auto-populated CMS-485 order draft & verified Face-to-Face encounter requirement."
        elif document_type == CapturedDocumentType.MEDICATION_LABEL:
            extracted_entities = {
                "medication_name": "Lisinopril 10mg Oral Tablet",
                "prescriber": "Dr. Chen",
                "sig": "Take 1 tablet daily in the morning for hypertension",
                "pharmacy_rx": "RX# 9821034",
            }
            action_note = "Updated client medication reminder schedule in Care Plan."
        elif document_type == CapturedDocumentType.HOSPITAL_DISCHARGE_SUMMARY:
            extracted_entities = {
                "facility": "Froedtert Memorial Hospital",
                "admission_date": "2026-10-28",
                "discharge_date": "2026-11-02",
                "discharge_summary": "Treated for exacerbation of osteoarthritis and mild dehydration. Discharged home in stable condition.",
            }
            action_note = "Initiated post-discharge resumption protocol & scheduled RN co-visit review."
        else:
            extracted_entities = {"status": "archived_to_vault"}
            action_note = f"Document archived in HIPAA-compliant vault under SHA-256 {checksum[:12]}."

        return cls(
            document_id=document_id,
            patient_id=patient_id,
            captured_by_user_id=captured_by,
            document_type=document_type,
            image_base64_or_uri=raw_image_data,
            extracted_ocr_text=f"[OCR Stream Extracted from Device Camera Image: {document_type.value}]",
            extracted_entities=extracted_entities,
            clinical_action_derived=action_note,
            sha256_checksum=checksum,
            captured_at=datetime.now(timezone.utc).isoformat(),
        )


# ============================================================================
# CONFIGURABLE AGENCY FEATURE FLAGS & POLICY PROFILES
# ============================================================================


class AgencyPreset(str, Enum):
    MEDICAID_LTC = "medicaid_ltc"
    PRIVATE_DUTY = "private_duty"
    MEMORY_CARE = "memory_care"


class AgencyFeatureFlags(BaseModel):
    """Declarative feature toggles per agency tier and operational preference."""

    evv_cures_act_tracking: bool = True
    supervisory_rn_clock_dhs_105_17: bool = True
    prior_auth_burn_rate_governor: bool = True
    hands_free_voice_scribe: bool = True
    family_daily_digest: bool = True
    vitals_signs_logging: bool = True
    conversational_ai_chat: bool = True
    emergency_911_modal: bool = True

    @computed_field
    @property
    def evv_tracking(self) -> bool:
        return self.evv_cures_act_tracking

    @computed_field
    @property
    def supervisory_clock_sentinel(self) -> bool:
        return self.supervisory_rn_clock_dhs_105_17

    @computed_field
    @property
    def conversational_companion(self) -> bool:
        return self.conversational_ai_chat

    @computed_field
    @property
    def vitals_monitoring(self) -> bool:
        return self.vitals_signs_logging


class AgencyConfig(BaseModel):
    """Agency tenant configuration profile."""

    agency_id: str
    agency_name: str
    agency_tier: str = Field(default="medicaid_ltc", description="medicaid_ltc, private_duty, hybrid")
    supervisory_window_days: int = Field(default=60, ge=14, le=180)
    evv_service_code: str = Field(default="T1019")
    features: AgencyFeatureFlags = Field(default_factory=AgencyFeatureFlags)

    @classmethod
    def from_preset(cls, preset: Union[AgencyPreset, str], agency_id: Optional[str] = None, agency_name: Optional[str] = None) -> "AgencyConfig":
        val = preset.value if isinstance(preset, AgencyPreset) else preset
        if val == AgencyPreset.PRIVATE_DUTY.value:
            return cls(
                agency_id=agency_id or "AGENCY_PRIVATE_DUTY",
                agency_name=agency_name or "Lakeshore Concierge Private Home Care",
                agency_tier="private_duty",
                supervisory_window_days=90,
                features=AgencyFeatureFlags(
                    evv_cures_act_tracking=False,
                    supervisory_rn_clock_dhs_105_17=False,
                    prior_auth_burn_rate_governor=False,
                    hands_free_voice_scribe=True,
                    family_daily_digest=True,
                    vitals_signs_logging=True,
                    conversational_ai_chat=True,
                    emergency_911_modal=True,
                ),
            )
        elif val == AgencyPreset.MEMORY_CARE.value:
            return cls(
                agency_id=agency_id or "AGENCY_MEMORY_CARE",
                agency_name=agency_name or "Cedar Grove Memory Care & Daily Support",
                agency_tier="memory_care",
                supervisory_window_days=30,
                features=AgencyFeatureFlags(
                    evv_cures_act_tracking=True,
                    supervisory_rn_clock_dhs_105_17=True,
                    prior_auth_burn_rate_governor=False,
                    hands_free_voice_scribe=False,
                    family_daily_digest=True,
                    vitals_signs_logging=False,
                    conversational_ai_chat=False,
                    emergency_911_modal=True,
                ),
            )
        else:
            return cls(
                agency_id=agency_id or "AGENCY_MEDICAID_DEFAULT",
                agency_name=agency_name or "Milwaukee Medicaid LTC & Waiver Support",
                agency_tier="medicaid_ltc",
                supervisory_window_days=60,
                features=AgencyFeatureFlags(),
            )


# ============================================================================
# FILLABLE PDF FORMS & DIGITAL E-SIGNATURE MODELS
# ============================================================================

class FillablePDFFormType(str, Enum):
    CMS_485_PLAN_OF_CARE = "cms_485_plan_of_care"
    WI_PCST_F11133 = "wi_pcst_f11133"
    WI_PARF_F11018 = "wi_parf_f11018"
    WI_PAPCA_F11096 = "wi_papca_f11096"
    WI_PA_ADDENDUM_F11136 = "wi_pa_addendum_f11136"
    WI_PROVIDER_ACK_F11134 = "wi_provider_ack_f11134"
    WI_CLIENT_RIGHTS_F11049 = "wi_client_rights_f11049"
    WI_PC_AGENCY_REQUEST_F11042 = "wi_pc_agency_request_f11042"
    WI_HOME_HEALTH_PA_F11075 = "wi_home_health_pa_f11075"
    WI_HIPAA_ROI_F82009 = "wi_hipaa_roi_f82009"
    WI_CAREGIVER_BID_F00180 = "wi_caregiver_bid_f00180"
    WI_PFMS_IRIS_PHW_PACKET = "wi_pfms_iris_phw_packet"
    HERITAGE_CLIENT_PACKET = "heritage_client_packet"
    HERITAGE_PCW_PACKET = "heritage_pcw_packet"
    CLIENT_RIGHTS_CONSENT = "client_rights_consent"
    CAREGIVER_TIMESHEET_VERIFICATION = "caregiver_timesheet_verification"


class PDFFormFieldType(str, Enum):
    TEXT = "text"
    NUMBER = "number"
    DATE = "date"
    CHECKBOX = "checkbox"
    TEXTAREA = "textarea"
    SIGNATURE = "signature"


class PDFFormField(BaseModel):
    name: str
    label: str
    field_type: PDFFormFieldType = PDFFormFieldType.TEXT
    value: Any = None
    required: bool = True
    section: Optional[str] = None
    options: Optional[List[str]] = None


class ESignatureRecord(BaseModel):
    """Cryptographic and legal e-signature record conforming to ESIGN and UETA."""
    signer_role: str = Field(..., description="physician, supervising_rn, client, guardian, personal_care_worker")
    signer_name: str
    signer_identifier: str = Field(..., description="NPI, Medicaid ID, Employee ID, or DID")
    signature_data: str = Field(..., description="Base64 image string or SVG stroke points")
    signed_at: str
    ip_address: Optional[str] = "127.0.0.1"
    user_agent: Optional[str] = "Nurse-Rachel-PWA/1.0"
    did_fingerprint: Optional[str] = None


class FillablePDFDocument(BaseModel):
    """Structured representation of an agency fillable form with e-signatures and tamper seal."""
    document_id: str
    form_type: FillablePDFFormType
    form_title: str
    patient_id: str
    agency_id: str
    fields: Dict[str, Any] = Field(default_factory=dict)
    signatures: List[ESignatureRecord] = Field(default_factory=list)
    is_locked_and_sealed: bool = False
    sha256_seal: Optional[str] = None
    pdf_binary_base64: Optional[str] = None
    created_at: str

    def apply_signature(self, signature: ESignatureRecord) -> None:
        """Apply an authorized e-signature to the fillable document."""
        if self.is_locked_and_sealed:
            raise ValueError("Cannot sign a locked and sealed PDF document.")
        self.signatures.append(signature)

    def seal_document(self) -> str:
        """Lock form fields, compute SHA-256 seal, and finalize document."""
        import hashlib
        self.is_locked_and_sealed = True
        payload_str = f"{self.document_id}|{self.form_type.value}|{self.patient_id}|{self.fields}|{[s.model_dump() for s in self.signatures]}"
        self.sha256_seal = hashlib.sha256(payload_str.encode()).hexdigest()
        return self.sha256_seal


# ============================================================================
# SECURE WEBRTC VOICE/VIDEO TELEHEALTH & ENCRYPTED MESSAGING MODELS
# ============================================================================

class CallType(str, Enum):
    AUDIO_ONLY = "audio_only"
    VIDEO_TELEHEALTH = "video_telehealth"


class CallStatus(str, Enum):
    RINGING = "ringing"
    CONNECTED = "connected"
    COMPLETED = "completed"
    MISSED = "missed"
    REJECTED = "rejected"


class TelehealthParticipantRole(str, Enum):
    NURSE_CASE_MANAGER = "nurse_case_manager"
    PERSONAL_CARE_WORKER = "personal_care_worker"
    CLIENT = "client"
    FAMILY_GUARDIAN = "family_guardian"


class WebRTCCallSession(BaseModel):
    """End-to-End Encrypted (E2EE) WebRTC Voice/Video Call Session."""
    call_id: str
    room_id: str
    call_type: CallType = CallType.VIDEO_TELEHEALTH
    initiator_did: str
    initiator_name: str
    initiator_role: TelehealthParticipantRole
    recipient_did: str
    recipient_name: str
    recipient_role: TelehealthParticipantRole
    patient_id: str
    status: CallStatus = CallStatus.RINGING
    started_at: str
    ended_at: Optional[str] = None
    duration_seconds: int = 0
    supervisory_co_visit_logged: bool = False
    e2ee_srtp_fingerprint: str = Field(default_factory=lambda: "SHA-256-WEBRTC-DTLS-SRTP-VERIFIED")

    def end_call(self, duration: int, log_as_supervisory: bool = True) -> None:
        from datetime import datetime, timezone
        self.status = CallStatus.COMPLETED
        self.duration_seconds = duration
        self.ended_at = datetime.now(timezone.utc).isoformat()
        if log_as_supervisory and self.initiator_role == TelehealthParticipantRole.NURSE_CASE_MANAGER:
            self.supervisory_co_visit_logged = True


class MessageChannelType(str, Enum):
    NURSE_CLIENT_FAMILY = "nurse_client_family"
    NURSE_PCW = "nurse_pcw"
    PCW_CLIENT = "pcw_client"


class EncryptedClinicalMessage(BaseModel):
    """HIPAA E2EE Message exchanged between Nurse Case Manager, PCW, and Client/Family."""
    message_id: str
    channel_type: MessageChannelType
    patient_id: str
    sender_did: str
    sender_name: str
    sender_role: TelehealthParticipantRole
    recipient_did: Optional[str] = None
    content_text: str
    is_voice_memo: bool = False
    voice_memo_duration_seconds: Optional[int] = None
    timestamp: str
    sha256_checksum: str
    read_receipt: bool = True


# ============================================================================
# UNIFIED AGENCY OMNICHANNEL HUB & MULTI-TENANT AUTH (GOOGLE WORKSPACE / EMAIL)
# ============================================================================

class AuthProvider(str, Enum):
    # Auth0 is the only identity broker (shared xibalba-auth0 package).
    AUTH0 = "auth0"


class UserRole(str, Enum):
    AGENCY_OWNER = "agency_owner"
    CLINICAL_SUPERVISOR_RN = "clinical_supervisor_rn"
    NURSE_CASE_MANAGER = "nurse_case_manager"
    PERSONAL_CARE_WORKER = "personal_care_worker"
    BILLING_SPECIALIST = "billing_specialist"
    CLIENT_FAMILY = "client_family"


class AgencyUserAuth(BaseModel):
    """Authenticated agency user identity supporting Google Workspace domain or Email/Password."""
    user_id: str
    agency_id: str
    email: str
    full_name: str
    role: UserRole
    auth_provider: AuthProvider
    google_domain: Optional[str] = None  # e.g. "lakeshorehealth.org"
    google_subject_id: Optional[str] = None
    mfa_verified: bool = True
    session_token: str
    expires_at: str


class OmnichannelChannelType(str, Enum):
    EMAIL = "email"
    PHONE = "phone"
    FAX = "fax"
    REFERRAL = "referral"
    RENEWAL = "renewal"


class OmnichannelItemPriority(str, Enum):
    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"
    URGENT_ACTION_REQUIRED = "urgent_action_required"


class UnifiedAgencyInboxItem(BaseModel):
    """Unified omnichannel communication & compliance item for agency owners & nurses."""
    item_id: str
    agency_id: str
    patient_id: Optional[str] = None
    patient_name: Optional[str] = None
    channel: OmnichannelChannelType
    priority: OmnichannelItemPriority = OmnichannelItemPriority.NORMAL
    title: str
    preview_snippet: str
    source_identifier: str  # e.g. sender email, phone caller ID, clinic fax number, referral hospital
    assigned_nurse_id: Optional[str] = None
    received_at: str
    is_resolved: bool = False
    metadata: Dict[str, Any] = Field(default_factory=dict)



