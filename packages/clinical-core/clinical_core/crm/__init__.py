"""Modular CRM Package for Nurse Rachel."""

from clinical_core.crm.models import (
    CaregiverMatchEvaluation,
    CaregiverProfile,
    CaregiverSkill,
    CRMReferralSourceType,
    FamilyCommunicationChannel,
    FamilyCommunicationDirection,
    FamilyCommunicationLogEntry,
    PayerProgram,
    ReferralLead,
    ReferralLeadStage,
)
from clinical_core.crm.crm_service import CRMService, haversine_distance_miles

__all__ = [
    "CaregiverMatchEvaluation",
    "CaregiverProfile",
    "CaregiverSkill",
    "CRMReferralSourceType",
    "FamilyCommunicationChannel",
    "FamilyCommunicationDirection",
    "FamilyCommunicationLogEntry",
    "PayerProgram",
    "ReferralLead",
    "ReferralLeadStage",
    "CRMService",
    "haversine_distance_miles",
]
