"""Administrative clinical tools for agency supervisors."""

import json
from pathlib import Path
from typing import Any, Dict, List, Optional
from datetime import datetime, timezone
from pydantic import BaseModel, Field

from clinical_core.models import (
    TriageUrgency,
    EVVVisitRecord,
    SupervisoryVisitRecord,
    AgencyConfig,
    AgencyPreset,
    SupervisoryVisitDossier,
    SupplyDepletionAlert,
    SandataAltEVVVisit,
    VisitMaintenanceRecord,
    CMSReasonCode,
    RecipientVerificationMethod,
    CMS485SignaturePacket,
    CMS485DeliveryMethod,
    CMS485SignatureStatus,
)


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

    @staticmethod
    def generate_supervisory_dossier(patient_id: str) -> SupervisoryVisitDossier:
        """Synthesize 60 days of clinical telemetry into an executive dossier for RN co-visits."""
        roster = AgencyTools.list_patient_roster()
        match = next((p for p in roster if p["patient_id"] == patient_id), None)
        days_since = match["days_since_rn_visit"] if match else 28
        status = match["supervisory_status"] if match else "COMPLIANT"

        return SupervisoryVisitDossier(
            patient_token=f"TOKEN_{patient_id}",
            patient_id=patient_id,
            supervisory_window_days=60,
            days_since_last_visit=days_since,
            compliance_status=status,
            total_scheduled_visits=60,
            completed_visits=58,
            adl_adherence_rate_pct=96.6,
            vitals_trend_summary="BP stable (mean 124/78 mmHg); 1 glucose spike to 245 mg/dL on Day 42 successfully resolved.",
            clinical_exceptions_count=2,
            unmet_needs_detected=[],
            recommended_care_plan_updates=[
                "Client independent with breakfast meal prep; suggest stepping down assistance level.",
                "Reinforce hydration prompts during afternoon shift."
            ],
            generated_at=datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def record_supply_depletion_alert(alert_data: Dict[str, Any]) -> SupplyDepletionAlert:
        """Log in-kiosk supply replenishment request for agency dispatch."""
        return SupplyDepletionAlert(
            patient_token=alert_data.get("patient_token", "TOKEN_UNKNOWN"),
            item_category=alert_data.get("item_category", "incontinence"),
            item_description=alert_data.get("item_description", "Adult briefs size Medium"),
            current_quantity_remaining=alert_data.get("current_quantity_remaining", "1 pack remaining"),
            urgency=alert_data.get("urgency", "routine"),
            reported_by_caregiver_id=alert_data.get("reported_by_caregiver_id", "PCW_AUTO"),
            reported_at=datetime.now(timezone.utc).isoformat(),
            agency_order_status="DISPATCH_SCHEDULED",
        )

    @staticmethod
    def export_sandata_alt_evv_visit(visit_params: Dict[str, Any]) -> SandataAltEVVVisit:
        """Export visit formatted for Wisconsin ForwardHealth Sandata Alternate EVV Aggregator."""
        duration_minutes = visit_params.get("total_minutes", 120)
        units = EVVVisitRecord.calculate_units(duration_minutes)

        return SandataAltEVVVisit(
            agency_npi=visit_params.get("agency_npi", "1982736450"),
            agency_medicaid_id=visit_params.get("agency_medicaid_id", "WI_MCD_100293"),
            client_medicaid_id=visit_params.get("client_medicaid_id", "0987654321"),
            caregiver_worker_id=visit_params.get("caregiver_worker_id", "PCW_MARIA_01"),
            service_date=visit_params.get("service_date", datetime.now(timezone.utc).strftime("%Y-%m-%d")),
            hcpcs_code="T1019",
            hcpcs_modifier="U1",
            clock_in_time=visit_params.get("clock_in_time", "2026-11-07T08:00:00Z"),
            clock_out_time=visit_params.get("clock_out_time", "2026-11-07T10:00:00Z"),
            call_in_latitude=visit_params.get("call_in_latitude", 43.0389),
            call_in_longitude=visit_params.get("call_in_longitude", -87.9065),
            call_out_latitude=visit_params.get("call_out_latitude", 43.0389),
            call_out_longitude=visit_params.get("call_out_longitude", -87.9065),
            geolocation_accuracy_meters=4.2,
            device_kiosk_did=visit_params.get("device_kiosk_did", "did:integrity:client_kiosk_9901"),
            total_minutes=duration_minutes,
            billable_units=units,
            verification_method=RecipientVerificationMethod(
                visit_params.get("verification_method", "digital_signature")
            ),
            aggregator_status="VERIFIED",
        )

    @staticmethod
    def log_visit_maintenance(edit_data: Dict[str, Any]) -> VisitMaintenanceRecord:
        """Log immutable CMS-compliant post-visit adjustment with standardized reason code."""
        import hashlib
        raw = f"{edit_data.get('visit_id')}|{edit_data.get('adjusted_clock_in')}|{edit_data.get('reason_code')}"
        audit_hash = hashlib.sha256(raw.encode()).hexdigest()

        return VisitMaintenanceRecord(
            visit_id=edit_data["visit_id"],
            original_clock_in=edit_data.get("original_clock_in", "2026-11-07T08:15:00Z"),
            original_clock_out=edit_data.get("original_clock_out", "2026-11-07T10:00:00Z"),
            adjusted_clock_in=edit_data.get("adjusted_clock_in", "2026-11-07T08:00:00Z"),
            adjusted_clock_out=edit_data.get("adjusted_clock_out", "2026-11-07T10:00:00Z"),
            reason_code=CMSReasonCode(edit_data.get("reason_code", "RC02")),
            justification_notes=edit_data.get(
                "justification_notes", "Caregiver arrived on time at 08:00; kiosk connection delayed 15 minutes."
            ),
            modified_by_supervisor_did=edit_data.get("modified_by_supervisor_did", "did:integrity:rn_supervisor_4401"),
            modified_at=datetime.now(timezone.utc).isoformat(),
            audit_hash=audit_hash,
        )

    @staticmethod
    def list_pending_485_orders() -> List[CMS485SignaturePacket]:
        """List active CMS-485 Plan of Care orders dispatched for physician signature."""
        return [
            CMS485SignaturePacket(
                order_id="485_ORD_2026_01",
                patient_id="WI_LTC_9901",
                patient_name_masked="J*** D***",
                certification_period="2026-11-01 to 2027-01-01",
                physician_name="Dr. Robert Chen, MD",
                physician_npi="1487293012",
                physician_fax_number="+1-414-555-0199",
                physician_email="dr.chen@milwaukeehealthclinic.org",
                delivery_method=CMS485DeliveryMethod.DUAL_DISPATCH,
                dispatched_at="2026-11-03T10:00:00Z",
                signature_due_date="2026-12-03T23:59:59Z",
                days_elapsed=4,
                status=CMS485SignatureStatus.DISPATCHED_ESIGN,
                efax_transmission_id="FAX_TX_99201",
                audit_trail_log=[
                    "2026-11-03T10:00:00Z: Dispatched via HIPAA-compliant eFax (ID: FAX_TX_99201)",
                    "2026-11-03T10:01:00Z: Secure provider e-sign link dispatched via encrypted SMS to clinic coordinator",
                    "2026-11-04T14:32:00Z: Provider opened e-sign packet from IP 198.51.100.22",
                ],
            ),
            CMS485SignaturePacket(
                order_id="485_ORD_2026_02",
                patient_id="WI_LTC_9902",
                patient_name_masked="M*** S***",
                certification_period="2026-10-15 to 2026-12-15",
                physician_name="Dr. Laura Bennett, MD",
                physician_npi="1928374650",
                physician_fax_number="+1-414-555-0244",
                physician_email="l.bennett@lakesideinternal.org",
                delivery_method=CMS485DeliveryMethod.EFAX,
                dispatched_at="2026-10-16T09:00:00Z",
                signature_due_date="2026-11-15T23:59:59Z",
                days_elapsed=22,
                status=CMS485SignatureStatus.DISPATCHED_EFAX,
                efax_transmission_id="FAX_TX_88192",
                audit_trail_log=[
                    "2026-10-16T09:00:00Z: Dispatched via eFax",
                    "2026-10-23T09:00:00Z: Automated Day 7 reminder eFax dispatched",
                    "2026-10-30T09:00:00Z: Automated Day 14 reminder eFax dispatched",
                ],
            ),
        ]

    @staticmethod
    def dispatch_485_order(
        order_id: str,
        delivery_method: str = "dual_dispatch",
        fax_number: Optional[str] = None,
        email: Optional[str] = None,
    ) -> CMS485SignaturePacket:
        """Trigger electronic 485 delivery via eFax and secure magic e-sign link."""
        method_enum = CMS485DeliveryMethod(delivery_method)
        now_iso = datetime.now(timezone.utc).isoformat()

        return CMS485SignaturePacket(
            order_id=order_id,
            patient_id="WI_LTC_9901",
            patient_name_masked="J*** D***",
            certification_period="2026-11-01 to 2027-01-01",
            physician_name="Dr. Robert Chen, MD",
            physician_npi="1487293012",
            physician_fax_number=fax_number or "+1-414-555-0199",
            physician_email=email or "dr.chen@milwaukeehealthclinic.org",
            delivery_method=method_enum,
            dispatched_at=now_iso,
            signature_due_date="2026-12-07T23:59:59Z",
            days_elapsed=0,
            status=CMS485SignatureStatus.DISPATCHED_ESIGN if method_enum != CMS485DeliveryMethod.EFAX else CMS485SignatureStatus.DISPATCHED_EFAX,
            efax_transmission_id=f"FAX_TX_{datetime.now().strftime('%M%S%f')[:8]}",
            audit_trail_log=[f"{now_iso}: Order {order_id} dispatched via {method_enum.value}"],
        )

    @staticmethod
    def record_physician_esign(order_id: str, signature_data: str, signer_npi: str) -> CMS485SignaturePacket:
        """Record physician electronic signature on CMS-485 with cryptographic attestation."""
        import hashlib
        now_iso = datetime.now(timezone.utc).isoformat()
        sig_hash = hashlib.sha256(f"{order_id}|{signer_npi}|{now_iso}|{signature_data}".encode()).hexdigest()

        return CMS485SignaturePacket(
            order_id=order_id,
            patient_id="WI_LTC_9901",
            patient_name_masked="J*** D***",
            physician_name="Dr. Robert Chen, MD",
            physician_npi=signer_npi,
            dispatched_at="2026-11-03T10:00:00Z",
            signature_due_date="2026-12-03T23:59:59Z",
            days_elapsed=4,
            status=CMS485SignatureStatus.SIGNED_AND_VERIFIED,
            signed_at=now_iso,
            provider_signature_svg_or_hash=f"SIG_{sig_hash[:16].upper()}",
            audit_trail_log=[
                f"{now_iso}: Certified electronic signature verified by Provider NPI: {signer_npi}",
                f"{now_iso}: CMS-485 Plan of Care transitioned to SIGNED_AND_VERIFIED (ForwardHealth Billing Hold Released).",
            ],
        )

    @staticmethod
    def list_available_presets() -> List[str]:
        """List operational agency presets available in hermes_agency/profiles/."""
        profiles_dir = Path(__file__).parent.parent / "profiles"
        if not profiles_dir.exists():
            return [p.value for p in AgencyPreset]
        return [f.stem for f in profiles_dir.glob("*.json")]

    @staticmethod
    def load_agency_preset(preset_name: str) -> AgencyConfig:
        """Load an AgencyConfig from the designated profile JSON, or fall back to code preset."""
        profiles_dir = Path(__file__).parent.parent / "profiles"
        profile_path = profiles_dir / f"{preset_name}.json"
        if profile_path.exists():
            with open(profile_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            return AgencyConfig(**data)
        
        # Fallback to standard presets defined in models
        preset_enum = AgencyPreset(preset_name)
        return AgencyConfig.from_preset(preset_enum)
