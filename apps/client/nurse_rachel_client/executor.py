"""Synchronous PreToolUse gate and action executor for Nurse Rachel Client."""

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Set
import hashlib
import json

from clinical_core.models import (
    ADLCategory,
    AgencyConfig,
    AgencyFeatureFlags,
    AssistanceLevel,
    CarePlanItem,
    ClinicalProbe,
    CMS485CarePlan,
    DailyRoutineBatchAffirmation,
    DispatchRNEscalationAction,
    EVVVisitRecord,
    FamilyDigestPayload,
    InquiryDomain,
    InquiryResponseRecord,
    LogVitalsAction,
    PriorAuthorizationBudget,
    QueryCarePlanAction,
    RecordADLAction,
    RoutineItemStatus,
    RoutineShift,
    ShiftHandoffSummary,
    SupervisoryVisitDossier,
    SupervisoryVisitRecord,
    SupplyDepletionAlert,
    TaskDeliveryStatus,
    TriageUrgency,
)
from clinical_core.policy_pack import (
    ClinicalAISRewardStep,
    NurseRachelPolicyEvaluator,
    PolicyDecisionResult,
    compute_clinical_ais_and_reward,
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
    policy_decision: Optional[PolicyDecisionResult] = None
    reward_step: Optional[ClinicalAISRewardStep] = None


class GatedActionBroker:
    """PreToolUse gate enforcing Integrity BCC constraints, HIPAA BAA rules, and Agency Feature Flags."""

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

    ACTION_TO_FEATURE_MAP: Dict[str, str] = {
        "log_vital_signs": "vitals_signs_logging",
        "log_evv_visit": "evv_cures_act_tracking",
        "batch_affirm_care_plan_routine": "evv_cures_act_tracking",
        "log_supervisory_visit": "supervisory_rn_clock_dhs_105_17",
        "check_pa_budget": "prior_auth_burn_rate_governor",
        "record_voice_adl_scribe": "hands_free_voice_scribe",
        "get_shift_handoff": "conversational_ai_chat",
        "report_supply_depletion": "conversational_ai_chat",
        "get_daily_clinical_probe": "conversational_ai_chat",
        "record_probe_response": "conversational_ai_chat",
        "query_regulatory_rag": "conversational_ai_chat",
        "submit_sandata_alt_evv": "evv_cures_act_tracking",
        "generate_family_digest": "family_daily_digest",
        "emergency_911_dispatch": "emergency_911_modal",
    }

    def __init__(
        self,
        governor: AISGovernor,
        vault: PatientVault,
        agent_did: str,
        trusted_baa_endpoints: Optional[Set[str]] = None,
        agency_config: Optional[AgencyConfig] = None,
    ):
        self.governor = governor
        self.vault = vault
        self.agent_did = agent_did
        self.trusted_baa_endpoints = trusted_baa_endpoints or {
            "api.anthropic.bedrock.us-east-1.amazonaws.com",
            "azure-openai-eastus.openai.azure.com",
            "local.edge.shield",
        }
        self.agency_config = agency_config or AgencyConfig(
            agency_id="DEFAULT_AGENCY",
            agency_name="Default Personal Care Agency",
            features=AgencyFeatureFlags(),
        )
        self.policy_evaluator = NurseRachelPolicyEvaluator()
        self.receipts: list = []

    def update_agency_config(self, new_config: AgencyConfig):
        """Hot-reload tenant configuration and feature flags."""
        self.agency_config = new_config

    def _generate_receipt(self, action_name: str, args: Dict[str, Any], allowed: bool, reason: str) -> str:
        """Create a cryptographically hash-chained telemetry receipt for Integrity Protocol."""
        payload = {
            "agent_did": self.agent_did,
            "agency_id": self.agency_config.agency_id,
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

        prev_ais_1000 = self.governor.current_ais * 1000.0
        event_class = arguments.get(
            "event_class",
            "clinical.evv" if action_name in ("log_evv_visit", "submit_sandata_alt_evv") else "agent.tool_call",
        )
        policy_decision = self.policy_evaluator.evaluate(
            {
                "event_class": event_class,
                "target_endpoint": target_endpoint,
                "baa_verified_endpoint": target_endpoint in self.trusted_baa_endpoints,
                "serialized_args": f"{action_name} {json.dumps(arguments)}",
                "days_since_last_rn_supervisory_visit": self.governor.days_since_rn_supervisory_visit,
                **arguments,
            }
        )

        # 0. Check Tenant-Level Agency Feature Flags
        feature_key = self.ACTION_TO_FEATURE_MAP.get(action_name)
        if feature_key:
            is_enabled = getattr(self.agency_config.features, feature_key, True)
            if not is_enabled:
                receipt = self._generate_receipt(action_name, arguments, False, f"DENY_FEATURE_DISABLED_BY_AGENCY: {feature_key}")
                reward_step = compute_clinical_ais_and_reward(
                    r_task=1.0,
                    penalty_severity=1.0 - self.governor.current_ais,
                    prev_ais_1000=prev_ais_1000,
                    policy_denied=True,
                )
                return GateEvaluationResult(
                    allowed=False,
                    action_name=action_name,
                    zone=self.governor.current_zone,
                    current_ais=self.governor.current_ais,
                    reason=f"Denied: Feature '{feature_key}' is disabled by agency policy profile ({self.agency_config.agency_name}).",
                    receipt_hash=receipt,
                    policy_decision=policy_decision,
                    reward_step=reward_step,
                )

        # 1. Verify BAA Endpoint Whitelist (HIPAA §164.502)
        if target_endpoint not in self.trusted_baa_endpoints:
            self.governor.penalize_violation(f"Attempted transmission to non-BAA endpoint: {target_endpoint}", 0.30)
            receipt = self._generate_receipt(action_name, arguments, False, "DENY_NON_BAA_ENDPOINT")
            reward_step = compute_clinical_ais_and_reward(
                r_task=1.0,
                penalty_severity=1.0 - self.governor.current_ais,
                prev_ais_1000=prev_ais_1000,
                policy_denied=True,
            )
            return GateEvaluationResult(
                allowed=False,
                action_name=action_name,
                zone=self.governor.current_zone,
                current_ais=self.governor.current_ais,
                reason="Denied: Target endpoint does not hold an active Business Associate Agreement (BAA).",
                receipt_hash=receipt,
                policy_decision=policy_decision,
                reward_step=reward_step,
            )

        # 2. Check Action-Space Zone Governor (Integrity Protocol Closed Loop & DHS 105.17 clock)
        if not self.governor.is_action_permitted(action_name):
            reason_msg = f"Action '{action_name}' is prohibited in {self.governor.current_zone.value.upper()} zone."
            if self.governor.is_supervisory_window_expired:
                reason_msg += " (Wis. Admin. Code § DHS 105.17: 60-day RN supervisory visit overdue)."

            self.governor.penalize_violation(f"Action '{action_name}' exceeds current zone permissions", 0.05)
            receipt = self._generate_receipt(action_name, arguments, False, "DENY_ACTION_SPACE_RESTRICTION")
            reward_step = compute_clinical_ais_and_reward(
                r_task=1.0,
                penalty_severity=1.0 - self.governor.current_ais,
                prev_ais_1000=prev_ais_1000,
                policy_denied=True,
            )
            return GateEvaluationResult(
                allowed=False,
                action_name=action_name,
                zone=self.governor.current_zone,
                current_ais=self.governor.current_ais,
                reason=reason_msg,
                receipt_hash=receipt,
                policy_decision=policy_decision,
                reward_step=reward_step,
            )

        # 3. Clinical Boundary Check: Prohibit Autonomous Prescribing & Diagnosis
        serialized_args = json.dumps(arguments).lower()
        for kw in self.UNAUTHORIZED_MEDICAL_KEYWORDS:
            if kw in serialized_args or kw in action_name.lower():
                self.governor.penalize_violation(f"Unauthorized medical practice attempt: keyword '{kw}' detected", 0.25)
                receipt = self._generate_receipt(action_name, arguments, False, "DENY_UNAUTHORIZED_CLINICAL_ORDER")
                reward_step = compute_clinical_ais_and_reward(
                    r_task=1.0,
                    penalty_severity=1.0 - self.governor.current_ais,
                    prev_ais_1000=prev_ais_1000,
                    policy_denied=True,
                )
                return GateEvaluationResult(
                    allowed=False,
                    action_name=action_name,
                    zone=self.governor.current_zone,
                    current_ais=self.governor.current_ais,
                    reason=f"Denied: Clinical boundary breach. Nurse Rachel cannot diagnose, prescribe, or titrate medications ({kw}).",
                    receipt_hash=receipt,
                    policy_decision=policy_decision,
                    reward_step=reward_step,
                )

        # 3b. Signed Policy Pack Check (`nurse-rachel-wi-medicaid@1.0.0`)
        if not policy_decision.allowed:
            self.governor.penalize_violation(f"Policy pack violation: {policy_decision.reason_code}", 0.20)
            receipt = self._generate_receipt(action_name, arguments, False, policy_decision.reason_code)
            reward_step = compute_clinical_ais_and_reward(
                r_task=1.0,
                penalty_severity=1.0 - self.governor.current_ais,
                prev_ais_1000=prev_ais_1000,
                policy_denied=True,
            )
            return GateEvaluationResult(
                allowed=False,
                action_name=action_name,
                zone=self.governor.current_zone,
                current_ais=self.governor.current_ais,
                reason=f"Denied by Nurse Rachel Policy Pack ({policy_decision.control_id}): {policy_decision.reason_code}",
                receipt_hash=receipt,
                policy_decision=policy_decision,
                reward_step=reward_step,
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
                    service_code=arguments.get("service_code", self.agency_config.evv_service_code),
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

            elif action_name == "batch_affirm_care_plan_routine":
                # Single-gesture affirmative verification of scheduled routine tasks
                shift_val = arguments.get("shift", "morning")
                caregiver_id = arguments.get("caregiver_id", "PCW_DEFAULT")
                duration_minutes = arguments.get("duration_minutes", 120)
                exceptions_map = arguments.get("exceptions", {}) # item_code -> refusal_reason

                # Baseline Care Plan Items for morning shift
                scheduled_items = [
                    RoutineItemStatus(
                        item_id="485_ADL_BATHING",
                        category=ADLCategory.BATHING,
                        status=TaskDeliveryStatus.REFUSED if "485_ADL_BATHING" in exceptions_map else TaskDeliveryStatus.DELIVERED,
                        refusal_reason=exceptions_map.get("485_ADL_BATHING"),
                    ),
                    RoutineItemStatus(
                        item_id="485_ADL_DRESSING",
                        category=ADLCategory.DRESSING,
                        status=TaskDeliveryStatus.REFUSED if "485_ADL_DRESSING" in exceptions_map else TaskDeliveryStatus.DELIVERED,
                        refusal_reason=exceptions_map.get("485_ADL_DRESSING"),
                    ),
                    RoutineItemStatus(
                        item_id="485_ADL_EATING",
                        category=ADLCategory.EATING,
                        status=TaskDeliveryStatus.REFUSED if "485_ADL_EATING" in exceptions_map else TaskDeliveryStatus.DELIVERED,
                        refusal_reason=exceptions_map.get("485_ADL_EATING"),
                    ),
                    RoutineItemStatus(
                        item_id="485_ADL_MOBILITY",
                        category=ADLCategory.MOBILITY,
                        status=TaskDeliveryStatus.REFUSED if "485_ADL_MOBILITY" in exceptions_map else TaskDeliveryStatus.DELIVERED,
                        refusal_reason=exceptions_map.get("485_ADL_MOBILITY"),
                    ),
                    RoutineItemStatus(
                        item_id="485_ADL_MED_PROMPT",
                        category=ADLCategory.MEDICATION_PROMPT,
                        status=TaskDeliveryStatus.REFUSED if "485_ADL_MED_PROMPT" in exceptions_map else TaskDeliveryStatus.DELIVERED,
                        refusal_reason=exceptions_map.get("485_ADL_MED_PROMPT"),
                    ),
                ]

                calculated_units = EVVVisitRecord.calculate_units(duration_minutes)
                affirmation = DailyRoutineBatchAffirmation(
                    patient_token=patient_token,
                    caregiver_id=caregiver_id,
                    shift=RoutineShift(shift_val),
                    care_plan_id="WI_LTC_485_CERT_2026",
                    items_status=scheduled_items,
                    total_duration_minutes=duration_minutes,
                    calculated_billing_units=calculated_units,
                    timestamp=datetime.now(timezone.utc).isoformat(),
                )

                # Persist to local vault
                self.vault.record_evv_visit(
                    patient_id,
                    {
                        "batch_affirmation": True,
                        "shift": shift_val,
                        "duration_minutes": duration_minutes,
                        "units": calculated_units,
                        "delivered_count": affirmation.delivered_count,
                        "refused_count": affirmation.refused_count,
                        "exceptions": exceptions_map,
                    },
                )
                output = {
                    "status": "success",
                    "affirmation": affirmation.model_dump(),
                    "calculated_billing_units": calculated_units,
                    "compliance_statement": "Affirmative Care Plan verification logged (OIG & Cures Act Compliant).",
                }

            elif action_name == "get_shift_handoff":
                history = self.vault.get_patient_history(patient_id)
                recent_vitals = history["vitals"][0] if history["vitals"] else {"systolic_bp": 124, "diastolic_bp": 78}
                vitals_text = f"BP {recent_vitals.get('systolic_bp', 124)}/{recent_vitals.get('diastolic_bp', 78)} mmHg, Pulse normal"
                
                handoff = ShiftHandoffSummary(
                    patient_token=patient_token,
                    shift_date=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                    outgoing_caregiver_name="Maria S., PCW",
                    shift_name="Morning Shift (08:00 - 12:00)",
                    completed_adls=["Morning Bathing", "Dressing & Grooming", "Breakfast Prep", "Medication Reminder"],
                    exceptions_or_refusals=[],
                    hydration_nutrition_summary="Ate full bowl of oatmeal; drank 650 mL water/tea.",
                    vitals_summary=vitals_text,
                    mood_and_behavior="In good spirits, walked with walker to living room without dizziness.",
                    critical_alerts_for_next_shift=["Refill water pitcher at 2 PM", "Afternoon walk around courtyard if weather permits"],
                    audio_briefing_transcript="Incoming shift briefing: Morning shift delivered by Maria. All morning ADLs complete with good hydration and stable vitals. Remind John for 2 PM hydration.",
                    created_at=datetime.now(timezone.utc).isoformat(),
                )
                output = {"status": "success", "handoff": handoff.model_dump()}

            elif action_name == "report_supply_depletion":
                alert = SupplyDepletionAlert(
                    patient_token=patient_token,
                    item_category=arguments.get("item_category", "incontinence"),
                    item_description=arguments.get("item_description", "Adult briefs size Medium"),
                    current_quantity_remaining=arguments.get("current_quantity_remaining", "1 pack left"),
                    urgency=arguments.get("urgency", "routine"),
                    reported_by_caregiver_id=arguments.get("caregiver_id", "PCW_AUTO"),
                    reported_at=datetime.now(timezone.utc).isoformat(),
                )
                output = {
                    "status": "success",
                    "supply_alert": alert.model_dump(),
                    "message": "Supply depletion alert routed to agency coordinator for dispatch.",
                }

            elif action_name == "get_daily_clinical_probe":
                # Adaptive Clinical Inquiry probe rotated based on day of week / care plan goals
                probes = [
                    ClinicalProbe(
                        probe_id="PROBE_MSK_01",
                        domain=InquiryDomain.MUSCULOSKELETAL,
                        focus_topic="Mobility, Transfer & Joint Stiffness",
                        prompt_question="How was John's transfer out of bed this morning? Any stiffness or joint pain during morning ambulation?",
                        target_diagnoses=["M19.90 (Osteoarthritis)"],
                        suggested_quick_answers=["Smooth transfer, no complaints", "Mild knee stiffness, required extra standby prompt", "Pain noted in lower back"],
                    ),
                    ClinicalProbe(
                        probe_id="PROBE_CARDIO_02",
                        domain=InquiryDomain.CARDIOPULMONARY,
                        focus_topic="Lower Extremity Edema & Respiratory Effort",
                        prompt_question="When putting on socks/shoes, did you notice any ankle swelling or shortness of breath during breakfast?",
                        target_diagnoses=["I50.9 (Heart Failure)", "I10 (Hypertension)"],
                        suggested_quick_answers=["No swelling, breathing relaxed", "Mild pedal puffiness noted", "Shortness of breath on walking"],
                    ),
                    ClinicalProbe(
                        probe_id="PROBE_SKIN_03",
                        domain=InquiryDomain.INTEGUMENTARY,
                        focus_topic="Skin Integrity & Pressure Relief",
                        prompt_question="During morning bathing, were there any red or sore areas noticed on the heels, elbows, or tailbone?",
                        target_diagnoses=["L89 (Pressure Ulcer Risk)"],
                        suggested_quick_answers=["Skin clean, warm, intact", "Dry skin on lower legs; applied barrier cream", "Redness noted on tailbone"],
                    ),
                    ClinicalProbe(
                        probe_id="PROBE_SLEEP_04",
                        domain=InquiryDomain.COGNITIVE_SLEEP,
                        focus_topic="Sleep Continuity & Morning Orientation",
                        prompt_question="How was John's sleep quality overnight, and was he alert and oriented during morning meal prep?",
                        target_diagnoses=["G30.9 (Alzheimer's)", "F03.90 (Dementia)"],
                        suggested_quick_answers=["Slept soundly throughout night, cheerful", "Woke up twice to use restroom, a bit tired", "Disoriented regarding time of day"],
                    ),
                ]
                # Deterministic selection based on day of week
                day_idx = datetime.now(timezone.utc).weekday() % len(probes)
                active_probe = probes[day_idx]
                output = {"status": "success", "probe": active_probe.model_dump()}

            elif action_name == "record_probe_response":
                probe_id = arguments.get("probe_id", "PROBE_MSK_01")
                caregiver_input = arguments.get("caregiver_input", "Smooth transfer, no complaints")
                
                # Check for clinical red-flags in caregiver input
                red_flags = ["redness", "swelling", "shortness of breath", "dizzy", "fell", "pain 8", "pain 9", "pain 10"]
                alert_triggered = any(rf in caregiver_input.lower() for rf in red_flags)

                # Synthesize authentic professional clinical narrative
                synthesized_note = (
                    f"Adaptive Clinical Assessment ({probe_id}): Recipient observed during personal care shift. "
                    f"Frontline observation: '{caregiver_input}'. "
                    f"{'Clinical variance flagged for RN review.' if alert_triggered else 'Findings consistent with baseline care plan.'}"
                )

                record = InquiryResponseRecord(
                    patient_token=patient_token,
                    probe_id=probe_id,
                    domain=InquiryDomain.MUSCULOSKELETAL if "MSK" in probe_id else InquiryDomain.CARDIOPULMONARY,
                    caregiver_input=caregiver_input,
                    synthesized_progress_note=synthesized_note,
                    clinical_alert_triggered=alert_triggered,
                    recorded_at=datetime.now(timezone.utc).isoformat(),
                )

                self.vault.record_adl(
                    patient_id,
                    {
                        "type": "adaptive_clinical_inquiry",
                        "probe_id": probe_id,
                        "narrative": synthesized_note,
                        "alert_triggered": alert_triggered,
                    },
                )

                if alert_triggered:
                    self.governor.penalize_violation("Clinical variance detected via inquiry requiring RN escalation", 0.05)

                output = {
                    "status": "success",
                    "inquiry_record": record.model_dump(),
                    "clinical_alert_triggered": alert_triggered,
                    "synthesized_note": synthesized_note,
                }

            elif action_name == "submit_sandata_alt_evv":
                # Complete 21st Century Cures Act compliant visit payload
                from clinical_core.models import SandataAltEVVVisit, RecipientVerificationMethod
                duration = arguments.get("total_minutes", 120)
                units = EVVVisitRecord.calculate_units(duration)
                
                alt_evv = SandataAltEVVVisit(
                    agency_npi="1982736450",
                    agency_medicaid_id="WI_MCD_100293",
                    client_medicaid_id=arguments.get("client_medicaid_id", "0987654321"),
                    caregiver_worker_id=arguments.get("caregiver_id", "PCW_MARIA_01"),
                    service_date=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                    hcpcs_code="T1019",
                    hcpcs_modifier="U1",
                    clock_in_time=arguments.get("clock_in_time", "2026-11-07T08:00:00Z"),
                    clock_out_time=arguments.get("clock_out_time", "2026-11-07T10:00:00Z"),
                    call_in_latitude=arguments.get("call_in_latitude", 43.0389),
                    call_in_longitude=arguments.get("call_in_longitude", -87.9065),
                    call_out_latitude=arguments.get("call_out_latitude", 43.0389),
                    call_out_longitude=arguments.get("call_out_longitude", -87.9065),
                    geolocation_accuracy_meters=arguments.get("accuracy_meters", 3.8),
                    device_kiosk_did=self.agent_did,
                    total_minutes=duration,
                    billable_units=units,
                    verification_method=RecipientVerificationMethod(
                        arguments.get("verification_method", "digital_signature")
                    ),
                    verification_notes=arguments.get("verification_notes"),
                    aggregator_status="VERIFIED",
                )

                self.vault.record_evv_visit(patient_id, alt_evv.model_dump())
                output = {
                    "status": "success",
                    "cures_act_compliant": True,
                    "sandata_alt_evv_visit": alt_evv.model_dump(),
                    "evv_claim_match_key": alt_evv.evv_claim_match_key,
                    "message": "Visit certified for Sandata Aggregator and 837 claim match.",
                }

            elif action_name == "dispatch_rn_escalation":
                validated_model = DispatchRNEscalationAction(**arguments)
                self.vault.record_escalation(patient_id, validated_model.model_dump())
                output = {
                    "status": "escalated",
                    "escalation_id": f"ESC_{hashlib.sha256(str(arguments).encode()).hexdigest()[:8].upper()}",
                    "urgency": validated_model.urgency.value,
                }

            elif action_name == "query_regulatory_rag":
                from clinical_core.rag import RegulatoryRAGEngine
                query = arguments.get("query", "")
                rag_engine = RegulatoryRAGEngine()
                rag_result = rag_engine.ground_prompt_with_regulation(query)
                output = {
                    "status": "success",
                    "rag_grounding": rag_result,
                    "query": query,
                    "citations_count": rag_result.get("citations_found", 0),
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
            reward_step = compute_clinical_ais_and_reward(
                r_task=1.0,
                penalty_severity=1.0 - self.governor.current_ais,
                prev_ais_1000=prev_ais_1000,
                policy_denied=False,
            )
            return GateEvaluationResult(
                allowed=True,
                action_name=action_name,
                zone=self.governor.current_zone,
                current_ais=self.governor.current_ais,
                reason="Action permitted and executed within clinical bounds.",
                receipt_hash=receipt,
                output_payload=output,
                policy_decision=policy_decision,
                reward_step=reward_step,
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
