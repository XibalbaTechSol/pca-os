import { ArrowRight, ClipboardList, FileWarning, RefreshCw, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  PageHeader,
  SlideOverDrawer,
  StatusPill,
} from "@/components/ui/ClinicalStates";
import { api } from "@/lib/api";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

interface OpenUIWorkspaceViewProps {
  view: "evv" | "clinical";
  actionHandlers: OpenUIActionHandlers;
}

export default function OpenUIWorkspaceView({
  view,
  actionHandlers,
}: OpenUIWorkspaceViewProps) {
  const { saveArtifact, setActiveView } = useAgencyStore();
  const [data, setData] = useState<{ title: string; summary: string; dsl: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [similarity, setSimilarity] = useState<Record<string, any> | null>(null);
  const [simDrawerOpen, setSimDrawerOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ws, sim] = await Promise.all([
        api.workspace(view),
        view === "clinical" ? api.getEhrSimilarityReport().catch(() => null) : Promise.resolve(null),
      ]);
      setData(ws);
      setSimilarity(sim);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    void load();
  }, [load]);

  const flaggedPairs: Array<Record<string, any>> =
    similarity?.flagged ?? similarity?.pairs ?? similarity?.matches ?? [];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-8">
      <PageHeader
        eyebrow={view === "evv" ? "EVV · Field Dispatch" : "Clinical · Care Plans & e-MAR"}
        title={data?.title ?? (view === "evv" ? "EVV & Field Dispatch" : "Care Plans & e-MAR")}
        subtitle={data?.summary ?? "Live OpenUI clinical surface wired directly to agency data."}
        actions={
          <>
            {view === "clinical" && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveView("assessments")}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)]"
                  style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" }}
                >
                  Assessments &amp; Goal Banks
                  <ArrowRight className="h-3.5 w-3.5" style={{ color: "var(--pca-accent)" }} />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView("ehr")}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)]"
                  style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" }}
                >
                  Client EHR
                  <ArrowRight className="h-3.5 w-3.5" style={{ color: "var(--pca-accent)" }} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors hover:bg-[var(--pca-hover)]"
              style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </>
        }
      />

      {error && <ErrorBanner message={`Workspace failed to load: ${error}`} onRetry={() => void load()} busy={loading} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main OpenUI Surface */}
        <section className="pca-surface overflow-hidden rounded-2xl lg:col-span-8">
          <div
            className="flex items-center justify-between border-b px-5 py-3.5"
            style={{ borderColor: "var(--pca-border)" }}
          >
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4" style={{ color: "var(--pca-accent)" }} />
              <h2 className="text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
                Live OpenUI Surface
              </h2>
            </div>
            <StatusPill tone={loading ? "warning" : data?.dsl ? "success" : "neutral"} dot>
              {loading ? "Syncing" : data?.dsl ? "Rendered" : "Empty"}
            </StatusPill>
          </div>
          <div className="p-5">
            {loading && !data ? (
              <LoadingSkeleton variant="table" count={4} />
            ) : data?.dsl ? (
              <OpenUIRenderer
                code={data.dsl}
                actionHandlers={actionHandlers}
                onSaveArtifact={(code) => void saveArtifact(data.title, code, `Workspace: ${view}`)}
              />
            ) : (
              <EmptyState
                icon={<ClipboardList className="h-5 w-5" />}
                title="No surface returned"
                description="Refresh to re-query the clinical workspace generator."
              />
            )}
          </div>
        </section>

        {/* Right Context Rail */}
        <aside className="space-y-4 lg:col-span-4">
          {view === "clinical" && (
            <div className="pca-surface rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileWarning className="h-4 w-4" style={{ color: flaggedPairs.length > 0 ? "var(--pca-warning)" : "var(--pca-teal)" }} />
                  <h3 className="text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
                    Cloned-Note Similarity QA
                  </h3>
                </div>
                <StatusPill tone={flaggedPairs.length > 0 ? "warning" : "success"}>
                  {flaggedPairs.length} flagged
                </StatusPill>
              </div>
              <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--pca-muted)" }}>
                Compares persisted clinical SOAP notes across clients and visit dates to spot
                near-duplicate documentation signals ahead of audits.
              </p>
              <button
                type="button"
                onClick={() => setSimDrawerOpen(true)}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold"
                style={{ color: "var(--pca-accent)" }}
              >
                Inspect similarity report →
              </button>
            </div>
          )}

          <div className="pca-surface rounded-2xl p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--pca-subtle)" }}>
              Workspace Context
            </h3>
            <dl className="mt-3 divide-y text-xs" style={{ borderColor: "var(--pca-border)" }}>
              {[
                ["Surface", view === "evv" ? "EVV Dispatch" : "Care Plans & e-MAR"],
                ["Program", "WI Medicaid · T1019"],
                ["Regulation", "DHS 105.17"],
                ["Renderer", "OpenUI Lang"],
                ["Artifact Store", "MongoDB Atlas"],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between py-2.5" style={{ borderColor: "var(--pca-border)" }}>
                  <dt style={{ color: "var(--pca-subtle)" }}>{k}</dt>
                  <dd className="font-medium" style={{ color: "var(--pca-ink)" }}>{v}</dd>
                </div>
              ))}
            </dl>
            <div
              className="mt-4 flex items-center gap-2 rounded-xl border px-3 py-2.5 text-[11px] font-medium"
              style={{
                backgroundColor: "var(--pca-teal-soft)",
                borderColor: "transparent",
                color: "var(--pca-teal)",
              }}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Audit logging &amp; RBAC enforced on workspace reads</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Slide-Out Drawer: Note Similarity QA Report */}
      <SlideOverDrawer
        open={simDrawerOpen}
        onClose={() => setSimDrawerOpen(false)}
        eyebrow="Clinical Quality Assurance"
        title="Cloned-Note Similarity Report"
        subtitle="Threshold 0.82 SequenceMatcher across persisted SOAP notes."
        size="md"
        badge={
          <StatusPill tone={flaggedPairs.length > 0 ? "warning" : "success"} dot>
            {flaggedPairs.length} flagged
          </StatusPill>
        }
      >
        {flaggedPairs.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="h-5 w-5" style={{ color: "var(--pca-success)" }} />}
            title="No near-duplicate notes detected"
            description={
              similarity
                ? `Scanned persisted clinical notes at threshold ${similarity.threshold ?? 0.82}. Zero pairs exceeded the threshold.`
                : "No similarity data returned yet."
            }
          />
        ) : (
          <div className="space-y-3">
            {flaggedPairs.map((pair, idx) => (
              <div
                key={idx}
                className="rounded-2xl border p-4 text-xs"
                style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold" style={{ color: "var(--pca-ink)" }}>
                    Pair #{idx + 1}
                  </span>
                  <StatusPill tone="warning">
                    {Math.round(Number(pair.similarity ?? pair.score ?? 0) * 100)}% match
                  </StatusPill>
                </div>
                <pre className="mt-2 overflow-auto font-mono text-[10px]" style={{ color: "var(--pca-muted)" }}>
                  {JSON.stringify(pair, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
