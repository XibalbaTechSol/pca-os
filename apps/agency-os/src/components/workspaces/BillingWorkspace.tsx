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

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
            Medicaid & MCO Revenue Cycle Management
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            837P Billing & Claims Scrubber
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            void loadDashboard();
            void fetchBillingOpenUI();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#00bbff]" : ""}`} />
          Refresh Claims
        </button>
      </div>

      {/* Billing KPI Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-zinc-800 p-4">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-xs uppercase tracking-wider">Total 837P Billed</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-100">
            ${(kpis?.claims_total_billed ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="rounded-2xl bg-zinc-800 p-4">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-xs uppercase tracking-wider">Clean Scrubbed Claims</span>
            <CheckCircle2 className="h-4 w-4 text-[#00bbff]" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-100">
            {kpis?.claims_clean_count ?? 0}{" "}
            <span className="text-sm font-normal text-zinc-500">
              / {kpis?.claims_total_count ?? 0}
            </span>
          </p>
        </div>
        <div className="rounded-2xl bg-zinc-800 p-4">
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-xs uppercase tracking-wider">EVV Billable Match</span>
            <FileCheck2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-100">
            {kpis?.evv_compliance_pct ?? 100}%
          </p>
        </div>
      </div>

      {/* Claims Action Table */}
      <section className="rounded-2xl bg-zinc-800 p-4">
        <h2 className="mb-3 text-sm font-semibold text-zinc-100">
          Active 837P Claims Queue (T1019 Personal Care)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-700/60 text-zinc-400">
                <th className="pb-2 font-medium">Claim #</th>
                <th className="pb-2 font-medium">Client</th>
                <th className="pb-2 font-medium">Payer</th>
                <th className="pb-2 font-medium">Units</th>
                <th className="pb-2 font-medium">Billed</th>
                <th className="pb-2 font-medium">Scrub / Status</th>
                <th className="pb-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-700/40">
              {claims.map((c) => (
                <tr key={c.id} className="text-zinc-200">
                  <td className="py-2.5 font-mono text-[11px] text-zinc-400">
                    {c.claim_number ?? c.id}
                  </td>
                  <td className="py-2.5 font-medium">{c.client_name}</td>
                  <td className="py-2.5 text-zinc-400">{c.payer_name ?? c.payer_id}</td>
                  <td className="py-2.5 font-mono">{c.units} ({c.service_code})</td>
                  <td className="py-2.5 font-mono font-semibold">
                    ${Number(c.billed_amount ?? 0).toFixed(2)}
                  </td>
                  <td className="py-2.5">
                    <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#00bbff]">
                      {c.status} · {c.scrub_status}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">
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
                        className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
                      >
                        Scrub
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
                        className="inline-flex items-center gap-1 rounded-lg bg-[#00bbff] px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-[#33c9ff]"
                      >
                        <Send className="h-3 w-3" />
                        Submit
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
                        className="rounded-lg bg-zinc-900 p-1 text-zinc-400 hover:text-[#00bbff]"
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
        </div>
      </section>

      {rawEdi && (
        <section className="rounded-2xl bg-zinc-800 p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#00bbff]">
              Raw X12 837P Payload — {rawEdi.claimId}
            </h3>
            <button
              type="button"
              onClick={() => setRawEdi(null)}
              className="text-xs text-zinc-400 hover:text-zinc-200"
            >
              Close
            </button>
          </div>
          <pre className="max-h-56 overflow-auto rounded-xl bg-zinc-950 p-3 font-mono text-[11px] text-emerald-300">
            {rawEdi.edi}
          </pre>
        </section>
      )}

      {/* OpenUI Billing Analytics + Interactive Claim Cards */}
      {dsl && (
        <section className="rounded-2xl bg-zinc-900/60 p-4">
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
