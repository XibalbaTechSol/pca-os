import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileArchive,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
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

interface AuditWorkspaceProps {
  actionHandlers: OpenUIActionHandlers;
}

export default function AuditWorkspace({ actionHandlers }: AuditWorkspaceProps) {
  const { dashboard, loadDashboard, saveArtifact, pushToast } = useAgencyStore();
  const [dsl, setDsl] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [govStatus, setGovStatus] = useState<Record<string, any> | null>(null);
  const [sweepResult, setSweepResult] = useState<Record<string, any> | null>(null);
  const [binder, setBinder] = useState<Record<string, any> | null>(null);
  const [binderDrawerOpen, setBinderDrawerOpen] = useState(false);
  const [supervision, setSupervision] = useState<{
    overall_agency_ratio_pct: number;
    is_agency_compliant: boolean;
    supervisees: Array<Record<string, any>>;
  } | null>(null);
  const [qaChecklist, setQaChecklist] = useState<{
    summary: { total_audited_encounters: number; flagged_issues: number; clean_encounters_pct: number };
    flags: Array<Record<string, any>>;
  } | null>(null);
  const [chainResult, setChainResult] = useState<Record<string, any> | null>(null);
  const [selectedFlag, setSelectedFlag] = useState<Record<string, any> | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [ws, gov, sup, qa] = await Promise.all([
        api.workspace("compliance").catch(() => null),
        api.getGovernanceStatus().catch(() => null),
        api.getSupervisionRatios().catch(() => null),
        api.getQaAuditChecklist().catch(() => null),
      ]);
      if (ws?.dsl) setDsl(ws.dsl);
      setGovStatus(gov);
      setSupervision(sup);
      setQaChecklist(qa);
      if (!ws && !gov && !sup && !qa) {
        setLoadError("Unable to load governance and QA endpoints.");
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runDeficiencySweep = async () => {
    setBusy(true);
    try {
      const res = await api.deficiencySweep();
      setSweepResult(res);
      pushToast(
        `DHS 105.17 Deficiency Sweep complete — Score ${res.overall_score ?? res.score ?? 100}%`,
        "success",
      );
      await loadDashboard();
      await loadAll();
    } catch (err) {
      pushToast(`Sweep failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const generateBinder = async () => {
    setBusy(true);
    try {
      const res = await api.generateDQABinder();
      setBinder(res);
      setBinderDrawerOpen(true);
      pushToast(
        `Generated SHA-256 sealed DQA Survey Binder (${res.packet_hash?.slice(0, 12) ?? "sealed"})`,
        "success",
      );
      await loadDashboard();
      await loadAll();
    } catch (err) {
      pushToast(`Binder generation failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const runOIGSweep = async () => {
    setBusy(true);
    try {
      const res = await api.sweepOIGSAM();
      const incomplete = Number(res.incomplete_count ?? 0);
      pushToast(
        incomplete > 0
          ? `OIG/SAM sweep done — ${incomplete} incomplete (check LEIE sync / SAM key)`
          : "Completed OIG LEIE & SAM.gov exclusion sweep",
        incomplete > 0 ? "info" : "success",
      );
      await loadDashboard();
    } catch (err) {
      pushToast(`OIG sweep failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const verifyChain = async () => {
    setBusy(true);
    try {
      const res = await api.verifyAuditLogChain();
      setChainResult(res);
      pushToast(`Audit hash chain verified: ${res.status ?? "CHECKED"}`, "success");
    } catch (err) {
      pushToast(`Hash-chain check failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 p-5 lg:p-8">
      <PageHeader
        eyebrow="Governance · DQA Survey · Supervision QA"
        title="Audit, Supervision Ratios & Cryptographic Trail"
        subtitle="Pre-survey readiness checks, 5% RN supervisory ratio monitoring, automated QA red flags, and tamper-evident log verification."
        actions={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runDeficiencySweep()}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Run Deficiency Sweep
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void generateBinder()}
              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)] disabled:opacity-50"
              style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" }}
            >
              <FileArchive className="h-3.5 w-3.5" style={{ color: "var(--pca-accent)" }} />
              Generate DQA Binder
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runOIGSweep()}
              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)] disabled:opacity-50"
              style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" }}
            >
              <UserCheck className="h-3.5 w-3.5" style={{ color: "var(--pca-teal)" }} />
              Sweep OIG/SAM
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void verifyChain()}
              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)] disabled:opacity-50"
              style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" }}
            >
              <ShieldCheck className="h-3.5 w-3.5" style={{ color: "var(--pca-success)" }} />
              Verify Hash Chain
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              aria-label="Refresh audit data"
              className="flex h-9 w-9 items-center justify-center rounded-full border transition-colors hover:bg-[var(--pca-hover)]"
              style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border-strong)", color: "var(--pca-muted)" }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </>
        }
      />

      {loadError && <ErrorBanner message={loadError} onRetry={() => void loadAll()} busy={loading} />}

      {/* KPI Summary Strip */}
      {loading && !govStatus && !supervision ? (
        <LoadingSkeleton variant="cards" count={4} />
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="pca-surface rounded-2xl p-4">
            <p className="text-[11px] font-medium" style={{ color: "var(--pca-subtle)" }}>Survey Readiness Score</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums" style={{ color: "var(--pca-ink)" }}>
              {govStatus?.score ?? sweepResult?.overall_score ?? "—"}%
            </p>
            <div className="mt-1.5">
              <StatusPill tone={govStatus?.status === "COMPLIANT" ? "success" : "info"} dot>
                {govStatus?.status ?? "Ready to sweep"}
              </StatusPill>
            </div>
          </div>
          <div className="pca-surface rounded-2xl p-4">
            <p className="text-[11px] font-medium" style={{ color: "var(--pca-subtle)" }}>RN Supervision Ratio</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums" style={{ color: "var(--pca-ink)" }}>
              {supervision?.overall_agency_ratio_pct ?? "—"}%
            </p>
            <div className="mt-1.5">
              <StatusPill tone={supervision?.is_agency_compliant ? "success" : "warning"} dot>
                {supervision?.is_agency_compliant ? "≥ 5.0% Target Met" : "Review Deficit"}
              </StatusPill>
            </div>
          </div>
          <div className="pca-surface rounded-2xl p-4">
            <p className="text-[11px] font-medium" style={{ color: "var(--pca-subtle)" }}>Clean Encounters</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums" style={{ color: "var(--pca-ink)" }}>
              {qaChecklist?.summary?.clean_encounters_pct ?? "—"}%
            </p>
            <div className="mt-1.5">
              <StatusPill tone={(qaChecklist?.summary?.flagged_issues ?? 0) > 0 ? "warning" : "success"}>
                {qaChecklist?.summary?.flagged_issues ?? 0} flagged / {qaChecklist?.summary?.total_audited_encounters ?? 0} audited
              </StatusPill>
            </div>
          </div>
          <div className="pca-surface rounded-2xl p-4">
            <p className="text-[11px] font-medium" style={{ color: "var(--pca-subtle)" }}>Audit Hash Chain</p>
            <p className="mt-2 text-xl font-semibold" style={{ color: "var(--pca-ink)" }}>
              {chainResult ? String(chainResult.status ?? (chainResult.valid ? "VERIFIED" : "REVIEW")) : "Not checked"}
            </p>
            <button
              type="button"
              onClick={() => void verifyChain()}
              className="mt-2 text-[11px] font-semibold"
              style={{ color: "var(--pca-accent)" }}
            >
              Run verification →
            </button>
          </div>
        </div>
      )}

      {/* Deficiency Sweep Structured Results */}
      {sweepResult && Array.isArray(sweepResult.results) && (
        <section className="pca-surface rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
              Latest Deficiency Sweep Results
            </h2>
            <StatusPill tone="success" dot>{sweepResult.status ?? "COMPLETE"}</StatusPill>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sweepResult.results.map((chk: Record<string, any>, idx: number) => (
              <div
                key={idx}
                className="rounded-xl border p-3.5"
                style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>{chk.statute ?? chk.standard}</p>
                  <StatusPill tone={chk.status === "PASSED" ? "success" : "danger"}>{chk.status}</StatusPill>
                </div>
                <p className="mt-1 text-xs" style={{ color: "var(--pca-muted)" }}>{chk.evidence}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Supervision Ratios & Automated QA Flags */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="pca-surface rounded-2xl p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4" style={{ color: "var(--pca-accent)" }} />
              <h2 className="text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
                RN 5% Supervisory Ratio Monitor
              </h2>
            </div>
            {binder && (
              <button
                type="button"
                onClick={() => setBinderDrawerOpen(true)}
                className="text-xs font-semibold"
                style={{ color: "var(--pca-accent)" }}
              >
                View Sealed Binder →
              </button>
            )}
          </div>
          {!supervision || supervision.supervisees.length === 0 ? (
            <EmptyState title="No supervisory ratio records" description="Data will populate once caregiver shifts are logged." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b" style={{ borderColor: "var(--pca-border)", color: "var(--pca-subtle)" }}>
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Caregiver</th>
                    <th className="px-3 py-2 font-semibold">Direct Hrs</th>
                    <th className="px-3 py-2 font-semibold">Supervised Hrs</th>
                    <th className="px-3 py-2 font-semibold">Ratio</th>
                    <th className="px-3 py-2 font-semibold">Next Due</th>
                    <th className="py-2 pl-3 text-right font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--pca-border)" }}>
                  {supervision.supervisees.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3 font-semibold" style={{ color: "var(--pca-ink)" }}>{s.name}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums" style={{ color: "var(--pca-muted)" }}>{s.direct_care_hours}h</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums" style={{ color: "var(--pca-muted)" }}>{s.supervision_hours}h</td>
                      <td className="px-3 py-2.5 font-mono font-semibold tabular-nums" style={{ color: s.ratio_pct >= 5 ? "var(--pca-success)" : "var(--pca-warning)" }}>
                        {s.ratio_pct}%
                      </td>
                      <td className="px-3 py-2.5 font-mono" style={{ color: "var(--pca-muted)" }}>{s.next_visit_due}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <StatusPill tone={s.status === "COMPLIANT" ? "success" : "warning"}>
                          {s.status === "COMPLIANT" ? "Compliant" : `${s.deficit_hours_needed ?? 0}h Deficit`}
                        </StatusPill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="pca-surface rounded-2xl p-5 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" style={{ color: "var(--pca-warning)" }} />
            <h2 className="text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
              Automated QA Red Flags
            </h2>
          </div>
          {!qaChecklist || qaChecklist.flags.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" style={{ color: "var(--pca-success)" }} />}
              title="No QA flags detected"
              description="All audited encounters passed automated compliance checks."
            />
          ) : (
            <div className="space-y-2.5">
              {qaChecklist.flags.map((f, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedFlag(f)}
                  className="w-full rounded-xl border p-3.5 text-left transition-colors hover:bg-[var(--pca-hover)]"
                  style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>
                      {String(f.type).replaceAll("_", " ")}
                    </span>
                    <StatusPill tone={f.severity === "HIGH" ? "danger" : f.severity === "MODERATE" ? "warning" : "info"}>
                      {f.severity}
                    </StatusPill>
                  </div>
                  <p className="mt-1 text-xs" style={{ color: "var(--pca-muted)" }}>
                    {f.client_name ?? f.worker_name} · {f.remedy}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Staff Background Clearance Summary */}
      <section className="pca-surface rounded-2xl p-5">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4" style={{ color: "var(--pca-teal)" }} />
          <h2 className="text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
            Staff Background Clearances (DOJ / OIG LEIE / SAM.gov)
          </h2>
        </div>
        {(dashboard?.clearances ?? []).length === 0 ? (
          <EmptyState title="No clearance records loaded" description="Run a background check or refresh the dashboard." />
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {(dashboard?.clearances ?? []).slice(0, 6).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs"
                style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold" style={{ color: "var(--pca-ink)" }}>{b.name}</p>
                  <p className="truncate text-[11px]" style={{ color: "var(--pca-subtle)" }}>
                    {b.role} · OIG: {b.oig_status} · SAM: {b.sam_status}
                  </p>
                </div>
                <StatusPill tone={b.overall_status === "CLEARED" || b.overall_status === "CLEAR" ? "success" : "warning"}>
                  {b.overall_status}
                </StatusPill>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* OpenUI Compliance Surface */}
      {dsl && (
        <section className="pca-surface rounded-2xl p-5">
          <OpenUIRenderer
            code={dsl}
            actionHandlers={actionHandlers}
            onSaveArtifact={(code) => void saveArtifact("DHS 105.17 Audit Readiness", code, "Compliance Audit")}
          />
        </section>
      )}

      {/* Slide-Out Drawer: DQA Surveyor Binder Manifest */}
      <SlideOverDrawer
        open={binderDrawerOpen && Boolean(binder)}
        onClose={() => setBinderDrawerOpen(false)}
        eyebrow="State Surveyor Export"
        title={binder?.title ?? "DHS 105.17 Audit Binder"}
        subtitle={`Binder ID: ${binder?.binder_id ?? ""}`}
        badge={<StatusPill tone="success" dot>{binder?.status ?? "SEALED"}</StatusPill>}
        size="md"
        footer={
          binder?.download_url && (
            <a
              href={binder.download_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              <Download className="h-3.5 w-3.5" />
              Download Binder Archive
            </a>
          )
        }
      >
        {binder && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl border p-4" style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}>
              <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--pca-subtle)" }}>
                SHA-256 Packet Hash
              </p>
              <p className="mt-1 break-all font-mono text-[11px] font-medium" style={{ color: "var(--pca-ink)" }}>
                {binder.packet_hash}
              </p>
            </div>
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--pca-subtle)" }}>
                Included Statutory Sections
              </p>
              <div className="space-y-2">
                {(binder.binder_sections ?? []).map((sec: string) => (
                  <div
                    key={sec}
                    className="flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5"
                    style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border)", color: "var(--pca-ink)" }}
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: "var(--pca-success)" }} />
                    <span>{sec}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Slide-Out Drawer: QA Flag Remediation Detail */}
      <SlideOverDrawer
        open={Boolean(selectedFlag)}
        onClose={() => setSelectedFlag(null)}
        eyebrow="QA Remediation"
        title={selectedFlag ? String(selectedFlag.type).replaceAll("_", " ") : ""}
        badge={selectedFlag && <StatusPill tone={selectedFlag.severity === "HIGH" ? "danger" : "warning"}>{selectedFlag.severity}</StatusPill>}
        size="sm"
      >
        {selectedFlag && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl border p-4" style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}>
              <dl className="space-y-2">
                {Object.entries(selectedFlag).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-b pb-1.5 last:border-b-0 last:pb-0" style={{ borderColor: "var(--pca-border)" }}>
                    <dt style={{ color: "var(--pca-subtle)" }}>{k.replaceAll("_", " ")}</dt>
                    <dd className="text-right font-medium" style={{ color: "var(--pca-ink)" }}>{String(v)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
