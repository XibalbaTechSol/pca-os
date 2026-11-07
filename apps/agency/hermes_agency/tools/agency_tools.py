"""Administrative clinical tools for agency supervisors."""

from typing import Any, Dict, List, Optional
from datetime import datetime, timezone
from pydantic import BaseModel, Field

from clinical_core.models import TriageUrgency, EVVVisitRecord, SupervisoryVisitRecord


class RosterFilter(BaseModel):
    assigned_rn_id: Optional[str] = None
    urgency_filter: Optional[TriageUrgency] = None


class CoSignRequest(BaseModel):
    escalation_id: str
    supervising_rn_did: str
    clinical_instructions: str = Field(..., min_length=5, max_length=1000)
    approve_re_elevation_of_ais: bool = True


class AgencyTools:
    """Connection to agency EHR, EVV aggregators, and client kiosks."""

    @staticmethod
    def list_patient_roster(filter_params: Optional[RosterFilter] = None) -> List[Dict[str, Any]]:
        """List active Medicaid LTC patients under agency supervision."""
        return [
            {
                "patient_id": "WI_LTC_9901",
                "patient_name_masked": "J*** D***",
                "client_device_did": "did:integrity:client_kiosk_9901",
                "authorized_hours_weekly": 28.5,
                "utilized_hours_this_week": 14.0,
                "current_ais": 0.96,
                "days_since_rn_visit": 28,
                "supervisory_status": "COMPLIANT",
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
                "days_since_rn_visit": 54,
                "supervisory_status": "DUE_SOON",
                "zone": "YELLOW",
                "active_triage_alerts": 1,
            },
            {
                "patient_id": "WI_LTC_9903",
                "patient_name_masked": "R*** K***",
                "client_device_did": "did:integrity:client_kiosk_9903",
                "authorized_hours_weekly": 20.0,
                "utilized_hours_this_week": 10.0,
                "current_ais": 0.70,
                "days_since_rn_visit": 63,
                "supervisory_status": "OVERDUE_AUDIT_RISK",
                "zone": "YELLOW",
                "active_triage_alerts": 0,
            },
        ]

    @staticmethod
    def audit_dhs_105_17_compliance() -> Dict[str, Any]:
        """Audit agency fleet for Wisconsin DHS 105.17 60-day RN supervisory visit deadlines."""
        roster = AgencyTools.list_patient_roster()
        compliant = [p for p in roster if p["days_since_rn_visit"] <= 50]
        warning = [p for p in roster if 50 < p["days_since_rn_visit"] <= 60]
        overdue = [p for p in roster if p["days_since_rn_visit"] > 60]

        return {
            "total_clients": len(roster),
            "compliant_count": len(compliant),
            "warning_window_count": len(warning),
            "overdue_count": len(overdue),
            "recoupment_risk_flag": len(overdue) > 0,
            "action_required": [
                f"Schedule direct observation co-visit for {p['patient_id']} (Day {p['days_since_rn_visit']}/60)"
                for p in overdue + warning
            ],
        }

    @staticmethod
    def get_burn_rate_analytics() -> Dict[str, Any]:
        """Calculate agency-wide authorized vs utilized Medicaid hours."""
        roster = AgencyTools.list_patient_roster()
        total_authorized = sum(p["authorized_hours_weekly"] for p in roster)
        total_utilized = sum(p["utilized_hours_this_week"] for p in roster)
        utilization_rate = (total_utilized / total_authorized * 100.0) if total_authorized > 0 else 0.0

        return {
            "total_weekly_authorized_hours": total_authorized,
            "total_weekly_utilized_hours": total_utilized,
            "overall_utilization_pct": round(utilization_rate, 1),
            "uncaptured_authorized_hours": max(0.0, total_authorized - total_utilized),
            "estimated_weekly_uncaptured_revenue_usd": max(0.0, (total_authorized - total_utilized) * 32.50),
        }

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
