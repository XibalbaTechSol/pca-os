import {
  Activity,
  Brain,
  CheckCircle2,
  Database,
  FileCheck2,
  GitBranch,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { useAgencyStore } from "@/store/agencyStore";

interface GraphNode {
  id: string;
  label: string;
  kind: "agent_hub" | "bcc_intent" | "document_seal" | "clinical_ia";
  hash: string;
  summary: string;
  timestamp: string;
}

interface TimelineItem {
  id: string;
  kind: "bcc_intent" | "document_seal" | "clinical_ia" | "chat_turn";
  title: string;
  detail: string;
  hash: string;
  timestamp: string;
}

interface CortexTelemetryData {
  agent_did: string;
  agency: string;
  cortex: {
    connected: boolean;
    agents_count: number;
    facts_count: number;
    event_log_count: number;
    smt_nodes_count: number;
  };
  counts: {
    bcc_commitments: number;
    sealed_forms: number;
    pcst_assessments: number;
    chat_turns: number;
    graph_nodes: number;
    graph_edges: number;
  };
  graph: {
    nodes: GraphNode[];
    edges: Array<{ source: string; target: string; relation: string }>;
  };
  timeline: TimelineItem[];
}

const NODE_COLORS: Record<string, string> = {
  agent_hub: "#7bd0ff",
  bcc_intent: "#4fdbc8",
  document_seal: "#e1e2e8",
  clinical_ia: "#88929b",
};

const LABEL = "font-mono [font-family:var(--font-mono)] uppercase tracking-[0.08em]";

export default function CortexTelemetryPluginView() {
  const { pushToast } = useAgencyStore();
  const [data, setData] = useState<CortexTelemetryData | null>(null);
  const [fleetInfo, setFleetInfo] = useState<{ ontology_version?: string; did_class?: string; erc8004?: { token_id: string; chain_id: number; binding_state: string } | null } | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [filterKind, setFilterKind] = useState<string>("all");
  const [thought, setThought] = useState("");
  const [category, setCategory] = useState("clinical_observation");
  const [submitting, setSubmitting] = useState(false);

  const loadTelemetry = async () => {
    setLoading(true);
    try {
      const [res, fleetRes] = await Promise.all([
        fetch("/api/nurse-rachel/cortex-telemetry"),
        fetch("/api/nurse-rachel/fleet"),
      ]);
      if (fleetRes.ok) {
        const f = await fleetRes.json();
        setFleetInfo({ ontology_version: f.ontology_version, did_class: f.agent?.did_class, erc8004: f.agent?.erc8004 ?? null });
      }
      if (res.ok) {
        const d: CortexTelemetryData = await res.json();
        setData(d);
        if (!selectedNode && (d.graph?.nodes?.length ?? 0) > 0) {
          setSelectedNode(d.graph.nodes[0]);
        }
      }
    } catch (err) {
      pushToast(`Cortex telemetry error: ${String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTelemetry();
  }, []);

  const handleRecordNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!thought.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/nurse-rachel/cortex-telemetry/note", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thought, category }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const out = await res.json();
      setThought("");
      pushToast(
        `Signed telemetry note committed (${out.integrity?.status ?? "COMMITTED"})`,
        "success",
      );
      await loadTelemetry();
    } catch (err) {
      pushToast(`Failed to record note: ${String(err)}`, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const nodes = data?.graph?.nodes ?? [];
  const hub = nodes[0] ?? null;
  const satellites = nodes.slice(1);
  const cx = 310;
  const cy = 190;
  const rx = 225;
  const ry = 135;

  const filteredTimeline = (data?.timeline ?? []).filter(
    (item) => filterKind === "all" || item.kind === filterKind,
  );

  return (
    <div className="flex min-h-full flex-col gap-3 bg-[#0b0e12] p-4 text-[#e1e2e8]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#191c20] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Brain className="h-4 w-4 shrink-0 text-[#7bd0ff]" />
          <div className="flex min-w-0 items-center gap-2">
            <span className={`${LABEL} hidden text-[10px] text-[#88929b] sm:inline`}>
              Cortex
            </span>
            <span className="hidden text-[#3e4850] sm:inline">/</span>
            <h1 className="truncate text-base font-semibold tracking-tight text-[#e1e2e8]">
              Cortex Telemetry · Nurse Rachel Provenance
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="border border-[#7bd0ff]/60 bg-[#7bd0ff]/10 px-2 py-1 font-mono text-[10px] text-[#7bd0ff] [font-family:var(--font-mono)]">
            v{fleetInfo?.ontology_version ?? "0.7.0"}{fleetInfo?.did_class ? ` · ${fleetInfo.did_class}` : ""}
          </span>
          {fleetInfo?.erc8004 && (
            <span className="border border-[#4fdbc8]/60 bg-[#4fdbc8]/10 px-2 py-1 font-mono text-[10px] text-[#4fdbc8] [font-family:var(--font-mono)]">
              ERC-8004 #{fleetInfo.erc8004.token_id} · c{fleetInfo.erc8004.chain_id}
            </span>
          )}
          <span className="border border-[#4fdbc8] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#4fdbc8] [font-family:var(--font-mono)]">
            {(data?.agent_did ?? "did:integrity").slice(0, 26)}…
          </span>
          <button
            type="button"
            onClick={() => void loadTelemetry()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 text-xs font-medium text-[#e1e2e8] transition-colors hover:bg-[#272a2f] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </header>

      {/* KPI strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex flex-col justify-between gap-2 border border-[#3e4850] bg-[#1d2024] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className={`${LABEL} text-[10px] text-[#88929b]`}>Super-Cortex DB</span>
            <Database className="h-4 w-4 text-[#4fdbc8]" />
          </div>
          <div className="font-mono text-xl font-semibold tabular-nums text-[#4fdbc8] [font-family:var(--font-mono)]">
            {data?.cortex.connected ? `${data.cortex.facts_count.toLocaleString()} Facts` : "Local Mode"}
          </div>
          <div className="font-mono text-[11px] tabular-nums text-[#bec8d2] [font-family:var(--font-mono)]">
            {data?.cortex.agents_count ?? 0} agents · {(data?.cortex.smt_nodes_count ?? 0).toLocaleString()} SMT nodes
          </div>
        </div>
        <div className="flex flex-col justify-between gap-2 border border-[#3e4850] bg-[#1d2024] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className={`${LABEL} text-[10px] text-[#88929b]`}>BCC Intents</span>
            <ShieldCheck className="h-4 w-4 text-[#7bd0ff]" />
          </div>
          <div className="font-mono text-xl font-semibold tabular-nums text-[#7bd0ff] [font-family:var(--font-mono)]">
            {data?.counts.bcc_commitments ?? 0} Signed
          </div>
          <div className="font-mono text-[11px] text-[#bec8d2] [font-family:var(--font-mono)]">
            Ed25519 · RFC 8785 Commitments
          </div>
        </div>
        <div className="flex flex-col justify-between gap-2 border border-[#3e4850] bg-[#1d2024] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className={`${LABEL} text-[10px] text-[#88929b]`}>Sealed Forms &amp; PCST</span>
            <FileCheck2 className="h-4 w-4 text-[#4fdbc8]" />
          </div>
          <div className="font-mono text-xl font-semibold tabular-nums text-[#e1e2e8] [font-family:var(--font-mono)]">
            {data?.counts.sealed_forms ?? 0} · {data?.counts.pcst_assessments ?? 0}
          </div>
          <div className="font-mono text-[11px] text-[#bec8d2] [font-family:var(--font-mono)]">
            Forms · IAs · SHA-256 Vault
          </div>
        </div>
        <div className="flex flex-col justify-between gap-2 border border-[#3e4850] bg-[#1d2024] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className={`${LABEL} text-[10px] text-[#88929b]`}>Provenance Graph</span>
            <GitBranch className="h-4 w-4 text-[#7bd0ff]" />
          </div>
          <div className="font-mono text-xl font-semibold tabular-nums text-[#e1e2e8] [font-family:var(--font-mono)]">
            {data?.counts.graph_nodes ?? 0} / {data?.counts.graph_edges ?? 0}
          </div>
          <div className="font-mono text-[11px] text-[#bec8d2] [font-family:var(--font-mono)]">
            Nodes / Edges · 2D Simplified
          </div>
        </div>
      </section>

      {/* Main split: graph + inspector */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Graph */}
        <section className="flex flex-col border border-[#3e4850] bg-[#1d2024] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Brain className="h-3.5 w-3.5 text-[#7bd0ff]" />
              <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                Nurse Rachel Provenance Graph
              </h2>
              <span className={`${LABEL} text-[10px] text-[#88929b]`}>2D</span>
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px] text-[#bec8d2] [font-family:var(--font-mono)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 bg-[#4fdbc8]" /> BCC Intent
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 bg-[#e1e2e8]" /> Document Seal
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 bg-[#88929b]" /> Clinical IA
              </span>
            </div>
          </div>
          <div className="p-3">
            <svg viewBox="0 0 620 380" className="h-[360px] w-full border border-[#3e4850] bg-[#0b0e12]">
              {nodes.length === 0 && (
                <>
                  <text x="310" y="182" textAnchor="middle" fill="#bec8d2" fontSize="13">
                    No provenance nodes yet
                  </text>
                  <text x="310" y="202" textAnchor="middle" fill="#88929b" fontSize="11">
                    Signed BCC commitments will appear here.
                  </text>
                </>
              )}
              {/* Radial edges */}
              {satellites.map((n, idx) => {
                const angle = (idx / Math.max(satellites.length, 1)) * Math.PI * 2 - Math.PI / 2;
                const x = cx + Math.cos(angle) * rx;
                const y = cy + Math.sin(angle) * ry;
                const active = selectedNode?.id === n.id;
                return (
                  <line
                    key={`edge-${n.id}`}
                    x1={cx}
                    y1={cy}
                    x2={x}
                    y2={y}
                    stroke={active ? "#7bd0ff" : "rgba(123,208,255,0.22)"}
                    strokeWidth={active ? 2 : 1}
                  />
                );
              })}

              {/* Satellite nodes */}
              {satellites.map((n, idx) => {
                const angle = (idx / Math.max(satellites.length, 1)) * Math.PI * 2 - Math.PI / 2;
                const x = cx + Math.cos(angle) * rx;
                const y = cy + Math.sin(angle) * ry;
                const color = NODE_COLORS[n.kind] ?? "#bec8d2";
                const active = selectedNode?.id === n.id;
                return (
                  <g
                    key={n.id}
                    onClick={() => setSelectedNode(n)}
                    style={{ cursor: "pointer" }}
                  >
                    <circle
                      cx={x}
                      cy={y}
                      r={active ? 11 : 8}
                      fill={color}
                      stroke={active ? "#e1e2e8" : "#0b0e12"}
                      strokeWidth={2}
                    />
                    <text
                      x={x}
                      y={y + 20}
                      textAnchor="middle"
                      fill="#bec8d2"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {n.label.slice(0, 18)}
                    </text>
                  </g>
                );
              })}

              {/* Center agent hub */}
              {hub && (
                <g onClick={() => setSelectedNode(hub)} style={{ cursor: "pointer" }}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={26}
                    fill="#191c20"
                    stroke="#7bd0ff"
                    strokeWidth={2}
                  />
                  <text
                    x={cx}
                    y={cy - 2}
                    textAnchor="middle"
                    fill="#e1e2e8"
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="IBM Plex Sans, sans-serif"
                  >
                    Nurse
                  </text>
                  <text
                    x={cx}
                    y={cy + 10}
                    textAnchor="middle"
                    fill="#7bd0ff"
                    fontSize="9"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    Rachel
                  </text>
                </g>
              )}
            </svg>
          </div>
        </section>

        {/* Inspector + note recorder */}
        <div className="space-y-3 lg:col-span-5">
          <section className="border border-[#3e4850] bg-[#1d2024]">
            <div className="flex items-center justify-between border-b border-[#3e4850] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Activity className="h-3.5 w-3.5 text-[#7bd0ff]" />
                <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  Selected Node Inspector
                </h2>
              </div>
              {selectedNode && (
                <span className="border border-[#3e4850] bg-[#0b0e12] px-1.5 py-0.5 font-mono text-[10px] text-[#7bd0ff] [font-family:var(--font-mono)]">
                  {selectedNode.kind}
                </span>
              )}
            </div>
            <div className="p-4 text-xs">
              {selectedNode ? (
                <div className="space-y-2">
                  <div className="text-sm font-semibold text-[#e1e2e8]">{selectedNode.label}</div>
                  <p className="text-[#bec8d2]">{selectedNode.summary}</p>
                  <div className="break-all border border-[#3e4850] bg-[#0b0e12] p-2 font-mono text-[11px] text-[#4fdbc8] [font-family:var(--font-mono)]">
                    Hash / ID: {selectedNode.hash}
                  </div>
                  <div className="font-mono text-[10px] tabular-nums text-[#88929b] [font-family:var(--font-mono)]">
                    Timestamp: {selectedNode.timestamp}
                  </div>
                </div>
              ) : (
                <p className="text-[#88929b]">
                  Click any node in the graph to inspect its cryptographic provenance.
                </p>
              )}
            </div>
          </section>

          <form
            onSubmit={(e) => void handleRecordNote(e)}
            className="space-y-2.5 border border-[#3e4850] bg-[#1d2024] p-4 text-xs"
          >
            <div className="flex items-center gap-2 border-b border-[#3e4850] pb-2 text-sm font-semibold text-[#e1e2e8]">
              <Activity className="h-4 w-4 text-[#7bd0ff]" />
              <span>Record Signed Telemetry Note</span>
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
            >
              <option value="clinical_observation">Clinical Observation</option>
              <option value="compliance">DHS 105.17 Compliance Check</option>
              <option value="care_plan">Care Plan / CMS-485 Update</option>
              <option value="safety">Patient Safety / Fall Alert</option>
            </select>
            <textarea
              rows={2}
              value={thought}
              onChange={(e) => setThought(e.target.value)}
              placeholder="Log a Nurse Rachel telemetry observation (signed with Ed25519 DID -> BCC)..."
              className="w-full resize-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
            />
            <button
              type="submit"
              disabled={submitting || !thought.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 bg-[#7bd0ff] px-3.5 py-2 text-xs font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? "Signing & Committing…" : "Sign & Record to Cortex"}
            </button>
          </form>
        </div>
      </div>

      {/* Unified timeline */}
      <section className="border border-[#3e4850] bg-[#1d2024]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] px-4 py-2.5">
          <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
            Nurse Rachel Telemetry Stream
            <span className="ml-2 font-mono text-[10px] tabular-nums text-[#88929b] [font-family:var(--font-mono)]">
              {filteredTimeline.length}
            </span>
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "all", label: "All" },
              { id: "bcc_intent", label: "BCC Intents" },
              { id: "document_seal", label: "Document Seals" },
              { id: "clinical_ia", label: "Clinical IA / PCST" },
              { id: "chat_turn", label: "Chat Turns" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterKind(f.id)}
                className={`border px-2 py-0.5 font-mono text-[10px] transition-colors [font-family:var(--font-mono)] ${
                  filterKind === f.id
                    ? "border-[#7bd0ff] bg-[#7bd0ff]/10 text-[#7bd0ff]"
                    : "border-[#3e4850] bg-[#0b0e12] text-[#bec8d2] hover:bg-[#272a2f]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[300px] divide-y divide-[#3e4850]/60 overflow-y-auto">
          {filteredTimeline.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-[#272a2f]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#4fdbc8]" />
                  <span className="text-xs font-medium text-[#e1e2e8]">{item.title}</span>
                  <span className="border border-[#3e4850] bg-[#0b0e12] px-1.5 py-0.5 font-mono text-[10px] text-[#7bd0ff] [font-family:var(--font-mono)]">
                    {item.kind}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#bec8d2]">{item.detail}</div>
              </div>
              <div className="text-right font-mono text-[10px] tabular-nums text-[#88929b] [font-family:var(--font-mono)]">
                <div className="text-[#4fdbc8]">{item.hash.slice(0, 18)}…</div>
                <div>{item.timestamp.slice(0, 19).replace("T", " ")} UTC</div>
              </div>
            </div>
          ))}
          {filteredTimeline.length === 0 && (
            <div className="px-4 py-8 text-center text-xs text-[#88929b]">
              No telemetry events for this filter.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
