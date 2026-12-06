import {
  CheckCircle2,
  Circle,
  ClipboardCheck,
  FileSignature,
  Play,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useEffect } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

interface PriorAuthCopilotProps {
  actionHandlers: OpenUIActionHandlers;
}

export default function PriorAuthCopilot({
  actionHandlers,
}: PriorAuthCopilotProps) {
  const {
    paWalkthrough,
    paLoading,
    loadPAWalkthrough,
    advancePAStep,
    openPdfSigner,
    saveArtifact,
    sendChat,
  } = useAgencyStore();

  useEffect(() => {
    if (!paWalkthrough) {
      void loadPAWalkthrough();
    }
  }, [paWalkthrough, loadPAWalkthrough]);

  const wt = paWalkthrough;

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 p-5 lg:p-6">
      {/* Header + Client Selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#00bbff]" />
            <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
              AI-Native Guided Clinical Workflow
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            Prior Authorization (PA) Copilot
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Dynamically walks your agency through all 7 Wisconsin Medicaid / DHS 107.112 steps from 271 eligibility to ForwardHealth PA submission.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={wt?.client_id ?? ""}
            onChange={(e) => void loadPAWalkthrough(e.target.value)}
            className="rounded-xl bg-zinc-800 px-3.5 py-2 text-sm text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
          >
            {(wt?.available_clients ?? []).map((c, idx) => (
              <option key={`${c.id}-${idx}`} value={c.id}>
                {c.name} ({c.stage})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void loadPAWalkthrough(wt?.client_id)}
            className="rounded-xl bg-zinc-800 p-2.5 text-zinc-400 hover:bg-zinc-700 hover:text-zinc-100"
          >
            <RefreshCw className={`h-4 w-4 ${paLoading ? "animate-spin text-[#00bbff]" : ""}`} />
          </button>
        </div>
      </div>

      {wt && (
        <>
          {/* Next Recommended AI Step Hero Banner */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl bg-zinc-800 p-5 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-[#00bbff]" />
                <span className="font-mono text-xs text-zinc-400">
                  {wt.client_name} · Medicaid {wt.medicaid_id} · PA {wt.pa_number}
                </span>
              </div>
              <h2 className="mt-1 text-lg font-semibold text-zinc-100">
                {wt.progress_pct === 100
                  ? "Prior Authorization Complete & Active"
                  : `Step ${wt.current_step.step} of ${wt.steps_total}: ${wt.current_step.title}`}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                {wt.current_step.detail}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {wt.progress_pct < 100 && (
                <button
                  type="button"
                  disabled={paLoading}
                  onClick={() =>
                    void advancePAStep(wt.client_id, wt.current_step.key)
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-[#00bbff] px-4 py-2.5 text-xs font-semibold text-black transition hover:bg-[#33c9ff] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {wt.current_step.action_label}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  openPdfSigner({
                    id: `pa-${wt.client_id}`,
                    source: "form",
                    form_number: "F-11018",
                    title: "Prior Authorization Request Form (PA/RF)",
                    client_id: wt.client_id,
                    client_name: wt.client_name,
                    signer_role: "Supervising RN / Authorized Rep",
                    status: wt.steps[5]?.done ? "SIGNED" : "PENDING",
                    pdf_url: "/api/forms/template/F-11018/pdf",
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
              >
                <FileSignature className="h-3.5 w-3.5 text-[#00bbff]" />
                Sign F-11018 PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  void sendChat(
                    `Walk me through the Prior Auth for ${wt.client_name}`,
                    wt.client_id,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2.5 text-xs font-medium text-[#00bbff] hover:bg-zinc-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Ask Nurse Rachel AI
              </button>
            </div>
          </div>

          {/* Interactive 7-Step Action Grid */}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-7">
            {wt.steps.map((s) => (
              <div
                key={s.key}
                className={`flex flex-col justify-between rounded-2xl p-3.5 ${
                  s.state === "CURRENT"
                    ? "bg-zinc-800 ring-1 ring-[#00bbff]"
                    : s.state === "COMPLETED"
                      ? "bg-zinc-800/80"
                      : "bg-zinc-900/80"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold text-zinc-400">
                      STEP {s.step}
                    </span>
                    {s.done ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Circle
                        className={`h-4 w-4 ${
                          s.state === "CURRENT" ? "text-[#00bbff]" : "text-zinc-600"
                        }`}
                      />
                    )}
                  </div>
                  <p className="mt-2 text-xs font-semibold leading-snug text-zinc-100">
                    {s.title}
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500">{s.regulation}</p>
                </div>
                {!s.done && (
                  <button
                    type="button"
                    disabled={paLoading}
                    onClick={() => void advancePAStep(wt.client_id, s.key)}
                    className={`mt-3 w-full rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                      s.state === "CURRENT"
                        ? "bg-[#00bbff] text-black hover:bg-[#33c9ff]"
                        : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                    }`}
                  >
                    Execute
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Live OpenUI Rendered Prior Auth Workspace */}
          <div className="rounded-2xl bg-zinc-900/60 p-4">
            <OpenUIRenderer
              code={wt.dsl}
              actionHandlers={actionHandlers}
              onSaveArtifact={(code) =>
                void saveArtifact(
                  `Prior Auth Packet — ${wt.client_name}`,
                  code,
                  `PA Walkthrough for ${wt.client_name}`,
                )
              }
            />
          </div>
        </>
      )}
    </div>
  );
}
