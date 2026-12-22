import { Check, FileSignature, RotateCcw } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import type { ESignItem } from "@/lib/api";

/**
 * Interactive Nurse Tasks card.
 *
 * Checking a task off is a local "done / dismissed on this device" marker
 * persisted in localStorage — it is NOT a signature and does not change the
 * document's e-sign status on the server. Signing still happens through the
 * PDF signer flow (click the task or SIGN).
 */
const STORAGE_KEY = "pca-nurse-tasks-checked-v1";

function loadChecked(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch {
    /* storage unavailable — fall back to in-memory only */
  }
  return {};
}

interface NurseTasksCardProps {
  tasks: ESignItem[];
  onSign: (doc: ESignItem) => void;
  onOpenClient?: (clientId: string) => void;
  className?: string;
}

export default function NurseTasksCard({
  tasks,
  onSign,
  onOpenClient,
  className = "",
}: NurseTasksCardProps) {
  const [checked, setChecked] = useState<Record<string, string>>({});
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    setChecked(loadChecked());
  }, []);

  const persist = (next: Record<string, string>) => {
    setChecked(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* keep in-memory state */
    }
  };

  const toggle = (doc: ESignItem) => {
    const next = { ...checked };
    if (next[doc.id]) {
      delete next[doc.id];
    } else {
      next[doc.id] = new Date().toISOString();
    }
    persist(next);
  };

  const { open, done } = useMemo(() => {
    const openList = tasks.filter((t) => !checked[t.id]);
    const doneList = tasks.filter((t) => checked[t.id]);
    return { open: openList, done: doneList };
  }, [tasks, checked]);

  const visible = showCompleted ? [...open, ...done] : open;
  const total = tasks.length;
  const pct = total === 0 ? 100 : Math.round((done.length / total) * 100);

  return (
    <section
      aria-label="Nurse Tasks"
      className={`flex min-h-0 flex-col border border-[#3e4850] bg-[#1d2024] ${className}`}
    >
      <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
        <div className="flex items-center gap-2">
          <FileSignature className="h-4 w-4 text-[#4fdbc8]" />
          <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
            Nurse Tasks
          </h2>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-[#88929b]">
          {open.length} OPEN{done.length > 0 ? ` · ${done.length} DONE` : ""}
        </span>
      </div>

      {total > 0 && (
        <div className="border-b border-[#3e4850] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <div
              className="h-1.5 flex-1 overflow-hidden bg-[#0b0e12]"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Tasks checked off"
            >
              <div
                className="h-full bg-[#4fdbc8] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#bec8d2]">
              {done.length}/{total}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-[#88929b]">
            Check off = done on this device only. It does not sign the document —
            click a task to open the signer.
          </p>
        </div>
      )}

      <div className="min-h-0 flex-1 divide-y divide-[#3e4850] overflow-y-auto">
        {visible.length === 0 ? (
          <div className="p-4 text-[13px] text-[#bec8d2]">
            {total === 0
              ? "No open signature tasks."
              : "All tasks checked off. Nice work."}
          </div>
        ) : (
          visible.map((doc) => {
            const isDone = Boolean(checked[doc.id]);
            return (
              <div
                key={doc.id}
                className={`flex items-start gap-3 p-3.5 transition-colors hover:bg-[#272a2f] ${
                  isDone ? "opacity-60" : ""
                }`}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isDone}
                  aria-label={
                    isDone
                      ? `Mark ${doc.form_number} not done`
                      : `Check off ${doc.form_number} for ${doc.client_name}`
                  }
                  title={isDone ? "Undo check-off" : "Check off (this device only)"}
                  onClick={() => toggle(doc)}
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border transition-colors focus:outline-none focus:ring-2 focus:ring-[#4fdbc8]/60 ${
                    isDone
                      ? "border-[#4fdbc8] bg-[#4fdbc8] text-[#00382f]"
                      : "border-[#3e4850] bg-[#0b0e12] text-transparent hover:border-[#4fdbc8]"
                  }`}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSign(doc)}
                    title="Open in PDF signer"
                    className={`block w-full truncate text-left text-[13px] font-medium transition-colors hover:text-[#7bd0ff] focus:outline-none focus:ring-2 focus:ring-[#7bd0ff]/50 ${
                      isDone
                        ? "text-[#88929b] line-through decoration-[#4fdbc8]/70"
                        : "text-[#e1e2e8]"
                    }`}
                  >
                    {doc.form_number} · {doc.title}
                  </button>
                  <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-[#88929b]">
                    {doc.client_id && onOpenClient ? (
                      <button
                        type="button"
                        onClick={() => onOpenClient(doc.client_id as string)}
                        title="Open client chart"
                        className="truncate text-left hover:text-[#7bd0ff] hover:underline"
                      >
                        {doc.client_name} · {doc.signer_role}
                      </button>
                    ) : (
                      <span className="truncate">
                        {doc.client_name} · {doc.signer_role}
                      </span>
                    )}
                    {isDone ? (
                      <button
                        type="button"
                        onClick={() => toggle(doc)}
                        className="inline-flex shrink-0 items-center gap-1 text-[#bec8d2] hover:text-[#e1e2e8]"
                      >
                        <RotateCcw className="h-3 w-3" /> UNDO
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSign(doc)}
                        className="shrink-0 font-semibold text-[#7bd0ff] hover:underline"
                      >
                        SIGN →
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {done.length > 0 && (
        <div className="border-t border-[#3e4850] px-4 py-2">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            aria-expanded={showCompleted}
            className="font-mono text-[11px] text-[#bec8d2] hover:text-[#e1e2e8]"
          >
            {showCompleted ? "Hide" : "Show"} {done.length} checked-off
          </button>
        </div>
      )}
    </section>
  );
}
