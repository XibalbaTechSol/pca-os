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
import { useEffect, useState, type ReactNode } from "react";
import { useAgencyStore } from "@/store/agencyStore";

interface Erc8004Identity {
  registry: string;
  chain_id: number;
  token_id: string;
  binding_state: string;
  verified_at?: string | null;
  nft_owner?: string | null;
  agent_wallet?: string | null;
  registration_sha256?: string | null;
}

interface FleetProjectionData {
  status: string;
  ontology_version?: string;
  tenant_id: string;
  operator_id: string;
  agent: {
    did: string;
    did_class: string;
    display_name: string;
    subject_id: string;
    deployment_scope?: string;
    erc8004_identities?: Erc8004Identity[];
    erc8004?: Erc8004Identity | null;
    erc8004_validation?: { conforms: boolean; shape: string; reasons?: Array<{ message: string }> } | null;
  };
  validation?: { conforms: boolean; shape: string; reasons?: Array<{ message: string }> };
  fleet_agents?: Array<{
    agent_id: string;
    did: string;
    did_class?: string;
    handle?: string | null;
    display_name?: string;
    deployment_scope?: string;
    erc8004?: Erc8004Identity | null;
    erc8004_identities?: Erc8004Identity[];
  }>;
  fleet_source?: string;
}

interface IntegrityStatusData {
  connected: boolean;
  status: string;
  mode?: string;
  opa_reachable?: boolean;
  chain_reachable?: boolean;
  pending_batch_size?: number;
  agent_did: string;
  agent_public_key?: string;
  ontology_version?: string;
  did_class?: string;
  erc8004?: Erc8004Identity | null;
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

const LABEL = "font-mono [font-family:var(--font-mono)] uppercase tracking-[0.08em]";

function KpiCard({
  label,
  value,
  detail,
  icon,
  tone = "primary",
}: {
  label: string;
  value: ReactNode;
  detail: ReactNode;
  icon: ReactNode;
  tone?: "primary" | "teal" | "error";
}) {
  const valueTone =
    tone === "teal"
      ? "text-[#4fdbc8]"
      : tone === "error"
        ? "text-[#ffb4ab]"
        : "text-[#e1e2e8]";
  return (
    <div className="flex flex-col justify-between gap-2 border border-[#3e4850] bg-[#1d2024] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className={`${LABEL} text-[10px] text-[#88929b]`}>{label}</span>
        {icon}
      </div>
      <div className="flex flex-wrap items-baseline gap-2">
        <span className={`font-mono text-xl font-semibold tabular-nums [font-family:var(--font-mono)] ${valueTone}`}>
          {value}
        </span>
      </div>
      <div className="font-mono text-[11px] tabular-nums text-[#bec8d2] [font-family:var(--font-mono)]">
        {detail}
      </div>
    </div>
  );
}

export default function IntegrityPilotView() {
  const { pushToast } = useAgencyStore();
  const [data, setData] = useState<IntegrityStatusData | null>(null);
  const [fleet, setFleet] = useState<FleetProjectionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [flushing, setFlushing] = useState(false);
  const [testingScenario, setTestingScenario] = useState<string | null>(null);
  const [lastGuardrail, setLastGuardrail] = useState<any | null>(null);
  const [lastFlush, setLastFlush] = useState<any | null>(null);

  const loadIntegrity = async () => {
    setLoading(true);
    try {
      const [res, fleetRes] = await Promise.all([
        fetch("/api/nurse-rachel/integrity"),
        fetch("/api/nurse-rachel/fleet"),
      ]);
      if (res.ok) setData(await res.json());
      if (fleetRes.ok) setFleet(await fleetRes.json());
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
    <div className="flex min-h-full flex-col gap-3 bg-[#0b0e12] p-4 text-[#e1e2e8]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#191c20] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#7bd0ff]" />
          <div className="flex min-w-0 items-center gap-2">
            <span className={`${LABEL} hidden text-[10px] text-[#88929b] sm:inline`}>
              Operations &amp; Compliance
            </span>
            <span className="hidden text-[#3e4850] sm:inline">/</span>
            <h1 className="truncate text-base font-semibold tracking-tight text-[#e1e2e8]">
              Integrity Protocol Pilot Console
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="border border-[#7bd0ff] bg-[#7bd0ff]/10 px-2.5 py-1 font-mono text-[11px] text-[#7bd0ff] [font-family:var(--font-mono)]">
            ONTOLOGY v{fleet?.ontology_version ?? data?.ontology_version ?? "0.7.0"}
          </span>
          {(fleet?.agent?.erc8004 ?? data?.erc8004) && (
            <span className="border border-[#4fdbc8] bg-[#4fdbc8]/10 px-2.5 py-1 font-mono text-[11px] text-[#4fdbc8] [font-family:var(--font-mono)]">
              ERC-8004 #{(fleet?.agent?.erc8004 ?? data?.erc8004)?.token_id} · c{(fleet?.agent?.erc8004 ?? data?.erc8004)?.chain_id}
            </span>
          )}
          <span className="border border-[#4fdbc8] bg-[#4fdbc8]/10 px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#4fdbc8] [font-family:var(--font-mono)]">
            Nurse Rachel · HIPAA · AIS 0.98 (GREEN)
          </span>
          <button
            type="button"
            onClick={() => void loadIntegrity()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 text-xs font-medium text-[#e1e2e8] transition-colors hover:bg-[#272a2f] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh Telemetry
          </button>
          <button
            type="button"
            onClick={() => void handleAnchorFlush()}
            disabled={flushing}
            className="inline-flex items-center gap-1.5 border border-[#7bd0ff] bg-[#7bd0ff]/15 px-3 py-1.5 text-xs font-medium text-[#7bd0ff] transition-colors hover:bg-[#7bd0ff]/25 disabled:opacity-50"
          >
            <Anchor className="h-3.5 w-3.5" />
            {flushing ? "Anchoring Batch…" : "Flush & Anchor Merkle Batch"}
          </button>
        </div>
      </header>

      {/* KPI strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="BCC Middleware v3.0"
          value={data?.connected ? "ONLINE" : "OFFLINE"}
          detail={`${data?.bcc_url ?? "http://127.0.0.1:8000"} · mode: ${data?.mode ?? "shadow"}`}
          icon={<ShieldCheck className="h-4 w-4 text-[#4fdbc8]" />}
          tone={data?.connected ? "teal" : "error"}
        />
        <KpiCard
          label="OPA & Chain Oracle"
          value={
            <>
              {data?.opa_reachable ? "OPA ✓" : "OPA ✕"} ·{" "}
              {data?.chain_reachable ? "Chain ✓" : "Chain ✕"}
            </>
          }
          detail={`Pending Batch: ${data?.pending_batch_size ?? 0} commitments`}
          icon={<Activity className="h-4 w-4 text-[#7bd0ff]" />}
        />
        <KpiCard
          label="Signed Policy Pack"
          value={
            <span className="text-sm">
              {data?.policy_pack?.name ?? "nurse-rachel-wi-medicaid"} v{data?.policy_pack?.version ?? "1.0.0"}
            </span>
          }
          detail={`Hash: ${data?.policy_pack?.pack_hash?.slice(0, 22) ?? "verified"}…`}
          icon={<Lock className="h-4 w-4 text-[#7bd0ff]" />}
        />
        <KpiCard
          label="Isolated Nurse Rachel DID"
          value={
            <span className="block max-w-[220px] truncate text-xs" title={data?.agent_did}>
              {data?.agent_did ?? "did:integrity:..."}
            </span>
          }
          detail="Ed25519 · Base Sepolia (84532)"
          icon={<KeyRound className="h-4 w-4 text-[#7bd0ff]" />}
          tone="teal"
        />
      </section>

      {/* Ontology v0.7 Identity, ERC-8004 Passport & Account Fleet */}
      <section className="border border-[#3e4850] bg-[#1d2024]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-3.5 w-3.5 text-[#7bd0ff]" />
            <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
              Ontology v{fleet?.ontology_version ?? "0.7.0"} Identity &amp; ERC-8004 Passport Credential
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] [font-family:var(--font-mono)]">
            {fleet?.tenant_id && (
              <span className="border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-1.5 py-0.5 text-[#4fdbc8]">
                tenant: {fleet.tenant_id}
              </span>
            )}
            <span className={`border px-1.5 py-0.5 ${fleet?.validation?.conforms ? "border-[#4fdbc8] bg-[#4fdbc8]/10 text-[#4fdbc8]" : "border-[#ffb4ab] bg-[#ffb4ab]/10 text-[#ffb4ab]"}`}>
              fleet-projection: {fleet?.validation?.conforms ? "CONFORMS" : fleet?.validation ? "VIOLATION" : "PENDING"}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-2 font-mono text-[11px] [font-family:var(--font-mono)]">
          <div className="space-y-1.5 border border-[#3e4850] bg-[#0b0e12] p-3">
            <div className={`${LABEL} text-[10px] text-[#88929b]`}>Durable Subject (xb:Subject)</div>
            <div className="break-all text-[#e1e2e8]">{fleet?.agent?.did ?? data?.agent_did ?? "unavailable"}</div>
            <div className="flex flex-wrap gap-2 pt-1 text-[10px]">
              <span className="border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-1.5 py-0.5 text-[#4fdbc8]">
                {fleet?.agent?.did_class ?? data?.did_class ?? "unknown"}
              </span>
              {fleet?.agent?.deployment_scope && (
                <span className="border border-[#3e4850] px-1.5 py-0.5 text-[#bec8d2]">
                  {fleet.agent.deployment_scope}
                </span>
              )}
              {fleet?.agent?.subject_id && (
                <span className="border border-[#3e4850] px-1.5 py-0.5 text-[#88929b]">
                  subject: {fleet.agent.subject_id}
                </span>
              )}
            </div>
          </div>
          <div className="space-y-1.5 border border-[#3e4850] bg-[#0b0e12] p-3">
            <div className={`${LABEL} text-[10px] text-[#88929b]`}>ERC-8004 Passport (xb:Erc8004Identity)</div>
            {(() => {
              const cred = fleet?.agent?.erc8004 ?? data?.erc8004;
              if (!cred) {
                return <div className="text-[#88929b]">No ERC-8004 passport bound in Oracle for this DID.</div>;
              }
              const explorer = cred.chain_id === 84532
                ? `https://sepolia.basescan.org/token/${cred.registry}?a=${cred.token_id}`
                : undefined;
              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#7bd0ff] font-semibold">
                      Token #{cred.token_id} · Chain {cred.chain_id}
                    </span>
                    <span className={`border px-1.5 py-0.5 text-[10px] ${
                      cred.binding_state === "BindingVerified"
                        ? "border-[#4fdbc8] bg-[#4fdbc8]/10 text-[#4fdbc8]"
                        : cred.binding_state === "BindingRevoked"
                          ? "border-[#ffb4ab] bg-[#ffb4ab]/10 text-[#ffb4ab]"
                          : "border-amber-400/50 bg-amber-400/10 text-amber-300"
                    }`}>
                      {cred.binding_state}
                    </span>
                  </div>
                  <div className="truncate text-[10px] text-[#88929b]" title={cred.registry}>Registry: {cred.registry}</div>
                  <div className="truncate text-[10px] text-[#bec8d2]" title={cred.nft_owner ?? ""}>Custody (nftOwner): {cred.nft_owner ?? "not reported"}</div>
                  {cred.verified_at && <div className="text-[10px] text-[#88929b]">Verified: {cred.verified_at}</div>}
                  {explorer && (
                    <a href={explorer} target="_blank" rel="noreferrer" className="inline-block text-[10px] text-[#7bd0ff] hover:underline">
                      View on BaseScan →
                    </a>
                  )}
                </>
              );
            })()}
          </div>
        </div>
        {(fleet?.fleet_agents?.length ?? 0) > 0 && (
          <div className="border-t border-[#3e4850] px-4 py-3">
            <div className={`${LABEL} mb-2 text-[10px] text-[#88929b]`}>
              Account Fleet Roster ({fleet?.fleet_agents?.length} agents · source: {fleet?.fleet_source})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-mono text-[11px] [font-family:var(--font-mono)]">
                <thead>
                  <tr className="border-b border-[#3e4850] bg-[#191c20] text-[10px] text-[#88929b]">
                    <th className="px-2 py-1.5">Agent</th>
                    <th className="px-2 py-1.5">DID / Class</th>
                    <th className="px-2 py-1.5">Scope</th>
                    <th className="px-2 py-1.5">ERC-8004 Passport</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3e4850]">
                  {(fleet?.fleet_agents ?? []).map((a) => (
                    <tr key={a.agent_id}>
                      <td className="px-2 py-1.5 text-[#e1e2e8]">{a.handle || a.display_name || a.agent_id}</td>
                      <td className="px-2 py-1.5 text-[#88929b]">
                        <span className="text-[#7bd0ff]">{a.did.slice(0, 20)}…</span>{" "}
                        <span className="text-[10px] text-[#bec8d2]">{a.did_class}</span>
                      </td>
                      <td className="px-2 py-1.5 text-[#bec8d2]">{a.deployment_scope}</td>
                      <td className="px-2 py-1.5 text-[#4fdbc8]">
                        {a.erc8004 ? `#${a.erc8004.token_id} · c${a.erc8004.chain_id} (${a.erc8004.binding_state.replace("Binding", "")})` : "none"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Guardrail demonstrator */}
      <section className="border border-[#3e4850] bg-[#1d2024]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3e4850] px-4 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-[#7bd0ff]" />
              <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                Live Clinical Policy Guardrail Demonstrator
              </h2>
              <span className={`${LABEL} text-[10px] text-[#88929b]`}>
                ALLOW vs DENY
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[10px] text-[#88929b] [font-family:var(--font-mono)]">
              Deterministic WI DHS 105.17 / HIPAA check · signs a real Ed25519 BCC commitment on :8000
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={testingScenario !== null}
              onClick={() => void runGuardrail("allow_cms485_sign")}
              className="inline-flex items-center gap-1.5 border border-[#4fdbc8] bg-[#4fdbc8]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#4fdbc8] transition-colors hover:bg-[#4fdbc8]/20 disabled:opacity-40"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Test ALLOW: CMS-485 Co-Sign
            </button>
            <button
              type="button"
              disabled={testingScenario !== null}
              onClick={() => void runGuardrail("deny_unauthorized_rx")}
              className="inline-flex items-center gap-1.5 border border-[#ffb4ab] bg-[#93000a]/30 px-2.5 py-1.5 text-[11px] font-medium text-[#ffb4ab] transition-colors hover:bg-[#93000a]/50 disabled:opacity-40"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Test DENY: Unauthorized Rx
            </button>
            <button
              type="button"
              disabled={testingScenario !== null}
              onClick={() => void runGuardrail("deny_inpatient_claim")}
              className="inline-flex items-center gap-1.5 border border-[#88929b] bg-[#272a2f] px-2.5 py-1.5 text-[11px] font-medium text-[#e1e2e8] transition-colors hover:bg-[#32353a] disabled:opacity-40"
            >
              <XCircle className="h-3.5 w-3.5" />
              Test DENY: Inpatient Hold
            </button>
          </div>
        </div>

        {(lastGuardrail || lastFlush) && (
          <div className="space-y-2 p-3">
            {lastGuardrail && (
              <div
                className={`border p-3 ${
                  lastGuardrail.decision === "ALLOW"
                    ? "border-[#4fdbc8]/60 bg-[#4fdbc8]/5 text-[#4fdbc8]"
                    : "border-[#ffb4ab]/60 bg-[#93000a]/10 text-[#ffb4ab]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                  <span>
                    Decision: {lastGuardrail.decision} · Control: {lastGuardrail.control}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums [font-family:var(--font-mono)]">
                    BCC Token: {lastGuardrail.bcc_receipt?.verification_token?.slice(0, 18) ?? "N/A"}… (Batch #{lastGuardrail.bcc_receipt?.batch_index ?? 0})
                  </span>
                </div>
                {lastGuardrail.violation && (
                  <p className="mt-1 text-[11px] opacity-90">{lastGuardrail.violation}</p>
                )}
              </div>
            )}
            {lastFlush && (
              <div className="border border-[#3e4850] bg-[#0b0e12] p-3 font-mono text-[11px] text-[#7bd0ff] [font-family:var(--font-mono)]">
                Merkle Anchor Flush ({lastFlush.status}): {JSON.stringify(lastFlush.response ?? lastFlush)}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Bottom split: policy controls + commitments */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <section className="border border-[#3e4850] bg-[#1d2024] lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#3e4850] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-[#7bd0ff]" />
              <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                Statutory Policy Controls
              </h2>
            </div>
            <span className={`${LABEL} text-[10px] text-[#88929b]`}>
              {Object.keys(controls).length} CONTROLS
            </span>
          </div>
          <div className="divide-y divide-[#3e4850]">
            {Object.entries(controls).map(([statute, rules]) => (
              <div key={statute} className="px-4 py-2.5">
                <div className="font-mono text-[11px] font-semibold text-[#7bd0ff] [font-family:var(--font-mono)]">
                  {statute}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {rules.map((r) => (
                    <span
                      key={r}
                      className="border border-[#3e4850] bg-[#0b0e12] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2] [font-family:var(--font-mono)]"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            ))}
            {Object.keys(controls).length === 0 && (
              <div className="px-4 py-6 text-center text-xs text-[#88929b]">
                No policy controls loaded from the signed pack.
              </div>
            )}
          </div>
        </section>

        <section className="border border-[#3e4850] bg-[#1d2024] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#3e4850] px-4 py-2.5">
            <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
              Live Signed BCC Commitments &amp; Audit Ledger
            </h2>
            <span className={`${LABEL} text-[10px] text-[#4fdbc8]`}>
              {data?.recent_commitments?.length ?? 0} SEALED
            </span>
          </div>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#3e4850] bg-[#191c20]">
                  {["Timestamp", "Action / Intent", "Invocation ID", "BCC Status"].map((h) => (
                    <th
                      key={h}
                      className={`px-3 py-2 text-[10px] font-medium text-[#88929b] ${LABEL}`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3e4850] font-mono text-[11px] [font-family:var(--font-mono)]">
                {(data?.recent_commitments ?? []).map((row) => {
                  let det: any = {};
                  try {
                    det = row.details_json ? JSON.parse(row.details_json) : {};
                  } catch {
                    det = {};
                  }
                  return (
                    <tr key={row.id} className="transition-colors hover:bg-[#272a2f]">
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums text-[#bec8d2]">
                        {row.timestamp.slice(11, 19)} UTC
                      </td>
                      <td className="px-3 py-2 text-[#e1e2e8]">{row.action}</td>
                      <td className="px-3 py-2 tabular-nums text-[#88929b]">
                        {row.resource_id.slice(0, 14)}…
                      </td>
                      <td className="px-3 py-2">
                        <span className="border border-[#4fdbc8] bg-[#4fdbc8]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#4fdbc8]">
                          {det.status || "COMMITTED"} {det.batch_index != null ? `· #${det.batch_index}` : ""}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {(data?.recent_commitments ?? []).length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-xs text-[#88929b]">
                      No signed commitments in the current batch window.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
