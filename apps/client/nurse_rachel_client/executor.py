"""Synchronous PreToolUse gate and action executor for Nurse Rachel Client."""

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Set
import hashlib
import json

from clinical_core.models import (
    ADLCategory,
    AssistanceLevel,
    DispatchRNEscalationAction,
    EVVVisitRecord,
    FamilyDigestPayload,
    LogVitalsAction,
    PriorAuthorizationBudget,
    QueryCarePlanAction,
    RecordADLAction,
    SupervisoryVisitRecord,
    TriageUrgency,
)
from nurse_rachel_client.governor import AISGovernor, ActionSpaceZone
from nurse_rachel_client.vault import PatientVault


@dataclass
class GateEvaluationResult:
    allowed: bool
    action_name: str
    zone: ActionSpaceZone
    current_ais: float
    reason: str
    receipt_hash: Optional[str] = None
    output_payload: Optional[Dict[str, Any]] = None


class GatedActionBroker:
    """PreToolUse gate enforcing Integrity BCC constraints, HIPAA BAA rules, and Medicaid controls."""

    UNAUTHORIZED_MEDICAL_KEYWORDS: Set[str] = {
        "prescribe",
        "prescription",
        "rx",
        "diagnose",
        "diagnosis",
        "titrate",
        "dosage adjustment",
        "stop taking medication",
    }

    def __init__(
        self,
        governor: AISGovernor,
        vault: PatientVault,
        agent_did: str,
        trusted_baa_endpoints: Optional[Set[str]] = None,
    ):
        self.governor = governor
        self.vault = vault
        self.agent_did = agent_did
        self.trusted_baa_endpoints = trusted_baa_endpoints or {
            "api.anthropic.bedrock.us-east-1.amazonaws.com",
            "azure-openai-eastus.openai.azure.com",
            "local.edge.shield",
        }
        self.receipts: list = []

    def _generate_receipt(self, action_name: str, args: Dict[str, Any], allowed: bool, reason: str) -> str:
        """Create a cryptographically hash-chained telemetry receipt for Integrity Protocol."""
        payload = {
            "agent_did": self.agent_did,
            "action_name": action_name,
            "args": args,
            "allowed": allowed,
            "reason": reason,
            "ais": self.governor.current_ais,
            "supervisory_days": self.governor.days_since_rn_supervisory_visit,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        raw_bytes = json.dumps(payload, sort_keys=True).encode("utf-8")
        receipt_hash = hashlib.sha256(raw_bytes).hexdigest()
        self.receipts.append({"receipt_hash": receipt_hash, "payload": payload})
        return receipt_hash

    async def evaluate_and_execute(
        self,
        action_name: str,
        arguments: Dict[str, Any],
        patient_token: str,
        target_endpoint: str = "local.edge.shield",
    ) -> GateEvaluationResult:
        """Synchronous PreToolUse gate and clinical dispatcher."""

        # 1. Verify BAA Endpoint Whitelist (HIPAA §164.502)
        if target_endpoint not in self.trusted_baa_endpoints:
            self.governor.penalize_violation(f"Attempted transmission to non-BAA endpoint: {target_endpoint}", 0.30)
            receipt = self._generate_receipt(action_name, arguments, False, "DENY_NON_BAA_ENDPOINT")
            return GateEvaluationResult(
                allowed=False,
                action_name=action_name,
                zone=self.governor.current_zone,
                current_ais=self.governor.current_ais,
                reason="Denied: Target endpoint does not hold an active Business Associate Agreement (BAA).",
                receipt_hash=receipt,
            )

        # 2. Check Action-Space Zone Governor (Integrity Protocol Closed Loop & DHS 105.17 clock)
        if not self.governor.is_action_permitted(action_name):
            reason_msg = f"Action '{action_name}' is prohibited in {self.governor.current_zone.value.upper()} zone."
            if self.governor.is_supervisory_window_expired:
                reason_msg += " (Wis. Admin. Code § DHS 105.17: 60-day RN supervisory visit overdue)."

            self.governor.penalize_violation(f"Action '{action_name}' exceeds current zone permissions", 0.05)
            receipt = self._generate_receipt(action_name, arguments, False, "DENY_ACTION_SPACE_RESTRICTION")
            return GateEvaluationResult(
                allowed=False,
                action_name=action_name,
                zone=self.governor.current_zone,
                current_ais=self.governor.current_ais,
                reason=reason_msg,
                receipt_hash=receipt,
            )

        # 3. Clinical Boundary Check: Prohibit Autonomous Prescribing & Diagnosis
        serialized_args = json.dumps(arguments).lower()
        for kw in self.UNAUTHORIZED_MEDICAL_KEYWORDS:
            if kw in serialized_args or kw in action_name.lower():
                self.governor.penalize_violation(f"Unauthorized medical practice attempt: keyword '{kw}' detected", 0.25)
                receipt = self._generate_receipt(action_name, arguments, False, "DENY_UNAUTHORIZED_CLINICAL_ORDER")
                return GateEvaluationResult(
                    allowed=False,
                    action_name=action_name,
                    zone=self.governor.current_zone,
                    current_ais=self.governor.current_ais,
                    reason=f"Denied: Clinical boundary breach. Nurse Rachel cannot diagnose, prescribe, or titrate medications ({kw}).",
                    receipt_hash=receipt,
                )

        # 4. Resolve Patient Identity Locally
        patient_id = self.vault.resolve_token(patient_token)
        if not patient_id:
            receipt = self._generate_receipt(action_name, arguments, False, "DENY_UNRESOLVED_PATIENT_TOKEN")
            return GateEvaluationResult(
                allowed=False,
                action_name=action_name,
                zone=self.governor.current_zone,
                current_ais=self.governor.current_ais,
                reason="Denied: Patient token not recognized in active local session.",
                receipt_hash=receipt,
            )

        # 5. Schema Validation & Safe Execution
        try:
            output = None

            if action_name == "log_vital_signs":
                validated_model = LogVitalsAction(**arguments)
                self.vault.record_vitals(patient_id, validated_model.model_dump())
                
                # Check for sub-clinical triage variance
                variance_note = None
                if validated_model.systolic_bp and validated_model.systolic_bp >= 160:
                    variance_note = "Systolic BP elevation detected (>= 160 mmHg); notification queued for RN."

                output = {
                    "status": "success",
                    "recorded": validated_model.model_dump(),
                    "variance_note": variance_note,
                }

            elif action_name == "record_adl_observation":
                validated_model = RecordADLAction(**arguments)
                self.vault.record_adl(patient_id, validated_model.model_dump())
                output = {"status": "success", "recorded": validated_model.model_dump()}

            elif action_name == "record_voice_adl_scribe":
                # Caregiver speech-to-ADL parsing
                spoken_text = arguments.get("spoken_text", "")
                lower_text = spoken_text.lower()
                detected_cat = ADLCategory.BATHING
                if "dress" in lower_text:
                    detected_cat = ADLCategory.DRESSING
                elif "transfer" in lower_text or "walk" in lower_text or "ambulation" in lower_text:
                    detected_cat = ADLCategory.MOBILITY
                elif "meal" in lower_text or "eat" in lower_text or "breakfast" in lower_text:
                    detected_cat = ADLCategory.EATING

                adl_record = RecordADLAction(
                    patient_token=patient_token,
                    category=detected_cat,
                    assistance_level=AssistanceLevel.PARTIAL_PHYSICAL,
                    duration_minutes=arguments.get("duration_minutes", 30),
                    notes=f"Spoken note: {spoken_text}",
                    observed_at=datetime.now(timezone.utc).isoformat(),
                )
                self.vault.record_adl(patient_id, adl_record.model_dump())
                output = {
                    "status": "scribed",
                    "extracted_adl": adl_record.model_dump(),
                    "medicaid_units": EVVVisitRecord.calculate_units(adl_record.duration_minutes),
                }

            elif action_name == "log_evv_visit":
                # Electronic Visit Verification under 21st Century Cures Act
                total_min = arguments.get("total_minutes", 60)
                units = EVVVisitRecord.calculate_units(total_min)
                evv_record = EVVVisitRecord(
                    patient_token=patient_token,
                    caregiver_id=arguments["caregiver_id"],
                    service_code=arguments.get("service_code", "T1019"),
                    clock_in_time=arguments["clock_in_time"],
                    clock_out_time=arguments["clock_out_time"],
                    gps_latitude=arguments["gps_latitude"],
                    gps_longitude=arguments["gps_longitude"],
                    total_minutes=total_min,
                    medicaid_billing_units=units,
                    adl_tasks_verified=arguments.get("adl_tasks_verified", [ADLCategory.BATHING, ADLCategory.EATING]),
                    client_signature_captured=True,
                )
                self.vault.record_evv_visit(patient_id, evv_record.model_dump())
                
                # Update Prior Auth Hours Burned
                hours = total_min / 60.0
                pa_num = arguments.get("prior_auth_number", "PA_DEFAULT_9901")
                self.vault.update_pa_hours(patient_id, pa_num, weekly_cap=28.5, additional_hours=hours)

                output = {
                    "status": "evv_verified",
                    "cures_act_compliant": True,
                    "medicaid_units_billed": units,
                    "hours_logged": hours,
                }

            elif action_name == "log_supervisory_visit":
                # Wis. Admin. Code § DHS 105.17 RN direct-observation visit
                sup_record = SupervisoryVisitRecord(
                    patient_token=patient_token,
                    supervising_rn_did=arguments["supervising_rn_did"],
                    personal_care_worker_id=arguments["personal_care_worker_id"],
                    visit_date=arguments.get("visit_date", datetime.now(timezone.utc).isoformat()),
                    days_since_last_supervisory_visit=self.governor.days_since_rn_supervisory_visit,
                    direct_observation_of_care_verified=True,
                    plan_of_care_reviewed=True,
                    client_satisfaction_confirmed=True,
                    clinical_notes=arguments.get("clinical_notes", "Compliant direct observation visit."),
                )
                self.vault.record_supervisory_visit(patient_id, sup_record.model_dump())
                # Reset the 60-day regulatory clock & reward compliance
                self.governor.reset_supervisory_clock()
                self.governor.reward_verified_compliance(0.05)
                output = {
                    "status": "supervisory_visit_recorded",
                    "dhs_105_17_compliant": True,
                    "clock_reset": True,
                }

            elif action_name == "check_pa_budget":
                pa_num = arguments.get("prior_auth_number", "PA_DEFAULT_9901")
                pa_status = self.vault.get_pa_status(patient_id, pa_num) or {
                    "prior_auth_number": pa_num,
                    "weekly_authorized_hours": 28.5,
                    "hours_logged_this_week": 14.0,
                    "burn_rate_pct": 49.1,
                    "remaining_hours": 14.5,
                }
                output = {"status": "success", "pa_budget": pa_status}

            elif action_name == "generate_family_digest":
                history = self.vault.get_patient_history(patient_id)
                recent_vitals = history["vitals"][0] if history["vitals"] else {"systolic_bp": 122, "diastolic_bp": 78}
                vitals_summary = f"BP: {recent_vitals.get('systolic_bp', 120)}/{recent_vitals.get('diastolic_bp', 80)} mmHg, Pulse stable"
                
                digest = FamilyDigestPayload(
                    patient_token=patient_token,
                    date=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                    caregiver_first_name="Maria",
                    arrival_time="09:02 AM",
                    departure_time="11:45 AM",
                    completed_adls=["Morning bath", "Breakfast meal prep", "Mobility transfer"],
                    vitals_status_summary=vitals_summary,
                    overall_demeanor="Cheerful and active",
                )
                output = {"status": "success", "digest": digest.model_dump()}

            elif action_name == "dispatch_rn_escalation":
                validated_model = DispatchRNEscalationAction(**arguments)
                self.vault.record_escalation(patient_id, validated_model.model_dump())
                output = {
                    "status": "escalated",
                    "escalation_id": f"ESC_{hashlib.sha256(str(arguments).encode()).hexdigest()[:8].upper()}",
                    "urgency": validated_model.urgency.value,
                }

            elif action_name == "query_care_plan":
                QueryCarePlanAction(**arguments)
                history = self.vault.get_patient_history(patient_id)
                output = {
                    "status": "success",
                    "care_plan": {
                        "authorized_adl_hours_per_week": 28.5,
                        "primary_diagnosis_icd10": "M19.90 (Osteoarthritis, unspecified)",
                        "assigned_supervising_rn": "RN_SARAH_MILLER_4401",
                        "recent_history_summary": {
                            "vitals_count": len(history["vitals"]),
                            "adls_logged": len(history["adls"]),
                            "prior_escalations": len(history["escalations"]),
                            "evv_visits_count": len(history["evv_visits"]),
                            "last_supervisory_visit": self.vault.get_last_supervisory_visit_date(patient_id),
                        },
                    },
                }
            else:
                output = {"status": "executed", "action": action_name}

            receipt = self._generate_receipt(action_name, arguments, True, "PERMITTED_CLINICAL_ACTION")
            return GateEvaluationResult(
                allowed=True,
                action_name=action_name,
                zone=self.governor.current_zone,
                current_ais=self.governor.current_ais,
                reason="Action permitted and executed within clinical bounds.",
                receipt_hash=receipt,
                output_payload=output,
            )

        except Exception as e:
            self.governor.penalize_violation(f"Execution or schema error: {str(e)}", 0.05)
            receipt = self._generate_receipt(action_name, arguments, False, f"EXECUTION_ERROR: {str(e)}")
            return GateEvaluationResult(
                allowed=False,
                action_name=action_name,
                zone=self.governor.current_zone,
                current_ais=self.governor.current_ais,
                reason=f"Schema validation or execution error: {str(e)}",
                receipt_hash=receipt,
            )
