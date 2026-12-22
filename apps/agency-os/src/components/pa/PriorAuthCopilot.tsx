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
import PdfThumbnail from "@/components/shared/PdfThumbnail";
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
            <Sparkles className="h-4 w-4 text-[#7bd0ff]" />
            <span className="text-xs font-medium uppercase tracking-wider text-[#7bd0ff]">
              AI-Native Guided Clinical Workflow
            </span>
          </div>
          <h1 className="mt-1 font-headline text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Prior Authorization (PA) Copilot
          </h1>
          <p className="mt-0.5 text-xs text-[#bec8d2]">
            Dynamically walks your agency through every Wisconsin Medicaid / DHS 107.112 step from 271 eligibility to ForwardHealth PA submission.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={wt?.client_id ?? ""}
            onChange={(e) => void loadPAWalkthrough(e.target.value)}
            className="rounded-none border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 font-mono text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff] focus:ring-0"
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
            className="rounded-none border border-[#3e4850] bg-[#1d2024] p-2 text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
          >
            <RefreshCw className={`h-4 w-4 ${paLoading ? "animate-spin text-[#7bd0ff]" : ""}`} />
          </button>
        </div>
      </div>

      {wt && (
        <>
          {/* KPI strip */}
          <section aria-label="Prior authorization indicators" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "Steps Complete", value: `${(wt.steps ?? []).filter((s) => s.done).length}/${wt.steps_total ?? (wt.steps ?? []).length}`, hint: "DHS 107.112", tone: "text-[#e1e2e8]" },
              { label: "Progress", value: `${wt.progress_pct}%`, hint: "PA WORKFLOW", tone: "text-[#7bd0ff]" },
              { label: "PA Number", value: wt.pa_number, hint: "FORWARDHEALTH", tone: "text-[#e1e2e8]" },
              { label: "Medicaid MID", value: wt.medicaid_id, hint: wt.client_name, tone: "text-[#4fdbc8]" },
            ].map((kpi) => (
              <div key={kpi.label} className="flex flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#bec8d2]">{kpi.label}</span>
                  <span className="h-1.5 w-1.5 bg-[#7bd0ff]" />
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className={`truncate font-mono text-lg font-semibold tabular-nums ${kpi.tone}`}>{kpi.value}</span>
                  <span className="truncate font-mono text-[10px] uppercase text-[#88929b]">{kpi.hint}</span>
                </div>
              </div>
            ))}
          </section>

          {/* Next Recommended AI Step Hero Banner */}
          <div className="flex flex-col justify-between gap-4 rounded-none border border-[#3e4850] border-l-2 border-l-[#7bd0ff] bg-[#1d2024] p-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-[#7bd0ff]" />
                <span className="font-mono text-xs text-[#bec8d2]">
                  {wt.client_name} · Medicaid {wt.medicaid_id} · PA {wt.pa_number}
                </span>
              </div>
              <h2 className="mt-1 font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                {wt.progress_pct === 100
                  ? "Prior Authorization Complete & Active"
                  : `Step ${wt.current_step.step} of ${wt.steps_total}: ${wt.current_step.title}`}
              </h2>
              <p className="mt-0.5 text-xs text-[#bec8d2]">
                {wt.current_step.detail}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <span className="flex flex-col items-center gap-1">
                <PdfThumbnail src="/api/forms/template/F-11018/pdf" title="F-11018 — Prior Authorization Request Form (PA/RF)" className="h-24 w-[76px]" />
                <span className="text-[10px] text-[#bec8d2]">F-11018 · click to expand</span>
              </span>
              {wt.progress_pct < 100 && (
                <button
                  type="button"
                  disabled={paLoading}
                  onClick={() =>
                    void advancePAStep(wt.client_id, wt.current_step.key)
                  }
                  className="inline-flex items-center gap-2 rounded-none bg-[#7bd0ff] px-4 py-2.5 text-xs font-semibold text-[#00354a] transition hover:bg-[#a7e0ff] disabled:opacity-50"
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
                className="inline-flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#191c20] px-3 py-2 text-xs font-medium text-[#e1e2e8] hover:bg-[#272a2f]"
              >
                <FileSignature className="h-3.5 w-3.5 text-[#7bd0ff]" />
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
                className="inline-flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#191c20] px-3 py-2 text-xs font-medium text-[#7bd0ff] hover:bg-[#272a2f]"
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
                className={`flex min-h-[150px] flex-col justify-between rounded-none border p-3 ${
                  s.state === "CURRENT"
                    ? "border-[#7bd0ff] bg-[#1d2024]"
                    : s.state === "COMPLETED"
                      ? "border-[#3e4850] bg-[#1d2024]"
                      : "border-[#3e4850] bg-[#191c20]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold text-[#bec8d2]">
                      STEP {s.step}
                    </span>
                    {s.done ? (
                      <CheckCircle2 className="h-4 w-4 text-[#4fdbc8]" />
                    ) : (
                      <Circle
                        className={`h-4 w-4 ${
                          s.state === "CURRENT" ? "text-[#7bd0ff]" : "text-[#88929b]"
                        }`}
                      />
                    )}
                  </div>
                  <p className="mt-2 text-xs font-semibold leading-snug text-[#e1e2e8]">
                    {s.title}
                  </p>
                  <p className="mt-1 text-[11px] text-[#88929b]">{s.regulation}</p>
                </div>
                {!s.done && (
                  <button
                    type="button"
                    disabled={paLoading}
                    onClick={() => void advancePAStep(wt.client_id, s.key)}
                    className={`mt-3 w-full rounded-none px-2 py-1.5 text-[11px] font-semibold transition ${
                      s.state === "CURRENT"
                        ? "bg-[#7bd0ff] text-[#00354a] hover:bg-[#a7e0ff]"
                        : "bg-[#272a2f] text-[#bec8d2] hover:bg-[#32353a]"
                    }`}
                  >
                    Execute
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Live OpenUI Rendered Prior Auth Workspace */}
          <div className="rounded-none border border-[#3e4850] bg-[#191c20] p-4">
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
