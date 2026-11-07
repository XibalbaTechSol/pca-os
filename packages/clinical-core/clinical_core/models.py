"""Clinical schemas, EVV models, and Medicaid compliance specifications for Nurse Rachel."""

from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator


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
