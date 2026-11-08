"""Modular Electronic Health Record (EHR) schemas and clinical chart models for Nurse Rachel."""

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class AdvanceDirectiveType(str, Enum):
    FULL_CODE = "full_code"
    DNR = "dnr"  # Do Not Resuscitate
    DNI = "dni"  # Do Not Intubate
    POLST_MOLST = "polst_molst"  # Provider Orders for Life-Sustaining Treatment
    LIVING_WILL = "living_will"


class DiagnosisSeverity(str, Enum):
    PRIMARY = "primary"
    SECONDARY = "secondary"
    HISTORICAL = "historical"


class DiagnosisRecord(BaseModel):
    icd10_code: str = Field(..., description="Standard ICD-10 diagnosis code, e.g. M19.90, I10, G30.9")
    description: str
    severity: DiagnosisSeverity = DiagnosisSeverity.PRIMARY
    onset_date: Optional[str] = None
    diagnosed_by_provider: str = "Attending Physician"
    is_active: bool = True
    clinical_notes: Optional[str] = None


class MedicationRoute(str, Enum):
    ORAL = "oral"
    TOPICAL = "topical"
    SUBLINGUAL = "sublingual"
    INHALATION = "inhalation"
    OPHTHALMIC = "ophthalmic"
    OTIC = "otic"
    SUBCUTANEOUS = "subcutaneous"


class MedicationOrder(BaseModel):
    order_id: str
    medication_name: str
    dosage: str  # e.g. "500 mg"
    route: MedicationRoute = MedicationRoute.ORAL
    frequency: str  # e.g. "Once daily in morning", "BID", "PRN for pain"
    prescribing_physician: str
    prescribing_npi: Optional[str] = "1928374650"
    indication: str  # e.g. "Hypertension", "Osteoarthritis"
    start_date: str
    end_date: Optional[str] = None
    is_high_risk: bool = False  # e.g. Anticoagulants, Insulin, Opioids
    caregiver_reminder_required: bool = True
    special_instructions: Optional[str] = None


class AllergySeverity(str, Enum):
    MILD = "mild"
    MODERATE = "moderate"
    SEVERE_ANAPHYLACTIC = "severe_anaphylactic"


class AllergyRecord(BaseModel):
    allergen: str  # e.g. "Penicillin", "Latex", "Peanuts", "Sulfa"
    severity: AllergySeverity = AllergySeverity.MODERATE
    manifestation: str  # e.g. "Hives, facial angioedema", "Dyspnea"
    identified_date: Optional[str] = None


class SOAPNote(BaseModel):
    note_id: str
    patient_id: str
    encounter_date: str = Field(default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    encounter_type: str = "DHS 105.17 RN Supervisory Review"
    author_rn_name: str
    author_rn_license: str
    author_did: str
    subjective: str  # Patient / family reported symptoms, mood, complaints
    objective: str   # Measured vitals, observed ambulation, skin inspection
    assessment: str  # Clinical assessment, progress towards care plan goals
    plan: str        # Follow-up interventions, schedule adjustments, MD updates
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    is_locked: bool = True
    cryptographic_seal: Optional[str] = None


class WoundStaging(str, Enum):
    STAGE_1 = "stage_1"
    STAGE_2 = "stage_2"
    STAGE_3 = "stage_3"
    STAGE_4 = "stage_4"
    UNSTAGEABLE = "unstageable"
    DEEP_TISSUE_INJURY = "deep_tissue_injury"


class WoundAssessmentRecord(BaseModel):
    wound_id: str
    anatomic_location: str  # e.g. "Sacrum", "Right lower heel", "Left lateral malleolus"
    staging: WoundStaging
    length_cm: float
    width_cm: float
    depth_cm: float = 0.0
    drainage_amount: str = "none"  # "none", "scant", "moderate", "copious"
    wound_bed_appearance: str  # e.g. "80% pink granulation, 20% slough"
    periwound_skin: str        # e.g. "Intact, mild erythema, non-blanchable"
    current_dressing_plan: str # e.g. "Cleanse with NS, apply hydrocolloid dressing Q3D"
    evaluated_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    evaluator_rn: str


class IncidentType(str, Enum):
    UNWITNESSED_FALL = "unwitnessed_fall"
    ASSISTED_FALL = "assisted_fall"
    SKIN_TEAR_OR_BRUISE = "skin_tear_or_bruise"
    MEDICATION_OMISSION_OR_ERROR = "medication_omission_or_error"
    BEHAVIORAL_ESCALATION = "behavioral_escalation"
    HOSPITAL_TRANSPORT_911 = "hospital_transport_911"


class ClinicalIncidentReport(BaseModel):
    incident_id: str
    patient_id: str
    incident_type: IncidentType
    occurred_at: str
    location_in_home: str  # e.g. "Bedroom next to bedside commode"
    description_of_event: str
    immediate_actions_taken: str
    vitals_post_incident: Dict[str, Any]
    injuries_observed: Optional[str] = "None evident; ROM intact without acute distress"
    rn_notified_at: str
    physician_notified: bool = True
    family_guardian_notified: bool = True
    state_reportable: bool = False  # Mandatory under Wisconsin DHS 105 / OIG if injury or fracture
    root_cause_analysis: str
    preventive_care_plan_updates: str
    filed_by_name: str
    filed_by_role: str


class EHRChart(BaseModel):
    patient_id: str
    first_name: str
    last_name: str
    date_of_birth: str
    gender: str
    wisconsin_medicaid_id: str
    social_security_last4: str
    primary_language: str = "English"
    residential_address: str
    contact_phone: str
    advance_directive: AdvanceDirectiveType = AdvanceDirectiveType.FULL_CODE
    supervising_rn: str
    attending_physician: str
    clinic_name: str
    active_diagnoses: List[DiagnosisRecord] = Field(default_factory=list)
    medications: List[MedicationOrder] = Field(default_factory=list)
    allergies: List[AllergyRecord] = Field(default_factory=list)
    soap_notes: List[SOAPNote] = Field(default_factory=list)
    wound_assessments: List[WoundAssessmentRecord] = Field(default_factory=list)
    incident_reports: List[ClinicalIncidentReport] = Field(default_factory=list)
    chart_created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    last_updated_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    integrity_seal_hash: Optional[str] = None
