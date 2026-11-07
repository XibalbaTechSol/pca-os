"""Agency coordinator bridge linking Hermes administrative profile with client fleet."""

from typing import Any, Dict, List, Optional
from hermes_agency.tools.agency_tools import AgencyTools, CoSignRequest, RosterFilter


class AgencyCoordinator:
    """Administrative supervisory coordinator for Personal Care Agencies."""

    def __init__(self, agency_did: str):
        self.agency_did = agency_did
        self.tools = AgencyTools()

    def get_agency_overview(self) -> Dict[str, Any]:
        roster = self.tools.list_patient_roster()
        alerts = self.tools.review_pending_triage_alerts()
        return {
            "agency_did": self.agency_did,
            "total_active_patients": len(roster),
            "pending_alerts_count": len(alerts),
            "roster_summary": roster,
            "pending_triage_alerts": alerts,
        }

    def process_supervisory_cosign(
        self,
        escalation_id: str,
        supervising_rn_did: str,
        clinical_instructions: str,
    ) -> Dict[str, Any]:
        req = CoSignRequest(
            escalation_id=escalation_id,
            supervising_rn_did=supervising_rn_did,
            clinical_instructions=clinical_instructions,
            approve_re_elevation_of_ais=True,
        )
        return self.tools.cosign_caregiver_notes(req)
