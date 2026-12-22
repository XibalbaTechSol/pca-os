import {
  CheckCircle2,
  Download,
  Eraser,
  Highlighter,
  PenTool,
  Save,
  Stamp,
  Type,
  X,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import PdfViewer from "@/components/shared/PdfViewer";
import { useAgencyStore } from "@/store/agencyStore";

interface FaxAnnotation {
  id: string;
  type: "note" | "stamp";
  text: string;
  xPct: number;
  yPct: number;
  color: string;
}

interface FaxPdfAnnotatorModalProps {
  fax: Record<string, any> | null;
  onClose: () => void;
}

const STAMP_PRESETS = [
  { text: "APPROVED", color: "border-emerald-500 bg-emerald-500/20 text-emerald-200" },
  { text: "SIGN HERE", color: "border-sky-500 bg-sky-500/20 text-sky-200" },
  { text: "URGENT — RN REVIEW", color: "border-rose-500 bg-rose-500/20 text-rose-200" },
  { text: "HIPAA VERIFIED", color: "border-amber-500 bg-amber-500/20 text-amber-200" },
];

export default function FaxPdfAnnotatorModal({
  fax,
  onClose,
}: FaxPdfAnnotatorModalProps) {
  const { pushToast } = useAgencyStore();
  const [tool, setTool] = useState<"none" | "pen" | "highlighter" | "note" | "stamp">("note");
  const [noteInput, setNoteInput] = useState("Verified with MD office — ready for EHR.");
  const [selectedStamp, setSelectedStamp] = useState(STAMP_PRESETS[0]);
  const [annotations, setAnnotations] = useState<FaxAnnotation[]>([]);
  const [saving, setSaving] = useState(false);
  const [pdfVersion, setPdfVersion] = useState(1);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    if (!fax?.id) return;
    fetch(`/api/comms/fax/${encodeURIComponent(fax.id)}/annotations`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.annotations) setAnnotations(data.annotations);
        if (data?.drawing_data_url && canvasRef.current) {
          const img = new Image();
          img.onload = () => {
            const ctx = canvasRef.current?.getContext("2d");
            if (ctx && canvasRef.current) {
              ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
              ctx.drawImage(img, 0, 0);
            }
          };
          img.src = data.drawing_data_url;
        }
      })
      .catch(() => {});
  }, [fax?.id]);

  if (!fax) return null;

  const pdfUrl = `/api/comms/fax/${encodeURIComponent(fax.id)}/pdf?v=${pdfVersion}`;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === "note" || tool === "stamp") {
      const rect = e.currentTarget.getBoundingClientRect();
      const xPct = Math.max(4, Math.min(82, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(4, Math.min(88, ((e.clientY - rect.top) / rect.height) * 100));
      if (tool === "note" && noteInput.trim()) {
        setAnnotations((prev) => [
          ...prev,
          {
            id: `ann-${Date.now()}`,
            type: "note",
            text: noteInput.trim(),
            xPct,
            yPct,
            color: "border-sky-400 bg-[#101820]/95 text-sky-200",
          },
        ]);
      } else if (tool === "stamp") {
        setAnnotations((prev) => [
          ...prev,
          {
            id: `ann-${Date.now()}`,
            type: "stamp",
            text: selectedStamp.text,
            xPct,
            yPct,
            color: selectedStamp.color,
          },
        ]);
      }
      return;
    }

    if (tool !== "pen" && tool !== "highlighter") return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (tool === "highlighter") {
      ctx.strokeStyle = "rgba(250, 204, 21, 0.35)";
      ctx.lineWidth = 14;
    } else {
      ctx.strokeStyle = "#0ea5e9";
      ctx.lineWidth = 2.5;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearDrawing = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
  };

  const handleSaveAnnotations = async () => {
    setSaving(true);
    try {
      const drawingDataUrl = canvasRef.current?.toDataURL("image/png");
      const res = await fetch(`/api/comms/fax/${encodeURIComponent(fax.id)}/annotations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          annotations,
          drawing_data_url: drawingDataUrl,
          actor: "Agency Admin",
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setPdfVersion((v) => v + 1);
      pushToast(`Saved ${annotations.length} annotation(s) & updated HIPAA Fax PDF.`, "success");
    } catch (err) {
      pushToast(`Save annotations failed: ${String(err)}`, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-400/20 bg-[#101820] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/15 bg-[#15202b] px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-slate-100">
              HIPAA Fax PDF Preview & Annotation Studio — {fax.subject}
            </h3>
            <p className="text-[11px] text-slate-400">
              Remote: {fax.recipient} · Status: {fax.status} · Click on the document to place notes/stamps or draw freely
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={pdfUrl}
              download={`hipaa-fax-${fax.id}.pdf`}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5 text-sky-400" />
              Download PDF
            </a>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveAnnotations()}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Annotations"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-800 p-1.5 text-slate-400 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Annotation Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-400/15 bg-[#0b1117] px-4 py-2 text-xs">
          {(
            [
              { id: "note", label: "Text Note", icon: Type },
              { id: "stamp", label: "Clinical Stamp", icon: Stamp },
              { id: "pen", label: "Pen", icon: PenTool },
              { id: "highlighter", label: "Highlighter", icon: Highlighter },
              { id: "none", label: "Scroll PDF", icon: CheckCircle2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTool(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition ${
                  tool === t.id
                    ? "bg-sky-500 text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}

          {tool === "note" && (
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Note text to place on click..."
              className="min-w-[240px] flex-1 rounded-lg border border-slate-400/20 bg-[#101820] px-2.5 py-1 text-xs text-slate-100"
            />
          )}

          {tool === "stamp" && (
            <div className="flex flex-wrap items-center gap-1">
              {STAMP_PRESETS.map((st) => (
                <button
                  key={st.text}
                  type="button"
                  onClick={() => setSelectedStamp(st)}
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${st.color} ${
                    selectedStamp.text === st.text ? "ring-2 ring-white/50" : "opacity-75"
                  }`}
                >
                  {st.text}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              clearDrawing();
              setAnnotations([]);
            }}
            className="ml-auto inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-rose-300 hover:bg-slate-700"
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear All
          </button>
        </div>

        {/* PDF Preview + Interactive Annotation Canvas Layer */}
        <PdfViewer
          src={pdfUrl}
          title={fax.subject || `Fax PDF ${fax.id}`}
          subtitle={`Remote: ${fax.recipient} · Status: ${fax.status}`}
          fileName={`hipaa-fax-${fax.id}.pdf`}
          className="min-h-0 flex-1 rounded-none border-0"
          heightClassName="min-h-0 flex-1"
        >

          {/* Interactive Drawing & Click-to-Place Overlay */}
          <canvas
            ref={canvasRef}
            width={1000}
            height={720}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className={`absolute inset-0 h-full w-full ${
              tool === "none" ? "pointer-events-none" : "cursor-crosshair"
            }`}
          />

          {/* Placed Clinical Stamps & Text Notes */}
          {annotations.map((ann) => (
            <div
              key={ann.id}
              style={{ left: `${ann.xPct}%`, top: `${ann.yPct}%` }}
              className={`absolute z-10 flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold shadow-lg ${ann.color}`}
            >
              <span>{ann.text}</span>
              <button
                type="button"
                onClick={() =>
                  setAnnotations((prev) => prev.filter((a) => a.id !== ann.id))
                }
                className="opacity-70 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </PdfViewer>
      </div>
    </div>
  );
}
