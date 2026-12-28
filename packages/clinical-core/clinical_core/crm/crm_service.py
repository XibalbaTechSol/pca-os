"""Modular CRM Service for Nurse Rachel.

Handles agency intake pipeline, lead stage transitions, family relationship logs,
and intelligent distance/skill-based caregiver matching.
"""

import math
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from clinical_core.crm.models import (
    CaregiverMatchEvaluation,
    CaregiverProfile,
    CaregiverSkill,
    FamilyCommunicationLogEntry,
    ReferralLead,
    ReferralLeadStage,
)


def haversine_distance_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate the great-circle distance between two GPS coordinates in statute miles."""
    R = 3958.8  # Earth radius in miles
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(R * c, 2)


class CRMService:
    """Modular Customer & Caregiver Relationship Management service for agencies."""

    def __init__(self):
        self._leads: Dict[str, ReferralLead] = {}
        self._caregivers: Dict[str, CaregiverProfile] = {}
        self._family_logs: Dict[str, List[FamilyCommunicationLogEntry]] = {}

    def create_or_update_lead(self, lead: ReferralLead) -> ReferralLead:
        """Create or update a prospective client intake lead."""
        lead.updated_at = datetime.now(timezone.utc).isoformat()
        self._leads[lead.lead_id] = lead
        return lead

    def get_lead(self, lead_id: str) -> Optional[ReferralLead]:
        """Fetch lead by ID."""
        return self._leads.get(lead_id)

    def list_leads(self, stage: Optional[ReferralLeadStage] = None) -> List[ReferralLead]:
        """List all leads, optionally filtered by intake stage."""
        leads = list(self._leads.values())
        if stage:
            leads = [item for item in leads if item.stage == stage]
        return sorted(leads, key=lambda x: x.created_at, reverse=True)

    def transition_lead_stage(
        self, lead_id: str, new_stage: ReferralLeadStage, note: Optional[str] = None
    ) -> ReferralLead:
        """Advance or update the funnel stage of an intake lead."""
        lead = self.get_lead(lead_id)
        if not lead:
            raise KeyError(f"Referral lead {lead_id} not found.")

        old_stage = lead.stage
        lead.stage = new_stage
        lead.updated_at = datetime.now(timezone.utc).isoformat()
        if note:
            lead.notes.append(f"[{datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')}] Stage changed from {old_stage.value} to {new_stage.value}: {note}")
        else:
            lead.notes.append(f"[{datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')}] Stage transitioned to {new_stage.value}.")

        self.create_or_update_lead(lead)
        return lead

    def register_caregiver(self, caregiver: CaregiverProfile) -> CaregiverProfile:
        """Register or update a personal care worker in the agency CRM roster."""
        self._caregivers[caregiver.caregiver_id] = caregiver
        return caregiver

    def get_caregiver(self, caregiver_id: str) -> Optional[CaregiverProfile]:
        """Get caregiver profile by ID."""
        return self._caregivers.get(caregiver_id)

    def list_caregivers(self, active_only: bool = True) -> List[CaregiverProfile]:
        """List agency personal care workers."""
        workers = list(self._caregivers.values())
        if active_only:
            workers = [w for w in workers if w.is_active]
        return workers

    def match_caregivers(
        self,
        client_coords: tuple[float, float],
        needed_skills: List[CaregiverSkill],
        needed_language: str = "English",
        hours_needed: int = 20,
    ) -> List[CaregiverMatchEvaluation]:
        """Algorithmically rank and match available PCWs based on GPS proximity, credentials, and skills."""
        c_lat, c_lon = client_coords
        matches: List[CaregiverMatchEvaluation] = []

        for worker in self.list_caregivers(active_only=True):
            # 1. Hard Compliance Gates: Wisconsin Caregiver Background Check & TB
            if not worker.wi_background_check_cleared or not worker.tb_test_current:
                continue

            # 2. Distance Calculation
            dist_miles = haversine_distance_miles(c_lat, c_lon, worker.latitude, worker.longitude)
            if dist_miles > worker.service_radius_miles:
                continue

            # 3. Capacity Gate
            hours_avail = max(0, worker.max_weekly_hours - worker.assigned_weekly_hours)
            if hours_avail < hours_needed:
                continue

            # 4. Skill & Language Overlap
            worker_skill_set = set(worker.skills)
            matched_skills = [s.value for s in needed_skills if s in worker_skill_set]
            missing_skills = [s.value for s in needed_skills if s not in worker_skill_set]
            lang_match = needed_language in worker.spoken_languages

            # Compute Match Score (0 to 100)
            score = 100.0

            # Proximity penalty (minus 1.5 pts per mile away)
            score -= dist_miles * 1.5

            # Skill match ratio (weight 30%)
            if needed_skills:
                skill_ratio = len(matched_skills) / len(needed_skills)
                score -= (1.0 - skill_ratio) * 30.0

            # Language penalty
            if not lang_match:
                score -= 25.0

            # EVV compliance bonus
            score += (worker.evv_compliance_score - 0.90) * 50.0

            score = max(10.0, min(100.0, round(score, 1)))
            recommended = score >= 75.0 and len(missing_skills) == 0

            rationale = (
                f"Distance: {dist_miles} mi (within {worker.service_radius_miles} mi radius). "
                f"Skills: {len(matched_skills)}/{len(needed_skills)} matched. "
                f"Capacity: {hours_avail} hrs available (needs {hours_needed} hrs). "
                f"EVV score: {int(worker.evv_compliance_score * 100)}%."
            )

            matches.append(
                CaregiverMatchEvaluation(
                    caregiver_id=worker.caregiver_id,
                    caregiver_name=worker.name,
                    match_score_pct=score,
                    distance_miles=dist_miles,
                    skills_matched=matched_skills,
                    missing_skills=missing_skills,
                    available_hours_remaining=hours_avail,
                    recommended=recommended,
                    rationale=rationale,
                )
            )

        matches.sort(key=lambda x: x.match_score_pct, reverse=True)
        return matches

    def log_family_communication(self, entry: FamilyCommunicationLogEntry) -> FamilyCommunicationLogEntry:
        """Record an omnichannel touchpoint with a client's family or guardian."""
        if entry.client_id not in self._family_logs:
            self._family_logs[entry.client_id] = []
        self._family_logs[entry.client_id].append(entry)
        return entry

    def get_family_communications(self, client_id: str) -> List[FamilyCommunicationLogEntry]:
        """Fetch communication history for a given client."""
        return self._family_logs.get(client_id, [])

    def get_pipeline_analytics(self) -> Dict[str, Any]:
        """Generate high-level CRM funnel metrics."""
        leads = list(self._leads.values())
        stage_counts = {s.value: 0 for s in ReferralLeadStage}
        total_pipeline_hours = 0.0

        for lead in leads:
            stage_counts[lead.stage.value] = stage_counts.get(lead.stage.value, 0) + 1
            if lead.stage not in [ReferralLeadStage.DISCHARGED_CLOSED, ReferralLeadStage.LOST_INELIGIBLE]:
                total_pipeline_hours += lead.estimated_weekly_hours

        active_count = stage_counts.get(ReferralLeadStage.ACTIVE_ADMITTED.value, 0)
        total_leads = len(leads)
        conversion_rate = round((active_count / total_leads * 100), 1) if total_leads > 0 else 0.0

        return {
            "total_leads": total_leads,
            "active_admitted": active_count,
            "stage_breakdown": stage_counts,
            "total_authorized_weekly_hours": total_pipeline_hours,
            "overall_conversion_rate_pct": conversion_rate,
            "total_caregivers_roster": len(self._caregivers),
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }
