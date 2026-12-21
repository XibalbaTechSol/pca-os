/**
 * Typed client for the pca-os clinical-core API.
 *
 * All requests are relative by default so the SPA can be served behind the
 * same origin as the FastAPI backend. Set `VITE_API_BASE_URL` to point the
 * kiosk at a remote backend (for example the Render service URL).
 *
 * Nothing in this module invents data: callers get exactly what the API
 * returned, or a typed error. Offline/cached behaviour lives in
 * `hooks/useClinicalClients.ts`.
 */

import type { VitalRecord } from '../types/clinical';

const API_BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export class ApiError extends Error {
  readonly status: number;
  readonly body: string;

  constructor(status: number, body: string, message?: string) {
    super(message ?? `API request failed (HTTP ${status})`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(apiUrl(path), {
      ...init,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
    const text = await response.text();
    if (!response.ok) {
      throw new ApiError(response.status, text);
    }
    return (text ? JSON.parse(text) : null) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error(`Request to ${path} timed out after ${timeoutMs}ms`);
    }
    throw error instanceof Error ? error : new Error(String(error));
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Response shapes (mirrors the FastAPI routers in clinical_core/api/routers)
// ---------------------------------------------------------------------------

export interface ApiDiagnosis {
  code: string;
  desc: string;
}

export interface ApiMedication {
  name: string;
  schedule?: string;
  alert?: string;
}

export interface ApiVitals {
  bp?: string;
  hr?: string | number;
  spo2?: string | number;
  glucose?: string | number;
  weight?: string;
  temp?: string;
  pain?: string;
  [key: string]: unknown;
}

export interface ApiClinicalNote {
  id: string;
  note_type?: string;
  author?: string;
  author_name?: string;
  title?: string;
  body?: string;
  created_at?: string;
  pinned?: number;
}

export interface ApiClientSummary {
  id: string;
  name: string;
  dob?: string | null;
  medicaid_id?: string | null;
  physician?: string | null;
  assigned_pcw?: string | null;
  assigned_rn?: string | null;
  status?: string | null;
}

export interface ApiClientChart extends ApiClientSummary {
  payer_name?: string | null;
  program?: string | null;
  address?: string | null;
  phone?: string | null;
  diagnoses?: ApiDiagnosis[];
  medications?: ApiMedication[];
  vitals?: ApiVitals;
  medicalProfile?: Record<string, unknown>;
  savedFiles?: unknown[];
  clinicalNotes?: ApiClinicalNote[];
}

export interface ApiEvvShift {
  id: string;
  shift_id?: string;
  client_id: string;
  client_name: string;
  caregiver_id?: string;
  caregiver_name: string;
  start_time: string;
  end_time?: string | null;
  duration_minutes?: number;
  units?: number;
  status?: string;
  sandata_visit_status?: string;
  notes?: string | null;
}

export interface ApiEvvShiftsResponse {
  total: number;
  shifts: ApiEvvShift[];
  counts?: Record<string, number>;
  reason_codes?: unknown;
}

export interface ApiCarePlan {
  id?: string;
  client_id: string;
  client_name?: string;
  weekly_hours?: number;
  weekly_units?: number;
  supervising_rn?: string;
  adls?: unknown[];
  mots?: unknown[];
  status?: string;
}

export interface ApiPcwShiftsResponse {
  caregiver: string;
  total_shifts: number;
  shifts: ApiEvvShift[];
}

export interface ApiRnAssignedClient extends ApiClientSummary {
  f2f_date?: string | null;
  f2f_status?: string | null;
  days_until_60day_supervisory?: number;
  vitals?: ApiVitals;
  diagnoses?: ApiDiagnosis[];
}

export interface ApiRnAssignedClientsResponse {
  total: number;
  assigned_clients: ApiRnAssignedClient[];
}

export interface ApiClientPortalView extends ApiClientChart {
  recent_visits?: ApiEvvShift[];
  medications?: ApiMedication[];
}

export interface ApiMessageCareTeamPayload {
  client_id: string;
  sender_name?: string;
  subject?: string;
  message_text: string;
}

export interface ApiMessageCareTeamResponse {
  status: string;
  message_id: string;
  recipient: string;
  sent_at: string;
}

export interface ApiSignConsentPayload {
  client_id: string;
  signer_name: string;
  form_id?: string;
  signature_data: string;
}

export interface ApiSignConsentResponse {
  status: string;
  document_id: string;
  client_id: string;
  signer: string;
  timestamp: string;
}

/** GET /api/auth/me — the signed-in caregiver resolved from the session cookie. */
export interface ApiAuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  client_scope?: string | null;
  permissions?: string[];
}

export interface ApiEvvClockInPayload {
  client_id: string;
  caregiver_id: string;
  caregiver_name: string;
  lat: number;
  lng: number;
  service_code?: string;
  verification_method?: string;
}

export interface ApiEvvClockInResponse {
  status: string;
  id: string;
  shift_id: string;
  client_name: string;
  caregiver_name: string;
  verification_method?: string;
  distance_ft?: number | null;
  geofence_status?: string;
  start_time: string;
}

export interface ApiEvvClockOutPayload {
  shift_id: string;
  lat: number;
  lng: number;
  adls_completed?: string[];
  notes?: string | null;
  client_verified?: boolean;
}

export interface ApiEvvClockOutResponse {
  status: string;
  shift_id: string;
  duration_minutes: number;
  units_billed: number;
  adls_recorded: string[];
  client_verified: boolean;
  ehr_note_id: string;
  sandata_sync_status: string;
  end_time: string;
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

/** GET /api/ehr/clients — roster of every client chart. */
export function listClients(): Promise<{ total: number; clients: ApiClientSummary[] }> {
  return request('/api/ehr/clients');
}

/** GET /api/ehr/{client_id} — full longitudinal chart for one client. */
export function getClientChart(clientId: string): Promise<ApiClientChart> {
  return request(`/api/ehr/${encodeURIComponent(clientId)}`);
}

/** POST /api/ehr/{client_id}/vitals — record vitals against the real chart. */
export function logClientVitals(
  clientId: string,
  record: VitalRecord,
  idempotencyKey?: string,
): Promise<unknown> {
  return request(`/api/ehr/${encodeURIComponent(clientId)}/vitals`, {
    method: 'POST',
    body: JSON.stringify({
      systolic_bp: record.systolic,
      diastolic_bp: record.diastolic,
      heart_rate_bpm: record.heartRate,
      blood_glucose_mg_dl: record.bloodGlucose,
      oxygen_saturation_pct: record.spo2,
    }),
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
}

/** GET /api/evv/shifts — EVV visits, optionally scoped to a client or caregiver. */
export function listEvvShifts(params: {
  clientId?: string;
  caregiverId?: string;
  statusFilter?: string;
} = {}): Promise<ApiEvvShiftsResponse> {
  const query = new URLSearchParams();
  if (params.clientId) query.set('client_id', params.clientId);
  if (params.caregiverId) query.set('caregiver_id', params.caregiverId);
  if (params.statusFilter) query.set('status_filter', params.statusFilter);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return request(`/api/evv/shifts${suffix}`);
}

/** GET /api/field/pcw/my-shifts — today's PCW schedule. */
export function getPcwShifts(caregiverName?: string): Promise<ApiPcwShiftsResponse> {
  const suffix = caregiverName ? `?caregiver_name=${encodeURIComponent(caregiverName)}` : '';
  return request(`/api/field/pcw/my-shifts${suffix}`);
}

/** GET /api/field/pcw/client-care-plan/{client_id} — active person-centered care plan. */
export function getPcwCarePlan(clientId: string): Promise<ApiCarePlan> {
  return request(`/api/field/pcw/client-care-plan/${encodeURIComponent(clientId)}`);
}

/** GET /api/field/rn/assigned-clients — RN caseload with supervisory clock context. */
export function getRnAssignedClients(rnName?: string): Promise<ApiRnAssignedClientsResponse> {
  const suffix = rnName ? `?rn_name=${encodeURIComponent(rnName)}` : '';
  return request(`/api/field/rn/assigned-clients${suffix}`);
}

/** GET /api/auth/me — resolve the signed-in user from the HttpOnly session cookie. */
export function getSessionUser(): Promise<ApiAuthUser> {
  return request('/api/auth/me');
}

/** POST /api/evv/clock-in — start a visit for the signed-in caregiver. */
export function clockInEvv(
  payload: ApiEvvClockInPayload,
  idempotencyKey?: string,
): Promise<ApiEvvClockInResponse> {
  return request('/api/evv/clock-in', {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
}

/** POST /api/evv/clock-out — close a visit and auto-log the EHR note. */
export function clockOutEvv(
  payload: ApiEvvClockOutPayload,
  idempotencyKey?: string,
): Promise<ApiEvvClockOutResponse> {
  return request('/api/evv/clock-out', {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
}

/** GET /api/client/portal-view/{client_id} — client/family portal dashboard. */
export function getClientPortalView(clientId: string): Promise<ApiClientPortalView> {
  return request(`/api/client/portal-view/${encodeURIComponent(clientId)}`);
}

/** POST /api/client/message-care-team — in-app inquiry to the care team. */
export function messageCareTeam(
  payload: ApiMessageCareTeamPayload,
  idempotencyKey?: string,
): Promise<ApiMessageCareTeamResponse> {
  return request('/api/client/message-care-team', {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
}

/** POST /api/client/sign-consent — e-sign the Wisconsin client rights & consent forms. */
export function signClientConsent(
  payload: ApiSignConsentPayload,
  idempotencyKey?: string,
): Promise<ApiSignConsentResponse> {
  return request('/api/client/sign-consent', {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
}
