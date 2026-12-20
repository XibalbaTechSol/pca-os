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

const LABEL = "font-mono [font-family:var(--font-mono)] uppercase tracking-[0.08em]";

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
    <div className="flex min-h-full flex-col gap-3 bg-[#0b0e12] p-4 text-[#e1e2e8]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#191c20] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#7bd0ff] bg-[#272a2f]">
            <Layers className="h-3.5 w-3.5 text-[#7bd0ff]" />
          </span>
          <div className="flex min-w-0 items-center gap-2">
            <span className={`${LABEL} text-[10px] text-[#88929b]`}>Studio</span>
            <span className="text-[#3e4850]">/</span>
            <h1 className="truncate text-base font-semibold tracking-tight text-[#e1e2e8]">
              Generative UI Studio
            </h1>
            <span className={`${LABEL} hidden text-[10px] text-[#88929b] sm:inline`}>
              All-Data Omni-Canvas
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="border border-[#4fdbc8] px-2.5 py-1 font-mono text-[10px] tabular-nums text-[#4fdbc8] [font-family:var(--font-mono)]">
            {fabric?.total_tables ?? 37} TABLES · {(fabric?.total_rows ?? 0).toLocaleString()} ROWS
          </span>
          <button
            type="button"
            onClick={() => void loadFabric()}
            className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 text-xs font-medium text-[#e1e2e8] transition-colors hover:bg-[#272a2f]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Fabric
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
              className="inline-flex items-center gap-1.5 bg-[#7bd0ff] px-3.5 py-1.5 text-xs font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Save Artifact
            </button>
          )}
        </div>
      </header>

      {/* Three-pane workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 xl:grid-cols-12">
        {/* Left pane: prompt + data fabric palette */}
        <aside className="flex min-h-0 flex-col border border-[#3e4850] bg-[#191c20] xl:col-span-4 2xl:col-span-3">
          <div className="space-y-3 border-b border-[#3e4850] p-3.5">
            <div className="flex items-center justify-between">
              <span className={`${LABEL} text-[10px] text-[#bec8d2]`}>Surface Prompt</span>
              <span className={`${LABEL} text-[10px] text-[#4fdbc8]`}>OMNI · ALL DATA</span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runGenerate(prompt);
              }}
              className="space-y-2"
            >
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                placeholder="Describe a clinical UI surface across the data fabric..."
                className="w-full resize-none border border-[#3e4850] bg-[#0b0e12] p-2.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
              />
              <button
                type="submit"
                disabled={generating}
                className="flex w-full items-center justify-center gap-2 bg-[#7bd0ff] py-2 text-xs font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {generating ? "Synthesizing…" : "Generate Surface"}
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {BLUEPRINTS.map((bp) => (
                <button
                  key={bp.label}
                  type="button"
                  onClick={() => {
                    setPrompt(bp.prompt);
                    setSelectedTables([]);
                    void runGenerate(bp.prompt, []);
                  }}
                  className="border border-[#3e4850] bg-[#1d2024] px-2 py-1 text-[11px] text-[#bec8d2] transition-colors hover:border-[#7bd0ff] hover:text-[#e1e2e8]"
                >
                  {bp.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-[#3e4850] px-3.5 py-2">
            <div className="flex items-center gap-2">
              <Database className="h-3.5 w-3.5 text-[#7bd0ff]" />
              <span className={`${LABEL} text-[10px] text-[#bec8d2]`}>
                Data Fabric ({fabric?.total_tables ?? 0})
              </span>
            </div>
            {selectedTables.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedTables([])}
                className="font-mono text-[10px] text-[#7bd0ff] hover:underline [font-family:var(--font-mono)]"
              >
                Clear ({selectedTables.length})
              </button>
            )}
          </div>

          <div className="border-b border-[#3e4850] p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#88929b]" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Filter 37 tables..."
                className="w-full border border-[#3e4850] bg-[#0b0e12] py-1.5 pl-8 pr-2.5 text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b] focus:border-[#7bd0ff]"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
            {filteredTables.map((t) => {
              const checked = selectedTables.includes(t.name);
              return (
                <div
                  key={t.name}
                  className={`flex items-center justify-between gap-2 border px-2.5 py-1.5 transition-colors ${
                    checked
                      ? "border-[#7bd0ff] bg-[#272a2f] text-[#7bd0ff]"
                      : "border-[#3e4850] bg-[#0b0e12] text-[#bec8d2] hover:border-[#88929b]"
                  }`}
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTable(t.name)}
                      className="accent-[#7bd0ff]"
                    />
                    <span className="truncate font-mono text-[11px] [font-family:var(--font-mono)]">
                      {t.name}
                    </span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span className="border border-[#3e4850] bg-[#1d2024] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#bec8d2] [font-family:var(--font-mono)]">
                      {t.row_count}
                    </span>
                    <button
                      type="button"
                      title={`Visualize ${t.name}`}
                      onClick={() => inspectSingleTable(t.name)}
                      className="p-1 text-[#88929b] transition-colors hover:bg-[#272a2f] hover:text-[#7bd0ff]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center pane: live canvas */}
        <section className="flex min-h-0 flex-col border border-[#3e4850] bg-[#0b0e12] xl:col-span-8 2xl:col-span-6">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] bg-[#191c20] px-4 py-2">
            <div className="flex min-w-0 items-center gap-2 font-mono text-[11px] [font-family:var(--font-mono)]">
              <Sparkles className="h-3.5 w-3.5 text-[#7bd0ff]" />
              <span className="text-[#88929b]">Canvas:</span>
              <span className="truncate text-[#7bd0ff]">
                {surface?.title ?? "live_omni_surface"}
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[10px] text-[#88929b] [font-family:var(--font-mono)]">
              <span>
                {surface?.tables_queried?.length ?? 0} tables ·{" "}
                {surface?.total_records_analyzed ?? 0} records
              </span>
              <span
                className={`border px-1.5 py-0.5 ${
                  generating
                    ? "border-[#7bd0ff] text-[#7bd0ff]"
                    : "border-[#4fdbc8] text-[#4fdbc8]"
                }`}
              >
                {generating ? "SYNTHESIZING" : "READY"}
              </span>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="mx-auto w-full max-w-3xl border border-[#3e4850] bg-[#1d2024] p-4">
              <div className="mb-3 flex items-start justify-between gap-3 border-b border-[#3e4850] pb-3">
                <div className="min-w-0">
                  <div className={`${LABEL} text-[10px] text-[#7bd0ff]`}>
                    Active Surface Preview
                  </div>
                  <h2 className="mt-0.5 truncate text-sm font-semibold tracking-tight text-[#e1e2e8]">
                    {surface?.title ?? "Generating live OpenUI surface…"}
                  </h2>
                  {surface?.summary && (
                    <p className="mt-1 text-xs text-[#bec8d2]">{surface.summary}</p>
                  )}
                </div>
                <span className="shrink-0 border border-[#4fdbc8] bg-[#0b0e12] px-2 py-1 font-mono text-[10px] tabular-nums text-[#4fdbc8] [font-family:var(--font-mono)]">
                  {surface?.integrity?.authorized ? "BCC AUTHORIZED" : "OPENUI"}
                </span>
              </div>

              {surface?.dsl ? (
                <OpenUIRenderer
                  code={surface.dsl}
                  actionHandlers={actionHandlers}
                  showToolbar={false}
                />
              ) : (
                <div className="py-16 text-center text-xs text-[#88929b]">
                  Synthesizing live OpenUI surface from agency data fabric…
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Right pane: inspector */}
        <aside className="flex min-h-0 flex-col border border-[#3e4850] bg-[#191c20] xl:col-span-12 2xl:col-span-3">
          <div className="flex shrink-0 border-b border-[#3e4850]">
            <span className="flex-1 border-b-2 border-[#7bd0ff] bg-[#272a2f] px-3 py-2 font-mono text-[11px] text-[#7bd0ff] [font-family:var(--font-mono)]">
              Inspector
            </span>
            <span className="flex-1 px-3 py-2 font-mono text-[11px] text-[#88929b] [font-family:var(--font-mono)]">
              Fabric
            </span>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
            {/* Integrity attestation */}
            {surface?.integrity && (
              <div className="border border-[#3e4850] bg-[#1d2024] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#4fdbc8]" />
                    <span className={`${LABEL} text-[10px] text-[#bec8d2]`}>
                      Integrity BCC
                    </span>
                  </div>
                  <span className="border border-[#4fdbc8] px-1.5 py-0.5 font-mono text-[10px] text-[#4fdbc8] [font-family:var(--font-mono)]">
                    {surface.integrity.status} ·{" "}
                    {surface.integrity.authorized ? "AUTHORIZED" : "DENIED"}
                  </span>
                </div>
                <div className="mt-2 space-y-1 font-mono text-[10px] text-[#88929b] [font-family:var(--font-mono)]">
                  <div className="truncate">
                    DID: {surface.integrity.agent_did.slice(0, 30)}…
                  </div>
                  <div className="truncate text-[#bec8d2]">
                    {surface.integrity.verification_token
                      ? `Token: ${surface.integrity.verification_token.slice(0, 14)}… · Batch #${surface.integrity.batch_index ?? 0}`
                      : `Nonce #${surface.integrity.nonce ?? 0}`}
                  </div>
                </div>
              </div>
            )}

            {/* Grounded context */}
            {surface && (
              <div className="border border-[#3e4850] bg-[#1d2024] p-3">
                <div className="mb-2 flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-[#7bd0ff]" />
                  <span className={`${LABEL} text-[10px] text-[#bec8d2]`}>
                    Live Tables Queried
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {surface.tables_queried.map((t) => (
                    <span
                      key={t}
                      className="border border-[#3e4850] bg-[#0b0e12] px-1.5 py-0.5 font-mono text-[10px] text-[#7bd0ff] [font-family:var(--font-mono)]"
                    >
                      {t} ({surface.record_counts[t] ?? 0})
                    </span>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowDsl((v) => !v)}
                    className={`inline-flex items-center justify-center gap-1 border px-2 py-1 text-[10px] transition-colors ${
                      showDsl
                        ? "border-[#7bd0ff] bg-[#272a2f] text-[#7bd0ff]"
                        : "border-[#3e4850] bg-[#0b0e12] text-[#bec8d2] hover:text-[#e1e2e8]"
                    }`}
                  >
                    <Code2 className="h-3 w-3" />
                    {showDsl ? "Hide DSL" : "Inspect DSL"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowJson((v) => !v)}
                    className={`inline-flex items-center justify-center gap-1 border px-2 py-1 text-[10px] transition-colors ${
                      showJson
                        ? "border-[#7bd0ff] bg-[#272a2f] text-[#7bd0ff]"
                        : "border-[#3e4850] bg-[#0b0e12] text-[#bec8d2] hover:text-[#e1e2e8]"
                    }`}
                  >
                    <Table2 className="h-3 w-3" />
                    {showJson ? "Hide JSON" : "Raw JSON"}
                  </button>
                </div>
              </div>
            )}

            {/* DSL / JSON inspectors */}
            {showDsl && surface && (
              <div>
                <div className={`${LABEL} mb-1.5 text-[10px] text-[#88929b]`}>
                  Surface DSL
                </div>
                <pre className="max-h-56 overflow-auto border border-[#3e4850] bg-[#0b0e12] p-3 font-mono text-[11px] leading-relaxed text-[#7bd0ff] [font-family:var(--font-mono)]">
                  {surface.dsl}
                </pre>
              </div>
            )}
            {showJson && surface && (
              <div>
                <div className={`${LABEL} mb-1.5 text-[10px] text-[#88929b]`}>
                  Data Preview
                </div>
                <pre className="max-h-64 overflow-auto border border-[#3e4850] bg-[#0b0e12] p-3 font-mono text-[11px] leading-relaxed text-[#4fdbc8] [font-family:var(--font-mono)]">
                  {JSON.stringify(surface.data_preview, null, 2)}
                </pre>
              </div>
            )}

            <div className="border border-[#3e4850] bg-[#1d2024] p-3">
              <div className={`${LABEL} text-[10px] text-[#88929b]`}>
                Fabric Coverage
              </div>
              <dl className="mt-2 space-y-1.5 font-mono text-[11px] [font-family:var(--font-mono)]">
                <div className="flex items-center justify-between">
                  <dt className="text-[#88929b]">ForwardHealth PDFs</dt>
                  <dd className="tabular-nums text-[#e1e2e8]">
                    {fabric?.forwardhealth_forms_count ?? 124}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#88929b]">SE WI Hospitals</dt>
                  <dd className="tabular-nums text-[#e1e2e8]">
                    {fabric?.se_wi_hospitals_count ?? 12}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#88929b]">Selected Tables</dt>
                  <dd className="tabular-nums text-[#7bd0ff]">
                    {selectedTables.length}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
