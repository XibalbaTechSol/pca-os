import {
  Activity,
  Anchor,
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAgencyStore } from "@/store/agencyStore";

interface IntegrityStatusData {
  connected: boolean;
  status: string;
  mode?: string;
  opa_reachable?: boolean;
  chain_reachable?: boolean;
  pending_batch_size?: number;
  agent_did: string;
  agent_public_key?: string;
  bcc_url: string;
  policy_pack?: {
    loaded: boolean;
    name?: string;
    version?: string;
    pack_format?: string;
    decision_contract?: string;
    pack_hash?: string;
    controls?: Record<string, string[]>;
  };
  spool?: Record<string, any>;
  recent_commitments?: Array<{
    id: string;
    timestamp: string;
    actor: string;
    action: string;
    resource_id: string;
    details_json?: string;
  }>;
}

export default function IntegrityPilotView() {
  const { pushToast } = useAgencyStore();
  const [data, setData] = useState<IntegrityStatusData | null>(null);
  const [loading, setLoading] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const [testingScenario, setTestingScenario] = useState<string | null>(null);
  const [lastGuardrail, setLastGuardrail] = useState<any | null>(null);
  const [lastFlush, setLastFlush] = useState<any | null>(null);

  const loadIntegrity = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/nurse-rachel/integrity");
      if (res.ok) setData(await res.json());
    } catch (err) {
      pushToast(`Failed to load Integrity telemetry: ${String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadIntegrity();
  }, []);

  const handleAnchorFlush = async () => {
    setFlushing(true);
    try {
      const res = await fetch("/api/nurse-rachel/integrity/anchor-flush", { method: "POST" });
      const body = await res.json();
      setLastFlush(body);
      pushToast(`Merkle anchor flush: ${body.status}`, body.status === "ANCHORED" ? "success" : "info");
      await loadIntegrity();
    } catch (err) {
      pushToast(`Anchor flush failed: ${String(err)}`, "error");
    } finally {
      setFlushing(false);
    }
  };

  const runGuardrail = async (scenario: string) => {
    setTestingScenario(scenario);
    try {
      const res = await fetch("/api/nurse-rachel/integrity/guardrail-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      const body = await res.json();
      setLastGuardrail(body);
      pushToast(
        `Policy Pack (${body.control}): ${body.decision} · BCC ${body.bcc_receipt?.status}`,
        body.decision === "ALLOW" ? "success" : "info",
      );
      await loadIntegrity();
    } catch (err) {
      pushToast(`Guardrail test failed: ${String(err)}`, "error");
    } finally {
      setTestingScenario(null);
    }
  };

  const controls = data?.policy_pack?.controls ?? {};

  return (
    <div className="mx-auto max-w-[1480px] space-y-5 p-5 lg:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">
            Heritage Health Services LLC · Flagship Pilot Case Study
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            Integrity Protocol — Nurse Rachel Pilot Telemetry
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Live Ed25519 Behavioral Commitment Chain (BCC v3.0), signed Wisconsin Medicaid Policy Pack (`nurse-rachel-wi-medicaid`), and on-chain Merkle batch anchoring.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadIntegrity()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Telemetry
          </button>
          <button
            type="button"
            onClick={() => void handleAnchorFlush()}
            disabled={flushing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9A84C] px-4 py-2 text-xs font-bold text-[#06101F] hover:bg-[#E6CFA0] disabled:opacity-50"
          >
            <Anchor className="h-3.5 w-3.5" />
            {flushing ? "Anchoring Batch..." : "Flush & Anchor Merkle Batch"}
          </button>
        </div>
      </div>

      {/* Live Status KPI Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-[#C9A84C]/25 bg-zinc-900 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>BCC Middleware v3.0</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-emerald-300">
            {data?.connected ? "ONLINE" : "OFFLINE"}
          </div>
          <div className="mt-1 font-mono text-[11px] text-zinc-400">
            {data?.bcc_url ?? "http://127.0.0.1:8000"} · mode: {data?.mode ?? "shadow"}
          </div>
        </div>

        <div className="rounded-2xl border border-[#C9A84C]/25 bg-zinc-900 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>OPA &amp; Chain Oracle</span>
            <Activity className="h-4 w-4 text-[#C9A84C]" />
          </div>
          <div className="mt-2 text-lg font-bold text-zinc-100">
            {data?.opa_reachable ? "OPA ✓" : "OPA ✕"} · {data?.chain_reachable ? "Chain ✓" : "Chain ✕"}
          </div>
          <div className="mt-1 font-mono text-[11px] text-zinc-400">
            Pending Batch: {data?.pending_batch_size ?? 0} commitments
          </div>
        </div>

        <div className="rounded-2xl border border-[#C9A84C]/25 bg-zinc-900 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Signed Policy Pack</span>
            <Lock className="h-4 w-4 text-[#C9A84C]" />
          </div>
          <div className="mt-2 text-sm font-bold text-[#E6CFA0]">
            {data?.policy_pack?.name ?? "nurse-rachel-wi-medicaid"} v{data?.policy_pack?.version ?? "1.0.0"}
          </div>
          <div className="mt-1 truncate font-mono text-[10px] text-zinc-400">
            Hash: {data?.policy_pack?.pack_hash?.slice(0, 22) ?? "verified"}…
          </div>
        </div>

        <div className="rounded-2xl border border-[#C9A84C]/25 bg-zinc-900 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Isolated Nurse Rachel DID</span>
            <KeyRound className="h-4 w-4 text-[#C9A84C]" />
          </div>
          <div className="mt-2 truncate font-mono text-xs font-bold text-emerald-300" title={data?.agent_did}>
            {data?.agent_did ?? "did:integrity:..."}
          </div>
          <div className="mt-1 truncate font-mono text-[10px] text-zinc-400">
            Ed25519 · Base Sepolia (84532)
          </div>
        </div>
      </div>

      {/* Live Guardrail Demonstration + Anchor Flush Result */}
      <div className="rounded-2xl border border-[#C9A84C]/25 bg-zinc-900 p-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-zinc-100">
              Live Clinical Policy Guardrail Demonstrator (Allow vs. Deny)
            </h2>
            <p className="text-[11px] text-zinc-400">
              Executes a deterministic Wisconsin DHS 105.17 / HIPAA check AND signs a real Ed25519 BCC commitment on `:8000`.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={testingScenario !== null}
              onClick={() => void runGuardrail("allow_cms485_sign")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-2 font-semibold text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Test ALLOW: CMS-485 Co-Sign
            </button>
            <button
              type="button"
              disabled={testingScenario !== null}
              onClick={() => void runGuardrail("deny_unauthorized_rx")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-2 font-semibold text-rose-300 ring-1 ring-rose-500/40 hover:bg-rose-500/30"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Test DENY: Unauthorized Rx (WI-NPA)
            </button>
            <button
              type="button"
              disabled={testingScenario !== null}
              onClick={() => void runGuardrail("deny_inpatient_claim")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-3 py-2 font-semibold text-amber-300 ring-1 ring-amber-500/40 hover:bg-amber-500/30"
            >
              <XCircle className="h-3.5 w-3.5" />
              Test DENY: Inpatient Billing Hold
            </button>
          </div>
        </div>

        {lastGuardrail && (
          <div
            className={`mt-4 rounded-xl border p-3.5 ${
              lastGuardrail.decision === "ALLOW"
                ? "border-emerald-500/40 bg-emerald-950/20 text-emerald-200"
                : "border-rose-500/40 bg-rose-950/20 text-rose-200"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
              <span>
                Decision: {lastGuardrail.decision} · Control: {lastGuardrail.control}
              </span>
              <span className="font-mono text-[11px]">
                BCC Token: {lastGuardrail.bcc_receipt?.verification_token?.slice(0, 18) ?? "N/A"}… (Batch #{lastGuardrail.bcc_receipt?.batch_index ?? 0})
              </span>
            </div>
            {lastGuardrail.violation && (
              <p className="mt-1 text-xs">{lastGuardrail.violation}</p>
            )}
          </div>
        )}

        {lastFlush && (
          <div className="mt-3 rounded-xl border border-[#C9A84C]/40 bg-[#132D50]/60 p-3 font-mono text-[11px] text-[#E6CFA0]">
            Merkle Anchor Flush ({lastFlush.status}): {JSON.stringify(lastFlush.response ?? lastFlush)}
          </div>
        )}
      </div>

      {/* Bottom Split: Policy Pack Controls + Live Signed Commitments */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-xs lg:col-span-5">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#C9A84C]" />
            <h2 className="text-sm font-bold text-zinc-100">
              Statutory Policy Controls (`nurse-rachel-wi-medicaid`)
            </h2>
          </div>
          <div className="space-y-2">
            {Object.entries(controls).map(([statute, rules]) => (
              <div key={statute} className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                <div className="font-mono text-[11px] font-bold text-[#E6CFA0]">{statute}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {rules.map((r) => (
                    <span
                      key={r}
                      className="rounded bg-[#132D50] px-2 py-0.5 font-mono text-[10px] text-zinc-200"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-xs lg:col-span-7">
          <h2 className="mb-3 text-sm font-bold text-zinc-100">
            Live Signed BCC Commitments &amp; Audit Ledger ({data?.recent_commitments?.length ?? 0})
          </h2>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 text-[10px] uppercase text-zinc-400">
                <tr>
                  <th className="py-2 pr-2">Timestamp</th>
                  <th className="py-2 pr-2">Action / Intent</th>
                  <th className="py-2 pr-2">Invocation ID</th>
                  <th className="py-2">BCC Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 font-mono text-[11px]">
                {(data?.recent_commitments ?? []).map((row) => {
                  let det: any = {};
                  try {
                    det = row.details_json ? JSON.parse(row.details_json) : {};
                  } catch {
                    det = {};
                  }
                  return (
                    <tr key={row.id} className="hover:bg-zinc-800/40">
                      <td className="py-2 pr-2 text-zinc-400">{row.timestamp.slice(11, 19)} UTC</td>
                      <td className="py-2 pr-2 text-zinc-100">{row.action}</td>
                      <td className="py-2 pr-2 text-zinc-400">{row.resource_id.slice(0, 14)}…</td>
                      <td className="py-2">
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          {det.status || "COMMITTED"} {det.batch_index != null ? `· #${det.batch_index}` : ""}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
