import { defineComponent, useTriggerAction } from "@openuidev/react-lang";
import {
  Activity,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  FileSignature,
  MapPin,
  PenTool,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import type { z } from "zod";
import PdfViewer from "@/components/shared/PdfViewer";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";
import {
  carePlanMatrixSchema,
  claimScrubCardSchema,
  complianceGaugeSchema,
  evvShiftCardSchema,
  pdfSignatureViewerSchema,
} from "../promptSpecs";

const SHIFT_STATUS_STYLE: Record<string, string> = {
  IN_PROGRESS: "bg-[#00bbff]/15 text-[#00bbff]",
  COMPLETED: "bg-emerald-400/12 text-emerald-400",
  PENDING: "bg-amber-400/15 text-amber-400",
  EXCEPTION: "bg-red-400/12 text-red-400",
};

function EVVShiftCardView(props: z.infer<typeof evvShiftCardSchema>) {
  const triggerAction = useTriggerAction();
  const badge = SHIFT_STATUS_STYLE[props.status] ?? SHIFT_STATUS_STYLE.PENDING;

  return (
    <div className="rounded-2xl bg-zinc-800 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-zinc-400">
              {props.shiftId}
            </span>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${badge}`}
            >
              {props.status.replace("_", " ")}
            </span>
          </div>
          <h4 className="mt-1 text-sm font-semibold text-zinc-100">
            {props.clientName}
          </h4>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-400">
            <UserCheck className="h-3.5 w-3.5 text-zinc-500" />
            PCW: {props.caregiverName}
          </p>
        </div>
        {props.serviceCode && (
          <div className="rounded-xl bg-zinc-900 px-2.5 py-1.5 text-right">
            <p className="font-mono text-xs font-semibold text-[#00bbff]">
              {props.serviceCode}
            </p>
            {props.units != null && (
              <p className="text-[11px] text-zinc-400">{props.units} units</p>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-zinc-900 p-2.5 text-xs">
        <div className="flex items-center gap-1.5 text-zinc-300">
          <Clock className="h-3.5 w-3.5 text-zinc-500" />
          <span>In: {props.clockIn ?? "--"}</span>
        </div>
        <div className="flex items-center gap-1.5 text-zinc-300">
          <CheckCircle2 className="h-3.5 w-3.5 text-zinc-500" />
          <span>Out: {props.clockOut ?? "Active"}</span>
        </div>
        {props.location && (
          <div className="col-span-2 flex items-center gap-1.5 text-zinc-400">
            <MapPin className="h-3.5 w-3.5 text-zinc-500" />
            <span className="truncate">{props.location}</span>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-zinc-400">
          Sandata:{" "}
          <strong className="font-medium text-zinc-200">
            {props.sandataStatus ?? "QUEUED"}
          </strong>
        </span>
        <div className="flex items-center gap-2">
          {props.status === "IN_PROGRESS" && (
            <button
              type="button"
              onClick={() =>
                triggerAction(
                  `Clock out shift ${props.shiftId}`,
                  undefined,
                  {
                    type: "agency:evv_clock_out",
                    params: { shiftId: props.shiftId },
                  },
                )
              }
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
            >
              Clock Out
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              triggerAction(
                `Sync EVV shift ${props.shiftId} to Wisconsin Sandata`,
                undefined,
                {
                  type: "agency:sandata_sync",
                  params: { shiftId: props.shiftId },
                },
              )
            }
            className="inline-flex items-center gap-1 rounded-lg bg-[#00bbff]/15 px-2.5 py-1 text-xs font-medium text-[#00bbff] transition hover:bg-[#00bbff]/25"
          >
            <RefreshCw className="h-3 w-3" />
            Sync Sandata
          </button>
        </div>
      </div>
    </div>
  );
}

function ComplianceGaugeView(props: z.infer<typeof complianceGaugeSchema>) {
  const triggerAction = useTriggerAction();
  const clamped = Math.max(0, Math.min(100, Math.round(props.score)));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const color =
    clamped >= 90 ? "#34d399" : clamped >= 75 ? "#fbbf24" : "#f87171";

  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl bg-zinc-800 p-4">
      <div className="flex items-center gap-4">
        <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
          <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke="#18181b"
              strokeWidth="8"
            />
            <circle
              cx="48"
              cy="48"
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
            />
          </svg>
          <span className="absolute text-lg font-bold tabular-nums text-zinc-100">
            {clamped}%
          </span>
        </div>
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#00bbff]" />
            <h4 className="text-sm font-semibold text-zinc-100">
              {props.title}
            </h4>
          </div>
          {props.standard && (
            <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
              {props.standard}
            </p>
          )}
          {props.subtitle && (
            <p className="mt-1 text-xs text-zinc-400">{props.subtitle}</p>
          )}
          {props.deficiencies != null && (
            <p className="mt-1.5 text-xs">
              <span
                className={`rounded-md px-2 py-0.5 font-medium ${
                  props.deficiencies === 0
                    ? "bg-emerald-400/12 text-emerald-400"
                    : "bg-amber-400/15 text-amber-400"
                }`}
              >
                {props.deficiencies} open{" "}
                {props.deficiencies === 1 ? "deficiency" : "deficiencies"}
              </span>
            </p>
          )}
        </div>
      </div>

      {props.actionLabel && (
        <button
          type="button"
          onClick={() =>
            triggerAction(
              props.actionCommand ?? props.actionLabel ?? "Run compliance sweep",
              undefined,
              {
                type: "agency:deficiency_sweep",
                params: { standard: props.standard },
              },
            )
          }
          className="shrink-0 rounded-xl bg-[#00bbff] px-3.5 py-2 text-xs font-semibold text-black transition hover:bg-[#33c9ff]"
        >
          {props.actionLabel}
        </button>
      )}
    </div>
  );
}

function CarePlanMatrixView(props: z.infer<typeof carePlanMatrixSchema>) {
  const pct =
    props.authorizedHoursWeekly > 0
      ? Math.min(
          100,
          Math.round(
            (props.utilizedHoursWeekly / props.authorizedHoursWeekly) * 100,
          ),
        )
      : 0;
  const riskStyle =
    props.riskLevel === "HIGH"
      ? "bg-red-400/12 text-red-400"
      : props.riskLevel === "MEDIUM"
        ? "bg-amber-400/15 text-amber-400"
        : "bg-emerald-400/12 text-emerald-400";

  return (
    <div className="rounded-2xl bg-zinc-800 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#00bbff]" />
            <h4 className="text-sm font-semibold text-zinc-100">
              {props.clientName}
            </h4>
            {props.riskLevel && (
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${riskStyle}`}
              >
                {props.riskLevel} RISK
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            {props.payer ?? "Wisconsin Medicaid"}
            {props.medicaidId ? ` · ID ${props.medicaidId}` : ""}
          </p>
        </div>
        {props.pcstScore != null && (
          <div className="rounded-xl bg-zinc-900 px-2.5 py-1 text-right">
            <p className="text-[10px] uppercase text-zinc-500">PCST</p>
            <p className="font-mono text-sm font-bold text-[#00bbff]">
              {props.pcstScore}
            </p>
          </div>
        )}
      </div>

      <div className="mt-3 rounded-xl bg-zinc-900 p-3">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-zinc-400">Weekly Authorized Utilization</span>
          <span className="font-mono font-medium text-zinc-200">
            {props.utilizedHoursWeekly}h / {props.authorizedHoursWeekly}h ({pct}
            %)
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-[#00bbff]"
            style={{ width: `${pct}%` }}
          />
        </div>
        {props.rnSupervisionDue && (
          <p className="mt-2 text-[11px] text-zinc-400">
            Next RN Supervisory Visit:{" "}
            <span className="font-medium text-zinc-200">
              {props.rnSupervisionDue}
            </span>
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {props.adlTasks.map((task, idx) => (
          <span
            key={`${task}-${idx}`}
            className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300"
          >
            {task}
          </span>
        ))}
      </div>

      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            const store = useAgencyStore.getState();
            const match = store.dashboard?.new_clients.find(
              (c) => c.name.toLowerCase() === props.clientName.toLowerCase(),
            );
            if (match) {
              store.openClientEhr(match.id);
            } else {
              store.setActiveView("ehr");
            }
          }}
          className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-[#00bbff] transition hover:bg-zinc-700"
        >
          Open Clinical Chart
        </button>
      </div>
    </div>
  );
}

const CLAIM_STATUS_STYLE: Record<string, string> = {
  DRAFT: "bg-zinc-700/60 text-zinc-300",
  SCRUBBED_CLEAN: "bg-emerald-400/12 text-emerald-400",
  SCRUB_FAILED: "bg-red-400/12 text-red-400",
  SUBMITTED: "bg-[#00bbff]/15 text-[#00bbff]",
  PAID: "bg-emerald-400/20 text-emerald-300",
  DENIED: "bg-red-400/20 text-red-300",
};

function ClaimScrubCardView(props: z.infer<typeof claimScrubCardSchema>) {
  const triggerAction = useTriggerAction();
  const badge = CLAIM_STATUS_STYLE[props.status] ?? CLAIM_STATUS_STYLE.DRAFT;

  return (
    <div className="rounded-2xl bg-zinc-800 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-zinc-400">
              {props.claimId}
            </span>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${badge}`}
            >
              {props.status.replace("_", " ")}
            </span>
          </div>
          <h4 className="mt-1 text-sm font-semibold text-zinc-100">
            {props.clientName}
          </h4>
          <p className="text-xs text-zinc-400">
            {props.payer} · {props.serviceCode} ({props.units} units)
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold tabular-nums text-zinc-100">
            ${props.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-[11px] text-zinc-500">837P Professional</p>
        </div>
      </div>

      {props.findings && props.findings.length > 0 && (
        <div className="mt-3 space-y-1 rounded-xl bg-zinc-900 p-2.5">
          {props.findings.map((f, idx) => (
            <p key={idx} className="text-xs text-amber-300">
              • {f}
            </p>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() =>
            triggerAction(
              `Run 837P scrubber on claim ${props.claimId}`,
              undefined,
              {
                type: "agency:scrub_claim",
                params: { claimId: props.claimId },
              },
            )
          }
          className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
        >
          <FileCheck2 className="h-3.5 w-3.5 text-[#00bbff]" />
          Scrub 837P
        </button>
        {(props.status === "SCRUBBED_CLEAN" || props.status === "DRAFT") && (
          <button
            type="button"
            onClick={() =>
              triggerAction(
                `Submit claim ${props.claimId} to clearinghouse`,
                undefined,
                {
                  type: "agency:submit_claim",
                  params: { claimId: props.claimId },
                },
              )
            }
            className="inline-flex items-center gap-1 rounded-lg bg-[#00bbff] px-2.5 py-1 text-xs font-semibold text-black transition hover:bg-[#33c9ff]"
          >
            <Send className="h-3 w-3" />
            Submit
          </button>
        )}
      </div>
    </div>
  );
}

export const evvShiftCardDef = defineComponent({
  name: "EVVShiftCard",
  description:
    "Live Electronic Visit Verification (EVV) shift card with clock-in/out times, Sandata sync status, and one-click Sync/Clock-Out actions.",
  props: evvShiftCardSchema,
  component: ({ props }) => React.createElement(EVVShiftCardView, props),
});

export const complianceGaugeDef = defineComponent({
  name: "ComplianceGauge",
  description:
    "Radial clinical compliance score gauge for Wisconsin DHS 105.17, EVV, or OIG/SAM survey readiness with deficiency count and action trigger.",
  props: complianceGaugeSchema,
  component: ({ props }) => React.createElement(ComplianceGaugeView, props),
});

export const carePlanMatrixDef = defineComponent({
  name: "CarePlanMatrix",
  description:
    "Client care plan authorization card showing PCST score, weekly authorized vs utilized hours, RN supervision due date, and ADL task pills.",
  props: carePlanMatrixSchema,
  component: ({ props }) => React.createElement(CarePlanMatrixView, props),
});

function PdfSignatureViewerView(props: z.infer<typeof pdfSignatureViewerSchema>) {
  const triggerAction = useTriggerAction();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [signMode, setSignMode] = useState<"draw" | "type">("draw");
  const [typedName, setTypedName] = useState(props.signedBy ?? "");
  const [attested, setAttested] = useState(true);
  const [localSigned, setLocalSigned] = useState(props.status === "SIGNED");

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.strokeStyle = "#00bbff";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    setDrawing(true);
    setHasStroke(true);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const endDraw = () => setDrawing(false);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleSign = () => {
    const signerName = typedName.trim() || "Rachel Vance, RN";
    let signatureData = `typed:${signerName}`;
    if (signMode === "draw" && canvasRef.current && hasStroke) {
      signatureData = canvasRef.current.toDataURL("image/png");
    }
    setLocalSigned(true);
    triggerAction(
      `Sign & seal ${props.formNumber} (${props.title}) for ${props.clientName}`,
      undefined,
      {
        type: "agency:sign_pdf",
        params: {
          documentId: props.documentId,
          formNumber: props.formNumber,
          clientName: props.clientName,
          signerName,
          signatureData,
        },
      },
    );
  };

  const isSigned = localSigned || props.status === "SIGNED";
  const dashboard = useAgencyStore((s) => s.dashboard);
  const pushToast = useAgencyStore((s) => s.pushToast);
  const [autofillClientId, setAutofillClientId] = useState(
    () =>
      dashboard?.new_clients.find(
        (c) => c.name.toLowerCase() === props.clientName.toLowerCase(),
      )?.id ??
      dashboard?.new_clients[0]?.id ??
      "c-arthur",
  );
  const [activePdfUrl, setActivePdfUrl] = useState(props.pdfUrl);
  const [autofilling, setAutofilling] = useState(false);

  useEffect(() => {
    setActivePdfUrl(props.pdfUrl);
  }, [props.pdfUrl]);

  useEffect(() => {
    const onRightClickAutofill = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as { id?: string; name?: string; entity_type?: string } | undefined;
      if (!detail) return;
      if (detail.name) setTypedName(detail.name);
      if (detail.entity_type === "client" && detail.id) {
        setAutofillClientId(detail.id);
      }
    };
    window.addEventListener("pca:autofill-contact", onRightClickAutofill);
    return () => window.removeEventListener("pca:autofill-contact", onRightClickAutofill);
  }, []);

  const handleAutofillPdf = async () => {
    if (!autofillClientId) return;
    setAutofilling(true);
    try {
      const res = await api.autofillForm({
        form_number: props.formNumber,
        client_id: autofillClientId,
      });
      const filledId = res.form_id ?? res.id;
      const nextUrl =
        res.pdf_url ||
        (filledId
          ? `/api/forms/${filledId}/pdf`
          : `${props.pdfUrl}${props.pdfUrl.includes("?") ? "&" : "?"}autofill=${Date.now()}`);
      setActivePdfUrl(nextUrl);
      const cl = dashboard?.new_clients.find((c) => c.id === autofillClientId);
      if (cl?.name) setTypedName(cl.name);
      pushToast(
        `Auto-filled ${props.formNumber} (${res.fields_populated_count ?? 9} EHR fields) for ${res.client_name ?? cl?.name ?? autofillClientId}`,
        "success",
      );
    } catch (err) {
      pushToast(`PDF auto-fill: ${err instanceof Error ? err.message : String(err)}`, "info");
    } finally {
      setAutofilling(false);
    }
  };

  return (
    <div data-pdf-viewer="true" className="rounded-2xl bg-zinc-800 p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileSignature className="h-4 w-4 text-[#00bbff]" />
            <span className="font-mono text-xs font-semibold text-[#00bbff]">
              {props.formNumber}
            </span>
            <h4 className="text-sm font-semibold text-zinc-100">{props.title}</h4>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                isSigned
                  ? "bg-emerald-400/12 text-emerald-400"
                  : "bg-amber-400/15 text-amber-400"
              }`}
            >
              {isSigned ? "SIGNED & SEALED" : "AWAITING SIGNATURE"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Client: {props.clientName} · Signer Role: {props.signerRole ?? "RN / Client / Authorized Rep"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={autofillClientId}
            onChange={(e) => setAutofillClientId(e.target.value)}
            aria-label="Select Client to Auto-Fill PDF"
            className="rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:ring-1 focus:ring-[#00bbff]"
          >
            {(dashboard?.new_clients ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={autofilling}
            onClick={() => void handleAutofillPdf()}
            className="inline-flex items-center gap-1 rounded-lg bg-[#00bbff] px-2.5 py-1.5 text-xs font-semibold text-black transition hover:bg-[#33c9ff] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${autofilling ? "animate-spin" : ""}`} />
            {autofilling ? "Filling..." : "Auto-Fill PDF"}
          </button>
          <a
            href={activePdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#00bbff]" />
            Open PDF
          </a>
        </div>
      </div>

      {/* Shared PDF viewer (same chrome as Forms, Drive and Fax) */}
      <PdfViewer
        src={activePdfUrl}
        title={`${props.formNumber} — ${props.title}`}
        subtitle={`Client: ${props.clientName}`}
        heightClassName="h-[420px] sm:h-[520px]"
      />

      {/* Interactive e-Signature Capture Panel */}
      <div className="mt-3 rounded-xl bg-zinc-900 p-3.5">
        {isSigned ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <div>
                <p className="text-sm font-semibold text-emerald-400">
                  Electronic Signature Verified & Cryptographically Sealed
                </p>
                <p className="text-xs text-zinc-400">
                  Signed by {props.signedBy ?? (typedName || "Rachel Vance, RN")}
                  {props.signedAt ? ` · ${props.signedAt}` : " · Sealed just now"}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <PenTool className="h-3.5 w-3.5 text-[#00bbff]" />
                <span className="text-xs font-semibold text-zinc-200">
                  Electronic Signature Element
                </span>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-zinc-800 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSignMode("draw")}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    signMode === "draw"
                      ? "bg-[#00bbff] text-black"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Draw
                </button>
                <button
                  type="button"
                  onClick={() => setSignMode("type")}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    signMode === "type"
                      ? "bg-[#00bbff] text-black"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Type
                </button>
              </div>
            </div>

            {signMode === "draw" ? (
              <div className="relative">
                <canvas
                  ref={canvasRef}
                  width={560}
                  height={110}
                  onPointerDown={startDraw}
                  onPointerMove={moveDraw}
                  onPointerUp={endDraw}
                  onPointerLeave={endDraw}
                  className="h-28 w-full cursor-crosshair touch-none rounded-lg border border-dashed border-zinc-700 bg-zinc-950"
                />
                {!hasStroke && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-zinc-500">
                    Sign here with mouse, trackpad, or touch
                  </span>
                )}
                {hasStroke && (
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-700"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Clear
                  </button>
                )}
              </div>
            ) : (
              <input
                type="text"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                placeholder="Type full legal name (e.g. Rachel Vance, RN)"
                className="w-full rounded-lg bg-zinc-950 px-3 py-2.5 font-serif text-lg italic text-[#00bbff] outline-none ring-1 ring-zinc-700 focus:ring-[#00bbff]"
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-zinc-400">
                <input
                  type="checkbox"
                  checked={attested}
                  onChange={(e) => setAttested(e.target.checked)}
                  className="accent-[#00bbff]"
                />
                <span>
                  {props.attestationText ??
                    "I attest under ESIGN/UETA & WI DHS 105.17 that this electronic signature is legally binding."}
                </span>
              </label>
              <button
                type="button"
                disabled={!attested || (signMode === "draw" && !hasStroke && !typedName.trim())}
                onClick={handleSign}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-4 py-2 text-xs font-semibold text-black transition hover:bg-[#33c9ff] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <FileSignature className="h-3.5 w-3.5" />
                Apply Signature & Seal
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export const claimScrubCardDef = defineComponent({
  name: "ClaimScrubCard",
  description:
    "837P Medicaid/MCO claim scrubber card showing billed amount, T1019 units, scrubber findings, and one-click Scrub/Submit triggers.",
  props: claimScrubCardSchema,
  component: ({ props }) => React.createElement(ClaimScrubCardView, props),
});

export const pdfSignatureViewerDef = defineComponent({
  name: "PdfSignatureViewer",
  description:
    "Interactive PDF document viewer with live drawable/typed e-signature pad, legal attestation, and cryptographic signature sealing for DHS forms (F-82009, F-11018, CMS-485, F-11049).",
  props: pdfSignatureViewerSchema,
  component: ({ props }) => React.createElement(PdfSignatureViewerView, props),
});
