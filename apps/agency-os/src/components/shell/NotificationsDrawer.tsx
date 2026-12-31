import { ArrowRight, BellOff, Check, RefreshCw, ShieldAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { EmptyState, SlideOverDrawer, StatusPill } from "@/components/ui/ClinicalStates";
import { api } from "@/lib/api";
import { useAgencyStore, type AgencyView } from "@/store/agencyStore";

export interface NotificationAlert {
  id: string;
  category: "Critical" | "Clinical" | "EVV & Billing";
  title: string;
  detail: string;
  targetView: AgencyView;
  actionLabel: string;
}

export interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  onCountChange?: (count: number) => void;
}

export default function NotificationsDrawer({
  open,
  onClose,
  onCountChange,
}: NotificationsDrawerProps) {
  const { dashboard, setActiveView } = useAgencyStore();
  const [qaFlags, setQaFlags] = useState<Array<Record<string, any>>>([]);
  const [loadingQa, setLoadingQa] = useState(false);
  const [filter, setFilter] = useState<"All" | "Critical" | "Clinical" | "EVV & Billing">("All");
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());

  const loadQa = async () => {
    setLoadingQa(true);
    try {
      const res = await api.getQaAuditChecklist();
      setQaFlags(res.flags ?? []);
    } catch {
      setQaFlags([]);
    } finally {
      setLoadingQa(false);
    }
  };

  useEffect(() => {
    if (open) void loadQa();
  }, [open]);

  const alerts = useMemo<NotificationAlert[]>(() => {
    const out: NotificationAlert[] = [];
    for (const r of (dashboard?.sixty_day_recerts ?? []).filter((x) => x.urgency !== "ON_TRACK")) {
      out.push({
        id: `recert-${r.client_name}-${r.due_date}`,
        category: r.urgency === "OVERDUE" ? "Critical" : "Clinical",
        title: `${r.client_name} · 60-Day RN Clock`,
        detail: `${r.urgency === "OVERDUE" ? "Overdue" : `${r.days_remaining}d left`} · Due ${r.due_date}`,
        targetView: "sixty-day",
        actionLabel: "Open 60-Day",
      });
    }
    const evvExceptions = (dashboard?.evv_shifts ?? []).filter(
      (s) =>
        (Array.isArray(s.exceptions) && s.exceptions.length > 0) ||
        s.sandata_visit_status === "EXCEPTION" ||
        String(s.geofence_status ?? "").startsWith("OUT_OF_GEOFENCE"),
    );
    for (const s of evvExceptions.slice(0, 6)) {
      out.push({
        id: `evv-${s.id ?? s.shift_id}`,
        category: "EVV & Billing",
        title: `EVV Exception · ${s.client_name ?? "Client"}`,
        detail: `${s.exceptions?.[0]?.code ?? s.geofence_status ?? "Exception"} · ${s.caregiver_name ?? "Unassigned"}`,
        targetView: "evv",
        actionLabel: "Resolve EVV",
      });
    }
    if ((dashboard?.kpis?.esign_pending_count ?? 0) > 0) {
      out.push({
        id: "esign-pending",
        category: "Clinical",
        title: `${dashboard?.kpis?.esign_pending_count} documents awaiting signature`,
        detail: "Open e-Sign & PDFs queue to collect signatures.",
        targetView: "esign",
        actionLabel: "Review Queue",
      });
    }
    if ((dashboard?.kpis?.open_deficiencies ?? 0) > 0) {
      out.push({
        id: "dqa-open",
        category: "Critical",
        title: `${dashboard?.kpis?.open_deficiencies} open compliance deficiencies`,
        detail: `Current DQA score: ${dashboard?.kpis?.dqa_compliance_score ?? 0}%`,
        targetView: "audit",
        actionLabel: "Audit & QA",
      });
    }
    for (const f of qaFlags) {
      const id = `qa-${f.type}-${f.encounter_id ?? f.worker_name ?? f.item}`;
      out.push({
        id,
        category: f.severity === "HIGH" ? "Critical" : "Clinical",
        title: String(f.type ?? "QA Flag").replaceAll("_", " "),
        detail: `${f.client_name ?? f.worker_name ?? ""} — ${f.remedy ?? "Review required"}`.trim(),
        targetView: "audit",
        actionLabel: "Inspect QA",
      });
    }
    return out.filter((a) => !dismissed.has(a.id));
  }, [dashboard, qaFlags, dismissed]);

  useEffect(() => {
    onCountChange?.(alerts.length);
  }, [alerts.length, onCountChange]);

  const shown = filter === "All" ? alerts : alerts.filter((a) => a.category === filter);

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      eyebrow="Alerts Command Center"
      title="Notifications & Action Queue"
      subtitle="Live 60-day clocks, EVV exceptions, pending signatures, and QA flags."
      size="md"
      badge={
        <StatusPill tone={alerts.some((a) => a.category === "Critical") ? "danger" : "info"} dot>
          {alerts.length} active
        </StatusPill>
      }
      footer={
        <div className="flex w-full items-center justify-between">
          <button
            type="button"
            onClick={() => void loadQa()}
            disabled={loadingQa}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--pca-hover)]"
            style={{ borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" }}
          >
            <RefreshCw className={`h-3 w-3 ${loadingQa ? "animate-spin" : ""}`} />
            Refresh QA
          </button>
          {dismissed.size > 0 && (
            <button
              type="button"
              onClick={() => setDismissed(new Set())}
              className="text-xs font-medium"
              style={{ color: "var(--pca-accent)" }}
            >
              Restore {dismissed.size} dismissed
            </button>
          )}
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap gap-1.5">
        {(["All", "Critical", "Clinical", "EVV & Billing"] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className="rounded-full px-3 py-1 text-xs font-semibold transition-all"
            style={
              filter === cat
                ? { backgroundColor: "var(--pca-accent)", color: "#ffffff" }
                : { backgroundColor: "var(--pca-inset)", color: "var(--pca-muted)" }
            }
          >
            {cat}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={<BellOff className="h-5 w-5" />}
          title="You're all caught up"
          description="No active operational or QA alerts in this category."
        />
      ) : (
        <div className="space-y-2.5">
          {shown.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl border p-4 transition-colors hover:bg-[var(--pca-inset)]"
              style={{ borderColor: "var(--pca-border)", backgroundColor: "var(--pca-surface)" }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert
                    className="h-4 w-4 shrink-0"
                    style={{
                      color:
                        a.category === "Critical"
                          ? "var(--pca-danger)"
                          : a.category === "EVV & Billing"
                            ? "var(--pca-warning)"
                            : "var(--pca-accent)",
                    }}
                  />
                  <StatusPill
                    tone={
                      a.category === "Critical"
                        ? "danger"
                        : a.category === "EVV & Billing"
                          ? "warning"
                          : "info"
                    }
                  >
                    {a.category}
                  </StatusPill>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissed((prev) => new Set(prev).add(a.id))}
                  aria-label={`Dismiss ${a.title}`}
                  title="Acknowledge & dismiss"
                  className="rounded-full p-1 transition-colors hover:bg-[var(--pca-hover)]"
                  style={{ color: "var(--pca-subtle)" }}
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-2 text-[13px] font-semibold" style={{ color: "var(--pca-ink)" }}>
                {a.title}
              </p>
              <p className="mt-0.5 text-xs" style={{ color: "var(--pca-muted)" }}>
                {a.detail}
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveView(a.targetView);
                  onClose();
                }}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold"
                style={{ color: "var(--pca-accent)" }}
              >
                {a.actionLabel}
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </SlideOverDrawer>
  );
}
