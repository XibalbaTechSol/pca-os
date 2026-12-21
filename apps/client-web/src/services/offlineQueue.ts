/**
 * Browser wiring for the offline mutation queue.
 *
 * State-changing kiosk writes (vitals, EVV punches, care-team messages) are
 * attempted once with an `Idempotency-Key`; when the API is unreachable they
 * are persisted in localStorage and replayed FIFO on reconnect or explicit
 * retry. A queued write is never presented as synced: entries stay PENDING
 * until the API answers, and 4xx/conflict responses become FAILED entries that
 * are kept (with the server message) until the user retries or dismisses them.
 *
 * No auth token is stored here, only the queued request payloads; the session
 * itself stays in the backend's HttpOnly cookie.
 */

import { apiUrl } from './clinicalApi';
import {
  MutationHttpError,
  MutationQueue,
  type MutationMethod,
  type MutationSender,
  type QueueStorage,
  type QueuedMutation,
} from './offlineQueueCore';

const STORAGE_KEY = 'pca_client_web_mutation_queue_v1';
const REQUEST_TIMEOUT_MS = 15000;

function memoryStorage(): QueueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function browserStorage(): QueueStorage {
  if (typeof window === 'undefined') return memoryStorage();
  try {
    const storage = window.localStorage;
    const probe = '__pca_queue_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return memoryStorage();
  }
}

async function sendQueuedMutation(mutation: QueuedMutation): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(apiUrl(mutation.path), {
      method: mutation.method as MutationMethod,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(mutation.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        'Idempotency-Key': mutation.idempotencyKey,
      },
      body: mutation.body !== undefined ? JSON.stringify(mutation.body) : undefined,
    });
    const text = await response.text();
    if (!response.ok) {
      throw new MutationHttpError(
        response.status,
        text,
        `Queued ${mutation.kind} write failed (HTTP ${response.status})`,
      );
    }
  } finally {
    clearTimeout(timer);
  }
}

const sender: MutationSender = sendQueuedMutation;

export const mutationQueue = new MutationQueue(browserStorage(), sender, {
  storageKey: STORAGE_KEY,
});

export { MutationHttpError, isRetryableError, submitOrQueue } from './offlineQueueCore';
export type {
  MutationStatus,
  NewMutation,
  QueuedMutation,
  ReplaySummary,
  SubmitResult,
} from './offlineQueueCore';
