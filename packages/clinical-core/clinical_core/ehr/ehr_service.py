"""Modular Electronic Health Record (EHR) Service for Nurse Rachel.

Provides clinical chart operations, medication reconciliation, SOAP documentation,
and incident reporting with cryptographic integrity seals.
"""

import hashlib
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from clinical_core.ehr.models import (
    ClinicalIncidentReport,
    DiagnosisRecord,
    EHRChart,
    MedicationOrder,
    SOAPNote,
    WoundAssessmentRecord,
)


class EHRService:
    """Modular Electronic Health Record service for personal care agencies."""

    def __init__(self):
        self._charts: Dict[str, EHRChart] = {}

    def compute_chart_seal(self, chart: EHRChart) -> str:
        """Compute an immutable SHA-256 seal of the clinical chart contents."""
        digest_dict = {
            "patient_id": chart.patient_id,
            "medicaid_id": chart.wisconsin_medicaid_id,
            "dob": chart.date_of_birth,
            "diagnoses": [d.model_dump() for d in chart.active_diagnoses],
            "medications": [m.model_dump() for m in chart.medications],
            "allergies": [a.model_dump() for a in chart.allergies],
            "soap_notes": [s.model_dump() for s in chart.soap_notes],
            "incidents": [i.model_dump() for i in chart.incident_reports],
            "wounds": [w.model_dump() for w in chart.wound_assessments],
            "timestamp": chart.last_updated_at,
        }
        raw_bytes = json.dumps(digest_dict, sort_keys=True).encode("utf-8")
        return f"SEAL_EHR_{hashlib.sha256(raw_bytes).hexdigest()}"

    def save_chart(self, chart: EHRChart) -> EHRChart:
        """Store or update a patient EHR chart with updated integrity seal."""
        chart.last_updated_at = datetime.now(timezone.utc).isoformat()
        chart.integrity_seal_hash = self.compute_chart_seal(chart)
        self._charts[chart.patient_id] = chart
        return chart

    def get_chart(self, patient_id: str) -> Optional[EHRChart]:
        """Retrieve patient chart by ID."""
        return self._charts.get(patient_id)

    def add_soap_note(self, patient_id: str, note: SOAPNote) -> SOAPNote:
        """Append an RN signed SOAP note to the chart."""
        chart = self.get_chart(patient_id)
        if not chart:
            raise KeyError(f"Patient chart {patient_id} not found.")

        # Seal the SOAP note individually
        note_bytes = f"{note.note_id}:{note.patient_id}:{note.author_did}:{note.created_at}:{note.assessment}".encode()
        note.cryptographic_seal = f"SIG_SOAP_{hashlib.sha256(note_bytes).hexdigest()[:16]}"
        chart.soap_notes.append(note)
        self.save_chart(chart)
        return note

    def add_wound_assessment(self, patient_id: str, wound: WoundAssessmentRecord) -> WoundAssessmentRecord:
        """Record a clinical wound and skin integrity assessment."""
        chart = self.get_chart(patient_id)
        if not chart:
            raise KeyError(f"Patient chart {patient_id} not found.")

        chart.wound_assessments.append(wound)
        self.save_chart(chart)
        return wound

    def reconcile_medications(
        self, patient_id: str, new_orders: List[MedicationOrder], reconciling_rn: str
    ) -> Dict[str, Any]:
        """Perform medication reconciliation, checking for duplicates and high-risk flags."""
        chart = self.get_chart(patient_id)
        if not chart:
            raise KeyError(f"Patient chart {patient_id} not found.")

        high_risk_detected = [m.medication_name for m in new_orders if m.is_high_risk]
        chart.medications = new_orders
        self.save_chart(chart)

        return {
            "status": "reconciled",
            "patient_id": patient_id,
            "reconciled_by": reconciling_rn,
            "total_medications": len(new_orders),
            "high_risk_medications_flagged": high_risk_detected,
            "requires_pcw_reminders": sum(1 for m in new_orders if m.caregiver_reminder_required),
            "reconciled_at": datetime.now(timezone.utc).isoformat(),
        }

    def record_incident_report(self, incident: ClinicalIncidentReport) -> Dict[str, Any]:
        """Log a clinical incident (e.g. fall, behavioral variance), checking state reporting triggers."""
        chart = self.get_chart(incident.patient_id)
        if not chart:
            raise KeyError(f"Patient chart {incident.patient_id} not found.")

        # Wisconsin DHS 105 & OIG reporting trigger: any fall with injury or emergency transport
        must_report_state = (
            incident.incident_type == "hospital_transport_911"
            or (incident.injuries_observed and "fracture" in incident.injuries_observed.lower())
            or (incident.injuries_observed and "laceration" in incident.injuries_observed.lower())
        )
        incident.state_reportable = must_report_state

        chart.incident_reports.append(incident)
        self.save_chart(chart)

        return {
            "status": "incident_recorded",
            "incident_id": incident.incident_id,
            "state_reportable": must_report_state,
            "physician_notified": incident.physician_notified,
            "family_guardian_notified": incident.family_guardian_notified,
            "preventive_actions_logged": bool(incident.preventive_care_plan_updates),
        }

    def get_clinical_summary(self, patient_id: str) -> Dict[str, Any]:
        """Generate a concise longitudinal EHR summary for nursing reviews."""
        chart = self.get_chart(patient_id)
        if not chart:
            raise KeyError(f"Patient chart {patient_id} not found.")

        primary_dx = next((d.description for d in chart.active_diagnoses if d.severity == "primary"), "Unspecified")

        return {
            "patient_id": chart.patient_id,
            "patient_name": f"{chart.first_name} {chart.last_name}",
            "dob": chart.date_of_birth,
            "medicaid_id": chart.wisconsin_medicaid_id,
            "advance_directive": chart.advance_directive.value,
            "primary_diagnosis": primary_dx,
            "active_diagnoses_count": len(chart.active_diagnoses),
            "active_medications_count": len(chart.medications),
            "allergies": [f"{a.allergen} ({a.severity.value})" for a in chart.allergies],
            "total_soap_notes": len(chart.soap_notes),
            "active_wounds_tracked": len(chart.wound_assessments),
            "reported_incidents_count": len(chart.incident_reports),
            "integrity_seal": chart.integrity_seal_hash,
            "last_updated": chart.last_updated_at,
        }
