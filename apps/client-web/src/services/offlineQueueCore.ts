/**
 * Framework-free core of the kiosk offline mutation queue.
 *
 * Kept separate from `offlineQueue.ts` (which wires it to localStorage and
 * fetch) so the FIFO / idempotency / failure semantics can be unit tested
 * without a browser. See `tests/offlineQueueCore.test.ts`.
 */

export type MutationStatus = 'PENDING' | 'SYNCED' | 'FAILED';

export type MutationMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface NewMutation {
  kind: string;
  label: string;
  method: MutationMethod;
  path: string;
  body?: unknown;
}

export interface QueuedMutation extends NewMutation {
  id: string;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
  attempts: number;
  status: MutationStatus;
  lastError?: string;
  httpStatus?: number;
  syncedAt?: string;
}

export interface QueueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type MutationSender = (mutation: QueuedMutation) => Promise<void>;

export interface ReplaySummary {
  attempted: number;
  synced: number;
  failed: number;
  remaining: number;
}

export interface SubmitResult<T> {
  status: 'SENT' | 'QUEUED';
  value?: T;
  item?: QueuedMutation;
}

/** An HTTP failure from a queued replay, carrying the status for triage. */
export class MutationHttpError extends Error {
  readonly status: number;
  readonly body: string;

  constructor(status: number, body: string, message?: string) {
    super(message ?? `Queued request failed (HTTP ${status})`);
    this.name = 'MutationHttpError';
    this.status = status;
    this.body = body;
  }
}

const STORAGE_VERSION = 1;
const MAX_SYNCED_HISTORY = 25;

let idCounter = 0;

export function createIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  idCounter += 1;
  return `mut-${Date.now().toString(36)}-${idCounter}-${Math.random().toString(36).slice(2, 10)}`;
}

export function httpStatusOf(error: unknown): number | undefined {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number') return status;
  }
  return undefined;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error);
}

/**
 * Network failures, timeouts, 408, 429 and 5xx are retryable. A 4xx
 * (including 409 conflicts) is not: it is surfaced and kept for the user.
 */
export function isRetryableError(error: unknown): boolean {
  const status = httpStatusOf(error);
  if (status === undefined) return true;
  return status === 408 || status === 429 || status >= 500;
}

interface PersistedQueue {
  version: number;
  items: QueuedMutation[];
}

export class MutationQueue {
  private storage: QueueStorage;
  private sender: MutationSender;
  private now: () => string;
  private storageKey: string;
  private items: QueuedMutation[] = [];
  private listeners: Set<() => void> = new Set();
  private replaying: Promise<ReplaySummary> | null = null;

  constructor(
    storage: QueueStorage,
    sender: MutationSender,
    options: { storageKey?: string; now?: () => string } = {},
  ) {
    this.storage = storage;
    this.sender = sender;
    this.now = options.now ?? (() => new Date().toISOString());
    this.storageKey = options.storageKey ?? 'pca_client_web_mutation_queue_v1';
    this.load();
  }

  private load(): void {
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as PersistedQueue | QueuedMutation[];
      const items = Array.isArray(parsed) ? parsed : parsed?.items;
      if (!Array.isArray(items)) return;
      this.items = items.filter(
        (item): item is QueuedMutation =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.idempotencyKey === 'string' &&
          typeof item.path === 'string' &&
          (item.status === 'PENDING' || item.status === 'SYNCED' || item.status === 'FAILED'),
      );
    } catch {
      // Corrupt storage must not take the kiosk down; start with a clean queue.
      this.items = [];
    }
  }

  private trimSynced(): void {
    const synced = this.items.filter((item) => item.status === 'SYNCED');
    if (synced.length <= MAX_SYNCED_HISTORY) return;
    const drop = new Set(synced.slice(0, synced.length - MAX_SYNCED_HISTORY).map((item) => item.id));
    this.items = this.items.filter((item) => !drop.has(item.id));
  }

  private persist(): void {
    this.trimSynced();
    const payload: PersistedQueue = { version: STORAGE_VERSION, items: this.items };
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(payload));
    } catch {
      // Quota/disabled storage: the in-memory queue still works this session.
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // A broken subscriber must not break the queue.
      }
    }
  }

  private commit(): void {
    this.persist();
    this.notify();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  list(): QueuedMutation[] {
    return this.items.map((item) => ({ ...item }));
  }

  get(id: string): QueuedMutation | undefined {
    const item = this.items.find((candidate) => candidate.id === id);
    return item ? { ...item } : undefined;
  }

  enqueue(input: NewMutation, idempotencyKey?: string): QueuedMutation {
    const timestamp = this.now();
    const item: QueuedMutation = {
      ...input,
      id: `q-${createIdempotencyKey()}`,
      idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
      createdAt: timestamp,
      updatedAt: timestamp,
      attempts: 0,
      status: 'PENDING',
    };
    this.items.push(item);
    this.commit();
    return { ...item };
  }

  /** Replay PENDING mutations in FIFO order. Never marks an unsent write SYNCED. */
  replay(): Promise<ReplaySummary> {
    if (this.replaying) return this.replaying;
    this.replaying = this.runReplay().finally(() => {
      this.replaying = null;
    });
    return this.replaying;
  }

  private async runReplay(): Promise<ReplaySummary> {
    let attempted = 0;
    let synced = 0;
    let failed = 0;

    for (const snapshot of [...this.items]) {
      if (snapshot.status !== 'PENDING') continue;
      attempted += 1;
      try {
        await this.sender({ ...snapshot });
        const item = this.items.find((candidate) => candidate.id === snapshot.id);
        if (!item) continue;
        const timestamp = this.now();
        item.status = 'SYNCED';
        item.syncedAt = timestamp;
        item.updatedAt = timestamp;
        item.attempts += 1;
        delete item.lastError;
        delete item.httpStatus;
        synced += 1;
        this.commit();
      } catch (error) {
        const item = this.items.find((candidate) => candidate.id === snapshot.id);
        if (!item) continue;
        item.attempts += 1;
        item.updatedAt = this.now();
        item.lastError = errorMessage(error);
        item.httpStatus = httpStatusOf(error);
        if (isRetryableError(error)) {
          // Stay PENDING and stop: later punches may depend on this one.
          this.commit();
          break;
        }
        item.status = 'FAILED';
        failed += 1;
        this.commit();
      }
    }

    return {
      attempted,
      synced,
      failed,
      remaining: this.items.filter((item) => item.status === 'PENDING').length,
    };
  }

  /** Put a FAILED item back in the FIFO and attempt a replay. */
  retry(id: string): Promise<ReplaySummary> {
    const item = this.items.find((candidate) => candidate.id === id);
    if (item && item.status === 'FAILED') {
      item.status = 'PENDING';
      item.updatedAt = this.now();
      this.commit();
    }
    return this.replay();
  }

  /** Explicit user dismissal. PENDING writes can never be dropped this way. */
  dismiss(id: string): boolean {
    const item = this.items.find((candidate) => candidate.id === id);
    if (!item || item.status === 'PENDING') return false;
    this.items = this.items.filter((candidate) => candidate.id !== id);
    this.commit();
    return true;
  }

  clearSynced(): void {
    this.items = this.items.filter((item) => item.status !== 'SYNCED');
    this.commit();
  }
}

/**
 * Attempt a write once with a stable idempotency key; if the API is
 * unreachable, enqueue the same key so a replay cannot create a second write.
 * HTTP 4xx errors are rethrown so the caller surfaces them immediately.
 */
export async function submitOrQueue<T>(
  queue: MutationQueue,
  input: NewMutation,
  send: (idempotencyKey: string) => Promise<T>,
): Promise<SubmitResult<T>> {
  const idempotencyKey = createIdempotencyKey();
  try {
    const value = await send(idempotencyKey);
    return { status: 'SENT', value };
  } catch (error) {
    if (!isRetryableError(error)) throw error;
    // Keep the key the first attempt used so replay is the same logical write.
    const item = queue.enqueue(input, idempotencyKey);
    return { status: 'QUEUED', item };
  }
}
