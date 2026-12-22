import {
  FileArchive,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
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
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadComplianceOpenUI = async () => {
    setBusy(true);
    setLoadError(null);
    try {
      const ws = await api.workspace("compliance");
      setDsl(ws.dsl);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void loadComplianceOpenUI();
  }, []);

  const runDeficiencySweep = async () => {
    setBusy(true);
    try {
      const res = await api.deficiencySweep();
      pushToast(
        `DHS 105.17 Deficiency Sweep complete — Score ${res.score ?? 100}%`,
        "success",
      );
      await loadDashboard();
      await loadComplianceOpenUI();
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
      pushToast(
        `Generated SHA-256 sealed DQA Survey Binder (${res.packet_hash?.slice(0, 12) ?? "sealed"})`,
        "success",
      );
      await loadDashboard();
      await loadComplianceOpenUI();
    } catch (err) {
      pushToast(`Binder generation failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const runOIGSweep = async () => {
    setBusy(true);
    try {
      await api.sweepOIGSAM();
      pushToast("Completed OIG LEIE & SAM.gov federal exclusion sweep for all staff", "success");
      await loadDashboard();
    } catch (err) {
      pushToast(`OIG sweep failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-emerald-400">
            Wisconsin DHS 105.17 · DQA Survey & OIG/SAM Governance
          </span>
          <h1 className="mt-1 text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Compliance Audit & Cryptographic Trail
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void runDeficiencySweep()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[#33c9ff] disabled:opacity-50"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Run Deficiency Sweep
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void generateBinder()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
          >
            <FileArchive className="h-3.5 w-3.5 text-[#7bd0ff]" />
            Generate DQA Binder
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runOIGSweep()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
          >
            <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
            Sweep OIG/SAM
          </button>
          <button
            type="button"
            onClick={() => void loadComplianceOpenUI()}
            className="rounded-xl bg-zinc-800 p-2 text-zinc-400 hover:text-zinc-100"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin text-[#7bd0ff]" : ""}`} />
          </button>
        </div>
      </div>

      {/* Staff OIG/SAM Clearance Summary */}
      <section className="rounded-2xl bg-zinc-800 p-4">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-zinc-100">
            Staff Background Clearances (DOJ / OIG LEIE / SAM.gov / WI Caregiver Registry)
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(dashboard?.clearances ?? []).slice(0, 6).map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between rounded-xl bg-zinc-900 px-3 py-2.5 text-xs"
            >
              <div>
                <p className="font-medium text-zinc-100">{b.name}</p>
                <p className="text-[11px] text-zinc-400">
                  {b.role} · OIG: {b.oig_status} · SAM: {b.sam_status}
                </p>
              </div>
              <span className="rounded-md bg-emerald-400/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                {b.overall_status}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* OpenUI Compliance Gauge + Sealed Binder FileTree + Audit Timeline */}
      {loadError && (
        <section className="flex items-center justify-between gap-3 rounded-2xl bg-rose-950/30 p-4 text-xs text-rose-200 ring-1 ring-rose-500/30">
          <span>Compliance surface failed to load: {loadError}</span>
          <button type="button" onClick={() => void loadComplianceOpenUI()} className="rounded-lg border border-rose-400/40 px-2.5 py-1 font-mono text-[11px] hover:bg-rose-500/15">
            Retry
          </button>
        </section>
      )}
      {dsl && (
        <section className="rounded-2xl bg-zinc-900/60 p-4">
          <OpenUIRenderer
            code={dsl}
            actionHandlers={actionHandlers}
            onSaveArtifact={(code) =>
              void saveArtifact("DHS 105.17 Audit Readiness", code, "Compliance Audit")
            }
          />
        </section>
      )}
    </div>
  );
}
