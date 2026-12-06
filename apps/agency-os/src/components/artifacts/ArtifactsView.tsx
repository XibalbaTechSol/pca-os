import { Bookmark, Trash2 } from "lucide-react";
import { useEffect } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

interface ArtifactsViewProps {
  actionHandlers: OpenUIActionHandlers;
}

export default function ArtifactsView({ actionHandlers }: ArtifactsViewProps) {
  const { artifacts, loadArtifacts, deleteArtifact } = useAgencyStore();

  useEffect(() => {
    void loadArtifacts();
  }, [loadArtifacts]);

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 p-5 lg:p-6">
      <div>
        <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
          GAIA Persistent OpenUI Artifacts (SQLite)
        </span>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
          Saved Agency Artifacts
        </h1>
        <p className="mt-0.5 text-xs text-zinc-400">
          Pin any OpenUI dashboard, Prior Auth packet, billing breakdown, or compliance audit to keep it saved here.
        </p>
      </div>

      {artifacts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl bg-zinc-800/70 p-12 text-center">
          <Bookmark className="h-8 w-8 text-zinc-500" />
          <p className="mt-3 text-sm font-medium text-zinc-300">
            No pinned artifacts yet
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Click &ldquo;Pin Artifact&rdquo; beneath any OpenUI view or AI chat component to persist it here.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {artifacts.map((art) => (
            <div key={art.id} className="rounded-2xl bg-zinc-900 p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">
                    {art.title}
                  </h2>
                  <p className="text-[11px] text-zinc-500">
                    {art.kind} · Saved {art.updated_at.slice(0, 16)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteArtifact(art.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
              <OpenUIRenderer
                code={art.dsl_code}
                actionHandlers={actionHandlers}
                showToolbar={false}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
