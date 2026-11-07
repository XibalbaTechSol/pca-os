"""Administrative clinical tools for agency supervisors."""

from typing import Any, Dict, List, Optional
from datetime import datetime, timezone
from pydantic import BaseModel, Field

from clinical_core.models import TriageUrgency


class RosterFilter(BaseModel):
    assigned_rn_id: Optional[str] = None
    urgency_filter: Optional[TriageUrgency] = None


class CoSignRequest(BaseModel):
    escalation_id: str
    supervising_rn_did: str
    clinical_instructions: str = Field(..., min_length=5, max_length=1000)
    approve_re_elevation_of_ais: bool = True


class AgencyTools:
    """Mock/Stubbed backend connection to agency EHR & client kiosks."""

    @staticmethod
    def list_patient_roster(filter_params: Optional[RosterFilter] = None) -> List[Dict[str, Any]]:
        """List active Medicaid LTC patients under agency supervision."""
        roster = [
            {
                "patient_id": "WI_LTC_9901",
                "patient_name_masked": "J*** D***",
                "client_device_did": "did:integrity:client_kiosk_9901",
                "authorized_hours_weekly": 28.5,
                "utilized_hours_this_week": 14.0,
                "current_ais": 0.96,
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
                "zone": "YELLOW",
                "active_triage_alerts": 1,
            },
        ]
        return roster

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
