import { Bookmark, FolderOpen, Trash2 } from "lucide-react";
import { useEffect } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

interface ArtifactsViewProps {
  actionHandlers: OpenUIActionHandlers;
}

const LABEL = "font-mono [font-family:var(--font-mono)] uppercase tracking-[0.08em]";

export default function ArtifactsView({ actionHandlers }: ArtifactsViewProps) {
  const { artifacts, artifactsLoading, artifactsError, loadArtifacts, deleteArtifact } = useAgencyStore();

  useEffect(() => {
    void loadArtifacts();
  }, [loadArtifacts]);

  return (
    <div className="flex min-h-full flex-col gap-3 bg-[#0b0e12] p-4 text-[#e1e2e8]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#191c20] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <FolderOpen className="h-4 w-4 shrink-0 text-[#7bd0ff]" />
          <h1 className="truncate text-base font-semibold tracking-tight text-[#e1e2e8]">
            Artifacts Workspace
          </h1>
          <span className="hidden text-[#3e4850] sm:inline">|</span>
          <span className={`${LABEL} hidden truncate text-[10px] text-[#88929b] sm:inline`}>
            Persistent OpenUI Artifacts · MongoDB Atlas
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="border border-[#4fdbc8] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[#4fdbc8] [font-family:var(--font-mono)]">
            Nurse Rachel · HIPAA
          </span>
          <span className={`${LABEL} border border-[#3e4850] bg-[#1d2024] px-2.5 py-1 text-[10px] text-[#bec8d2]`}>
            {artifacts.length} SAVED
          </span>
        </div>
      </header>

      {/* Sub-header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#3e4850] bg-[#1d2024] px-4 py-2">
        <p className="text-xs text-[#bec8d2]">
          Pin any OpenUI dashboard, prior auth packet, billing breakdown, or compliance audit to keep it saved here.
        </p>
        <span className={`${LABEL} text-[10px] text-[#88929b]`}>SHA-256 · ED25519 SEALED</span>
      </div>

      {artifactsError && (
        <div className="flex items-center justify-between gap-3 border border-[#ffb4ab]/30 bg-[#93000a]/20 px-4 py-2 text-xs text-[#ffb4ab]">
          <span>Saved artifacts failed to load: {artifactsError}</span>
          <button type="button" onClick={() => void loadArtifacts()} className="border border-[#ffb4ab]/40 px-2 py-0.5 font-mono text-[10px] hover:bg-[#ffb4ab]/10">
            Retry
          </button>
        </div>
      )}
      {artifactsLoading && artifacts.length === 0 ? (
        <div className="flex flex-1 items-center justify-center border border-[#3e4850] bg-[#1d2024] p-12 text-xs text-[#88929b]">
          Loading pinned artifacts…
        </div>
      ) : artifacts.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center border border-[#3e4850] bg-[#1d2024] p-12 text-center">
          <span className="flex h-10 w-10 items-center justify-center border border-[#3e4850] bg-[#0b0e12]">
            <Bookmark className="h-5 w-5 text-[#88929b]" />
          </span>
          <p className="mt-3 text-sm font-medium text-[#e1e2e8]">No pinned artifacts yet</p>
          <p className="mt-1 max-w-sm text-xs text-[#88929b]">
            Click &ldquo;Pin Artifact&rdquo; beneath any OpenUI view or AI chat component to persist it here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {artifacts.map((art) => (
            <section
              key={art.id}
              className="border border-[#3e4850] border-l-2 border-l-[#7bd0ff] bg-[#1d2024]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3e4850] px-4 py-2.5">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-[#e1e2e8]">
                    {art.title}
                  </h2>
                  <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[#88929b] [font-family:var(--font-mono)]">
                    {art.kind} · Saved {art.updated_at.slice(0, 16)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteArtifact(art.id)}
                  className="inline-flex items-center gap-1 border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1 text-[11px] text-[#bec8d2] transition-colors hover:border-[#ffb4ab] hover:text-[#ffb4ab]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
              <div className="p-4">
                <OpenUIRenderer
                  code={art.dsl_code}
                  actionHandlers={actionHandlers}
                  showToolbar={false}
                />
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
