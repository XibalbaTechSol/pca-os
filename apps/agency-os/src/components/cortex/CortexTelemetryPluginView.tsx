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
  agent_hub: "#C9A84C",
  bcc_intent: "#E6CFA0",
  document_seal: "#34D399",
  clinical_ia: "#38BDF8",
};

export default function CortexTelemetryPluginView() {
  const { pushToast } = useAgencyStore();
  const [data, setData] = useState<CortexTelemetryData | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [filterKind, setFilterKind] = useState<string>("all");
  const [thought, setThought] = useState("");
  const [category, setCategory] = useState("clinical_observation");
  const [submitting, setSubmitting] = useState(false);

  const loadTelemetry = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/nurse-rachel/cortex-telemetry");
      if (res.ok) {
        const d: CortexTelemetryData = await res.json();
        setData(d);
        if (!selectedNode && d.graph.nodes.length > 0) {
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

  const nodes = data?.graph.nodes ?? [];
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
    <div className="mx-auto max-w-[1480px] space-y-5 p-5 lg:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">
            Simplified Super-Cortex Plugin · Heritage Health Services LLC
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            Cortex Telemetry — Nurse Rachel Provenance
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Lightweight 2D provenance view of Nurse Rachel&apos;s Ed25519 DID, signed BCC intent edges, sealed CMS-485/PA forms, and local Super-Cortex Merkle state.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadTelemetry()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Telemetry
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-[#C9A84C]/25 bg-zinc-900 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Super-Cortex Provenance DB</span>
            <Database className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-emerald-300">
            {data?.cortex.connected ? `${data.cortex.facts_count.toLocaleString()} Facts` : "Local Mode"}
          </div>
          <div className="mt-1 font-mono text-[11px] text-zinc-400">
            {data?.cortex.agents_count ?? 0} agents · {(data?.cortex.smt_nodes_count ?? 0).toLocaleString()} SMT nodes
          </div>
        </div>

        <div className="rounded-2xl border border-[#C9A84C]/25 bg-zinc-900 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Nurse Rachel BCC Intents</span>
            <ShieldCheck className="h-4 w-4 text-[#C9A84C]" />
          </div>
          <div className="mt-2 text-lg font-bold text-[#E6CFA0]">
            {data?.counts.bcc_commitments ?? 0} Signed
          </div>
          <div className="mt-1 font-mono text-[11px] text-zinc-400">
            Ed25519 RFC 8785 Commitments
          </div>
        </div>

        <div className="rounded-2xl border border-[#C9A84C]/25 bg-zinc-900 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Sealed Forms &amp; PCST IAs</span>
            <FileCheck2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-zinc-100">
            {data?.counts.sealed_forms ?? 0} Forms · {data?.counts.pcst_assessments ?? 0} IAs
          </div>
          <div className="mt-1 font-mono text-[11px] text-zinc-400">
            SHA-256 Tamper-Evident Vault
          </div>
        </div>

        <div className="rounded-2xl border border-[#C9A84C]/25 bg-zinc-900 p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Provenance Graph</span>
            <GitBranch className="h-4 w-4 text-[#C9A84C]" />
          </div>
          <div className="mt-2 text-lg font-bold text-zinc-100">
            {data?.counts.graph_nodes ?? 0} Nodes · {data?.counts.graph_edges ?? 0} Edges
          </div>
          <div className="mt-1 truncate font-mono text-[10px] text-emerald-300">
            {data?.agent_did?.slice(0, 26) ?? "did:integrity:..."}…
          </div>
        </div>
      </div>

      {/* Main Split: Simplified 2D SVG Graph + Inspector / Note Recorder */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Interactive 2D SVG Provenance Graph */}
        <div className="rounded-2xl border border-[#C9A84C]/25 bg-[#06101F] p-4 lg:col-span-7">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#E6CFA0]">
              <Brain className="h-4 w-4 text-[#C9A84C]" />
              <span>Nurse Rachel Live Provenance Graph (2D Simplified)</span>
            </div>
            <div className="flex items-center gap-3 text-[10px] text-zinc-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#E6CFA0]" /> BCC Intent
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#34D399]" /> Document Seal
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#38BDF8]" /> Clinical IA
              </span>
            </div>
          </div>

          <svg viewBox="0 0 620 380" className="h-[360px] w-full rounded-xl bg-[#08172C]">
            {/* Radial Edges */}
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
                  stroke={active ? "#C9A84C" : "rgba(201,168,76,0.28)"}
                  strokeWidth={active ? 2 : 1}
                />
              );
            })}

            {/* Satellite Nodes */}
            {satellites.map((n, idx) => {
              const angle = (idx / Math.max(satellites.length, 1)) * Math.PI * 2 - Math.PI / 2;
              const x = cx + Math.cos(angle) * rx;
              const y = cy + Math.sin(angle) * ry;
              const color = NODE_COLORS[n.kind] ?? "#E6CFA0";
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
                    stroke={active ? "#FFFFFF" : "#06101F"}
                    strokeWidth={2}
                  />
                  <text
                    x={x}
                    y={y + 20}
                    textAnchor="middle"
                    fill="#E2E8F0"
                    fontSize="9"
                    fontFamily="Inter, sans-serif"
                  >
                    {n.label.slice(0, 18)}
                  </text>
                </g>
              );
            })}

            {/* Center Agent Hub */}
            {hub && (
              <g onClick={() => setSelectedNode(hub)} style={{ cursor: "pointer" }}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={26}
                  fill="#0A1F3A"
                  stroke="#C9A84C"
                  strokeWidth={3}
                />
                <text
                  x={cx}
                  y={cy - 2}
                  textAnchor="middle"
                  fill="#E6CFA0"
                  fontSize="10"
                  fontWeight="700"
                >
                  Nurse
                </text>
                <text
                  x={cx}
                  y={cy + 10}
                  textAnchor="middle"
                  fill="#C9A84C"
                  fontSize="9"
                  fontWeight="700"
                >
                  Rachel
                </text>
              </g>
            )}
          </svg>
        </div>

        {/* Right Panel: Selected Node Inspector + Record Thought */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-2xl border border-[#C9A84C]/25 bg-zinc-900 p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold uppercase tracking-wider text-[#C9A84C]">
                Selected Node Inspector
              </span>
              {selectedNode && (
                <span className="rounded bg-[#132D50] px-2 py-0.5 font-mono text-[10px] text-[#E6CFA0]">
                  {selectedNode.kind}
                </span>
              )}
            </div>
            {selectedNode ? (
              <div className="mt-3 space-y-2">
                <div className="text-sm font-bold text-zinc-100">{selectedNode.label}</div>
                <p className="text-zinc-300">{selectedNode.summary}</p>
                <div className="rounded-lg bg-zinc-950 p-2 font-mono text-[11px] text-emerald-300 break-all">
                  Hash / ID: {selectedNode.hash}
                </div>
                <div className="font-mono text-[10px] text-zinc-400">
                  Timestamp: {selectedNode.timestamp}
                </div>
              </div>
            ) : (
              <p className="mt-3 text-zinc-400">Click any node in the graph to inspect its cryptographic provenance.</p>
            )}
          </div>

          <form
            onSubmit={(e) => void handleRecordNote(e)}
            className="space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-xs"
          >
            <div className="flex items-center gap-2 font-semibold text-zinc-100">
              <Activity className="h-4 w-4 text-[#C9A84C]" />
              <span>Record Signed Clinical Telemetry Note</span>
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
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
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100 outline-none focus:border-[#C9A84C]"
            />
            <button
              type="submit"
              disabled={submitting || !thought.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#C9A84C] px-3.5 py-2 font-bold text-[#06101F] hover:bg-[#E6CFA0] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? "Signing & Committing..." : "Sign & Record to Cortex Telemetry"}
            </button>
          </form>
        </div>
      </div>

      {/* Unified Telemetry Timeline */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-zinc-100">
            Nurse Rachel Telemetry Stream ({filteredTimeline.length})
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
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                  filterKind === f.id
                    ? "bg-[#C9A84C] font-bold text-[#06101F]"
                    : "bg-zinc-950 text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
          {filteredTimeline.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="font-semibold text-zinc-100">{item.title}</span>
                  <span className="rounded bg-[#132D50] px-1.5 py-0.5 font-mono text-[10px] text-[#E6CFA0]">
                    {item.kind}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-400">{item.detail}</div>
              </div>
              <div className="text-right font-mono text-[10px] text-zinc-400">
                <div className="text-emerald-300">{item.hash.slice(0, 18)}…</div>
                <div>{item.timestamp.slice(0, 19).replace("T", " ")} UTC</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
