/**
 * State-changing kiosk operations, routed through the offline queue.
 *
 * Each function builds the exact request body once, so the payload sent now
 * and the payload replayed later are identical (same idempotency key).
 */

import {
  clockInEvv,
  clockOutEvv,
  logClientVitals,
  messageCareTeam,
  signClientConsent,
  type ApiEvvClockInPayload,
  type ApiEvvClockInResponse,
  type ApiEvvClockOutPayload,
  type ApiEvvClockOutResponse,
  type ApiMessageCareTeamPayload,
  type ApiMessageCareTeamResponse,
  type ApiSignConsentPayload,
  type ApiSignConsentResponse,
} from './clinicalApi';
import { mutationQueue, submitOrQueue, type SubmitResult } from './offlineQueue';
import type { VitalRecord } from '../types/clinical';

export function vitalsBody(record: VitalRecord): Record<string, unknown> {
  return {
    systolic_bp: record.systolic,
    diastolic_bp: record.diastolic,
    heart_rate_bpm: record.heartRate,
    blood_glucose_mg_dl: record.bloodGlucose,
    oxygen_saturation_pct: record.spo2,
  };
}

export function submitVitals(
  clientId: string,
  record: VitalRecord,
): Promise<SubmitResult<unknown>> {
  return submitOrQueue(
    mutationQueue,
    {
      kind: 'vitals',
      label: `Vitals for client ${clientId}`,
      method: 'POST',
      path: `/api/ehr/${encodeURIComponent(clientId)}/vitals`,
      body: vitalsBody(record),
    },
    (idempotencyKey) => logClientVitals(clientId, record, idempotencyKey),
  );
}

export function submitEvvClockIn(
  payload: ApiEvvClockInPayload,
): Promise<SubmitResult<ApiEvvClockInResponse>> {
  return submitOrQueue(
    mutationQueue,
    {
      kind: 'evv_clock_in',
      label: `EVV clock-in · ${payload.caregiver_name}`,
      method: 'POST',
      path: '/api/evv/clock-in',
      body: payload,
    },
    (idempotencyKey) => clockInEvv(payload, idempotencyKey),
  );
}

export function submitEvvClockOut(
  payload: ApiEvvClockOutPayload,
): Promise<SubmitResult<ApiEvvClockOutResponse>> {
  return submitOrQueue(
    mutationQueue,
    {
      kind: 'evv_clock_out',
      label: `EVV clock-out · shift ${payload.shift_id}`,
      method: 'POST',
      path: '/api/evv/clock-out',
      body: payload,
    },
    (idempotencyKey) => clockOutEvv(payload, idempotencyKey),
  );
}

export function submitCareTeamMessage(
  payload: ApiMessageCareTeamPayload,
): Promise<SubmitResult<ApiMessageCareTeamResponse>> {
  return submitOrQueue(
    mutationQueue,
    {
      kind: 'message',
      label: `Care-team message · ${payload.client_id}`,
      method: 'POST',
      path: '/api/client/message-care-team',
      body: payload,
    },
    (idempotencyKey) => messageCareTeam(payload, idempotencyKey),
  );
}

export function submitConsentSignature(
  payload: ApiSignConsentPayload,
): Promise<SubmitResult<ApiSignConsentResponse>> {
  return submitOrQueue(
    mutationQueue,
    {
      kind: 'consent',
      label: `Consent signature · ${payload.client_id}`,
      method: 'POST',
      path: '/api/client/sign-consent',
      body: payload,
    },
    (idempotencyKey) => signClientConsent(payload, idempotencyKey),
  );
}
