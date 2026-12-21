/**
 * Unit tests for the offline mutation queue core.
 *
 * Uses Node's built-in test runner with type stripping (Node >= 22.18), so no
 * extra dependency or vitest config is needed:
 *   npm test
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MutationHttpError,
  MutationQueue,
  submitOrQueue,
  type QueueStorage,
  type QueuedMutation,
} from '../src/services/offlineQueueCore.ts';

function memoryStorage(): QueueStorage & { dump: () => string | null } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => map.get('test-queue') ?? null,
  };
}

function fixedClock(): () => string {
  let tick = 0;
  return () => `2026-01-01T00:00:0${tick++}Z`;
}

test('enqueue persists a PENDING mutation with an idempotency key', () => {
  const storage = memoryStorage();
  const queue = new MutationQueue(storage, async () => {}, {
    storageKey: 'test-queue',
    now: fixedClock(),
  });

  const item = queue.enqueue({
    kind: 'vitals',
    label: 'Vitals',
    method: 'POST',
    path: '/api/ehr/c1/vitals',
    body: { heart_rate_bpm: 72 },
  });

  assert.equal(item.status, 'PENDING');
  assert.ok(item.idempotencyKey.length > 0);
  assert.equal(queue.list().length, 1);
  assert.ok(storage.dump()?.includes(item.idempotencyKey));

  // A fresh instance reloads the same queue from storage.
  const reloaded = new MutationQueue(storage, async () => {}, { storageKey: 'test-queue' });
  assert.equal(reloaded.list()[0]?.id, item.id);
  assert.equal(reloaded.list()[0]?.status, 'PENDING');
});

test('replay sends FIFO and only marks SYNCED after the API accepts', async () => {
  const sent: string[] = [];
  const queue = new MutationQueue(memoryStorage(), async (mutation: QueuedMutation) => {
    sent.push(mutation.label);
  }, { now: fixedClock() });

  queue.enqueue({ kind: 'evv', label: 'first', method: 'POST', path: '/a' });
  queue.enqueue({ kind: 'vitals', label: 'second', method: 'POST', path: '/b' });

  assert.equal(queue.list().every((item) => item.status === 'PENDING'), true);
  const summary = await queue.replay();

  assert.deepEqual(sent, ['first', 'second']);
  assert.equal(summary.synced, 2);
  assert.equal(summary.remaining, 0);
  assert.equal(queue.list().every((item) => item.status === 'SYNCED'), true);
});

test('a network failure keeps writes PENDING and stops replay in order', async () => {
  let calls = 0;
  const queue = new MutationQueue(memoryStorage(), async () => {
    calls += 1;
    throw new TypeError('Failed to fetch');
  }, { now: fixedClock() });

  queue.enqueue({ kind: 'evv', label: 'clock-in', method: 'POST', path: '/a' });
  queue.enqueue({ kind: 'evv', label: 'clock-out', method: 'POST', path: '/b' });

  const summary = await queue.replay();

  assert.equal(calls, 1, 'later writes must not jump ahead of a failed one');
  assert.equal(summary.synced, 0);
  assert.equal(summary.remaining, 2);
  assert.equal(queue.list().every((item) => item.status === 'PENDING'), true);
  assert.match(queue.list()[0].lastError ?? '', /Failed to fetch/);
  assert.equal(queue.list()[0].attempts, 1);
});

test('a 409 conflict becomes FAILED and is kept with the server message', async () => {
  const queue = new MutationQueue(memoryStorage(), async () => {
    throw new MutationHttpError(409, 'shift already closed');
  }, { now: fixedClock() });

  queue.enqueue({ kind: 'evv', label: 'clock-out', method: 'POST', path: '/a' });
  const summary = await queue.replay();

  const [item] = queue.list();
  assert.equal(summary.failed, 1);
  assert.equal(item.status, 'FAILED');
  assert.equal(item.httpStatus, 409);
  assert.match(item.lastError ?? '', /HTTP 409/);
  assert.equal(queue.list().length, 1, 'conflicts are never silently dropped');
});

test('retry puts a FAILED item back in FIFO and can succeed', async () => {
  let fail = true;
  const queue = new MutationQueue(memoryStorage(), async () => {
    if (fail) throw new MutationHttpError(400, 'bad payload');
  }, { now: fixedClock() });

  const item = queue.enqueue({ kind: 'message', label: 'msg', method: 'POST', path: '/m' });
  await queue.replay();
  assert.equal(queue.get(item.id)?.status, 'FAILED');

  fail = false;
  await queue.retry(item.id);
  assert.equal(queue.get(item.id)?.status, 'SYNCED');
});

test('submitOrQueue queues on network failure with the key used by the attempt', async () => {
  const queue = new MutationQueue(memoryStorage(), async () => {}, { now: fixedClock() });
  const keys: string[] = [];

  const result = await submitOrQueue(
    queue,
    { kind: 'vitals', label: 'Vitals', method: 'POST', path: '/v' },
    async (key) => {
      keys.push(key);
      throw new TypeError('Failed to fetch');
    },
  );

  assert.equal(result.status, 'QUEUED');
  assert.equal(keys.length, 1);
  assert.equal(result.item?.idempotencyKey, keys[0]);
});

test('submitOrQueue surfaces 4xx instead of queueing it', async () => {
  const queue = new MutationQueue(memoryStorage(), async () => {}, { now: fixedClock() });

  await assert.rejects(
    () =>
      submitOrQueue(
        queue,
        { kind: 'vitals', label: 'Vitals', method: 'POST', path: '/v' },
        async () => {
          throw new MutationHttpError(422, 'invalid vitals');
        },
      ),
    /HTTP 422/,
  );
  assert.equal(queue.list().length, 0);
});
