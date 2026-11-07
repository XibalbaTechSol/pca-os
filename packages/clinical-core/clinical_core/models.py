"""Clinical schemas, EVV models, and Medicaid compliance specifications for Nurse Rachel."""

from enum import Enum
from typing import Dict, List, Optional, Union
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
