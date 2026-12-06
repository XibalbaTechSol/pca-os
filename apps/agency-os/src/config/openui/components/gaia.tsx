import { defineComponent } from "@openuidev/react-lang";
import {
  Check,
  Copy,
  FileText,
  Folder,
  MapPin,
  Pencil,
} from "lucide-react";
import React, { useState } from "react";
import type { z } from "zod";
import {
  avatarSchema,
  copyableContentSchema,
  fileTreeSchema,
  kbdRowSchema,
  mapBlockSchema,
  numberTickerSchema,
  progressSchema,
  textDocumentSchema,
  timelineSchema,
} from "../promptSpecs";

const STATUS_BADGE: Record<string, string> = {
  success: "bg-emerald-400/12 text-emerald-400",
  warning: "bg-amber-400/15 text-amber-400",
  error: "bg-red-400/12 text-red-400",
  info: "bg-blue-400/12 text-blue-400",
  neutral: "bg-zinc-700/60 text-zinc-300",
};

function NumberTickerView(props: z.infer<typeof numberTickerSchema>) {
  const formatted = Number.isFinite(props.value)
    ? props.value.toLocaleString(undefined, { maximumFractionDigits: 2 })
    : "0";
  const badgeStyle = STATUS_BADGE[props.status ?? "info"];
  return (
    <div className="flex flex-col justify-between rounded-2xl bg-zinc-800 p-4">
      <div className="flex items-center justify-between gap-2">
        {props.label && (
          <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            {props.label}
          </span>
        )}
        {props.trend && (
          <span
            className={`rounded-lg px-2 py-0.5 text-[11px] font-medium ${badgeStyle}`}
          >
            {props.trend}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        {props.prefix && (
          <span className="text-lg font-semibold text-zinc-400">
            {props.prefix}
          </span>
        )}
        <span className="text-3xl font-bold tracking-tight text-zinc-100 tabular-nums">
          {formatted}
        </span>
        {props.unit && (
          <span className="text-sm font-medium text-zinc-400">{props.unit}</span>
        )}
      </div>
    </div>
  );
}

function ProgressView(props: z.infer<typeof progressSchema>) {
  const max = props.max && props.max > 0 ? props.max : 100;
  const ratio = (props.value ?? 0) / max;
  const pct = Number.isFinite(ratio)
    ? Math.max(0, Math.min(100, Math.round(ratio * 100)))
    : 0;
  const barColor =
    props.color === "success"
      ? "bg-emerald-400"
      : props.color === "warning"
        ? "bg-amber-400"
        : props.color === "danger"
          ? "bg-red-400"
          : "bg-[#00bbff]";

  return (
    <div className="w-full rounded-xl bg-zinc-900/70 px-3.5 py-2.5">
      {(props.label || props.showValue) && (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          {props.label && (
            <span className="text-xs font-medium text-zinc-300">
              {props.label}
            </span>
          )}
          {props.showValue && (
            <span className="text-xs font-semibold tabular-nums text-zinc-400">
              {pct}%
            </span>
          )}
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function AvatarView(props: z.infer<typeof avatarSchema>) {
  const initials =
    props.initials ??
    props.name
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  const dot =
    props.status === "online"
      ? "bg-emerald-400"
      : props.status === "field"
        ? "bg-[#00bbff]"
        : props.status === "alert"
          ? "bg-red-400"
          : "bg-zinc-500";
  return (
    <div className="inline-flex items-center gap-2.5 rounded-xl bg-zinc-900 px-3 py-2">
      <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#00bbff]/15 text-xs font-semibold text-[#00bbff]">
        {initials}
        {props.status && (
          <span
            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-zinc-900 ${dot}`}
          />
        )}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-zinc-100">
          {props.name}
        </p>
        {props.role && (
          <p className="truncate text-xs text-zinc-400">{props.role}</p>
        )}
      </div>
    </div>
  );
}

function CopyableContentView(props: z.infer<typeof copyableContentSchema>) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    void navigator.clipboard?.writeText(props.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="rounded-2xl bg-zinc-800 p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-400">
          {props.label ?? "Copyable Payload"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-zinc-400" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-xl bg-zinc-900 p-3 font-mono text-xs text-zinc-200">
        {props.content}
      </pre>
    </div>
  );
}

function KbdRowView(props: z.infer<typeof kbdRowSchema>) {
  return (
    <div className="rounded-2xl bg-zinc-800 p-4">
      {props.title && (
        <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
          {props.title}
        </h4>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {props.items.map((item, idx) => (
          <div
            key={`${item.description}-${idx}`}
            className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 px-3 py-2"
          >
            <span className="text-xs text-zinc-300">{item.description}</span>
            <div className="flex items-center gap-1">
              {item.keys.map((k) => (
                <kbd
                  key={k}
                  className="rounded-md bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#00bbff]"
                >
                  {k}
                </kbd>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FileTreeView(props: z.infer<typeof fileTreeSchema>) {
  const statusBadge: Record<string, string> = {
    verified: "bg-emerald-400/12 text-emerald-400",
    pending: "bg-amber-400/15 text-amber-400",
    expired: "bg-red-400/12 text-red-400",
    neutral: "bg-zinc-800 text-zinc-400",
  };
  return (
    <div className="rounded-2xl bg-zinc-800 p-4">
      {props.title && (
        <h4 className="mb-3 text-sm font-semibold text-zinc-100">
          {props.title}
        </h4>
      )}
      <div className="space-y-1.5">
        {props.items.map((item, idx) => {
          const isDir = item.type === "dir";
          return (
            <div
              key={`${item.path}-${idx}`}
              className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {isDir ? (
                  <Folder className="h-4 w-4 shrink-0 text-[#00bbff]" />
                ) : (
                  <FileText className="h-4 w-4 shrink-0 text-zinc-400" />
                )}
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs text-zinc-100">
                    {item.path}
                  </p>
                  {item.description && (
                    <p className="truncate text-[11px] text-zinc-400">
                      {item.description}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {item.size && (
                  <span className="font-mono text-[11px] text-zinc-500">
                    {item.size}
                  </span>
                )}
                {item.status && (
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${statusBadge[item.status] ?? statusBadge.neutral}`}
                  >
                    {item.status}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const TIMELINE_DOT: Record<string, string> = {
  success: "bg-emerald-400 ring-emerald-400/20",
  warning: "bg-amber-400 ring-amber-400/20",
  error: "bg-red-400 ring-red-400/20",
  neutral: "bg-zinc-500 ring-zinc-500/20",
};

function TimelineView(props: z.infer<typeof timelineSchema>) {
  return (
    <div className="rounded-2xl bg-zinc-800 p-4">
      {props.title && (
        <h4 className="mb-4 text-sm font-semibold text-zinc-100">
          {props.title}
        </h4>
      )}
      <div className="relative">
        <div className="absolute bottom-3 left-[5px] top-3 w-px bg-zinc-700/60" />
        <div className="space-y-4">
          {props.items.map((item, i) => (
            <div
              key={`${item.time}-${item.title}-${i}`}
              className="relative flex gap-3.5"
            >
              <span
                className={`z-10 mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ${TIMELINE_DOT[item.status ?? "neutral"]}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-zinc-100">
                    {item.title}
                  </p>
                  <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                    {item.time}
                  </span>
                </div>
                {item.actor && (
                  <p className="mt-0.5 text-xs text-[#00bbff]/90">
                    {item.actor}
                  </p>
                )}
                {item.description && (
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    {item.description}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TextDocumentView(props: z.infer<typeof textDocumentSchema>) {
  const [content, setContent] = useState(props.content);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="rounded-2xl bg-zinc-800 p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Pencil className="h-3.5 w-3.5 text-[#00bbff]" />
            <h4 className="text-sm font-semibold text-zinc-100">
              {props.title}
            </h4>
            {props.category && (
              <span className="rounded-md bg-[#00bbff]/12 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#00bbff]">
                {props.category}
              </span>
            )}
          </div>
          {props.subtitle && (
            <p className="mt-0.5 text-xs text-zinc-400">{props.subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-zinc-400" />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={Math.min(12, Math.max(4, content.split("\n").length + 1))}
        className="w-full resize-y rounded-xl bg-zinc-900 p-3 font-mono text-xs leading-relaxed text-zinc-200 outline-none focus:ring-1 focus:ring-[#00bbff]"
      />
    </div>
  );
}

function MapBlockView(props: z.infer<typeof mapBlockSchema>) {
  const markers = props.markers ?? [];
  const lats = markers.map((m) => m.lat);
  const lngs = markers.map((m) => m.lng);
  const minLat = Math.min(...lats, 43.0);
  const maxLat = Math.max(...lats, 43.1);
  const minLng = Math.min(...lngs, -88.0);
  const maxLng = Math.max(...lngs, -87.85);
  const spanLat = Math.max(0.02, maxLat - minLat);
  const spanLng = Math.max(0.02, maxLng - minLng);

  const pinColor = (s?: string) =>
    s === "active"
      ? "#00bbff"
      : s === "completed"
        ? "#34d399"
        : s === "alert"
          ? "#f87171"
          : "#fbbf24";

  return (
    <div className="rounded-2xl bg-zinc-800 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-[#00bbff]" />
          <h4 className="text-sm font-semibold text-zinc-100">
            {props.title ?? "Field Dispatch Geofence Map"}
          </h4>
        </div>
        {props.region && (
          <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-xs text-zinc-400">
            {props.region}
          </span>
        )}
      </div>

      <div className="relative overflow-hidden rounded-xl bg-zinc-900 p-3">
        <svg viewBox="0 0 420 180" className="h-44 w-full">
          {/* Subtle coordinate grid */}
          {[36, 72, 108, 144].map((y) => (
            <line
              key={`h-${y}`}
              x1="0"
              y1={y}
              x2="420"
              y2={y}
              stroke="#27272a"
              strokeWidth="1"
            />
          ))}
          {[70, 140, 210, 280, 350].map((x) => (
            <line
              key={`v-${x}`}
              x1={x}
              y1="0"
              x2={x}
              y2="180"
              stroke="#27272a"
              strokeWidth="1"
            />
          ))}

          {/* Route polyline connecting pins */}
          {markers.length > 1 && (
            <polyline
              fill="none"
              stroke="#00bbff"
              strokeOpacity="0.35"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              points={markers
                .map((m) => {
                  const x = 36 + ((m.lng - minLng) / spanLng) * 348;
                  const y = 148 - ((m.lat - minLat) / spanLat) * 116;
                  return `${x},${y}`;
                })
                .join(" ")}
            />
          )}

          {markers.map((m, idx) => {
            const x = 36 + ((m.lng - minLng) / spanLng) * 348;
            const y = 148 - ((m.lat - minLat) / spanLat) * 116;
            const color = pinColor(m.status);
            return (
              <g key={`${m.label}-${idx}`}>
                <circle cx={x} cy={y} r="10" fill={color} fillOpacity="0.16" />
                <circle cx={x} cy={y} r="4.5" fill={color} />
                <text
                  x={x + 8}
                  y={y + 3}
                  fill="#e4e4e7"
                  fontSize="10"
                  fontFamily="Inter, sans-serif"
                >
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {markers.map((m, idx) => (
            <div
              key={`legend-${m.label}-${idx}`}
              className="flex items-center justify-between rounded-lg bg-zinc-800/80 px-2.5 py-1.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: pinColor(m.status) }}
                />
                <span className="truncate font-medium text-zinc-200">
                  {m.label}
                </span>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                {m.detail ?? `${m.lat.toFixed(3)}, ${m.lng.toFixed(3)}`}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export const numberTickerDef = defineComponent({
  name: "NumberTicker",
  description:
    "Animated KPI headline metric card with optional prefix, unit, trend pill, and semantic status tint.",
  props: numberTickerSchema,
  component: ({ props }) => React.createElement(NumberTickerView, props),
});

export const progressDef = defineComponent({
  name: "Progress",
  description:
    "Flat zinc progress bar with optional label, percentage value, and semantic status color.",
  props: progressSchema,
  component: ({ props }) => React.createElement(ProgressView, props),
});

export const avatarDef = defineComponent({
  name: "Avatar",
  description:
    "Staff or client avatar badge with name, role, initials, and field status dot.",
  props: avatarSchema,
  component: ({ props }) => React.createElement(AvatarView, props),
});

export const copyableContentDef = defineComponent({
  name: "CopyableContent",
  description:
    "Copyable block or inline snippet for EDI 837P/271 payloads, Medicaid IDs, or fax numbers.",
  props: copyableContentSchema,
  component: ({ props }) => React.createElement(CopyableContentView, props),
});

export const kbdRowDef = defineComponent({
  name: "KbdRow",
  description:
    "Keyboard shortcut reference card for Agency OS command navigation.",
  props: kbdRowSchema,
  component: ({ props }) => React.createElement(KbdRowView, props),
});

export const fileTreeDef = defineComponent({
  name: "FileTree",
  description:
    "Structured compliance binder or DHS form tree showing path, size, description, and verification status.",
  props: fileTreeSchema,
  component: ({ props }) => React.createElement(FileTreeView, props),
});

export const timelineDef = defineComponent({
  name: "Timeline",
  description:
    "Chronological event feed for audit trails, EVV punches, referral stages, and RN supervisory visits.",
  props: timelineSchema,
  component: ({ props }) => React.createElement(TimelineView, props),
});

export const textDocumentDef = defineComponent({
  name: "TextDocument",
  description:
    "Editable rich-text document card for care plans, clinical notes, physician orders, and DQA memos.",
  props: textDocumentSchema,
  component: ({ props }) => React.createElement(TextDocumentView, props),
});

export const mapBlockDef = defineComponent({
  name: "MapBlock",
  description:
    "Interactive dispatch coordinate map showing active PCW/RN field visits and EVV geofence pins.",
  props: mapBlockSchema,
  component: ({ props }) => React.createElement(MapBlockView, props),
});
