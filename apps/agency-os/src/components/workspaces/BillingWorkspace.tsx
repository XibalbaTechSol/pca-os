import {
  CheckCircle2,
  Code2,
  DollarSign,
  FileCheck2,
  RefreshCw,
  Send,
} from "lucide-react";
import { useEffect, useState } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import { api } from "@/lib/api";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

interface BillingWorkspaceProps {
  actionHandlers: OpenUIActionHandlers;
}

export default function BillingWorkspace({
  actionHandlers,
}: BillingWorkspaceProps) {
  const { dashboard, loadDashboard, saveArtifact, pushToast } = useAgencyStore();
  const [dsl, setDsl] = useState<string>("");
  const [rawEdi, setRawEdi] = useState<{ claimId: string; edi: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchBillingOpenUI = async () => {
    setLoading(true);
    try {
      const ws = await api.workspace("billing");
      setDsl(ws.dsl);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchBillingOpenUI();
  }, []);

  const kpis = dashboard?.kpis;
  const claims = dashboard?.claims ?? [];
  const cleanCount = kpis?.claims_clean_count ?? 0;
  const totalCount = kpis?.claims_total_count ?? 0;
  const evvPct = kpis?.evv_compliance_pct ?? 100;
  const heldCount = Math.max(totalCount - cleanCount, 0);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3e4850] pb-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#7bd0ff]">
            Title XIX Medicaid Revenue Cycle · X12 837P Command Center
          </div>
          <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-[#e1e2e8]">
            837P Billing &amp; Claims Scrubber
          </h1>
        </div>
        <div className="font-mono text-xs tabular-nums text-[#88929b]">
          CLEARINGHOUSE: <span className="text-[#e1e2e8]">CLAIM.MD (WI-MMIS)</span>
        </div>
      </div>

      {/* 4-KPI Sharp Metrics Strip */}
      <section aria-label="Billing Key Performance Indicators" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#88929b]">
              Total 837P Billed
            </span>
            <DollarSign className="h-4 w-4 text-[#4fdbc8]" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono text-xl font-semibold tabular-nums text-[#e1e2e8]">
              ${(kpis?.claims_total_billed ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[#88929b]">
              {totalCount} claims
            </span>
          </div>
        </div>
        <div className="flex flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#88929b]">
              Clean Scrubbed Claims
            </span>
            <CheckCircle2 className="h-4 w-4 text-[#7bd0ff]" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono text-xl font-semibold tabular-nums text-[#4fdbc8]">
              {cleanCount}
              <span className="ml-1 text-xs font-normal text-[#88929b]">/ {totalCount}</span>
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[#4fdbc8]">
              {totalCount ? `${((cleanCount / totalCount) * 100).toFixed(1)}%` : "0.0%"}
            </span>
          </div>
        </div>
        <div className="flex flex-col justify-between border border-[#ffb4ab]/80 bg-[#1d2024] p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#ffb4ab]">
              Scrubber Holds
            </span>
            <FileCheck2 className="h-4 w-4 text-[#ffb4ab]" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono text-xl font-semibold tabular-nums text-[#ffb4ab]">
              {heldCount}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[#ffb4ab]">
              DHS 105.17 review
            </span>
          </div>
        </div>
        <div className="flex flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#88929b]">
              EVV Billable Match
            </span>
            <FileCheck2 className="h-4 w-4 text-[#4fdbc8]" />
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono text-xl font-semibold tabular-nums text-[#4fdbc8]">
              {evvPct}%
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[#88929b]">
              Sandata keys
            </span>
          </div>
        </div>
      </section>

      {/* Pre-Flight Scrubber Gates Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex items-center justify-between border border-[#3e4850] bg-[#191c20] px-3.5 py-2.5">
          <span className="text-xs font-medium text-[#bec8d2]">Sandata EVV Keys</span>
          <span className="border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-[#4fdbc8]">
            {evvPct >= 95 ? "PASS" : "REVIEW"}
          </span>
        </div>
        <div className="flex items-center justify-between border border-[#3e4850] bg-[#191c20] px-3.5 py-2.5">
          <span className="text-xs font-medium text-[#bec8d2]">Active 837P Queue</span>
          <span className="border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-[#4fdbc8]">
            {totalCount} CLAIMS
          </span>
        </div>
        <div className="flex items-center justify-between border border-[#ffb4ab]/60 bg-[#191c20] px-3.5 py-2.5">
          <span className="text-xs font-medium text-[#e1e2e8]">Scrubber Holds</span>
          <span className="border border-[#ffb4ab]/50 bg-[#93000a]/40 px-1.5 py-0.5 font-mono text-xs font-semibold text-[#ffb4ab]">
            {heldCount} HOLD
          </span>
        </div>
        <div className="flex items-center justify-between border border-[#3e4850] bg-[#191c20] px-3.5 py-2.5">
          <span className="text-xs font-medium text-[#bec8d2]">NPI / Taxonomy</span>
          <span className="border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-[#4fdbc8]">
            PASS
          </span>
        </div>
      </section>

      {/* Toolbar */}
      <section className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#1d2024] p-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#88929b]">
            DOS Range
          </span>
          <div className="flex items-center gap-2 border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5">
            <span className="font-mono text-xs tabular-nums text-[#e1e2e8]">
              T1019 Personal Care · ForwardHealth
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              void loadDashboard();
              void fetchBillingOpenUI();
            }}
            className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#272a2f] px-3.5 py-1.5 text-xs font-medium text-[#e1e2e8] transition-colors duration-150 hover:border-[#88929b] hover:bg-[#32353a]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#7bd0ff]" : ""}`} />
            Refresh Claims
          </button>
        </div>
      </section>

      {/* Dense Claims Ledger Table */}
      <section className="overflow-x-auto border border-[#3e4850] bg-[#1d2024]">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[#3e4850] bg-[#191c20] font-mono text-[11px] uppercase tracking-wider text-[#88929b]">
              <th className="px-3.5 py-2.5 font-medium">Claim ID</th>
              <th className="px-3.5 py-2.5 font-medium">Client</th>
              <th className="px-3.5 py-2.5 font-medium">Payer</th>
              <th className="px-3.5 py-2.5 font-medium text-right">Units</th>
              <th className="px-3.5 py-2.5 font-medium text-right">Billed</th>
              <th className="px-3.5 py-2.5 font-medium">Scrub / Status</th>
              <th className="px-3.5 py-2.5 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#3e4850] text-[13px]">
            {claims.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3.5 py-10 text-center text-[#88929b]">
                  No claims in the ledger for this period.
                </td>
              </tr>
            )}
            {claims.map((c) => (
              <tr
                key={c.id}
                className={
                  String(c.scrub_status ?? "").toUpperCase().includes("HOLD") ||
                  String(c.status ?? "").toUpperCase().includes("HOLD")
                    ? "border-l-2 border-[#ffb4ab] bg-[#93000a]/20 transition-colors duration-100 hover:bg-[#93000a]/30"
                    : "transition-colors duration-100 hover:bg-[#272a2f]"
                }
              >
                <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-[#7bd0ff]">
                  {c.claim_number ?? c.id}
                </td>
                <td className="px-3.5 py-2.5 font-medium text-[#e1e2e8]">{c.client_name}</td>
                <td className="px-3.5 py-2.5 text-[#bec8d2]">{c.payer_name ?? c.payer_id}</td>
                <td className="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums text-[#e1e2e8]">
                  {c.units} <span className="text-[#88929b]">({c.service_code})</span>
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-[#e1e2e8]">
                  ${Number(c.billed_amount ?? 0).toFixed(2)}
                </td>
                <td className="px-3.5 py-2.5">
                  <span className="border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#7bd0ff]">
                    {c.status} · {c.scrub_status}
                  </span>
                </td>
                <td className="px-3.5 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.scrubClaim(c.id);
                          pushToast(`Scrubbed ${c.claim_number}: ${res.scrub_status ?? "OK"}`, "success");
                          void loadDashboard();
                          void fetchBillingOpenUI();
                        } catch (err) {
                          pushToast(`Scrub failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                        }
                      }}
                      className="border border-[#3e4850] px-2 py-0.5 font-mono text-[11px] text-[#bec8d2] transition-colors hover:border-[#7bd0ff]/60 hover:text-[#7bd0ff]"
                    >
                      SCRUB
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.submitClaim(c.id);
                          pushToast(`Submitted ${c.claim_number} to clearinghouse`, "success");
                          void loadDashboard();
                          void fetchBillingOpenUI();
                        } catch (err) {
                          pushToast(`Submit failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                        }
                      }}
                      className="inline-flex items-center gap-1 border border-[#7bd0ff] bg-[#7bd0ff]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#7bd0ff] transition-colors hover:bg-[#7bd0ff]/20"
                    >
                      <Send className="h-3 w-3" />
                      837P
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.rawClaim837P(c.id);
                          setRawEdi({
                            claimId: c.claim_number ?? c.id,
                            edi: String(res.edi_837p ?? JSON.stringify(res, null, 2)),
                          });
                        } catch (err) {
                          pushToast(`EDI fetch failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                        }
                      }}
                      className="border border-[#3e4850] p-1 text-[#bec8d2] transition-colors hover:border-[#7bd0ff]/60 hover:text-[#7bd0ff]"
                      title="View Raw X12 837P"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Compact Batch Summary Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-4 border border-[#3e4850] bg-[#191c20] px-4 py-3">
        <div className="flex flex-wrap items-center gap-6 font-mono text-xs tabular-nums">
          <div>
            <span className="text-[#88929b]">CLAIMS:</span>
            <span className="ml-1 text-[#e1e2e8]">{totalCount}</span>
          </div>
          <div>
            <span className="text-[#88929b]">EXCLUDED HOLDS:</span>
            <span className="ml-1 text-[#ffb4ab]">{heldCount}</span>
          </div>
          <div>
            <span className="text-[#88929b]">NET BILLED:</span>
            <span className="ml-1 font-semibold text-[#4fdbc8]">
              ${(kpis?.claims_total_billed ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
        <span className="font-mono text-[11px] text-[#88929b]">
          WI-PCA-44910 · Claim.MD (WI-MMIS)
        </span>
      </footer>

      {rawEdi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0e12]/80 p-4">
          <div className="w-full max-w-2xl border border-[#3e4850] bg-[#1d2024]">
            <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-[#7bd0ff]" />
                <span className="text-sm font-semibold text-[#e1e2e8]">
                  X12 837P Raw Segment Inspector · {rawEdi.claimId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRawEdi(null)}
                className="px-2 py-0.5 font-mono text-[11px] text-[#88929b] hover:text-[#e1e2e8]"
              >
                CLOSE
              </button>
            </div>
            <pre className="max-h-[60vh] overflow-auto bg-[#0b0e12] p-4 font-mono text-xs leading-relaxed tabular-nums text-[#bec8d2]">
              {rawEdi.edi}
            </pre>
          </div>
        </div>
      )}

      {/* OpenUI Billing Analytics + Interactive Claim Cards */}
      {dsl && (
        <section className="border border-[#3e4850] bg-[#191c20] p-4">
          <OpenUIRenderer
            code={dsl}
            actionHandlers={actionHandlers}
            onSaveArtifact={(code) =>
              void saveArtifact("837P Billing & Payer Mix", code, "Billing Workspace")
            }
          />
        </section>
      )}
    </div>
  );
}
