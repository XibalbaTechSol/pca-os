export type ActionSpaceZone = 'GREEN' | 'YELLOW' | 'RED';

export type AgencyPreset = 'medicaid_ltc' | 'private_duty' | 'memory_care';

export interface AgencyFeatureFlags {
  evv_cures_act_tracking: boolean;
  supervisory_rn_clock_dhs_105_17: boolean;
  prior_auth_burn_rate_governor: boolean;
  hands_free_voice_scribe: boolean;
  family_daily_digest: boolean;
  vitals_signs_logging: boolean;
  conversational_ai_chat: boolean;
  emergency_911_modal: boolean;
}

export interface AgencyConfig {
  agency_id: string;
  agency_name: string;
  agency_tier: AgencyPreset;
  supervisory_window_days: number;
  features: AgencyFeatureFlags;
}

export interface VitalRecord {
  systolic: number;
  diastolic: number;
  heartRate: number;
  bloodGlucose?: number;
  spo2: number;
  timestamp: string;
}

export interface ADLItem {
  id: string;
  name: string;
  category: 'bathing' | 'dressing' | 'grooming' | 'toileting' | 'transferring' | 'eating' | 'mobility';
  completed: boolean;
  assistance: 'independent' | 'standby' | 'partial' | 'full';
  notes?: string;
}

export interface TriageEscalation {
  id: string;
  urgency: 'routine' | 'urgent' | 'immediate_emergency';
  summary: string;
  timestamp: string;
}

export interface ClinicalProbe {
  probe_id: string;
  domain: 'musculoskeletal' | 'cardiopulmonary' | 'integumentary' | 'nutrition_hydration' | 'cognitive_sleep';
  focus_topic: string;
  prompt_question: string;
  target_diagnoses: string[];
  suggested_quick_answers: string[];
}

export interface ShiftHandoff {
  outgoing_caregiver_name: string;
  shift_name: string;
  completed_adls: string[];
  hydration_nutrition_summary: string;
  vitals_summary: string;
  mood_and_behavior: string;
  critical_alerts: string[];
  audio_briefing_transcript: string;
}

export interface SandataAltEVVRecord {
  agency_npi: string;
  client_medicaid_id: string;
  caregiver_worker_id: string;
  service_date: string;
  hcpcs_code: string;
  hcpcs_modifier: string;
  clock_in_time: string;
  clock_out_time: string;
  billable_units: number;
  evv_claim_match_key: string;
  verification_method: 'digital_signature' | 'voice_attestation' | 'client_unable_to_sign';
  aggregator_status: 'VERIFIED';
}
