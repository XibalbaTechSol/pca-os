import { Code2, FolderOpen, Play, RefreshCw, Save, Sparkles, Terminal } from "lucide-react";
import { useEffect, useState } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import { api, type OpenUIArtifact, type SuggestedOption } from "@/lib/api";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

const WORKSPACE_VIEWS: Array<{ id: string; label: string }> = [
  { id: "executive", label: "Executive Command" },
  { id: "pa-copilot", label: "PA Copilot" },
  { id: "evv", label: "EVV Dispatch" },
  { id: "billing", label: "Billing & RCM" },
  { id: "compliance", label: "Compliance / DQA" },
  { id: "clinical", label: "Clinical Care Plans" },
];

const EXAMPLE_PROMPTS: Array<{ label: string; intent: string; params?: Record<string, unknown> }> = [
  { label: "Prior Auth Walkthrough", intent: "prior_auth" },
  { label: "PDF Signature Viewer", intent: "pdf_sign", params: { form_number: "F-82009" } },
  { label: "e-Signature Queue", intent: "esign_queue" },
  { label: "Auto-Fill DHS Form", intent: "autofill_forms" },
];

interface OpenUIPlaygroundProps {
  actionHandlers: OpenUIActionHandlers;
}

interface SurfaceMeta {
  title: string;
  subtitle?: string;
  source: string;
}

const LABEL = "font-mono [font-family:var(--font-mono)] uppercase tracking-[0.08em]";

export default function OpenUIPlayground({ actionHandlers }: OpenUIPlaygroundProps) {
  const { pushToast } = useAgencyStore();
  const [code, setCode] = useState<string>("");
  const [surface, setSurface] = useState<SurfaceMeta | null>(null);
  const [suggestedOptions, setSuggestedOptions] = useState<SuggestedOption[]>([]);
  const [prompt, setPrompt] = useState<string>("prior_auth");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [artifacts, setArtifacts] = useState<OpenUIArtifact[]>([]);
  const [artifactsLoading, setArtifactsLoading] = useState<boolean>(false);
  const [artifactsError, setArtifactsError] = useState<string | null>(null);
  const [activeArtifactId, setActiveArtifactId] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);

  const loadArtifacts = async () => {
    setArtifactsLoading(true);
    setArtifactsError(null);
    try {
      const res = await api.listArtifacts();
      setArtifacts(res.artifacts ?? []);
    } catch (err) {
      setArtifacts([]);
      setArtifactsError(err instanceof Error ? err.message : String(err));
    } finally {
      setArtifactsLoading(false);
    }
  };

  const loadWorkspace = async (view: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.workspace(view);
      setCode(res.dsl);
      setSurface({ title: res.title, subtitle: res.summary, source: `workspace:${res.view}` });
      setSuggestedOptions([]);
      setActiveArtifactId("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const generateSurface = async (intent: string, params?: Record<string, unknown>) => {
    const cleanIntent = intent.trim();
    if (!cleanIntent) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateUI({ intent: cleanIntent, params });
      setCode(res.dsl);
      setSurface({ title: res.title, subtitle: res.subtitle, source: `generate:${res.intent}` });
      setSuggestedOptions(res.suggested_options ?? []);
      setActiveArtifactId("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const loadArtifact = (artifact: OpenUIArtifact) => {
    setCode(artifact.dsl_code);
    setSurface({ title: artifact.title, subtitle: artifact.summary, source: `artifact:${artifact.id}` });
    setSuggestedOptions([]);
    setActiveArtifactId(artifact.id);
    setError(null);
  };

  const saveCurrentArtifact = async () => {
    if (!code.trim()) {
      pushToast("Nothing to save: the editor is empty.", "error");
      return;
    }
    setSaving(true);
    try {
      await api.createArtifact({
        title: surface?.title ?? "Playground artifact",
        kind: "playground",
        summary: surface?.subtitle,
        dsl_code: code,
        source_prompt: surface?.source,
      });
      pushToast("Saved playground artifact", "success");
      await loadArtifacts();
    } catch (err) {
      pushToast(`Could not save artifact: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    void loadWorkspace("executive");
    void loadArtifacts();
  }, []);

  return (
    <div className="flex min-h-full flex-col gap-3 bg-[#0b0e12] p-4 text-[#e1e2e8]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#191c20] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Terminal className="h-4 w-4 shrink-0 text-[#7bd0ff]" />
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold leading-none tracking-tight text-[#e1e2e8]">
              OpenUI Playground
            </h1>
            <p className={`${LABEL} mt-1 text-[10px] text-[#88929b]`}>
              Live DSL from /api/openui · workspace, generate &amp; artifacts
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="border border-[#4fdbc8] bg-[#1d2024] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#4fdbc8] [font-family:var(--font-mono)]">
            {surface?.source ?? "Awaiting live surface"}
          </span>
          <span className={`${LABEL} border border-[#7bd0ff] bg-[#7bd0ff]/10 px-2.5 py-1 text-[10px] text-[#7bd0ff]`}>
            SQLITE-GROUNDED
          </span>
        </div>
      </header>

      {/* Live source bar */}
      <section className="space-y-3 border border-[#3e4850] bg-[#1d2024] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`${LABEL} text-[10px] text-[#88929b]`}>Workspaces:</span>
          {WORKSPACE_VIEWS.map((view) => (
            <button
              key={view.id}
              type="button"
              disabled={loading}
              onClick={() => void loadWorkspace(view.id)}
              className="border border-[#3e4850] bg-[#0b0e12] px-2 py-0.5 text-[11px] text-[#bec8d2] transition-colors hover:border-[#7bd0ff] hover:text-[#e1e2e8] disabled:opacity-40"
            >
              {view.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`${LABEL} text-[10px] text-[#88929b]`}>Example prompts:</span>
          {EXAMPLE_PROMPTS.map((example) => (
            <button
              key={example.intent}
              type="button"
              disabled={loading}
              onClick={() => {
                setPrompt(example.intent);
                void generateSurface(example.intent, example.params);
              }}
              className="border border-[#3e4850] bg-[#0b0e12] px-2 py-0.5 text-[11px] text-[#bec8d2] transition-colors hover:border-[#7bd0ff] hover:text-[#e1e2e8] disabled:opacity-40"
            >
              {example.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void generateSurface(prompt);
            }}
            placeholder="Intent: prior_auth, pdf_sign, esign_queue, autofill_forms, evv, billing, compliance, clinical"
            className="min-w-[260px] flex-1 border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-[11px] text-[#e1e2e8] outline-none [font-family:var(--font-mono)] focus:border-[#7bd0ff]"
          />
          <button
            type="button"
            disabled={loading || !prompt.trim()}
            onClick={() => void generateSurface(prompt)}
            className="inline-flex items-center gap-1.5 border border-[#7bd0ff] bg-[#7bd0ff]/10 px-3 py-1.5 text-[11px] font-semibold text-[#7bd0ff] transition-colors hover:bg-[#7bd0ff]/20 disabled:opacity-40"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Generate
          </button>
          <button
            type="button"
            disabled={saving || !code.trim()}
            onClick={() => void saveCurrentArtifact()}
            className="inline-flex items-center gap-1.5 border border-[#4fdbc8] bg-[#4fdbc8]/10 px-3 py-1.5 text-[11px] font-semibold text-[#4fdbc8] transition-colors hover:bg-[#4fdbc8]/20 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving..." : "Save artifact"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`${LABEL} flex items-center gap-1 text-[10px] text-[#88929b]`}>
            <FolderOpen className="h-3 w-3" />
            Artifacts:
          </span>
          <select
            value={activeArtifactId}
            onChange={(e) => {
              const artifact = artifacts.find((a) => a.id === e.target.value);
              if (artifact) loadArtifact(artifact);
            }}
            className="min-w-[220px] border border-[#3e4850] bg-[#0b0e12] px-2 py-1 text-[11px] text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
          >
            <option value="">
              {artifactsLoading ? "Loading artifacts..." : artifacts.length === 0 ? "No saved artifacts" : "Select a saved artifact..."}
            </option>
            {artifacts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title} ({a.kind})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={artifactsLoading}
            onClick={() => void loadArtifacts()}
            className="inline-flex items-center gap-1 border border-[#3e4850] bg-[#0b0e12] px-2 py-1 text-[11px] text-[#bec8d2] transition-colors hover:border-[#7bd0ff] hover:text-[#e1e2e8] disabled:opacity-40"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
          {artifactsError && (
            <span className="font-mono text-[10px] text-[#e3c27e] [font-family:var(--font-mono)]">
              Artifacts unavailable: {artifactsError}
            </span>
          )}
        </div>
      </section>

      {error && (
        <div className="border border-[#e3c27e]/40 bg-[#e3c27e]/5 px-4 py-2.5 text-[11px]">
          <span className="font-semibold text-[#e3c27e]">Live endpoint error: </span>
          <span className="break-words font-mono text-[#bec8d2] [font-family:var(--font-mono)]">{error}</span>
        </div>
      )}

      {/* Split editor / preview */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-2">
        <section className="flex min-h-0 flex-col border border-[#3e4850] bg-[#191c20]">
          <div className="flex shrink-0 items-center justify-between border-b border-[#3e4850] px-3 py-2">
            <div className="flex items-center gap-2">
              <Code2 className="h-3.5 w-3.5 text-[#7bd0ff]" />
              <span className={`${LABEL} text-[11px] font-semibold text-[#bec8d2]`}>
                OpenUI Lang DSL
              </span>
            </div>
            <span className="border border-[#4fdbc8] px-1.5 py-0.5 font-mono text-[10px] text-[#4fdbc8] [font-family:var(--font-mono)]">
              EDITABLE
            </span>
          </div>
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            rows={18}
            spellCheck={false}
            placeholder="Load a workspace, run an example prompt, or pick a saved artifact to populate the DSL."
            className="min-h-[360px] flex-1 resize-none border-0 bg-[#0b0e12] p-3 font-mono text-[11px] leading-relaxed text-[#e1e2e8] outline-none [font-family:var(--font-mono)] focus:ring-1 focus:ring-[#7bd0ff]"
          />
        </section>

        <section className="flex min-h-0 flex-col border border-[#3e4850] bg-[#191c20]">
          <div className="flex shrink-0 items-center justify-between border-b border-[#3e4850] px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 bg-[#4fdbc8]" />
              <span className={`${LABEL} text-[11px] font-semibold text-[#bec8d2]`}>
                Live Component Preview
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-[#88929b] [font-family:var(--font-mono)]">
              <Play className="h-3 w-3" />
              {surface?.title ?? "Awaiting live surface"}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto bg-[#0b0e12] p-4">
            {loading ? (
              <div className="border border-dashed border-[#3e4850] px-4 py-10 text-center text-[11px] text-[#88929b]">
                Loading live OpenUI program...
              </div>
            ) : code.trim() ? (
              <div className="mx-auto w-full max-w-2xl border border-[#3e4850] bg-[#1d2024] p-4">
                <OpenUIRenderer
                  code={code}
                  actionHandlers={actionHandlers}
                  onSaveArtifact={() => void saveCurrentArtifact()}
                />
              </div>
            ) : (
              <div className="border border-dashed border-[#3e4850] px-4 py-10 text-center text-[11px] text-[#88929b]">
                No live surface loaded yet. Pick a workspace or run an example prompt.
              </div>
            )}

            {suggestedOptions.length > 0 && (
              <div className="mx-auto mt-3 w-full max-w-2xl space-y-1.5">
                <p className={`${LABEL} text-[10px] text-[#88929b]`}>Suggested next steps</p>
                {suggestedOptions.map((option) => (
                  <button
                    key={`${option.intent}-${option.label}`}
                    type="button"
                    disabled={loading}
                    onClick={() => void generateSurface(option.intent, option.params)}
                    className={`block w-full border px-3 py-1.5 text-left text-[11px] transition-colors disabled:opacity-40 ${
                      option.accent
                        ? "border-[#4fdbc8] bg-[#4fdbc8]/10 text-[#4fdbc8] hover:bg-[#4fdbc8]/20"
                        : "border-[#3e4850] bg-[#191c20] text-[#bec8d2] hover:border-[#7bd0ff] hover:text-[#e1e2e8]"
                    }`}
                  >
                    <span className="font-semibold">{option.label}</span>
                    {option.description && (
                      <span className="mt-0.5 block text-[10px] text-[#88929b]">{option.description}</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
