import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import { api } from "@/lib/api";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

interface OpenUIWorkspaceViewProps {
  view: "evv" | "clinical";
  actionHandlers: OpenUIActionHandlers;
}

export default function OpenUIWorkspaceView({
  view,
  actionHandlers,
}: OpenUIWorkspaceViewProps) {
  const { saveArtifact } = useAgencyStore();
  const [data, setData] = useState<{ title: string; summary: string; dsl: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const ws = await api.workspace(view);
      setData(ws);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [view]);

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 p-5 lg:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
            Live OpenUI Workspace
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            {data?.title ?? (view === "evv" ? "EVV & Field Dispatch" : "Clinical Care Plans & 60-Day Tracking")}
          </h1>
          {data?.summary && (
            <p className="mt-0.5 text-xs text-zinc-400">{data.summary}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin text-[#00bbff]" : ""}`} />
          Refresh
        </button>
      </div>

      {data?.dsl && (
        <div className="rounded-2xl bg-zinc-900/60 p-4">
          <OpenUIRenderer
            code={data.dsl}
            actionHandlers={actionHandlers}
            onSaveArtifact={(code) =>
              void saveArtifact(data.title, code, `Workspace: ${view}`)
            }
          />
        </div>
      )}
    </div>
  );
}
