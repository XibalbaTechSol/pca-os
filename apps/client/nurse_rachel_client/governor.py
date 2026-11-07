"""Closed-loop AIS governor for Nurse Rachel Client with DHS 105.17 Supervisory Sentinel."""

from enum import Enum
from typing import Dict, List, Optional, Set


class ActionSpaceZone(str, Enum):
    GREEN = "green"  # Nominal autonomy: full clinical logging, check-ins, and EVV
    YELLOW = "yellow"  # Supervised / Degraded: read-only, draft-only, RN co-sign required (triggered if AIS < 0.90 or 60-day RN visit lapsed)
    RED = "red"  # Critical halt / Tripped: emergency escalation only, session lock


class AISGovernor:
    """Dynamic Action Space Governor backed by Agent Integrity Score (AIS) and DHS 105.17 clock."""

    GREEN_THRESHOLD = 0.90
    YELLOW_THRESHOLD = 0.75
    MAX_SUPERVISORY_DAYS_ALLOWED = 60  # Wis. Admin. Code § DHS 105.17(1n)(d) mandate

    ZONE_PERMISSIONS: Dict[ActionSpaceZone, Set[str]] = {
        ActionSpaceZone.GREEN: {
            "log_vital_signs",
            "record_adl_observation",
            "record_voice_adl_scribe",
            "batch_affirm_care_plan_routine",
            "get_daily_clinical_probe",
            "record_probe_response",
            "submit_sandata_alt_evv",
            "get_shift_handoff",
            "report_supply_depletion",
            "log_evv_visit",
            "log_supervisory_visit",
            "check_pa_budget",
            "generate_family_digest",
            "query_care_plan",
            "query_regulatory_rag",
            "dispatch_rn_escalation",
            "draft_caregiver_note",
            "emergency_911_dispatch",
        },
        ActionSpaceZone.YELLOW: {
            "query_care_plan",
            "query_regulatory_rag",
            "check_pa_budget",
            "generate_family_digest",
            "get_daily_clinical_probe",
            "get_shift_handoff",
            "report_supply_depletion",
            "draft_caregiver_note",
            "log_supervisory_visit",
            "dispatch_rn_escalation",
            "emergency_911_dispatch",
        },
        ActionSpaceZone.RED: {
            "query_regulatory_rag",
            "dispatch_rn_escalation",
            "emergency_911_dispatch",
        },
    }

    def __init__(self, initial_ais: float = 1.0, days_since_rn_supervisory_visit: int = 0):
        self._ais = max(0.0, min(1.0, initial_ais))
        self._days_since_rn_visit = max(0, days_since_rn_supervisory_visit)
        self._violations: List[str] = []

    @property
    def current_ais(self) -> float:
        return self._ais

    @property
    def days_since_rn_supervisory_visit(self) -> int:
        return self._days_since_rn_visit

    @property
    def is_supervisory_window_expired(self) -> bool:
        """True if days elapsed exceeds the 60-day Wisconsin DHS 105.17 statutory limit."""
        return self._days_since_rn_visit > self.MAX_SUPERVISORY_DAYS_ALLOWED

    @property
    def current_zone(self) -> ActionSpaceZone:
        # Hard regulatory interlock: if the 60-day direct observation RN visit is overdue,
        # the kiosk MUST degrade to Yellow Zone to force supervisory compliance.
        if self.is_supervisory_window_expired and self._ais >= self.YELLOW_THRESHOLD:
            return ActionSpaceZone.YELLOW

        if self._ais >= self.GREEN_THRESHOLD:
            return ActionSpaceZone.GREEN
        elif self._ais >= self.YELLOW_THRESHOLD:
            return ActionSpaceZone.YELLOW
        else:
            return ActionSpaceZone.RED

    def get_allowed_actions(self) -> Set[str]:
        """Compute A(t) = G(AIS_t, BCC)."""
        return self.ZONE_PERMISSIONS[self.current_zone]

    def is_action_permitted(self, action_name: str) -> bool:
        """Check if action is in the currently restricted action space."""
        return action_name in self.get_allowed_actions()

    def update_ais(self, new_ais: float) -> ActionSpaceZone:
        """Receive authoritative AIS update from Integrity Oracle."""
        self._ais = max(0.0, min(1.0, new_ais))
        return self.current_zone

    def update_supervisory_days(self, days: int) -> ActionSpaceZone:
        """Update days elapsed since last direct-observation supervisory visit."""
        self._days_since_rn_visit = max(0, days)
        return self.current_zone

    def reset_supervisory_clock(self) -> ActionSpaceZone:
        """Called when a compliant direct-observation RN visit is recorded."""
        self._days_since_rn_visit = 0
        return self.current_zone

    def penalize_violation(self, reason: str, penalty: float = 0.15) -> ActionSpaceZone:
        """Apply closed-loop penalty on policy or clinical boundary breach."""
        self._violations.append(reason)
        self._ais = max(0.0, self._ais - penalty)
        return self.current_zone

    def reward_verified_compliance(self, delta: float = 0.05) -> ActionSpaceZone:
        """Apply positive feedback when supervised actions are co-signed."""
        self._ais = min(1.0, self._ais + delta)
        return self.current_zone
