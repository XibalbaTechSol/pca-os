/**
 * Client for the live Nurse Rachel agent (Atlas Agent Engine).
 *
 * By default requests go through the same-origin proxy path `/agent-api`,
 * forwarding to the local Agent Engine stack (`http://127.0.0.1:3002`).
 * Override with `VITE_AGENT_INVOKE_URL` / `VITE_AGENT_EXECUTIONS_URL` /
 * `VITE_AGENT_HEALTH_URL` when pointing at a remote deployment.
 */

export interface AgentInvokeOptions {
  /** Abort the whole call (including polling) after this many milliseconds. */
  timeoutMs?: number;
  /** Extra non-PHI UI context appended to the user message. */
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

interface InvokeResponse {
  result?: string | null;
  execution_id?: string;
  status?: string;
  error?: string | null;
}

const INVOKE_URL: string =
  (import.meta.env.VITE_AGENT_INVOKE_URL as string | undefined) ?? '/agent-api/api/invoke';
const EXECUTIONS_BASE: string =
  (import.meta.env.VITE_AGENT_EXECUTIONS_URL as string | undefined) ??
  '/agent-api/api/v1/executions';
const HEALTH_URL: string =
  (import.meta.env.VITE_AGENT_HEALTH_URL as string | undefined) ??
  INVOKE_URL.replace(/\/api\/invoke\/?$/, '/api/health');

const SESSION_KEY = 'nurse_rachel_agent_session';
const USER_KEY = 'nurse_rachel_agent_user';

const POLL_INTERVAL_MS = 5000;
const DEFAULT_TIMEOUT_MS = 6 * 60 * 1000;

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

function buildMessage(message: string, context?: Record<string, string>): string {
  const entries = Object.entries(context ?? {}).filter(([, value]) => value);
  if (entries.length === 0) return message;
  const contextLine = entries.map(([key, value]) => `${key}=${value}`).join(', ');
  return `${message}\n\n[UI context: ${contextLine}]`;
}

/** Check whether the Nurse Rachel Agent Engine orchestration endpoint is reachable. */
export async function checkNurseRachelHealth(): Promise<AgentHealthStatus> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(HEALTH_URL, { signal: controller.signal });
    if (!response.ok) return { online: false };
    const body = (await response.json()) as {
      status?: string;
      component?: string;
      version?: string;
      details?: { active_executions?: number };
    };
    return {
      online: body.status === 'ok',
      component: body.component,
      version: body.version,
      activeExecutions: body.details?.active_executions,
    };
  } catch {
    return { online: false };
  } finally {
    clearTimeout(timer);
  }
}

async function pollExecution(
  executionId: string,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (signal.aborted) throw new Error('Agent call cancelled.');
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    const response = await fetch(`${EXECUTIONS_BASE}/${encodeURIComponent(executionId)}`, {
      signal,
    });
    if (!response.ok) continue;
    const body = (await response.json()) as {
      execution?: { status?: string; result?: string | null; error?: string | null };
    };
    const execution = body.execution;
    if (!execution) continue;
    if (execution.status === 'completed' && execution.result) return execution.result;
    if (execution.status === 'failed' || execution.status === 'error') {
      throw new Error(execution.error ?? 'The agent run failed.');
    }
  }
  throw new Error('The agent is still working. Try again in a moment.');
}

async function postInvoke(
  body: string,
  signal: AbortSignal,
): Promise<Response> {
  return fetch(INVOKE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body,
  });
}

/**
 * Send one message to Nurse Rachel and return her reply.
 *
 * Handles HTTP 409 (session busy) with one short retry, and polls the
 * execution endpoint when the platform replies before completion.
 */
export async function sendToNurseRachel(
  message: string,
  options: AgentInvokeOptions = {},
): Promise<string> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const payload = JSON.stringify({
    message: buildMessage(message, options.context),
    session_id: getAgentSessionId(),
    user_id: getAgentUserId(options.scopeKey),
  });

  try {
    let response = await postInvoke(payload, controller.signal);

    if (response.status === 409) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      if (controller.signal.aborted) {
        throw new Error('A previous request is still running in this session. Please wait a moment.');
      }
      response = await postInvoke(payload, controller.signal);
      if (response.status === 409) {
        throw new Error('A previous request is still running in this session. Please wait a moment.');
      }
    }

    if (!response.ok) {
      throw new Error(`Agent invoke failed (HTTP ${response.status}).`);
    }

    const data = (await response.json()) as InvokeResponse;
    if (data.result) return data.result;
    if (data.execution_id && data.status !== 'completed') {
      return await pollExecution(data.execution_id, controller.signal, timeoutMs);
    }
    throw new Error(data.error ?? 'The agent returned no answer.');
  } finally {
    clearTimeout(timer);
  }
}
