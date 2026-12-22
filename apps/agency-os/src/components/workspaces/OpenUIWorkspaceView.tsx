import { ClipboardList, RefreshCw, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import { api } from "@/lib/api";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

interface OpenUIWorkspaceViewProps {
  view: "evv" | "clinical";
  actionHandlers: OpenUIActionHandlers;
}

const LABEL = "font-mono [font-family:var(--font-mono)] uppercase tracking-[0.08em]";

export default function OpenUIWorkspaceView({
  view,
  actionHandlers,
}: OpenUIWorkspaceViewProps) {
  const { saveArtifact } = useAgencyStore();
  const [data, setData] = useState<{ title: string; summary: string; dsl: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const ws = await api.workspace(view);
      setData(ws);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [view]);

  return (
    <div className="flex min-h-full flex-col gap-3 bg-[#0b0e12] p-4 text-[#e1e2e8]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#191c20] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <ClipboardList className="h-4 w-4 shrink-0 text-[#7bd0ff]" />
          <div className="flex min-w-0 items-center gap-2">
            <span className={`${LABEL} hidden text-[10px] text-[#88929b] sm:inline`}>
              OpenUI Workspace
            </span>
            <span className="hidden text-[#3e4850] sm:inline">/</span>
            <h1 className="truncate text-base font-semibold tracking-tight text-[#e1e2e8]">
              {data?.title ?? (view === "evv" ? "EVV & Field Dispatch" : "Clinical Care Plans & 60-Day Tracking")}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="border border-[#4fdbc8] bg-[#4fdbc8]/10 px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#4fdbc8] [font-family:var(--font-mono)]">
            Nurse Rachel · HIPAA
          </span>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 text-xs font-medium text-[#e1e2e8] transition-colors hover:bg-[#272a2f]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#7bd0ff]" : ""}`} />
            Refresh
          </button>
        </div>
      </header>

      {/* Workspace body */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
        {/* Main surface */}
        <div className="min-w-0 flex-1 space-y-3">
          {/* Context strip */}
          <section className="border border-[#3e4850] bg-[#1d2024] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`${LABEL} text-[10px] text-[#7bd0ff]`}>
                {view === "evv" ? "EVV · Field Dispatch" : "Clinical · Care Plan Review"}
              </span>
              <span className="text-[#3e4850]">|</span>
              <span className={`${LABEL} text-[10px] text-[#88929b]`}>
                T1019 · DHS 105.17 · 60-Day Cycle
              </span>
              <span className="border border-[#4fdbc8] bg-[#4fdbc8]/10 px-2 py-0.5 font-mono text-[10px] tabular-nums text-[#4fdbc8] [font-family:var(--font-mono)]">
                Workspace {view.toUpperCase()}
              </span>
            </div>
            {data?.summary && (
              <p className="mt-1.5 text-xs text-[#bec8d2]">{data.summary}</p>
            )}
          </section>

          {/* Rendered surface */}
          <section className="border border-[#3e4850] bg-[#191c20]">
            <div className="flex items-center justify-between border-b border-[#3e4850] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 bg-[#4fdbc8]" />
                <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  Live OpenUI Surface
                </h2>
              </div>
              <span className="font-mono text-[10px] tabular-nums text-[#88929b] [font-family:var(--font-mono)]">
                {loading ? "SYNCING…" : data?.dsl ? "RENDERED" : "AWAITING DATA"}
              </span>
            </div>
            <div className="bg-[#0b0e12] p-4">
              {data?.dsl ? (
                <div className="border border-[#3e4850] bg-[#1d2024] p-4">
                  <OpenUIRenderer
                    code={data.dsl}
                    actionHandlers={actionHandlers}
                    onSaveArtifact={(code) =>
                      void saveArtifact(data.title, code, `Workspace: ${view}`)
                    }
                  />
                </div>
              ) : (
                <div className="py-16 text-center text-xs text-[#88929b]">
                  {loading
                    ? "Loading workspace surface…"
                    : error
                      ? `Workspace failed to load: ${error}`
                      : "No surface returned for this workspace."}
                  {error && !loading && (
                    <button type="button" onClick={() => void load()} className="ml-2 border border-[#3e4850] px-2 py-0.5 text-[#7bd0ff] hover:bg-[#272a2f]">
                      Retry
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right rail */}
        <aside className="w-full shrink-0 border border-[#3e4850] bg-[#191c20] lg:w-[320px]">
          <div className="border-b border-[#3e4850] px-4 py-2.5">
            <h2 className={`${LABEL} text-[11px] font-semibold text-[#bec8d2]`}>
              Workspace Context
            </h2>
          </div>
          <div className="divide-y divide-[#3e4850] font-mono text-[11px] [font-family:var(--font-mono)]">
            <div className="flex items-center justify-between px-4 py-2">
              <span className="text-[#88929b]">Surface</span>
              <span className="text-[#e1e2e8]">{view === "evv" ? "EVV Dispatch" : "Care Plan"}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2">
              <span className="text-[#88929b]">Program</span>
              <span className="text-[#e1e2e8]">WI Medicaid · T1019</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2">
              <span className="text-[#88929b]">Regulation</span>
              <span className="text-[#e1e2e8]">DHS 105.17</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2">
              <span className="text-[#88929b]">Renderer</span>
              <span className="text-[#7bd0ff]">OpenUI Lang</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2">
              <span className="text-[#88929b]">Artifact Store</span>
              <span className="text-[#e1e2e8]">MongoDB Atlas</span>
            </div>
          </div>
          <div className="border-t border-[#3e4850] p-4">
            <div className="flex items-center gap-2 border border-[#4fdbc8]/60 bg-[#4fdbc8]/5 px-2.5 py-2">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#4fdbc8]" />
              <span className="font-mono text-[10px] leading-relaxed text-[#4fdbc8] [font-family:var(--font-mono)]">
                Ed25519 sealed · Integrity Core audit enforced
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
