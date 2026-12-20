/**
 * Client for the Nurse Rachel agent (Atlas Agent Engine).
 *
 * The copilot chat talks to the running agent through its invoke API. By
 * default the request goes to the Vite dev proxy path `/agent-api`, which
 * forwards to the local Agent Engine stack (the orchestration engine behind
 * the playground UI). Point VITE_AGENT_INVOKE_URL at another deployment's
 * invoke endpoint to talk to a deployed agent instead.
 *
 * Session identity:
 * - session_id lives in sessionStorage, so each browser tab is one agent
 *   session (and a new tab proves recall from long-term memory).
 * - user_id is stable per browser in localStorage, so memory persists
 *   across sessions for the same user.
 */

export interface AgentInvokeOptions {
  /** Abort the whole call (including polling) after this many milliseconds. */
  timeoutMs?: number;
  /** Extra non-PHI context forwarded to the agent as part of the message. */
  context?: Record<string, string>;
}

interface InvokeResponse {
  result?: string | null;
  execution_id?: string;
  status?: string;
  error?: string | null;
}

const INVOKE_URL: string =
  (import.meta.env.VITE_AGENT_INVOKE_URL as string | undefined) ?? '/agent-api/api/invoke';
const EXECUTIONS_BASE: string = (import.meta.env.VITE_AGENT_EXECUTIONS_URL as
  | string
  | undefined) ?? '/agent-api/api/v1/executions';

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

/** Stable per-browser user id so long-term memory survives across sessions. */
export function getAgentUserId(): string {
  let id = localStorage.getItem(USER_KEY);
  if (!id) {
    id = randomId('user');
    localStorage.setItem(USER_KEY, id);
  }
  return id;
}

function buildMessage(message: string, context?: Record<string, string>): string {
  const entries = Object.entries(context ?? {}).filter(([, value]) => value);
  if (entries.length === 0) return message;
  const contextLine = entries.map(([key, value]) => `${key}=${value}`).join(', ');
  return `${message}\n\n[UI context: ${contextLine}]`;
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

/**
 * Send one message to Nurse Rachel and return her reply.
 *
 * The invoke call may return before the run finishes (the platform replies
 * with a timeout status plus an execution id); in that case this polls the
 * execution until it completes.
 */
export async function sendToNurseRachel(
  message: string,
  options: AgentInvokeOptions = {},
): Promise<string> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(INVOKE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        message: buildMessage(message, options.context),
        session_id: getAgentSessionId(),
        user_id: getAgentUserId(),
      }),
    });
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
