/**
 * Typed API client for Personal Care Agency OS FastAPI backend (Port 7005).
 */

export interface DashboardKPIs {
  new_clients_count: number;
  referrals_open_count: number;
  sixty_day_due_soon: number;
  sixty_day_total: number;
  rn_visits_due_soon: number;
  rn_visits_total: number;
  prior_auths_pending: number;
  prior_auths_total: number;
  evv_shifts_count: number;
  evv_compliance_pct: number;
  claims_total_billed: number;
  claims_clean_count: number;
  claims_total_count: number;
  dqa_compliance_score: number;
  open_deficiencies: number;
  emails_count: number;
  faxes_count: number;
  staff_count: number;
  clearances_cleared: number;
  esign_pending_count: number;
  medical_records_pending_count: number;
}

export interface PAStep {
  step: number;
  key: string;
  title: string;
  regulation: string;
  done: boolean;
  state: "COMPLETED" | "CURRENT" | "PENDING";
  detail: string;
  action_label: string;
}

export interface PAWalkthrough {
  client_id: string;
  referral_id: string | null;
  client_name: string;
  medicaid_id: string;
  payer: string;
  pa_number: string;
  steps_completed: number;
  steps_total: number;
  progress_pct: number;
  current_step: PAStep;
  steps: PAStep[];
  available_clients: Array<{
    id: string;
    referral_id: string | null;
    name: string;
    stage: string;
  }>;
  dsl: string;
}

export interface ESignItem {
  id: string;
  source: string;
  form_number: string;
  title: string;
  client_id?: string;
  client_name: string;
  signer_role: string;
  recipient?: string;
  status: "PENDING" | "SIGNED";
  signed_by?: string;
  signed_at?: string;
  pdf_url: string;
  created_at?: string;
}

export interface MedicalRecordRequestItem {
  id: string;
  client_id?: string;
  client_name: string;
  provider: string;
  record_type: string;
  channel: string;
  status: "REQUESTED" | "SENT" | "RECEIVED";
  created_at?: string;
}

export interface FillableFormTemplate {
  form_number: string;
  title: string;
  category: string;
}

export interface HealthResponse {
  status: string;
  service?: string;
  port?: number;
  modules_active: number;
  env?: string;
  database?: string;
  mongodb?: {
    connected: boolean;
    cluster?: string | null;
    database?: string | null;
    agents_count?: number;
    agent_memories_count?: number;
    agent_engine_memory_docs?: number;
  };
}

export interface FormsCatalogItem {
  id: string;
  formNumber: string;
  title: string;
  authority: string;
  category: string;
  pages: number;
  fieldsCount: number;
  isFillable: boolean;
  revisionDate: string;
  sha256Seal?: string;
  description?: string;
  featured?: boolean;
}

export interface FormsCatalogResponse {
  total: number;
  total_all: number;
  categories: Record<string, number>;
  catalog: FormsCatalogItem[];
}

export interface SeWiHospital {
  id: string;
  name: string;
  system: string;
  county: string;
  address: string;
  him_department: string;
  fax: string;
  phone: string;
}

export interface FormValidation {
  completeness_pct?: number;
  cert_period_days?: number | null;
  physician_npi_valid?: boolean;
  signature_status?: string;
  [key: string]: unknown;
}

export interface SavedEligibilityPdf {
  document_id: string;
  title?: string | null;
  folder_path?: string | null;
  pdf_url: string;
  created_at?: string | null;
}

export interface ForwardHealthDashboard {
  transport: {
    service: string;
    eligibility_endpoint: string;
    claims_endpoint: string;
    configured: boolean;
    mode: string;
    payer_id: string;
  };
  client_eligibility: Array<{
    client_id: string;
    client_name: string;
    medicaid_id: string;
    dob: string;
    payer_id: string;
    payer_name: string;
    program: string;
    eligibility_status: string;
    is_active: boolean;
    t1019_covered: boolean;
    f2f_date: string;
    f2f_status: string;
    assigned_rn: string;
    last_checked?: string | null;
    saved_eligibility_pdf?: SavedEligibilityPdf | null;
  }>;
  submitted_prior_auths: Array<{
    pa_number: string;
    client_id: string;
    client_name: string;
    medicaid_id: string;
    payer_name: string;
    process_type: string;
    hcpcs: string;
    weekly_hours: number;
    weekly_units: number;
    effective_date: string;
    stage: string;
    status: string;
    attached_forms: string[];
    forms_count: number;
    parf_pdf_url: string;
    cms485_pdf_url: string;
  }>;
}

export interface AutofillPreviewResponse {
  status: string;
  form_id: string;
  client_id: string;
  client_name: string;
  f2f_date?: string | null;
  f2f_status?: string | null;
  hospital?: SeWiHospital | null;
  fields: Record<string, string | number | null>;
  fields_populated_count: number;
  validation?: FormValidation | null;
}

export interface AutofilledFormRecord {
  status: string;
  form_id: string;
  form_number: string;
  title: string;
  client_name: string;
  fields: Record<string, unknown>;
  fields_populated_count: number;
  validation?: FormValidation | null;
  sha256_seal: string;
  pdf_url: string;
  created_at: string;
}

export interface AutofillFormResponse extends AutofilledFormRecord {
  id?: string;
  [key: string]: unknown;
}

export interface BatchGenerateResponse {
  status: string;
  bundle: string;
  client_id: string;
  forms_generated_count: number;
  forms: AutofilledFormRecord[];
}

export interface FormSignatureInput {
  signer_name: string;
  signer_role: string;
  signer_identifier: string;
  signature_data: string;
  signed_at?: string;
  ip_address?: string;
  user_agent?: string;
  did_fingerprint?: string;
}

export interface SignedFormResponse {
  status: string;
  form_id: string;
  form_number: string;
  sha256_seal: string;
  sha256_full: string;
  signatures_count: number;
  signatures: Array<Record<string, unknown>>;
  validation?: FormValidation | null;
  vault_document_id?: string | null;
  signed_at: string;
}

export interface DispatchedSignatureRequest {
  status: string;
  request_id: string;
  form_id: string;
  form_number: string;
  recipient_name: string;
  recipient_role: string;
  token: string;
  magic_url: string;
  signed_hmac_url: string;
  fax_queued: boolean;
  dispatched_at: string;
}

export interface DashboardSnapshot {
  generated_at: string;
  kpis: DashboardKPIs;
  new_clients: Array<Record<string, any>>;
  sixty_day_recerts: Array<{
    id: string;
    client_id: string;
    client_name: string;
    supervising_rn: string;
    weekly_hours: number;
    weekly_units: number;
    due_date: string;
    days_remaining: number;
    urgency: "OVERDUE" | "DUE_SOON" | "ON_TRACK";
  }>;
  nurse_visits: Array<{
    client_id: string;
    client_name: string;
    assigned_rn: string;
    assigned_pcw: string;
    payer_name: string;
    due_date: string;
    days_remaining: number;
    urgency: "OVERDUE" | "DUE_SOON" | "SCHEDULED";
  }>;
  prior_auths: Array<{
    id: string;
    client_id: string;
    client_name: string;
    medicaid_id?: string;
    pa_number: string;
    stage: string;
    weekly_hours: number;
    weekly_units: number;
    steps_completed: number;
    steps_total: number;
    progress_pct: number;
    next_step: string;
    next_action_key: string;
    next_action_label: string;
  }>;
  referrals: Array<Record<string, any>>;
  emails: Array<Record<string, any>>;
  faxes: Array<Record<string, any>>;
  esign_queue: ESignItem[];
  medical_record_requests: MedicalRecordRequestItem[];
  fillable_forms: FillableFormTemplate[];
  evv_shifts: Array<Record<string, any>>;
  claims: Array<Record<string, any>>;
  staff: Array<Record<string, any>>;
  clearances: Array<Record<string, any>>;
  payers: Array<Record<string, any>>;
  compliance: {
    score: number;
    open_deficiencies: number;
    audits: Array<Record<string, any>>;
  };
  recent_activity: Array<Record<string, any>>;
  openui_dsl: string;
}

export interface NurseVisitSchedule {
  id: string;
  client_id: string;
  client_name: string;
  rn_name: string;
  visit_type: string;
  scheduled_date: string;
  scheduled_time: string;
  status: "SCHEDULED" | "COMPLETED" | "REMINDER_SENT" | "OVERDUE";
  notes?: string;
  reminder_sent_at?: string;
}

export interface ReminderSettings {
  enabled: boolean;
  lead_days: number[];
  channels: string[];
  default_cadence_days: number;
  quiet_hours_start: string;
  quiet_hours_end: string;
  auto_escalate_overdue: boolean;
  rn_email: string;
  updated_at?: string;
}

export interface SuggestedOption {
  label: string;
  description?: string;
  intent: string;
  params?: Record<string, any>;
  accent?: boolean;
}

export interface GeneratedSurface {
  intent: string;
  title: string;
  subtitle?: string;
  dsl: string;
  suggested_options: SuggestedOption[];
}

export interface OpenUIArtifact {
  id: string;
  title: string;
  kind: string;
  summary?: string;
  dsl_code: string;
  source_prompt?: string;
  created_at: string;
  updated_at: string;
}

const CSRF_COOKIE = "pca_csrf";
const CSRF_STORAGE_KEY = "pca_csrf_token";

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const match = document.cookie.split("; ").find((row) => row.startsWith(prefix));
  return match ? decodeURIComponent(match.slice(prefix.length)) : null;
}

/** Session-bound CSRF token (readable cookie, or the last value seen in a response header). */
export function getCsrfToken(): string {
  try {
    const fromCookie = readCookie(CSRF_COOKIE);
    if (fromCookie) return fromCookie;
    return typeof localStorage !== "undefined" ? localStorage.getItem(CSRF_STORAGE_KEY) ?? "" : "";
  } catch {
    return "";
  }
}

export function setCsrfToken(token: string): void {
  try {
    if (token && typeof localStorage !== "undefined") {
      localStorage.setItem(CSRF_STORAGE_KEY, token);
    }
  } catch {
    // ignore
  }
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  try {
    const token = typeof localStorage !== "undefined" ? localStorage.getItem("pca_auth_token") : null;
    const actor = typeof localStorage !== "undefined" ? localStorage.getItem("pca_auth_actor") : null;
    if (token) headers.Authorization = `Bearer ${token}`;
    if (actor) headers["X-Agency-Actor"] = actor;
    const csrf = getCsrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;
  } catch {
    // ignore
  }
  return headers;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = authHeaders();
  const res = await fetch(url, {
    ...init,
    credentials: init?.credentials ?? "include",
    headers: {
      "Content-Type": "application/json",
      ...headers,
      ...(init?.headers ?? {}),
    },
  });
  const csrf = res.headers.get("X-CSRF-Token");
  if (csrf) setCsrfToken(csrf);
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`${res.status} ${res.statusText}: ${text}`);
  }
  return res.json() as Promise<T>;
}


export const api = {
  health: () => request<HealthResponse>("/api/health"),
  dashboard: () => request<DashboardSnapshot>("/api/openui/dashboard"),
  paWalkthrough: (clientId?: string) =>
    request<PAWalkthrough>(
      clientId
        ? `/api/openui/pa-walkthrough?client_id=${encodeURIComponent(clientId)}`
        : "/api/openui/pa-walkthrough",
    ),
  advancePAStep: (payload: {
    client_id: string;
    step_key: string;
    notes?: string;
    weekly_hours?: number;
  }) =>
    request<{ status: string; action_message: string; walkthrough: PAWalkthrough }>(
      "/api/openui/pa-walkthrough/advance",
      { method: "POST", body: JSON.stringify(payload) },
    ),
  workspace: (view: string) =>
    request<{ view: string; title: string; summary: string; dsl: string }>(
      `/api/openui/workspace/${encodeURIComponent(view)}`,
    ),
  generateUI: (payload: {
    intent: string;
    client_id?: string;
    form_number?: string;
    params?: Record<string, any>;
  }) =>
    request<GeneratedSurface>("/api/openui/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  chat: (payload: {
    message: string;
    client_id?: string;
    view_context?: string;
    use_harness?: boolean;
    history?: Array<{ role: "user" | "assistant"; content: string }>;
    session_id?: string;
  }) =>
    request<{
      status: string;
      source: string;
      reply: string;
      view?: string;
      pa_walkthrough?: PAWalkthrough;
      inference?: { configured?: boolean; provider?: string | null; model?: string | null; detail?: string };
      layers?: Record<string, any>;
      memory_write?: { status?: string; memory_id?: string; detail?: string } | null;
    }>("/api/openui/chat", { method: "POST", body: JSON.stringify(payload) }),
  listArtifacts: () => request<{ artifacts: OpenUIArtifact[] }>("/api/openui/artifacts"),
  createArtifact: (payload: {
    title: string;
    kind?: string;
    summary?: string;
    dsl_code: string;
    source_prompt?: string;
  }) =>
    request<OpenUIArtifact>("/api/openui/artifacts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteArtifact: (id: string) =>
    request<{ status: string }>(`/api/openui/artifacts/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  completeESign: (payload: {
    document_id: string;
    form_number: string;
    client_name: string;
    signer_name: string;
    signature_data: string;
  }) =>
    request<{ status: string; document_id: string; signed_by: string; signed_at: string }>(
      "/api/openui/esign/complete",
      { method: "POST", body: JSON.stringify(payload) },
    ),
  listEnvelopes: () => request<{ total: number; envelopes: Array<Record<string, unknown>> }>("/api/envelopes"),
  createEnvelope: (payload: { title: string; doc_title?: string; doc_url?: string; client_name?: string; sender?: string }) =>
    request<Record<string, unknown>>("/api/envelopes", { method: "POST", body: JSON.stringify(payload) }),
  getEnvelope: (id: string) => request<Record<string, unknown>>(`/api/envelopes/${encodeURIComponent(id)}`),
  prepareEnvelope: (id: string, payload: { recipients: unknown[]; fields: unknown[]; annotations: unknown[] }) =>
    request<Record<string, unknown>>(`/api/envelopes/${encodeURIComponent(id)}/prepare`, { method: "PUT", body: JSON.stringify(payload) }),
  sendEnvelope: (id: string) =>
    request<Record<string, unknown>>(`/api/envelopes/${encodeURIComponent(id)}/send`, { method: "POST", body: "{}" }),
  remindEnvelope: (id: string) =>
    request<{ reminded: number; delivery: string }>(`/api/envelopes/${encodeURIComponent(id)}/remind`, { method: "POST", body: "{}" }),
  voidEnvelope: (id: string, reason: string) =>
    request<Record<string, unknown>>(`/api/envelopes/${encodeURIComponent(id)}/void`, { method: "POST", body: JSON.stringify({ reason }) }),
  signerView: (token: string) => request<Record<string, unknown>>(`/api/envelopes/sign/${encodeURIComponent(token)}`),
  signEnvelope: (token: string, payload: { consent: boolean; signer_name: string; field_values: Record<string, string>; signature_data?: string }) =>
    request<Record<string, unknown>>(`/api/envelopes/sign/${encodeURIComponent(token)}`, { method: "POST", body: JSON.stringify(payload) }),
  declineEnvelope: (token: string, reason: string) =>
    request<{ status: string }>(`/api/envelopes/sign/${encodeURIComponent(token)}/decline`, { method: "POST", body: JSON.stringify({ reason }) }),
  verifyEnvelopeAudit: (id: string) =>
    request<{ chain_valid: boolean; entries: number; seal_hash?: string }>(`/api/envelopes/${encodeURIComponent(id)}/audit/verify`),
  requestMedicalRecords: (payload: {
    client_id: string;
    client_name: string;
    provider_name: string;
    provider_fax?: string;
    record_type?: string;
  }) =>
    request<{ status: string; roi_id: string; fax_id: string }>(
      "/api/openui/medical-records/request",
      { method: "POST", body: JSON.stringify(payload) },
    ),
  autofillForm: (payload: { form_number: string; client_id?: string; data?: Record<string, unknown> }) =>
    request<AutofillFormResponse>("/api/forms/autofill", {
      method: "POST",
      body: JSON.stringify({
        form_id: payload.form_number,
        ...(payload.client_id ? { client_id: payload.client_id } : {}),
        custom_overrides: payload.data,
      }),
    }),

  // Official Forms catalog, SE WI hospital ROIs & ForwardHealth PA hub
  formsCatalog: (params?: { category?: string; q?: string; fillableOnly?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.category && params.category !== "All") qs.set("category", params.category);
    if (params?.q?.trim()) qs.set("q", params.q.trim());
    if (params?.fillableOnly) qs.set("fillable_only", "true");
    const q = qs.toString();
    return request<FormsCatalogResponse>(q ? `/api/forms/catalog?${q}` : "/api/forms/catalog");
  },
  seWiHospitals: () =>
    request<{ total: number; region: string; hospitals: SeWiHospital[] }>("/api/forms/se-wi-hospitals"),
  forwardHealthDashboard: () =>
    request<ForwardHealthDashboard>("/api/forms/forwardhealth/dashboard"),
  verifyForwardHealthEligibility: (clientId: string, savePdf = false) =>
    request<{
      status: string;
      client_id: string;
      client_name: string;
      medicaid_id?: string;
      transport_mode: string;
      eligibility_status: string;
      x12_270_preview: string;
      summary: Record<string, unknown>;
      saved_pdf?: SavedEligibilityPdf | null;
      transmission?: {
        mode: string;
        simulated: boolean;
        steps: Array<{ label: string; detail: string }>;
        request: Record<string, unknown>;
        response: Record<string, unknown>;
        segments: Array<{ segment: string; label: string }>;
      };
      verified_at: string;
    }>(`/api/forms/forwardhealth/verify-eligibility/${encodeURIComponent(clientId)}?save_pdf=${savePdf}`, {
      method: "POST",
    }),
  saveForwardHealthEligibilityPdf: (
    clientId: string,
    payload: {
      eligibility_status: string;
      transport_mode: string;
      verified_at: string;
      summary: Record<string, unknown>;
      segments: Array<{ segment: string; label: string }>;
    },
  ) =>
    request<{ status: string; saved_pdf: SavedEligibilityPdf }>(
      `/api/forms/forwardhealth/eligibility-pdf/${encodeURIComponent(clientId)}`,
      { method: "POST", body: JSON.stringify(payload) },
    ),
  autofillPreview: (
    formId: string,
    params: { clientId: string; hospitalId?: string; workerName?: string },
  ) => {
    const qs = new URLSearchParams({ client_id: params.clientId });
    if (params.hospitalId) qs.set("hospital_id", params.hospitalId);
    if (params.workerName) qs.set("worker_name", params.workerName);
    return request<AutofillPreviewResponse>(
      `/api/forms/autofill-preview/${encodeURIComponent(formId)}?${qs.toString()}`,
    );
  },
  autofillFormRecord: (payload: {
    form_id: string;
    client_id: string;
    hospital_id?: string;
    worker_name?: string;
    custom_overrides?: Record<string, unknown>;
  }) =>
    request<AutofilledFormRecord>("/api/forms/autofill", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  batchGenerateForms: (params: {
    clientId: string;
    bundle: "prior_auth" | "intake" | "iris_packet";
    hospitalId?: string;
    workerName?: string;
  }) => {
    const qs = new URLSearchParams({ client_id: params.clientId, bundle: params.bundle });
    if (params.hospitalId) qs.set("hospital_id", params.hospitalId);
    if (params.workerName) qs.set("worker_name", params.workerName);
    return request<BatchGenerateResponse>(`/api/forms/batch-generate?${qs.toString()}`, {
      method: "POST",
    });
  },
  renderLiveFormPdf: async (payload: {
    form_id: string;
    client_id: string;
    hospital_id?: string;
    worker_name?: string;
    field_overrides?: Record<string, unknown>;
    signatures?: FormSignatureInput[];
    append_audit_certificate?: boolean;
  }): Promise<{ blob: Blob; seal: string; fullSeal: string; signaturesCount: number }> => {
    const res = await fetch("/api/forms/render-live", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      throw new Error(`${res.status} ${res.statusText}: ${text}`);
    }
    const blob = await res.blob();
    return {
      blob,
      seal: res.headers.get("X-SHA256-Seal") ?? "",
      fullSeal: res.headers.get("X-SHA256-Full") ?? "",
      signaturesCount: Number(res.headers.get("X-Signatures-Count") ?? 0),
    };
  },
  signFormRecord: (
    recordId: string,
    payload: {
      signer_name: string;
      signer_role: string;
      signer_identifier: string;
      signature_data: string;
      field_overrides?: Record<string, unknown>;
      append_audit_certificate?: boolean;
      archive_to_vault?: boolean;
    },
  ) =>
    request<SignedFormResponse>(`/api/forms/${encodeURIComponent(recordId)}/sign`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  dispatchFormSignature: (
    recordId: string,
    payload: {
      recipient_name: string;
      recipient_role?: string;
      recipient_email?: string;
      recipient_phone?: string;
      recipient_fax?: string;
      physician_npi?: string;
      ttl_days?: number;
    },
  ) =>
    request<DispatchedSignatureRequest>(
      `/api/forms/${encodeURIComponent(recordId)}/dispatch-signature`,
      { method: "POST", body: JSON.stringify(payload) },
    ),
  sendEmail: (payload: {
    recipient: string;
    recipient_name?: string;
    cc?: string;
    subject: string;
    body: string;
    client_id?: string;
    client_name?: string;
  }) =>
    request<Record<string, any>>("/api/comms/email/send", {
      method: "POST",
      body: JSON.stringify({
        recipient_email: payload.recipient,
        recipient_name: payload.recipient_name || payload.recipient,
        cc_email: payload.cc?.trim() || undefined,
        subject: payload.subject,
        body: payload.body,
        client_id: payload.client_id,
      }),
    }),
  sendFax: (payload: {
    recipient_fax: string;
    recipient_name: string;
    subject: string;
    body: string;
    client_id?: string;
    client_name?: string;
    file_attachment?: string;
  }) => {
    const coverText = `HIPAA FAX COVER\nTo: ${payload.recipient_name} (${payload.recipient_fax})\nSubject: ${payload.subject}\n\n${payload.body}`;
    const b64 =
      payload.file_attachment ||
      (typeof btoa === "function" ? btoa(unescape(encodeURIComponent(coverText))) : "");
    return request<Record<string, any>>("/api/comms/fax/send", {
      method: "POST",
      body: JSON.stringify({
        recipient_name: payload.recipient_name,
        recipient_fax: payload.recipient_fax,
        client_id: payload.client_id || "c-arthur",
        document_type: payload.subject || "CMS-485 Plan of Care",
        subject: payload.subject,
        file_attachment: b64,
      }),
    });
  },
  getCommsLogs: (channel?: string) =>
    request<{ total: number; communications: Array<Record<string, any>> }>(
      channel ? `/api/comms/logs?channel=${encodeURIComponent(channel)}` : "/api/comms/logs",
    ),
  initiateCall: (payload: {
    recipient_phone: string;
    recipient_name: string;
    client_id?: string;
    call_reason?: string;
  }) =>
    request<{ status: string; call_id: string; duration_seconds: number; timestamp: string }>(
      "/api/comms/voice/call",
      { method: "POST", body: JSON.stringify(payload) },
    ),
  endCall: (callId: string, durationSeconds: number, notes?: string) =>
    request<{ status: string; call_id: string; duration_seconds: number }>(
      `/api/comms/voice/call/${encodeURIComponent(callId)}/end`,
      { method: "POST", body: JSON.stringify({ duration_seconds: durationSeconds, notes }) },
    ),
  getFaxAnnotations: (faxId: string) =>
    request<{ fax_id: string; annotations: any[]; drawing_data_url?: string | null; updated_at?: string }>(
      `/api/comms/fax/${encodeURIComponent(faxId)}/annotations`,
    ),
  saveFaxAnnotations: (
    faxId: string,
    payload: { annotations: any[]; drawing_data_url?: string; actor?: string },
  ) =>
    request<Record<string, any>>(`/api/comms/fax/${encodeURIComponent(faxId)}/annotations`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  uploadVoicemail: (payload: {
    caller_name: string;
    caller_phone?: string;
    client_id?: string;
    transcript?: string;
    audio_base64: string;
    mime_type?: string;
  }) =>
    request<{ status: string; id: string; audio_url: string }>("/api/comms/voicemail/upload", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listPcstScreens: () => request<{ screens: Array<Record<string, any>> }>("/api/pcst"),
  pcstAutomationPlan: (screenId: string) =>
    request<Record<string, any>>(`/api/pcst/${encodeURIComponent(screenId)}/automation-plan`, {
      method: "POST",
      body: "{}",
    }),
  getIntegrityStatus: () => request<Record<string, any>>("/api/nurse-rachel/integrity"),
  getFleetProjection: () => request<Record<string, any>>("/api/nurse-rachel/fleet"),
  getCortexTelemetry: () => request<Record<string, any>>("/api/nurse-rachel/cortex-telemetry"),
  recordCortexNote: (payload: { thought: string; category: string }) =>
    request<Record<string, any>>("/api/nurse-rachel/cortex-telemetry/note", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getDataFabric: () => request<Record<string, any>>("/api/openui/data-fabric"),
  omniGenerate: (payload: {
    prompt: string;
    selected_tables?: string[];
    limit?: number;
  }) =>
    request<Record<string, any>>("/api/openui/omni-generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getMongoMirror: () => request<Record<string, any>>("/api/system/mongo-mirror"),
  runMongoMirror: () =>
    request<Record<string, any>>("/api/system/mongo-mirror", { method: "POST", body: "{}" }),
  restoreFromMongo: () =>
    request<Record<string, any>>("/api/system/mongo-restore", {
      method: "POST",
      body: JSON.stringify({ confirm: "RESTORE_FROM_MONGODB" }),
    }),
  flushIntegrityAnchor: () =>
    request<Record<string, any>>("/api/nurse-rachel/integrity/anchor-flush", {
      method: "POST",
      body: "{}",
    }),
  testGuardrail: (scenario: string) =>
    request<Record<string, any>>("/api/nurse-rachel/integrity/guardrail-test", {
      method: "POST",
      body: JSON.stringify({ scenario }),
    }),
  toggleCommStar: (commId: string) =>
    request<{ status: string; id: string; is_starred: boolean }>(
      `/api/comms/${encodeURIComponent(commId)}/star`,
      { method: "POST" },
    ),
  markCommRead: (commId: string) =>
    request<{ status: string; id: string; is_read: boolean }>(
      `/api/comms/${encodeURIComponent(commId)}/read`,
      { method: "POST" },
    ),
  listFaxCovers: () =>
    request<{ total: number; covers: Array<Record<string, any>> }>("/api/comms/fax/covers"),
  createFaxCover: (payload: {
    label: string;
    agency_header: string;
    subject: string;
    body: string;
    confidentiality_footer: string;
  }) =>
    request<Record<string, any>>("/api/comms/fax/covers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteFaxCover: (coverId: string) =>
    request<{ status: string }>(`/api/comms/fax/covers/${encodeURIComponent(coverId)}`, {
      method: "DELETE",
    }),
  sendSms: (payload: {
    recipient_phone?: string;
    recipient_name: string;
    client_id?: string;
    message_text: string;
    channel?: "sms" | "internal";
  }) =>
    request<{ status: string; id: string; channel: string; sent_at: string }>(
      "/api/comms/messages/send",
      {
        method: "POST",
        body: JSON.stringify({ ...payload, channel: payload.channel ?? "sms" }),
      },
    ),
  createVideoRoom: (payload: {
    client_id: string;
    provider_name?: string;
    session_type?: string;
  }) =>
    request<{ status: string; room_id: string; session_url: string; session_type: string }>(
      "/api/comms/video/room",
      { method: "POST", body: JSON.stringify(payload) },
    ),
  verify271: (referralId: string) =>
    request<Record<string, any>>(
      `/api/referrals/${encodeURIComponent(referralId)}/verify-271`,
      { method: "POST" },
    ),
  sandataSync: (shiftId?: string) =>
    request<Record<string, any>>("/api/evv/sandata-sync", {
      method: "POST",
      body: JSON.stringify(shiftId ? { shift_ids: [shiftId] } : {}),
    }),
  clockOutShift: (shiftId: string, location: { lat: number; lng: number; accuracy?: number }) =>
    request<Record<string, any>>("/api/evv/clock-out", {
      method: "POST",
      body: JSON.stringify({
        shift_id: shiftId,
        lat: location.lat,
        lng: location.lng,
        gps_accuracy_m: location.accuracy,
      }),
    }),
  scrubClaim: (claimId: string) =>
    request<Record<string, any>>(
      `/api/billing/claims/${encodeURIComponent(claimId)}/scrub`,
      { method: "POST" },
    ),
  submitClaim: (claimId: string) =>
    request<Record<string, any>>(
      `/api/billing/claims/${encodeURIComponent(claimId)}/submit`,
      { method: "POST" },
    ),
  rawClaim837P: (claimId: string) =>
    request<Record<string, any>>(
      `/api/billing/claims/${encodeURIComponent(claimId)}/raw`,
    ),
  listClaims: () =>
    request<{ total: number; claims: Array<Record<string, any>> }>("/api/billing/claims"),
  getClaim: (claimId: string) =>
    request<Record<string, any>>(`/api/billing/claims/${encodeURIComponent(claimId)}`),
  billingEra: () =>
    request<{ total: number; remittances: Array<Record<string, any>>; demo: boolean }>("/api/billing/era"),
  codingLookup: (q = "") =>
    request<{ total: number; codes: Array<Record<string, any>> }>(`/api/billing/coding-lookup?q=${encodeURIComponent(q)}`),
  denialCodes: () =>
    request<{ total: number; codes: Array<Record<string, any>> }>("/api/billing/denial-codes"),
  clearinghouseStatus: () =>
    request<{ provider: string; configured: boolean; status: string; detail: string }>(
      "/api/billing/clearinghouse-status",
    ),
  deficiencySweep: () =>
    request<Record<string, any>>("/api/governance/deficiency-sweep", {
      method: "POST",
    }),
  generateDQABinder: () =>
    request<Record<string, any>>("/api/governance/generate-dqa-binder", {
      method: "POST",
    }),
  sweepOIGSAM: () =>
    request<Record<string, any>>("/api/background/sweep-oig-sam", {
      method: "POST",
    }),
  getCalendarVisits: () =>
    request<{ visits: NurseVisitSchedule[]; reminder_settings: ReminderSettings }>(
      "/api/openui/calendar/visits",
    ),
  createCalendarVisit: (payload: {
    client_id: string;
    client_name: string;
    rn_name: string;
    visit_type: string;
    scheduled_date: string;
    scheduled_time: string;
    notes?: string;
  }) =>
    request<NurseVisitSchedule>("/api/openui/calendar/visits", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  completeCalendarVisit: (visitId: string) =>
    request<{ status: string }>(`/api/openui/calendar/visits/${encodeURIComponent(visitId)}/complete`, {
      method: "POST",
    }),
  updateReminderSettings: (payload: ReminderSettings) =>
    request<ReminderSettings>("/api/openui/calendar/reminders", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  dispatchReminders: () =>
    request<{ dispatched: number; channels?: string[]; detail?: string }>(
      "/api/openui/calendar/reminders/dispatch",
      { method: "POST" },
    ),
  getEhrClients: () => request<{ clients: Array<Record<string, any>> }>("/api/ehr/clients"),
  createEhrClient: (payload: Record<string, any>) =>
    request<Record<string, any>>("/api/ehr/clients", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getEhrClientDetail: (clientId: string) =>
    request<Record<string, any>>(`/api/ehr/${encodeURIComponent(clientId)}`),
  updateEhrClient: (clientId: string, payload: Record<string, any>) =>
    request<Record<string, any>>(`/api/ehr/${encodeURIComponent(clientId)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  generateMrn: (clientId: string) =>
    request<{ status: string; client_id: string; mrn: string }>(
      `/api/ehr/${encodeURIComponent(clientId)}/generate-mrn`,
      { method: "POST" },
    ),
  addClinicalNote: (
    clientId: string,
    payload: { note_type: string; author: string; title?: string; body: string },
  ) =>
    request<Record<string, any>>(`/api/ehr/${encodeURIComponent(clientId)}/notes`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  toggleClinicalNotePin: (clientId: string, noteId: string) =>
    request<Record<string, any>>(
      `/api/ehr/${encodeURIComponent(clientId)}/notes/${encodeURIComponent(noteId)}/pin`,
      { method: "POST" },
    ),
  deleteClinicalNote: (clientId: string, noteId: string) =>
    request<Record<string, any>>(
      `/api/ehr/${encodeURIComponent(clientId)}/notes/${encodeURIComponent(noteId)}`,
      { method: "DELETE" },
    ),
  recordVitals: (clientId: string, payload: Record<string, any>) =>
    request<Record<string, any>>(`/api/ehr/${encodeURIComponent(clientId)}/vitals`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  recordMedPass: (clientId: string, payload: Record<string, any>) =>
    request<Record<string, any>>(`/api/ehr/${encodeURIComponent(clientId)}/med-pass`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getStaff: () => request<{ staff: Array<Record<string, any>> }>("/api/hr/staff"),
  createStaff: (payload: Record<string, any>) =>
    request<Record<string, any>>("/api/hr/staff", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateStaff: (staffId: string, payload: Record<string, any>) =>
    request<Record<string, any>>(`/api/hr/staff/${encodeURIComponent(staffId)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  generateEmployeeId: (staffId: string) =>
    request<{ staff_id: string; name: string; employee_number: string }>(
      `/api/hr/staff/${encodeURIComponent(staffId)}/generate-employee-id`,
      { method: "POST" },
    ),
  getContacts: (category?: string, label?: string) => {
    const qs = new URLSearchParams();
    if (category) qs.set("category", category);
    if (label) qs.set("label", label);
    const q = qs.toString();
    return request<{ total: number; contacts: Array<Record<string, any>>; all_labels?: string[] }>(
      q ? `/api/contacts?${q}` : "/api/contacts",
    );
  },
  createContact: (payload: Record<string, any>) =>
    request<Record<string, any>>("/api/contacts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  addContactLabel: (contactId: string, label: string, color = "cyan") =>
    request<Record<string, any>>(`/api/contacts/${encodeURIComponent(contactId)}/labels`, {
      method: "POST",
      body: JSON.stringify({ label, color }),
    }),
  removeContactLabel: (contactId: string, label: string) =>
    request<Record<string, any>>(
      `/api/contacts/${encodeURIComponent(contactId)}/labels/${encodeURIComponent(label)}`,
      { method: "DELETE" },
    ),
  addContactLink: (
    contactId: string,
    payload: {
      target_type: "client" | "staff" | "contact";
      target_id: string;
      target_name: string;
      relationship: string;
    },
  ) =>
    request<Record<string, any>>(`/api/contacts/${encodeURIComponent(contactId)}/links`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  removeContactLink: (contactId: string, linkId: string) =>
    request<Record<string, any>>(
      `/api/contacts/${encodeURIComponent(contactId)}/links/${encodeURIComponent(linkId)}`,
      { method: "DELETE" },
    ),
  addContactNote: (
    contactId: string,
    payload: { title: string; category: string; author?: string; body: string },
  ) =>
    request<Record<string, any>>(`/api/contacts/${encodeURIComponent(contactId)}/notes`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  toggleContactNotePin: (contactId: string, noteId: string) =>
    request<Record<string, any>>(
      `/api/contacts/${encodeURIComponent(contactId)}/notes/${encodeURIComponent(noteId)}/pin`,
      { method: "POST" },
    ),
  deleteContactNote: (contactId: string, noteId: string) =>
    request<Record<string, any>>(
      `/api/contacts/${encodeURIComponent(contactId)}/notes/${encodeURIComponent(noteId)}`,
      { method: "DELETE" },
    ),
  deleteContact: (contactId: string) =>
    request<Record<string, any>>(`/api/contacts/${encodeURIComponent(contactId)}`, {
      method: "DELETE",
    }),
  lookupNpi: (npi: string) =>
    request<Record<string, any>>(`/api/npi/lookup?npi=${encodeURIComponent(npi)}`),
  listLocalNpi: (query?: string, state?: string) => {
    const qs = new URLSearchParams();
    if (query) qs.set("query", query);
    if (state) qs.set("state", state);
    const q = qs.toString();
    return request<{ total_local: number; returned: number; results: Array<Record<string, any>> }>(
      q ? `/api/npi/local?${q}` : "/api/npi/local",
    );
  },
  addLocalNpi: (payload: Record<string, any>) =>
    request<Record<string, any>>("/api/npi/local", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  searchNpi: (query: string, state = "WI") =>
    request<{ query: string; state: string; total_results: number; results: Array<Record<string, any>> }>(
      `/api/npi/search?query=${encodeURIComponent(query)}&state=${encodeURIComponent(state)}`,
    ),
  getHrCompliance: () => request<Record<string, any>>("/api/hr/compliance-summary"),
  matchCaregiver: (payload: { client_id: string; required_skills?: string[] }) =>
    request<Record<string, any>>("/api/crm/caregiver-match", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  generatePcst: (payload: {
    client_id: string;
    screener_name?: string;
    bathing_score?: number;
    dressing_score?: number;
    toileting_score?: number;
    mobility_score?: number;
    transfer_score?: number;
    eating_score?: number;
    mots_hours?: number;
  }) =>
    request<{
      status: string;
      screen_id: string;
      client_name: string;
      total_weekly_hours: number;
      total_weekly_units: number;
      sha256_seal: string;
    }>("/api/pcst", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  transferPcst: (screenId: string) =>
    request<{
      status: string;
      screen_id: string;
      state_confirmation_number: string;
      portal: string;
      units_authorized: number;
    }>(`/api/pcst/${encodeURIComponent(screenId)}/transfer`, {
      method: "POST",
    }),

  // Interoffice Communications
  getInterofficeRooms: () =>
    request<{
      channels: Array<{
        id: string;
        name: string;
        label: string;
        description: string;
        message_count: number;
        urgent_count: number;
        last_activity?: string | null;
      }>;
      employees: Array<{
        id: string;
        room_id: string;
        name: string;
        role: string;
        status: string;
        message_count: number;
        urgent_count: number;
        last_activity?: string | null;
      }>;
    }>("/api/comms/interoffice/rooms"),
  getInterofficeMessages: (roomId?: string, search?: string, pinnedOnly = false) => {
    const qs = new URLSearchParams();
    if (roomId) qs.set("room_id", roomId);
    if (search) qs.set("search", search);
    if (pinnedOnly) qs.set("pinned_only", "true");
    const q = qs.toString();
    return request<{ total: number; room_id?: string; messages: Array<Record<string, any>> }>(
      q ? `/api/comms/interoffice/messages?${q}` : "/api/comms/interoffice/messages",
    );
  },
  sendInterofficeMessage: (payload: {
    room_type: "channel" | "dm";
    room_id: string;
    sender_id: string;
    sender_name: string;
    sender_role: string;
    recipient_id?: string | null;
    recipient_name?: string | null;
    client_id?: string | null;
    body: string;
    is_urgent?: boolean;
    sync_to_ehr?: boolean;
  }) =>
    request<{ status: string; message: Record<string, any>; ehr_note_id?: string | null }>(
      "/api/comms/interoffice/messages",
      { method: "POST", body: JSON.stringify(payload) },
    ),
  toggleInterofficePin: (msgId: string) =>
    request<{ id: string; is_pinned: number }>(
      `/api/comms/interoffice/messages/${encodeURIComponent(msgId)}/pin`,
      { method: "PATCH" },
    ),
  deleteInterofficeMessage: (msgId: string) =>
    request<{ status: string; id: string }>(
      `/api/comms/interoffice/messages/${encodeURIComponent(msgId)}`,
      { method: "DELETE" },
    ),

  // Sandata-class EVV Visit Maintenance & Aggregator
  getEvvShifts: (statusFilter?: string, clientId?: string, caregiverId?: string) => {
    const qs = new URLSearchParams();
    if (statusFilter && statusFilter !== "ALL") qs.set("status_filter", statusFilter);
    if (clientId) qs.set("client_id", clientId);
    if (caregiverId) qs.set("caregiver_id", caregiverId);
    const q = qs.toString();
    return request<{
      total: number;
      counts: {
        all: number;
        incomplete: number;
        exception: number;
        verified: number;
        submitted: number;
        omitted: number;
      };
      reason_codes: Record<string, string>;
      sandata_configured?: boolean;
      sandata_env?: string;
      geofence_threshold_ft?: number;
      shifts: Array<Record<string, any>>;
    }>(q ? `/api/evv/shifts?${q}` : "/api/evv/shifts");
  },
  clockInEvv: (payload: {
    client_id: string;
    caregiver_id: string;
    caregiver_name: string;
    lat: number;
    lng: number;
    service_code?: string;
    verification_method?: string;
    gps_accuracy_m?: number;
    device_id?: string;
    device_platform?: string;
    captured_at?: string;
  }) =>
    request<Record<string, any>>("/api/evv/clock-in", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  clockOutEvv: (payload: {
    shift_id: string;
    lat: number;
    lng: number;
    gps_accuracy_m?: number;
    adls_completed: string[];
    notes?: string;
    client_verified?: boolean;
  }) =>
    request<Record<string, any>>("/api/evv/clock-out", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  reconcileEvvVisit: (payload: {
    shift_id: string;
    reason_code: string;
    justification: string;
    adjusted_start_time?: string;
    adjusted_end_time?: string;
    client_verified?: boolean;
    actor?: string;
  }) =>
    request<{ status: string; visit: Record<string, any> }>("/api/evv/reconcile", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  omitEvvVisit: (
    shiftId: string,
    payload: { reason_code: string; justification: string; omit: boolean; actor?: string },
  ) =>
    request<Record<string, any>>(`/api/evv/visits/${encodeURIComponent(shiftId)}/omit`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getSandataPayload: (shiftId: string) =>
    request<{ shift_id: string; spec: string; payload: Record<string, any> }>(
      `/api/evv/visits/${encodeURIComponent(shiftId)}/sandata-payload`,
    ),
  getEvvAudit: (shiftId: string) =>
    request<{ shift_id: string; events: Array<Record<string, any>> }>(
      `/api/evv/visits/${encodeURIComponent(shiftId)}/audit`,
    ),
  syncSandata: () =>
    request<Record<string, any>>("/api/evv/sandata-sync", { method: "POST" }),
  pollSandataStatus: (uuid: string) =>
    request<Record<string, any>>(`/api/evv/sandata-status/${encodeURIComponent(uuid)}`),

  // Address Autocomplete / Geocoding
  suggestAddresses: (q: string, limit = 8) =>
    request<{
      query: string;
      total: number;
      suggestions: Array<{
        label: string;
        street?: string;
        city?: string;
        state?: string;
        zip?: string;
        lat?: number | null;
        lng?: number | null;
        source?: string;
      }>;
    }>(`/api/geocoding/suggest?q=${encodeURIComponent(q)}&limit=${limit}`),

  // Unified Name Autocomplete (Clients, Staff/PCWs, Contacts)
  suggestNames: (q: string, entityTypes?: string, limit = 10) => {
    const qs = new URLSearchParams({ q, limit: String(limit) });
    if (entityTypes) qs.set("entity_types", entityTypes);
    return request<{
      query: string;
      total: number;
      suggestions: Array<{
        entity_type: "client" | "staff" | "contact";
        id: string;
        name: string;
        subtitle: string;
        email: string;
        phone: string;
        fax: string;
        address: string;
      }>;
    }>(`/api/contacts/suggest-names?${qs.toString()}`);
  },

  // PCW Onboarding & Credentialing (Background Checks, I-9, W-4/W-2, e-Signatures)
  getStaffOnboarding: (staffId: string) =>
    request<{
      staff_id: string;
      staff_name: string;
      role?: string;
      completion_pct: number;
      completed_count: number;
      required_count: number;
      readiness: "READY_FOR_DISPATCH" | "ONBOARDING_IN_PROGRESS";
      items: Array<Record<string, any>>;
    }>(`/api/hr/staff/${encodeURIComponent(staffId)}/onboarding`),
  signStaffOnboardingItem: (
    staffId: string,
    itemKey: string,
    payload: {
      status: "PENDING" | "IN_PROGRESS" | "SUBMITTED" | "VERIFIED" | "SIGNED";
      signed_by: string;
      notes?: string;
      expires_at?: string;
    },
  ) =>
    request<{ status: string; item: Record<string, any> }>(
      `/api/hr/staff/${encodeURIComponent(staffId)}/onboarding/${encodeURIComponent(itemKey)}/sign`,
      { method: "POST", body: JSON.stringify(payload) },
    ),

  // Client & PCW File Browser (Document Vault)
  browseVaultFiles: (entityType?: "client" | "staff", entityId?: string, search?: string) => {
    const qs = new URLSearchParams();
    if (entityType) qs.set("entity_type", entityType);
    if (entityId) qs.set("entity_id", entityId);
    if (search) qs.set("search", search);
    const q = qs.toString();
    return request<{
      total: number;
      files: Array<Record<string, any>>;
      client_folders: Array<{ id: string; name: string; medicaid_id?: string }>;
      staff_folders: Array<{ id: string; name: string; role?: string }>;
    }>(q ? `/api/vault/browse?${q}` : "/api/vault/browse");
  },
  uploadVaultFile: (payload: {
    client_id: string;
    entity_type: "client" | "staff";
    title: string;
    category: string;
    file_size_bytes?: number;
    file_data_base64?: string;
  }) =>
    request<Record<string, any>>("/api/vault/upload", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteVaultFile: (docId: string) =>
    request<{ status: string; id: string }>(`/api/vault/documents/${encodeURIComponent(docId)}`, {
      method: "DELETE",
    }),

  // ICD-10 Search & Lookup
  searchIcd10: (q: string, maxResults = 10) =>
    request<Record<string, any>>(
      `/api/icd10/search?q=${encodeURIComponent(q)}&max_results=${maxResults}`,
    ),
  lookupIcd10: (code: string) =>
    request<Record<string, any>>(`/api/icd10/lookup/${encodeURIComponent(code)}`),

  // OIG LEIE & SAM.gov Exclusions
  getLeieStatus: () => request<Record<string, any>>("/api/exclusions/leie/status"),
  syncLeie: () => request<Record<string, any>>("/api/exclusions/leie/sync", { method: "POST" }),
  searchLeie: (lastName?: string, firstName?: string, npi?: string) => {
    const qs = new URLSearchParams();
    if (lastName) qs.set("last_name", lastName);
    if (firstName) qs.set("first_name", firstName);
    if (npi) qs.set("npi", npi);
    return request<Record<string, any>>(`/api/exclusions/leie/search?${qs.toString()}`);
  },
  searchSam: (name: string) =>
    request<Record<string, any>>(`/api/exclusions/sam/search?name=${encodeURIComponent(name)}`),
  screenExclusion: (payload: { first_name: string; last_name: string; dob?: string }) =>
    request<Record<string, any>>("/api/exclusions/screen", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // RN/LPN Licensure & Nursys
  listLicensure: () => request<Record<string, any>>("/api/licensure/"),
  getNursysStatus: () => request<Record<string, any>>("/api/licensure/nursys/status"),
  verifyLicensure: (payload: {
    staff_name: string;
    license_type: string;
    license_number?: string;
    license_state?: string;
    status: string;
    verified_by: string;
    expiration_date?: string;
    staff_id?: string;
    notes?: string;
  }) =>
    request<Record<string, any>>("/api/licensure/verify", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Tokenized ROI e-Signature Links
  listRoiRequests: (clientId?: string) =>
    request<Record<string, any>>(
      clientId ? `/api/roi-esign/requests?client_id=${encodeURIComponent(clientId)}` : "/api/roi-esign/requests",
    ),
  createRoiRequest: (payload: {
    client_id?: string;
    recipient_name: string;
    recipient_email?: string;
    recipient_phone?: string;
    role?: string;
    form_type?: string;
  }) =>
    request<Record<string, any>>("/api/roi-esign/create", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  verifyRoiToken: (token: string) =>
    request<Record<string, any>>(`/api/roi-esign/verify/${encodeURIComponent(token)}`),
  signRoiToken: (token: string, signatureSvg: string) =>
    request<Record<string, any>>(`/api/roi-esign/sign/${encodeURIComponent(token)}`, {
      method: "POST",
      body: JSON.stringify({ signature_svg: signatureSvg }),
    }),

  // Care Maximizer, Referrals 270/271 & Payer Contracts
  getCareMaximizerQuestions: () => request<Record<string, any>>("/api/care-maximizer/questions"),
  calculateCareMaximizer: (payload: {
    client_id?: string;
    transfer_level?: string;
    toileting_level?: string;
    mots_level?: string;
    f2f_roi_status?: string;
    additional_notes?: string;
  }) =>
    request<Record<string, any>>("/api/care-maximizer/calculate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listReferrals: (stage?: string) =>
    request<Record<string, any>>(
      stage ? `/api/referrals?stage=${encodeURIComponent(stage)}` : "/api/referrals",
    ),
  createReferral: (payload: {
    name: string;
    dob?: string;
    medicaid_id?: string;
    phone?: string;
    referral_source?: string;
    assigned_rn?: string;
    assigned_pcw?: string;
    weekly_hours?: number;
    stage?: string;
  }) =>
    request<Record<string, any>>("/api/referrals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateReferralStage: (referralId: string, stage: string, notes?: string, overrideReason?: string) =>
    request<Record<string, any>>(`/api/referrals/${encodeURIComponent(referralId)}/stage`, {
      method: "PUT",
      body: JSON.stringify({ stage, notes, override_reason: overrideReason }),
    }),
  updateReferralPARecord: (referralId: string, payload: Record<string, any>) =>
    request<Record<string, any>>(`/api/referrals/${encodeURIComponent(referralId)}/pa-record`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  verifyReferral271: (referralId: string) =>
    request<Record<string, any>>(`/api/referrals/${encodeURIComponent(referralId)}/verify-271`, {
      method: "POST",
    }),
  getReferralX12: (referralId: string) =>
    request<Record<string, any>>(`/api/referrals/${encodeURIComponent(referralId)}/x12`),
  getPayerContracts: () => request<Record<string, any>>("/api/crm/payer-contracts"),

  // Client Portal & Field PCW / RN Apps
  getClientPortalView: (clientId: string) =>
    request<Record<string, any>>(`/api/client/portal-view/${encodeURIComponent(clientId)}`),
  clientMessageCareTeam: (payload: {
    client_id: string;
    sender_name: string;
    subject: string;
    message_text: string;
  }) =>
    request<Record<string, any>>("/api/client/message-care-team", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  clientSignConsent: (payload: {
    client_id: string;
    signer_name: string;
    form_id?: string;
    signature_data: string;
  }) =>
    request<Record<string, any>>("/api/client/sign-consent", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getFieldPcwShifts: (caregiverName?: string) =>
    request<Record<string, any>>(
      caregiverName
        ? `/api/field/pcw/my-shifts?caregiver_name=${encodeURIComponent(caregiverName)}`
        : "/api/field/pcw/my-shifts",
    ),
  getFieldPcwCarePlan: (clientId: string) =>
    request<Record<string, any>>(`/api/field/pcw/client-care-plan/${encodeURIComponent(clientId)}`),
  syncFieldPcwOffline: (payload: {
    caregiver_id: string;
    queued_punches: Array<Record<string, any>>;
    enclave_reason_code?: string;
  }) =>
    request<Record<string, any>>("/api/field/pcw/offline-queue-sync", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getFieldRnClients: (rnName?: string) =>
    request<Record<string, any>>(
      rnName
        ? `/api/field/rn/assigned-clients?rn_name=${encodeURIComponent(rnName)}`
        : "/api/field/rn/assigned-clients",
    ),
  submitFieldRnSupervisory: (payload: {
    client_id: string;
    rn_name: string;
    pcw_observed?: string;
    pcw_competency_evaluated?: boolean;
    care_plan_reviewed?: boolean;
    clinical_notes: string;
    vitals_bp?: string;
  }) =>
    request<Record<string, any>>("/api/field/rn/supervisory-visit", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // System Admin, Audit Logs, Backups & Gateway Tests
  getSystemStats: () => request<Record<string, any>>("/api/system/stats"),
  getSystemAuditLogs: (limit = 50) =>
    request<Record<string, any>>(`/api/system/audit-logs?limit=${limit}`),
  triggerSystemBackup: () =>
    request<Record<string, any>>("/api/system/backup", { method: "POST" }),
  testSmtpGateway: (payload?: Record<string, any>) =>
    request<Record<string, any>>("/api/comms/smtp/test", {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),
  testVoipGateway: (payload?: Record<string, any>) =>
    request<Record<string, any>>("/api/comms/voip/test", {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),

  // Auth & RBAC (Auth0 is the only identity broker; see /api/auth/oauth/*/authorize)
  listAuthUsers: () => request<{ users: Array<Record<string, any>> }>("/api/auth/users"),

  // Agency Profile & Integration Settings (SRFax, SMTP, VoIP, Sandata, Clearinghouse)
  getAgencySettings: () =>
    request<{
      profile: Record<string, any>;
      integrations: Record<string, any>;
      vendor_readiness: Array<Record<string, any>>;
    }>("/api/agency-settings"),
  updateAgencyProfile: (payload: Record<string, any>) =>
    request<Record<string, any>>("/api/agency-settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  updateIntegrationsConfig: (payload: Record<string, any>) =>
    request<Record<string, any>>("/api/agency-settings/integrations", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  // Master Shift Scheduler & Payroll
  listSchedule: (status?: string) =>
    request<{ total: number; open_shifts: number; shifts: Array<Record<string, any>> }>(
      status && status !== "ALL"
        ? `/api/operations/schedule?status=${encodeURIComponent(status)}`
        : "/api/operations/schedule",
    ),
  createScheduledShift: (payload: {
    client_id: string;
    staff_id?: string | null;
    shift_date: string;
    start_time: string;
    end_time: string;
    service_code?: string;
    recurrence?: string;
    notes?: string;
  }) =>
    request<Record<string, any>>("/api/operations/schedule", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  broadcastOpenShift: (shiftId: string) =>
    request<Record<string, any>>(`/api/operations/schedule/${encodeURIComponent(shiftId)}/broadcast`, {
      method: "POST",
    }),
  getPayrollSummary: () =>
    request<{
      pay_period: string;
      total_regular_hours: number;
      total_overtime_hours: number;
      total_gross_payout: number;
      employees: Array<Record<string, any>>;
    }>("/api/operations/payroll"),

  // 835 ERA Remittance, A/R Aging & Incident/Grievance Reporting
  getEraAndAging: () =>
    request<{
      total_posted_era: number;
      ar_aging: { "0_30": number; "31_60": number; "61_90": number; "90_plus": number };
      remittances: Array<Record<string, any>>;
      claims: Array<Record<string, any>>;
    }>("/api/revenue-safety/era"),
  postEraRemittance: (payload: {
    claim_id: string;
    payer_name: string;
    check_eft_number: string;
    billed_amount: number;
    paid_amount: number;
    carc_code?: string;
    rarc_code?: string;
  }) =>
    request<Record<string, any>>("/api/revenue-safety/era", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listIncidents: () =>
    request<{ total: number; open_count: number; incidents: Array<Record<string, any>> }>(
      "/api/revenue-safety/incidents",
    ),
  createIncident: (payload: {
    client_id: string;
    staff_id?: string | null;
    incident_type: string;
    severity: "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
    description: string;
    immediate_action?: string;
    dhs_reportable?: boolean;
  }) =>
    request<Record<string, any>>("/api/revenue-safety/incidents", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  resolveIncident: (incidentId: string) =>
    request<Record<string, any>>(`/api/revenue-safety/incidents/${encodeURIComponent(incidentId)}/resolve`, {
      method: "POST",
    }),

  // Assessments & Goal Banks
  listAssessments: (clientId?: string) =>
    request<{ status: string; count: number; assessments: Array<Record<string, any>> }>(
      clientId && clientId !== "all"
        ? `/api/assessments?client_id=${encodeURIComponent(clientId)}`
        : "/api/assessments",
    ),
  createAssessment: (payload: {
    client_id: string;
    client_name: string;
    assessment_type?: string;
    assessor_name?: string;
    date_conducted: string;
    goals?: Array<Record<string, any>>;
  }) =>
    request<{ status: string; assessment: Record<string, any>; message: string }>(
      "/api/assessments",
      { method: "POST", body: JSON.stringify(payload) },
    ),
  listGoalBanks: (category?: string) =>
    request<{ status: string; count: number; goal_banks: Array<Record<string, any>> }>(
      category
        ? `/api/assessments/goal-banks?category=${encodeURIComponent(category)}`
        : "/api/assessments/goal-banks",
    ),

  // Supervision & QA Center
  getSupervisionRatios: () =>
    request<{
      status: string;
      overall_agency_ratio_pct: number;
      is_agency_compliant: boolean;
      supervisees: Array<Record<string, any>>;
    }>("/api/qa/supervision-ratios"),
  getQaAuditChecklist: () =>
    request<{
      status: string;
      timestamp: string;
      summary: { total_audited_encounters: number; flagged_issues: number; clean_encounters_pct: number };
      flags: Array<Record<string, any>>;
    }>("/api/qa/audit-checklist"),

  // Background Clearances & WI DOJ BID Gate
  listBackgroundClearances: () =>
    request<{ total: number; clearances: Array<Record<string, any>> }>("/api/background/clearances"),
  orderBidCheck: (payload: { staff_name: string; role?: string; dob?: string; ssn_last4?: string }) =>
    request<Record<string, any>>("/api/background/order-bid", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Split-Rate Payroll Timesheets & CSV Export
  listPayrollTimesheets: (period?: string) =>
    request<{
      status: string;
      period: string;
      summary: { total_workers: number; total_combined_hours: number; total_gross_payroll: number };
      timesheets: Array<Record<string, any>>;
    }>(period ? `/api/payroll/timesheets?period=${encodeURIComponent(period)}` : "/api/payroll/timesheets"),
  approvePayrollTimesheets: (timesheetIds: string[], approverName = "Administrator") =>
    request<{ status: string; approved_count: number; approved_ids: string[]; message: string }>(
      "/api/payroll/approve",
      {
        method: "POST",
        body: JSON.stringify({ timesheet_ids: timesheetIds, approver_name: approverName }),
      },
    ),
  payrollExportCsvUrl: () => "/api/operations/payroll/export.csv",

  // Calendar Sessions & Driving Time Calculator
  listCalendarSessions: (params?: { date?: string; provider_id?: string; client_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.date) qs.set("date", params.date);
    if (params?.provider_id) qs.set("provider_id", params.provider_id);
    if (params?.client_id) qs.set("client_id", params.client_id);
    const q = qs.toString();
    return request<{ status: string; source?: string; count: number; sessions: Array<Record<string, any>> }>(
      q ? `/api/calendar/sessions?${q}` : "/api/calendar/sessions",
    );
  },
  createCalendarSession: (payload: {
    client_id: string;
    client_name: string;
    provider_id: string;
    provider_name: string;
    service_code?: string;
    date: string;
    start_time: string;
    end_time: string;
    duration_mins?: number;
    location: string;
    adls?: string[];
  }) =>
    request<{ status: string; session: Record<string, any>; message: string }>(
      "/api/calendar/sessions",
      { method: "POST", body: JSON.stringify(payload) },
    ),
  cancelCalendarSession: (
    sessionId: string,
    payload: { reason_code: string; notes?: string; billable_hours_retained?: number },
  ) =>
    request<{ status: string; session_id: string; reason_code: string; message: string }>(
      `/api/calendar/sessions/${encodeURIComponent(sessionId)}/cancel`,
      { method: "POST", body: JSON.stringify(payload) },
    ),
  calculateDrivingTime: (origin: string, destination: string) =>
    request<{
      origin: string;
      destination: string;
      estimated_duration_mins: number;
      estimated_distance_miles: number;
      buffer_suggested_mins: number;
      provider_reimbursement: number;
    }>(
      `/api/calendar/driving-time?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}`,
    ),

  // Governance, Audit Chain Verification & Mongo Status
  getGovernanceStatus: () => request<Record<string, any>>("/api/governance/status"),
  verifyAuditLogChain: () => request<Record<string, any>>("/api/system/audit-logs/verify"),
  getMongoStatus: () => request<Record<string, any>>("/api/system/mongo-status"),

  // Vault Integrity, EHR Similarity, Billing KPIs/Shifts, PCST Gateway, NPI Verify, Licensure & Fax Status
  verifyVaultIntegrity: (clientId?: string) =>
    request<{
      status: string;
      files_checked: number;
      checksum_anomalies: number;
      integrity_ratio: number;
      ledger_state: string;
      verified_at: string;
    }>(
      clientId
        ? `/api/vault/verify-integrity?client_id=${encodeURIComponent(clientId)}`
        : "/api/vault/verify-integrity",
      { method: "POST" },
    ),
  getEhrSimilarityReport: (threshold = 0.82) =>
    request<Record<string, any>>(`/api/ehr/reports/similarity?threshold=${threshold}`),
  getBillingKpis: () => request<Record<string, any>>("/api/billing/kpis"),
  listBillableShifts: (clientId?: string) =>
    request<{ total: number; shifts: Array<Record<string, any>> }>(
      clientId
        ? `/api/billing/billable-shifts?client_id=${encodeURIComponent(clientId)}`
        : "/api/billing/billable-shifts",
    ),
  createClaim: (payload: {
    client_id: string;
    payer_id?: string;
    evv_shift_ids?: string[];
    service_date?: string;
    service_code?: string;
    units?: number;
    rate?: number;
  }) =>
    request<Record<string, any>>("/api/billing/claims", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getPcstGatewayStatus: () =>
    request<{
      gateway_url: string;
      fsia_url: string;
      server_playwright: string;
      reason: string;
      companion: string;
      human_gates: string[];
    }>("/api/pcst/gateway/status"),
  verifyNpi: (npi: string) =>
    request<{
      npi: string;
      is_valid_format: boolean;
      is_luhn_valid: boolean;
      in_wisconsin_registry: boolean;
      provider_name: string | null;
      status: string;
    }>(`/api/npi/verify?npi=${encodeURIComponent(npi)}`, { method: "POST" }),
  getStaffLicensure: (staffId: string) =>
    request<Record<string, any>>(`/api/licensure/staff/${encodeURIComponent(staffId)}`),
  getFaxStatus: (faxDetailsId: string) =>
    request<Record<string, any>>(`/api/comms/fax/status/${encodeURIComponent(faxDetailsId)}`),

  // Persistent AI Agents & Context Memory (MongoDB Atlas)
  listPersistentAgents: () =>
    request<{
      status: string;
      database: string;
      total: number;
      agents: Array<Record<string, any>>;
      agent_engine_atlas?: Record<string, any>;
    }>("/api/agents"),
  listAgentSessions: (agentId: string, clientScope?: string) => {
    const qs = clientScope ? `?client_scope=${encodeURIComponent(clientScope)}` : "";
    return request<{ status: string; agent_id: string; total: number; sessions: Array<Record<string, any>> }>(
      `/api/agents/${encodeURIComponent(agentId)}/sessions${qs}`,
    );
  },
  getAgentSession: (agentId: string, sessionId: string) =>
    request<{
      status: string;
      agent_id: string;
      session_id: string;
      session: Record<string, any> | null;
      total_messages: number;
      messages: Array<Record<string, any>>;
    }>(`/api/agents/${encodeURIComponent(agentId)}/sessions/${encodeURIComponent(sessionId)}`),
  listAgentContext: (agentId: string, clientScope = "ALL") =>
    request<{
      status: string;
      agent_id: string;
      access_boundary: string;
      client_scope: string;
      total: number;
      memories: Array<Record<string, any>>;
    }>(`/api/agents/${encodeURIComponent(agentId)}/context?client_scope=${encodeURIComponent(clientScope)}`),
  createAgentContext: (
    agentId: string,
    payload: {
      title: string;
      content: string;
      client_scope?: string;
      category?: string;
      importance?: string;
    },
  ) =>
    request<{ status: string; database: string; memory: Record<string, any> }>(
      `/api/agents/${encodeURIComponent(agentId)}/context`,
      { method: "POST", body: JSON.stringify(payload) },
    ),
  deleteAgentContext: (agentId: string, memoryId: string) =>
    request<{ status: string; agent_id: string; id: string }>(
      `/api/agents/${encodeURIComponent(agentId)}/context/${encodeURIComponent(memoryId)}`,
      { method: "DELETE" },
    ),
};
