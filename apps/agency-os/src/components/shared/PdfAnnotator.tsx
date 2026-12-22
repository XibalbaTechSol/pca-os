import {
  CalendarDays,
  CheckSquare,
  Highlighter,
  Mail,
  MessageSquare,
  PenLine,
  Signature,
  Stamp,
  Trash2,
  Type,
  User,
} from "lucide-react";
import React, { useRef, useState } from "react";

/**
 * PdfAnnotator — unified annotation + e-sign field overlay for PdfViewer.
 *
 * One overlay for every PDF surface (e-sign envelopes, fax, Drive, forms):
 * placeable signature / initials / date / text / checkbox / name / email
 * fields, highlight, comment, pen and stamp annotations. Coordinates are
 * normalized (0–1) per page so they survive zoom and viewer size.
 *
 * Modes: "prepare" (sender places fields per recipient), "sign" (signer
 * completes their fields; signature opens draw/type pad), "annotate".
 */

export type FieldType =
  | "signature" | "initials" | "date" | "text" | "checkbox" | "name" | "email";
export type AnnotationType = "highlight" | "comment" | "pen" | "stamp";

export interface SignField {
  id: string;
  recipient_id?: string | null;
  field_type: FieldType;
  page: number;
  x: number; y: number; w: number; h: number;
  label?: string | null;
  required?: boolean | number;
  value?: string | null;
}

export interface PdfAnnotation {
  id: string;
  author?: string | null;
  annotation_type: AnnotationType;
  page: number;
  x: number; y: number; w: number; h: number;
  text?: string | null;
  color?: string;
  points_json?: string | null;
}

export const FIELD_TOOLS: Array<{ type: FieldType; label: string; icon: React.ElementType }> = [
  { type: "signature", label: "Signature", icon: Signature },
  { type: "initials", label: "Initials", icon: PenLine },
  { type: "date", label: "Date signed", icon: CalendarDays },
  { type: "text", label: "Text", icon: Type },
  { type: "checkbox", label: "Checkbox", icon: CheckSquare },
  { type: "name", label: "Name", icon: User },
  { type: "email", label: "Email", icon: Mail },
];

const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 10)}`;
const clamp01 = (v: number) => Math.max(0, Math.min(0.98, v));

interface Props {
  page: number;
  mode: "prepare" | "sign" | "annotate";
  fields: SignField[];
  annotations: PdfAnnotation[];
  activeRecipientId?: string | null;
  signerName?: string;
  onFieldsChange?: (fields: SignField[]) => void;
  onAnnotationsChange?: (annotations: PdfAnnotation[]) => void;
}

export default function PdfAnnotator({
  page, mode, fields, annotations, activeRecipientId, signerName,
  onFieldsChange, onAnnotationsChange,
}: Props) {
  const [tool, setTool] = useState<string>("select");
  const [commentDraft, setCommentDraft] = useState<{ x: number; y: number } | null>(null);
  const [commentText, setCommentText] = useState("");
  const [signingField, setSigningField] = useState<SignField | null>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const [penPoints, setPenPoints] = useState<Array<[number, number]>>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  const pos = (e: React.PointerEvent) => {
    const r = rootRef.current!.getBoundingClientRect();
    return { x: clamp01((e.clientX - r.left) / r.width), y: clamp01((e.clientY - r.top) / r.height) };
  };

  const pageFields = fields.filter((f) => f.page === page);
  const pageAnnotations = annotations.filter((a) => a.page === page);

  const handleClick = (e: React.PointerEvent) => {
    if (mode === "sign" || tool === "select" || drag) return;
    const p = pos(e);
    if (FIELD_TOOLS.some((t) => t.type === tool) && mode === "prepare") {
      onFieldsChange?.([...fields, {
        id: uid("fld"), recipient_id: activeRecipientId ?? null,
        field_type: tool as FieldType, page, x: p.x, y: p.y,
        w: tool === "checkbox" ? 0.04 : 0.22, h: 0.05,
        label: FIELD_TOOLS.find((t) => t.type === tool)?.label, required: true,
      }]);
    } else if (tool === "highlight" || tool === "stamp") {
      onAnnotationsChange?.([...annotations, {
        id: uid("ann"), annotation_type: tool, page, x: p.x, y: p.y,
        w: 0.28, h: 0.035, text: tool === "stamp" ? "REVIEWED" : null, color: "#e3c27e",
      }]);
    } else if (tool === "comment") {
      setCommentDraft(p);
    }
  };

  const setFieldValue = (id: string, value: string) =>
    onFieldsChange?.(fields.map((f) => (f.id === id ? { ...f, value } : f)));

  const fieldClick = (f: SignField) => {
    if (mode !== "sign") return;
    if (f.field_type === "signature" || f.field_type === "initials") setSigningField(f);
    else if (f.field_type === "checkbox") setFieldValue(f.id, f.value === "true" ? "" : "true");
    else if (f.field_type === "date") setFieldValue(f.id, new Date().toISOString().slice(0, 10));
    else if (f.field_type === "name") setFieldValue(f.id, signerName ?? "");
    else {
      const v = window.prompt(f.label ?? f.field_type, f.value ?? "");
      if (v !== null) setFieldValue(f.id, v);
    }
  };

  const toolBtn = (active: boolean) =>
    `inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition ${
      active ? "bg-[#7bd0ff] font-semibold text-[#0b1117]" : "bg-white/[0.07] text-[#c3ccd4] hover:bg-white/[0.13] hover:text-white"}`;

  return (
    <div className="absolute inset-0">
      {/* Toolbar */}
      <div className="absolute left-1/2 top-2 z-20 flex max-w-[96%] -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-2xl bg-[#0b1117]/92 p-1.5 shadow-lg backdrop-blur">
        <button type="button" className={toolBtn(tool === "select")} onClick={() => setTool("select")}>Select</button>
        {mode === "prepare" && FIELD_TOOLS.map(({ type, label, icon: Icon }) => (
          <button key={type} type="button" className={toolBtn(tool === type)} onClick={() => setTool(type)}>
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
        {mode !== "sign" && (
          <>
            <button type="button" className={toolBtn(tool === "highlight")} onClick={() => setTool("highlight")}>
              <Highlighter className="h-3.5 w-3.5" /> Highlight
            </button>
            <button type="button" className={toolBtn(tool === "comment")} onClick={() => setTool("comment")}>
              <MessageSquare className="h-3.5 w-3.5" /> Comment
            </button>
            <button type="button" className={toolBtn(tool === "pen")} onClick={() => setTool("pen")}>
              <PenLine className="h-3.5 w-3.5" /> Pen
            </button>
            <button type="button" className={toolBtn(tool === "stamp")} onClick={() => setTool("stamp")}>
              <Stamp className="h-3.5 w-3.5" /> Stamp
            </button>
          </>
        )}
        {mode === "sign" && (
          <span className="px-2 text-[11px] text-[#a9b6c0]">Tap each highlighted field to complete it</span>
        )}
      </div>

      {/* Overlay surface */}
      <div
        ref={rootRef}
        className="absolute inset-0 z-10"
        style={{ cursor: tool === "select" || mode === "sign" ? "default" : "crosshair", touchAction: "none" }}
        onPointerDown={(e) => {
          if (tool === "pen" && mode !== "sign") { const p = pos(e); setPenPoints([[p.x, p.y]]); }
        }}
        onPointerMove={(e) => {
          const p = pos(e);
          if (drag && mode === "prepare") {
            onFieldsChange?.(fields.map((f) =>
              f.id === drag.id ? { ...f, x: clamp01(p.x - drag.dx), y: clamp01(p.y - drag.dy) } : f));
          } else if (tool === "pen" && penPoints.length) {
            setPenPoints((pts) => [...pts, [p.x, p.y]]);
          }
        }}
        onPointerUp={(e) => {
          if (tool === "pen" && penPoints.length > 2) {
            onAnnotationsChange?.([...annotations, {
              id: uid("ann"), annotation_type: "pen", page,
              x: Math.min(...penPoints.map((p) => p[0])), y: Math.min(...penPoints.map((p) => p[1])),
              w: 0.2, h: 0.05, points_json: JSON.stringify(penPoints), color: "#7bd0ff",
            }]);
          }
          setPenPoints([]);
          if (!drag) handleClick(e);
          setDrag(null);
        }}
      >
        {/* Annotations */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {pageAnnotations.filter((a) => a.annotation_type === "pen").map((a) => {
            let pts: Array<[number, number]> = [];
            try { pts = JSON.parse(a.points_json ?? "[]"); } catch { pts = []; }
            return (
              <polyline key={a.id} fill="none" stroke={a.color ?? "#7bd0ff"} strokeWidth={0.35}
                points={pts.map(([x, y]) => `${x * 100},${y * 100}`).join(" ")} />
            );
          })}
          {penPoints.length > 1 && (
            <polyline fill="none" stroke="#7bd0ff" strokeWidth={0.35}
              points={penPoints.map(([x, y]) => `${x * 100},${y * 100}`).join(" ")} />
          )}
        </svg>
        {pageAnnotations.filter((a) => a.annotation_type !== "pen").map((a) => (
          <div key={a.id} title={a.text ?? a.annotation_type}
            className={`group absolute rounded ${a.annotation_type === "highlight" ? "bg-[#e3c27e]/35" : ""}`}
            style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%`, width: `${a.w * 100}%`, height: `${a.h * 100}%` }}>
            {a.annotation_type === "comment" && (
              <span className="flex items-center gap-1 rounded-full bg-[#0b1117]/90 px-2 py-1 text-[10.5px] text-[#e3c27e]">
                <MessageSquare className="h-3 w-3" /> {(a.text ?? "").slice(0, 40)}
              </span>
            )}
            {a.annotation_type === "stamp" && (
              <span className="rounded border-2 border-[#4fdbc8]/70 px-2 py-0.5 text-[11px] font-bold tracking-widest text-[#4fdbc8]">
                {a.text ?? "REVIEWED"}
              </span>
            )}
            {mode !== "sign" && (
              <button type="button" aria-label="Delete annotation"
                className="absolute -right-2 -top-2 hidden rounded-full bg-[#0b1117] p-1 text-[#ffb4ab] group-hover:block"
                onClick={(e) => { e.stopPropagation(); onAnnotationsChange?.(annotations.filter((x) => x.id !== a.id)); }}>
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        ))}

        {/* Fields */}
        {pageFields.map((f) => {
          const mine = !activeRecipientId || f.recipient_id === activeRecipientId || !f.recipient_id;
          const done = Boolean(f.value);
          return (
            <div key={f.id}
              className={`group absolute flex items-center justify-center overflow-hidden rounded-lg border-2 px-1 text-center text-[11px] font-medium ${
                done ? "border-[#4fdbc8]/80 bg-[#4fdbc8]/15 text-white"
                  : mine ? "border-[#7bd0ff] bg-[#7bd0ff]/20 text-white"
                  : "border-white/25 bg-white/[0.06] text-[#a9b6c0]"}`}
              style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${Math.max(f.h, 0.035) * 100}%`,
                       cursor: mode === "prepare" ? "move" : "pointer" }}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (mode === "prepare") { const p = pos(e); setDrag({ id: f.id, dx: p.x - f.x, dy: p.y - f.y }); }
              }}
              onClick={(e) => { e.stopPropagation(); fieldClick(f); }}
              title={`${f.label ?? f.field_type}${f.required ? " (required)" : ""}`}
            >
              {f.value && f.value.startsWith("data:image")
                ? <img src={f.value} alt="signature" className="max-h-full object-contain" />
                : <span className="truncate">{f.field_type === "checkbox" ? (done ? "☑" : "☐") : (f.value || f.label || f.field_type)}</span>}
              {mode === "prepare" && (
                <button type="button" aria-label="Delete field"
                  className="absolute -right-1 -top-1 hidden rounded-full bg-[#0b1117] p-0.5 text-[#ffb4ab] group-hover:block"
                  onClick={(e) => { e.stopPropagation(); onFieldsChange?.(fields.filter((x) => x.id !== f.id)); }}>
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}

        {/* Comment composer */}
        {commentDraft && (
          <div className="absolute z-30 w-56 rounded-2xl bg-[#11181f] p-3 shadow-xl"
            style={{ left: `${Math.min(commentDraft.x, 0.7) * 100}%`, top: `${commentDraft.y * 100}%` }}
            onPointerDown={(e) => e.stopPropagation()}>
            <textarea value={commentText} onChange={(e) => setCommentText(e.target.value)} rows={3}
              placeholder="Add a comment…" autoFocus
              className="w-full rounded-lg border border-white/10 bg-[#0b1117] p-2 text-[12px] text-white outline-none focus:border-[#7bd0ff]/60" />
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" className="rounded-full bg-white/[0.07] px-3 py-1.5 text-[11px] text-[#c3ccd4]"
                onClick={() => { setCommentDraft(null); setCommentText(""); }}>Cancel</button>
              <button type="button" className="rounded-full bg-[#7bd0ff] px-3 py-1.5 text-[11px] font-semibold text-[#0b1117]"
                onClick={() => {
                  if (commentText.trim()) onAnnotationsChange?.([...annotations, {
                    id: uid("ann"), annotation_type: "comment", page,
                    x: commentDraft.x, y: commentDraft.y, w: 0.2, h: 0.04, text: commentText.trim(),
                  }]);
                  setCommentDraft(null); setCommentText("");
                }}>Comment</button>
            </div>
          </div>
        )}
      </div>

      {signingField && (
        <SignaturePad
          label={signingField.label ?? signingField.field_type}
          defaultName={signerName ?? ""}
          initialsOnly={signingField.field_type === "initials"}
          onCancel={() => setSigningField(null)}
          onAdopt={(value) => { setFieldValue(signingField.id, value); setSigningField(null); }}
        />
      )}
    </div>
  );
}

function SignaturePad({ label, defaultName, initialsOnly, onCancel, onAdopt }: {
  label: string; defaultName: string; initialsOnly: boolean;
  onCancel: () => void; onAdopt: (value: string) => void;
}) {
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [typed, setTyped] = useState(initialsOnly
    ? defaultName.split(/\s+/).map((s) => s[0]).join("").toUpperCase() : defaultName);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  const point = (e: React.PointerEvent) => {
    const c = canvasRef.current!; const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/60 p-3 sm:items-center"
      onPointerDown={(e) => e.stopPropagation()}>
      <div className="w-full max-w-lg rounded-3xl bg-[#11181f] p-5 shadow-2xl">
        <h3 className="text-[15px] font-semibold text-white">Adopt your {label.toLowerCase()}</h3>
        <p className="mt-1 text-[12px] text-[#8b98a3]">
          By adopting, you agree this electronic signature is the legal equivalent of your handwritten signature.
        </p>
        <div className="mt-3 flex gap-1">
          {(["draw", "type"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)}
              className={`rounded-full px-3 py-1.5 text-[12px] font-medium capitalize ${
                mode === m ? "bg-[#7bd0ff] font-semibold text-[#0b1117]" : "bg-white/[0.07] text-[#c3ccd4]"}`}>{m}</button>
          ))}
        </div>
        {mode === "draw" ? (
          <>
            <canvas ref={canvasRef} width={640} height={200}
              className="mt-3 h-36 w-full touch-none rounded-2xl bg-white"
              onPointerDown={(e) => { drawing.current = true; const ctx = canvasRef.current!.getContext("2d")!;
                const p = point(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); }}
              onPointerMove={(e) => { if (!drawing.current) return; const ctx = canvasRef.current!.getContext("2d")!;
                const p = point(e); ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.strokeStyle = "#10222e";
                ctx.lineTo(p.x, p.y); ctx.stroke(); setHasStroke(true); }}
              onPointerUp={() => { drawing.current = false; }} />
            <button type="button" className="mt-2 text-[11.5px] text-[#8b98a3] underline"
              onClick={() => { const c = canvasRef.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setHasStroke(false); }}>
              Clear
            </button>
          </>
        ) : (
          <>
            <input value={typed} onChange={(e) => setTyped(e.target.value)}
              className="mt-3 w-full rounded-xl border border-white/10 bg-[#0b1117] px-3 py-2.5 text-white outline-none focus:border-[#7bd0ff]/60" />
            <p className="mt-3 rounded-2xl bg-white px-4 py-5 text-center text-3xl text-[#10222e]"
              style={{ fontFamily: "'Segoe Script','Brush Script MT',cursive" }}>{typed || "Your signature"}</p>
          </>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onCancel}
            className="rounded-full bg-white/[0.07] px-4 py-2 text-[12.5px] font-medium text-[#c3ccd4]">Cancel</button>
          <button type="button"
            disabled={mode === "draw" ? !hasStroke : !typed.trim()}
            onClick={() => onAdopt(mode === "draw" ? canvasRef.current!.toDataURL("image/png") : typed.trim())}
            className="rounded-full bg-[#7bd0ff] px-5 py-2 text-[12.5px] font-semibold text-[#0b1117] disabled:opacity-40">
            Adopt &amp; sign
          </button>
        </div>
      </div>
    </div>
  );
}
