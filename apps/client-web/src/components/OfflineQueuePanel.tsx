import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  RefreshCw,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { useOfflineQueue } from '../hooks/useOfflineQueue';
import type { MutationStatus } from '../services/offlineQueue';

const STATUS_STYLES: Record<MutationStatus, string> = {
  PENDING: 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]',
  SYNCED: 'bg-[#ECFDF3] text-[#027A48] border-[#A6F4C5]',
  FAILED: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
};

const STATUS_ICONS: Record<MutationStatus, typeof CheckCircle2> = {
  PENDING: UploadCloud,
  SYNCED: CheckCircle2,
  FAILED: XCircle,
};

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

/**
 * Surfaces every queued write with its real state. PENDING entries are
 * explicitly "not yet synced"; FAILED entries keep the server's message until
 * the user retries or dismisses them.
 */
export function OfflineQueuePanel() {
  const {
    items,
    pendingCount,
    failedCount,
    syncedCount,
    online,
    replaying,
    replay,
    retry,
    dismiss,
    clearSynced,
  } = useOfflineQueue();

  if (items.length === 0 && online) return null;

  return (
    <section className="bg-white border border-[#EAECF0] rounded-xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
              online
                ? 'bg-[#EFF8FF] text-[#1570EF] border-[#D1E9FF]'
                : 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]'
            }`}
          >
            {online ? <UploadCloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#101828]">Offline write queue</h2>
            <p className="text-[11px] text-[#667085]">
              {online ? 'Online' : 'Offline — writes are held on this device'} · {pendingCount} pending ·{' '}
              {failedCount} failed · {syncedCount} synced
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => void replay()}
              disabled={replaying || !online}
              className="h-8 px-3 rounded-lg bg-[#1570EF] hover:bg-[#2E90FA] disabled:bg-[#F2F4F7] disabled:text-[#98A2B3] text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${replaying ? 'animate-spin' : ''}`} />
              Retry all
            </button>
          )}
          {syncedCount > 0 && (
            <button
              type="button"
              onClick={clearSynced}
              className="h-8 px-3 rounded-lg bg-white hover:bg-[#F9FAFB] text-[#475467] border border-[#D0D5DD] text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear synced
            </button>
          )}
        </div>
      </div>

      {!online && (
        <div className="rounded-lg border border-[#FEDF89] bg-[#FFFAEB] px-3 py-2 text-[11px] text-[#B54708] flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          The API is unreachable. Writes below will replay in order when the connection returns.
        </div>
      )}

      <ul className="space-y-2">
        {items.map((item) => {
          const Icon = STATUS_ICONS[item.status];
          return (
            <li
              key={item.id}
              className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className="w-3.5 h-3.5 shrink-0 text-[#475467]" />
                  <span className="font-medium text-[#101828] truncate">{item.label}</span>
                  <span
                    className={`shrink-0 text-[10px] font-semibold uppercase tracking-wide border rounded-full px-1.5 py-0.5 ${STATUS_STYLES[item.status]}`}
                  >
                    {item.status}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] font-mono text-[#667085]">
                    {formatTime(item.createdAt)}
                    {item.attempts > 0 ? ` · ${item.attempts} attempt${item.attempts === 1 ? '' : 's'}` : ''}
                  </span>
                  {item.status === 'FAILED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void retry(item.id)}
                        disabled={replaying || !online}
                        className="text-[11px] font-medium text-[#1570EF] hover:text-[#175CD3] disabled:text-[#98A2B3]"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => dismiss(item.id)}
                        className="text-[11px] font-medium text-[#B42318] hover:text-[#912018]"
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[#667085] font-mono">
                <span>{item.method} {item.path}</span>
                <span>key: {item.idempotencyKey.slice(0, 12)}…</span>
              </div>
              {item.lastError && (
                <div
                  className={`mt-1.5 rounded px-2 py-1.5 text-[11px] break-words ${
                    item.status === 'FAILED'
                      ? 'bg-[#FEF3F2] text-[#B42318] border border-[#FECDCA]'
                      : 'bg-[#FFFAEB] text-[#B54708] border border-[#FEDF89]'
                  }`}
                >
                  {item.httpStatus ? `HTTP ${item.httpStatus}: ` : ''}
                  {item.lastError}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
