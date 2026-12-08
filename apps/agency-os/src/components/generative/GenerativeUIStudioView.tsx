import {
  BookmarkPlus,
  Code2,
  Database,
  Eye,
  Layers,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Table2,
} from "lucide-react";
import { useEffect, useState } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

interface TableMeta {
  name: string;
  row_count: number;
  columns: string[];
}

interface DataFabricSummary {
  agency: string;
  total_tables: number;
  total_rows: number;
  forwardhealth_forms_count: number;
  se_wi_hospitals_count: number;
  tables: TableMeta[];
}

interface OmniSurface {
  title: string;
  summary: string;
  tables_queried: string[];
  record_counts: Record<string, number>;
  total_records_analyzed: number;
  dsl: string;
  data_preview: Record<string, Array<Record<string, any>>>;
  integrity?: {
    status: string;
    agent_did: string;
    authorized: boolean;
    verification_token?: string | null;
    batch_index?: number | null;
    nonce?: number;
  };
  suggested_prompts: string[];
}

interface GenerativeUIStudioViewProps {
  actionHandlers: OpenUIActionHandlers;
}

const BLUEPRINTS = [
  {
    label: "Executive Agency 360°",
    prompt: "Executive Agency 360° across clients, referrals, claims, and EVV",
  },
  {
    label: "Contacts & Client Links",
    prompt: "Show all auto-created contacts, labels, and linked clients",
  },
  {
    label: "ForwardHealth Forms & SE WI ROIs",
    prompt: "Inspect ForwardHealth forms, CMS-485s, vault docs, and SE WI hospital ROIs",
  },
  {
    label: "Referral → IA → Care Plans",
    prompt: "Show referrals, initial assessment pcst_screens, and active care_plans",
  },
  {
    label: "EVV Shifts & 837P Billing",
    prompt: "Analyze evv_shifts, 837P claims revenue, and payer_contracts",
  },
  {
    label: "Compliance & Staff Clearances",
    prompt: "Audit background_clearances, governance_audits, incident_reports, and audit_logs",
  },
];

export default function GenerativeUIStudioView({
  actionHandlers,
}: GenerativeUIStudioViewProps) {
  const { saveArtifact, pushToast } = useAgencyStore();
  const [fabric, setFabric] = useState<DataFabricSummary | null>(null);
  const [tableSearch, setTableSearch] = useState("");
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [prompt, setPrompt] = useState(BLUEPRINTS[0].prompt);
  const [generating, setGenerating] = useState(false);
  const [surface, setSurface] = useState<OmniSurface | null>(null);
  const [showDsl, setShowDsl] = useState(false);
  const [showJson, setShowJson] = useState(false);

  const loadFabric = async () => {
    try {
      const res = await fetch("/api/openui/data-fabric");
      if (res.ok) {
        setFabric(await res.json());
      }
    } catch (err) {
      pushToast(`Failed to load Data Fabric: ${String(err)}`, "error");
    }
  };

  const runGenerate = async (targetPrompt = prompt, explicitTables?: string[]) => {
    const cleanPrompt = targetPrompt.trim();
    if (!cleanPrompt) return;
    setGenerating(true);
    try {
      const tablesArg = explicitTables !== undefined ? explicitTables : selectedTables;
      const res = await fetch("/api/openui/omni-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: cleanPrompt,
          selected_tables: tablesArg.length > 0 ? tablesArg : undefined,
          limit: 25,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: OmniSurface = await res.json();
      setSurface(data);
    } catch (err) {
      pushToast(`Generative UI error: ${String(err)}`, "error");
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    void loadFabric();
    void runGenerate(BLUEPRINTS[0].prompt, []);
  }, []);

  const toggleTable = (name: string) => {
    setSelectedTables((prev) =>
      prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name],
    );
  };

  const inspectSingleTable = (name: string) => {
    const nextPrompt = `Inspect live table ${name}`;
    setPrompt(nextPrompt);
    setSelectedTables([name]);
    void runGenerate(nextPrompt, [name]);
  };

  const filteredTables = (fabric?.tables ?? []).filter(
    (t) =>
      !tableSearch.trim() ||
      t.name.toLowerCase().includes(tableSearch.trim().toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-[1520px] space-y-5 p-5 lg:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">
            Heritage Health Services LLC · Full-Data Omni-Canvas
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            Generative UI Studio (All-Data Access)
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Connected live to{" "}
            <strong className="text-[#E6CFA0]">{fabric?.total_tables ?? 37} SQLite tables</strong> (
            {(fabric?.total_rows ?? 0).toLocaleString()} live rows),{" "}
            <strong className="text-[#E6CFA0]">{fabric?.forwardhealth_forms_count ?? 124} ForwardHealth PDFs</strong>, and{" "}
            <strong className="text-[#E6CFA0]">{fabric?.se_wi_hospitals_count ?? 12} SE WI Hospitals</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadFabric()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Data Fabric
          </button>
          {surface && (
            <button
              type="button"
              onClick={() => {
                void saveArtifact(
                  surface.title,
                  surface.dsl,
                  prompt,
                );
                pushToast(`Saved "${surface.title}" to Artifacts`, "success");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9A84C] px-3.5 py-2 text-xs font-bold text-[#06101F] hover:bg-[#E6CFA0]"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Save UI Artifact
            </button>
          )}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Sidebar: Live All-Data Fabric (All 37 Tables) */}
        <aside className="space-y-3 rounded-2xl border border-[#C9A84C]/20 bg-zinc-900 p-4 lg:col-span-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#C9A84C]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                Live Data Fabric ({fabric?.total_tables ?? 0})
              </h2>
            </div>
            {selectedTables.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedTables([])}
                className="text-[11px] font-medium text-[#E6CFA0] hover:underline"
              >
                Clear ({selectedTables.length})
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Filter 37 tables..."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-1.5 pl-8 pr-2.5 text-xs text-zinc-100 outline-none focus:border-[#C9A84C]"
            />
          </div>

          <div className="max-h-[600px] space-y-1.5 overflow-y-auto pr-1 text-xs">
            {filteredTables.map((t) => {
              const checked = selectedTables.includes(t.name);
              return (
                <div
                  key={t.name}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition ${
                    checked
                      ? "border-[#C9A84C] bg-[#132D50] text-[#E6CFA0]"
                      : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
                  }`}
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTable(t.name)}
                      className="accent-[#C9A84C]"
                    />
                    <span className="truncate font-mono text-[11px]">{t.name}</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                      {t.row_count}
                    </span>
                    <button
                      type="button"
                      title={`Visualize ${t.name}`}
                      onClick={() => inspectSingleTable(t.name)}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-[#E6CFA0]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right Omni-Canvas */}
        <div className="space-y-4 lg:col-span-9">
          {/* Prompt Bar + Blueprints */}
          <div className="space-y-3 rounded-2xl border border-[#C9A84C]/25 bg-zinc-900 p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runGenerate(prompt);
              }}
              className="flex flex-wrap gap-2"
            >
              <div className="relative min-w-[260px] flex-1">
                <Sparkles className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#C9A84C]" />
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ask to generate any live UI across all 37 tables (e.g. 'Show clients, auto-created contacts, and open prior auths')..."
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 py-2 pl-9 pr-3 text-xs text-zinc-100 outline-none focus:border-[#C9A84C]"
                />
              </div>
              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9A84C] px-4 py-2 text-xs font-bold text-[#06101F] hover:bg-[#E6CFA0] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {generating ? "Synthesizing..." : "Generate Live UI"}
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {BLUEPRINTS.map((bp) => (
                <button
                  key={bp.label}
                  type="button"
                  onClick={() => {
                    setPrompt(bp.prompt);
                    setSelectedTables([]);
                    void runGenerate(bp.prompt, []);
                  }}
                  className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-[#C9A84C] hover:text-[#E6CFA0]"
                >
                  {bp.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Integrity Protocol BCC Attestation Banner */}
          {surface?.integrity && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-4 py-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2 text-emerald-300">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span className="font-semibold">Integrity Protocol BCC:</span>
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono font-bold text-emerald-200">
                  {surface.integrity.status} ({surface.integrity.authorized ? "AUTHORIZED" : "DENIED"})
                </span>
                <span className="font-mono text-zinc-400">
                  DID: {surface.integrity.agent_did.slice(0, 26)}…
                </span>
              </div>
              <div className="font-mono text-zinc-300">
                {surface.integrity.verification_token
                  ? `Token: ${surface.integrity.verification_token.slice(0, 14)}… · Batch #${surface.integrity.batch_index ?? 0}`
                  : `Nonce #${surface.integrity.nonce ?? 0}`}
              </div>
            </div>
          )}

          {/* Grounded Context Strip */}
          {surface && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C9A84C]/20 bg-zinc-900 px-4 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[#C9A84C]" />
                <span className="text-zinc-400">Live Tables Queried:</span>
                {surface.tables_queried.map((t) => (
                  <span
                    key={t}
                    className="rounded bg-[#132D50] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#E6CFA0]"
                  >
                    {t} ({surface.record_counts[t] ?? 0})
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowDsl((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] text-zinc-300 hover:text-[#E6CFA0]"
                >
                  <Code2 className="h-3 w-3" />
                  {showDsl ? "Hide DSL" : "Inspect DSL"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowJson((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] text-zinc-300 hover:text-[#E6CFA0]"
                >
                  <Table2 className="h-3 w-3" />
                  {showJson ? "Hide JSON" : "Raw Data JSON"}
                </button>
              </div>
            </div>
          )}

          {/* Optional DSL / Raw JSON Inspectors */}
          {showDsl && surface && (
            <pre className="max-h-56 overflow-auto rounded-xl border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-[#E6CFA0]">
              {surface.dsl}
            </pre>
          )}
          {showJson && surface && (
            <pre className="max-h-64 overflow-auto rounded-xl border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] text-emerald-300">
              {JSON.stringify(surface.data_preview, null, 2)}
            </pre>
          )}

          {/* Live OpenUI Rendered Surface */}
          <div className="rounded-2xl border border-[#C9A84C]/20 bg-zinc-900/60 p-4">
            {surface?.dsl ? (
              <OpenUIRenderer
                code={surface.dsl}
                actionHandlers={actionHandlers}
                showToolbar={false}
              />
            ) : (
              <div className="py-12 text-center text-xs text-zinc-400">
                Synthesizing live OpenUI surface from agency data fabric...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
