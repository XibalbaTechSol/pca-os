"""Modular CRM schemas and client/caregiver relationship models for Nurse Rachel."""

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ReferralLeadStage(str, Enum):
    NEW_INQUIRY = "new_inquiry"
    ELIGIBILITY_VERIFIED = "eligibility_verified"
    ASSESSMENT_SCHEDULED = "assessment_scheduled"
    PHYSICIAN_ORDER_PENDING = "physician_order_pending"
    PRIOR_AUTH_SUBMITTED = "prior_auth_submitted"
    ACTIVE_ADMITTED = "active_admitted"
    DISCHARGED_CLOSED = "discharged_closed"
    LOST_INELIGIBLE = "lost_ineligible"


class CRMReferralSourceType(str, Enum):
    HOSPITAL_DISCHARGE_PLANNER = "hospital_discharge_planner"
    ADRC_AGING_DISABILITY_RESOURCE = "adrc_aging_disability_resource"
    FAMILY_CARE_MCO = "family_care_mco"
    COMMUNITY_CLINIC_PHYSICIAN = "community_clinic_physician"
    FAMILY_DIRECT_INQUIRY = "family_direct_inquiry"
    STATE_FORWARDHEALTH = "state_forwardhealth"


class PayerProgram(str, Enum):
    WISCONSIN_T19_STANDARD = "wisconsin_t19_standard"
    WISCONSIN_MAPP = "wisconsin_mapp"
    FAMILY_CARE_WAIVER = "family_care_waiver"
    IRIS_SELF_DIRECTED = "iris_self_directed"
    PRIVATE_DUTY_COMMERCIAL = "private_duty_commercial"


class ReferralLead(BaseModel):
    lead_id: str
    client_name: str
    date_of_birth: str
    phone: str
    email: Optional[str] = None
    address: str
    city: str
    zip_code: str
    latitude: float = 43.0389
    longitude: float = -87.9065
    payer_program: PayerProgram = PayerProgram.WISCONSIN_T19_STANDARD
    medicaid_member_id: Optional[str] = None
    referral_source_type: CRMReferralSourceType = CRMReferralSourceType.HOSPITAL_DISCHARGE_PLANNER
    referral_source_org: str
    referral_source_contact: str
    estimated_weekly_hours: float = 24.0
    stage: ReferralLeadStage = ReferralLeadStage.NEW_INQUIRY
    assigned_intake_rn: str = "Rachel Vance, RN"
    notes: List[str] = Field(default_factory=list)
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    updated_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class CaregiverSkill(str, Enum):
    DEMENTIA_ALZHEIMERS = "dementia_alzheimers"
    HOYER_TRANSFER = "hoyer_transfer"
    CATHETER_CARE = "catheter_care"
    BILINGUAL_SPANISH = "bilingual_spanish"
    BILINGUAL_HMONG = "bilingual_hmong"
    DIABETIC_MEAL_PREP = "diabetic_meal_prep"
    NON_AMBULATORY_CARE = "non_ambulatory_care"


class CaregiverProfile(BaseModel):
    caregiver_id: str
    name: str
    phone: str
    email: str
    certifications: List[str] = Field(default_factory=lambda: ["CBRF", "CPR_FIRST_AID"])
    skills: List[CaregiverSkill] = Field(default_factory=list)
    spoken_languages: List[str] = Field(default_factory=lambda: ["English"])
    latitude: float = 43.0389
    longitude: float = -87.9065
    service_radius_miles: float = 15.0
    max_weekly_hours: int = 40
    assigned_weekly_hours: int = 0
    wi_background_check_cleared: bool = True
    tb_test_current: bool = True
    cpr_certified: bool = True
    evv_compliance_score: float = 0.98  # Percentage of EVV shifts matched without exceptions
    is_active: bool = True


class CaregiverMatchEvaluation(BaseModel):
    caregiver_id: str
    caregiver_name: str
    match_score_pct: float
    distance_miles: float
    skills_matched: List[str]
    missing_skills: List[str]
    available_hours_remaining: int
    recommended: bool
    rationale: str


class FamilyCommunicationDirection(str, Enum):
    INBOUND = "inbound"
    OUTBOUND = "outbound"


class FamilyCommunicationChannel(str, Enum):
    PHONE_CALL = "phone_call"
    SMS = "sms"
    EMAIL = "email"
    WEBRTC_VIDEO = "webrtc_video"
    FAMILY_PORTAL = "family_portal"


class FamilyCommunicationLogEntry(BaseModel):
    entry_id: str
    client_id: str
    family_member_name: str
    relationship: str  # e.g. "Daughter / Medical POA"
    channel: FamilyCommunicationChannel
    direction: FamilyCommunicationDirection
    summary: str
    sentiment: str = "positive"  # "positive", "neutral", "concerned", "urgent"
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    logged_by_user: str
