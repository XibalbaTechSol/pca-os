/**
 * Client for the real Nurse Rachel backend contract
 * (`POST /api/nurse-rachel/chat`, `GET /api/nurse-rachel/status`).
 *
 * Requests are same-origin by default. Point the kiosk at a remote pca-os
 * backend with `VITE_API_BASE_URL` (for example
 * `https://personal-care-agency-os.onrender.com`). In local dev, Vite proxies
 * `/api` to `VITE_API_PROXY_TARGET` (default `http://127.0.0.1:7005`).
 */

export interface AgentInvokeOptions {
  /** Abort the request after this many milliseconds. */
  timeoutMs?: number;
  /** Extra non-PHI UI context sent as `module_context`. */
  context?: Record<string, string>;
  /** Scope key to isolate per-role long-term memory user IDs. */
  scopeKey?: string;
}

export interface AgentHealthStatus {
  online: boolean;
  component?: string;
  version?: string;
  activeExecutions?: number;
}

interface ChatResponse {
  status?: string;
  reply?: string | null;
  detail?: string | null;
  session_id?: string;
  agent_id?: string;
  client_scope?: string;
  mongodb_persisted?: boolean;
  memories_applied?: number;
}

const API_BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').replace(/\/+$/, '');
const CHAT_URL = `${API_BASE_URL}/api/nurse-rachel/chat`;
const STATUS_URL = `${API_BASE_URL}/api/nurse-rachel/status`;

const SESSION_KEY = 'nurse_rachel_agent_session';
const USER_KEY = 'nurse_rachel_agent_user';
const DEFAULT_AGENT_ID = 'nurse-rachel-clinical';
const DEFAULT_TIMEOUT_MS = 3 * 60 * 1000;

function randomId(prefix: string): string {
  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${uuid}`;
}

/** One agent session per browser tab. */
export function getAgentSessionId(): string {
  let id = sessionStorage.getItem(SESSION_KEY);
  if (!id) {
    id = randomId('pca-web');
    sessionStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

/** Start a fresh agent session for the current browser tab. */
export function resetAgentSession(): string {
  const id = randomId('pca-web');
  sessionStorage.setItem(SESSION_KEY, id);
  return id;
}

/** Stable per-browser user id so long-term memory persists across sessions, isolated by role scope. */
export function getAgentUserId(scopeKey?: string): string {
  const storageKey = scopeKey ? `${USER_KEY}_${scopeKey}` : USER_KEY;
  let id = localStorage.getItem(storageKey);
  if (!id) {
    id = randomId(scopeKey ? `user-${scopeKey}` : 'user');
    localStorage.setItem(storageKey, id);
  }
  return id;
}

function buildModuleContext(context?: Record<string, string>): string | null {
  const entries = Object.entries(context ?? {}).filter(([, value]) => Boolean(value));
  if (entries.length === 0) return null;
  return entries.map(([key, value]) => `${key}=${value}`).join(', ');
}

function extractClientScope(context?: Record<string, string>): string {
  const scope = context?.client_scope?.trim();
  return scope && scope.length > 0 ? scope : 'ALL';
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, credentials: 'include', signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error(`Nurse Rachel did not respond within ${Math.round(timeoutMs / 1000)}s.`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** Check whether the Nurse Rachel harness on the pca-os backend is reachable. */
export async function checkNurseRachelHealth(): Promise<AgentHealthStatus> {
  try {
    const response = await fetchWithTimeout(STATUS_URL, {}, 4000);
    if (!response.ok) return { online: false };
    const body = (await response.json()) as {
      status?: string;
      agent?: string;
      harness?: string;
      backend?: string | null;
      agents_count?: number;
    };
    return {
      online: body.status === 'CONFIGURED',
      component: body.agent ?? 'Nurse Rachel',
      version: body.harness,
      activeExecutions: undefined,
    };
  } catch {
    return { online: false };
  }
}

/**
 * Send one message to Nurse Rachel and return her reply.
 *
 * Mirrors the `ChatPayload` contract in
 * `packages/clinical-core/clinical_core/api/routers/nurse_rachel_ai.py`:
 * `message`, `module_context`, `session_id`, `user_id`, `agent_id`,
 * `client_scope`.
 */
export async function sendToNurseRachel(
  message: string,
  options: AgentInvokeOptions = {},
): Promise<string> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const payload = {
    message,
    module_context: buildModuleContext(options.context),
    session_id: getAgentSessionId(),
    user_id: getAgentUserId(options.scopeKey),
    agent_id: DEFAULT_AGENT_ID,
    client_scope: extractClientScope(options.context),
  };

  const response = await fetchWithTimeout(
    CHAT_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    timeoutMs,
  );

  if (!response.ok) {
    throw new Error(`Nurse Rachel request failed (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as ChatResponse;
  const reply = typeof data.reply === 'string' ? data.reply.trim() : '';
  if (reply) return reply;
  if (data.detail) throw new Error(data.detail);
  throw new Error(`Nurse Rachel returned no answer (status: ${data.status ?? 'unknown'}).`);
}
