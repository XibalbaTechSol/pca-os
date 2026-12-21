import { useCallback, useEffect, useState } from 'react';
import { mutationQueue } from '../services/offlineQueue';
import type { MutationStatus, QueuedMutation, ReplaySummary } from '../services/offlineQueue';

export interface OfflineQueueState {
  items: QueuedMutation[];
  pendingCount: number;
  failedCount: number;
  syncedCount: number;
  online: boolean;
  replaying: boolean;
  replay: () => Promise<ReplaySummary>;
  retry: (id: string) => Promise<ReplaySummary>;
  dismiss: (id: string) => void;
  clearSynced: () => void;
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

/**
 * Subscribes the UI to the persisted mutation queue and replays PENDING writes
 * FIFO when the browser comes back online (or when the user presses Retry).
 */
export function useOfflineQueue(): OfflineQueueState {
  const [items, setItems] = useState<QueuedMutation[]>(() => mutationQueue.list());
  const [online, setOnline] = useState<boolean>(isOnline);
  const [replaying, setReplaying] = useState<boolean>(false);

  useEffect(
    () => mutationQueue.subscribe(() => setItems(mutationQueue.list())),
    [],
  );

  const replay = useCallback(async (): Promise<ReplaySummary> => {
    setReplaying(true);
    try {
      return await mutationQueue.replay();
    } finally {
      setReplaying(false);
      setItems(mutationQueue.list());
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      void replay();
    };
    const handleOffline = () => setOnline(false);
    const handleStorage = () => setItems(mutationQueue.list());

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('storage', handleStorage);
    if (isOnline()) void replay();
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('storage', handleStorage);
    };
  }, [replay]);

  const retry = useCallback(
    async (id: string) => {
      setReplaying(true);
      try {
        const summary = await mutationQueue.retry(id);
        return summary;
      } finally {
        setReplaying(false);
        setItems(mutationQueue.list());
      }
    },
    [],
  );

  const dismiss = useCallback((id: string) => {
    mutationQueue.dismiss(id);
    setItems(mutationQueue.list());
  }, []);

  const clearSynced = useCallback(() => {
    mutationQueue.clearSynced();
    setItems(mutationQueue.list());
  }, []);

  const count = (status: MutationStatus) =>
    items.filter((item) => item.status === status).length;

  return {
    items,
    pendingCount: count('PENDING'),
    failedCount: count('FAILED'),
    syncedCount: count('SYNCED'),
    online,
    replaying,
    replay,
    retry,
    dismiss,
    clearSynced,
  };
}
