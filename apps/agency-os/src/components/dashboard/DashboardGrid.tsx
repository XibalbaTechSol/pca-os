import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  LayoutDashboard,
  RotateCcw,
  Settings2,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";

export interface DashboardWidgetDef {
  id: string;
  title: string;
  /** Default width in 12-column grid units (desktop). */
  defaultW: number;
  minW?: number;
  content: React.ReactNode;
}

interface WidgetSize {
  w: number;
  /** Explicit height in px; 0 = natural content height. */
  h: number;
}

interface LayoutState {
  order: string[];
  sizes: Record<string, WidgetSize>;
  hidden: string[];
}

const COLS = 12;
const GAP = 16;

function clampW(w: number, minW = 2) {
  return Math.max(minW, Math.min(COLS, Math.round(w)));
}

function defaultLayout(widgets: DashboardWidgetDef[]): LayoutState {
  return {
    order: widgets.map((w) => w.id),
    sizes: Object.fromEntries(
      widgets.map((w) => [w.id, { w: clampW(w.defaultW, w.minW), h: 0 }]),
    ),
    hidden: [],
  };
}

function loadLayout(key: string, widgets: DashboardWidgetDef[]): LayoutState {
  const base = defaultLayout(widgets);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<LayoutState>;
    const known = new Set(widgets.map((w) => w.id));
    const order = (parsed.order ?? []).filter((id) => known.has(id));
    for (const w of widgets) if (!order.includes(w.id)) order.push(w.id);
    const sizes = { ...base.sizes };
    for (const w of widgets) {
      const s = parsed.sizes?.[w.id];
      if (s && typeof s.w === "number") {
        sizes[w.id] = {
          w: clampW(s.w, w.minW),
          h: typeof s.h === "number" && s.h >= 80 ? Math.min(1600, s.h) : 0,
        };
      }
    }
    const hidden = (parsed.hidden ?? []).filter((id) => known.has(id));
    return { order, sizes, hidden };
  } catch {
    return base;
  }
}

export default function DashboardGrid({
  widgets,
  storageKey = "pca-ops-dashboard-layout-v1",
}: {
  widgets: DashboardWidgetDef[];
  storageKey?: string;
}) {
  const [layout, setLayout] = useState<LayoutState>(() =>
    loadLayout(storageKey, widgets),
  );
  const [editMode, setEditMode] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [isDesktop, setIsDesktop] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(min-width: 1024px)").matches,
  );
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(layout));
    } catch {
      /* storage unavailable — layout simply won't persist */
    }
  }, [layout, storageKey]);

  const byId = useMemo(
    () => new Map(widgets.map((w) => [w.id, w])),
    [widgets],
  );
  const visible = layout.order
    .filter((id) => !layout.hidden.includes(id))
    .map((id) => byId.get(id))
    .filter((w): w is DashboardWidgetDef => Boolean(w));

  const move = (id: string, dir: -1 | 1) =>
    setLayout((l) => {
      const visibleIds = l.order.filter((x) => !l.hidden.includes(x));
      const vi = visibleIds.indexOf(id);
      const target = visibleIds[vi + dir];
      if (!target) return l;
      const order = l.order.filter((x) => x !== id);
      const ti = order.indexOf(target);
      order.splice(dir === 1 ? ti + 1 : ti, 0, id);
      return { ...l, order };
    });

  const reorderTo = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    setLayout((l) => {
      const order = l.order.filter((id) => id !== dragId);
      order.splice(order.indexOf(targetId), 0, dragId);
      return { ...l, order };
    });
  };

  const toggleHidden = (id: string) =>
    setLayout((l) => ({
      ...l,
      hidden: l.hidden.includes(id)
        ? l.hidden.filter((h) => h !== id)
        : [...l.hidden, id],
    }));

  const reset = () => setLayout(defaultLayout(widgets));

  const startResize = (e: React.PointerEvent, widget: DashboardWidgetDef) => {
    e.preventDefault();
    e.stopPropagation();
    const grid = gridRef.current;
    const card = (e.currentTarget as HTMLElement).closest(
      "[data-widget-id]",
    ) as HTMLElement | null;
    if (!grid || !card) return;
    const colW = (grid.clientWidth - GAP * (COLS - 1)) / COLS;
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = layout.sizes[widget.id]?.w ?? widget.defaultW;
    const startH = card.clientHeight;
    const onMove = (ev: PointerEvent) => {
      const w = clampW(startW + (ev.clientX - startX) / (colW + GAP), widget.minW);
      const h = Math.max(96, Math.round((startH + ev.clientY - startY) / 8) * 8);
      setLayout((l) => ({
        ...l,
        sizes: { ...l.sizes, [widget.id]: { w, h } },
      }));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const btn =
    "inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-2.5 py-1.5 text-xs font-medium text-[#bec8d2] transition hover:border-[#7bd0ff] hover:text-[#e1e2e8]";

  return (
    <div className="space-y-3">
      {/* Layout toolbar */}
      <div className="relative flex flex-wrap items-center justify-end gap-2">
        {editMode && (
          <>
            <span className="mr-auto text-xs text-[#88929b]">
              Drag cards by their handle, resize from the corner, hide what
              you don't need. Layout saves automatically on this device.
            </span>
            <button type="button" className={btn} onClick={() => setShowMenu((s) => !s)}>
              <Settings2 className="h-3.5 w-3.5" /> Show / hide cards
            </button>
            <button type="button" className={btn} onClick={reset}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset layout
            </button>
          </>
        )}
        <button
          type="button"
          className={`${btn} ${editMode ? "border-[#7bd0ff] text-[#7bd0ff]" : ""}`}
          onClick={() => {
            setEditMode((e) => !e);
            setShowMenu(false);
          }}
          aria-pressed={editMode}
        >
          <LayoutDashboard className="h-3.5 w-3.5" />
          {editMode ? "Done" : "Customize layout"}
        </button>

        {editMode && showMenu && (
          <div className="absolute right-0 top-full z-30 mt-2 w-72 border border-[#3e4850] bg-[#191c20] p-2 shadow-2xl">
            {widgets.map((w) => {
              const hidden = layout.hidden.includes(w.id);
              return (
                <label
                  key={w.id}
                  className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm text-[#e1e2e8] hover:bg-[#1d2024]"
                >
                  <input
                    type="checkbox"
                    checked={!hidden}
                    onChange={() => toggleHidden(w.id)}
                    className="accent-[#7bd0ff]"
                  />
                  <span className={hidden ? "text-[#88929b] line-through" : ""}>
                    {w.title}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="border border-dashed border-[#3e4850] bg-[#191c20] p-10 text-center">
          <p className="text-sm text-[#bec8d2]">All cards are hidden.</p>
          <button type="button" className={`${btn} mt-3`} onClick={reset}>
            <RotateCcw className="h-3.5 w-3.5" /> Restore default layout
          </button>
        </div>
      ) : (
        <div
          ref={gridRef}
          className="grid items-stretch"
          style={{
            gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
            gap: GAP,
          }}
        >
          {visible.map((widget) => {
            const size = layout.sizes[widget.id] ?? {
              w: widget.defaultW,
              h: 0,
            };
            return (
              <div
                key={widget.id}
                data-widget-id={widget.id}
                className={`relative flex min-w-0 flex-col ${
                  editMode
                    ? "outline outline-1 outline-dashed outline-[#7bd0ff]/50"
                    : ""
                } ${dragId === widget.id ? "opacity-50" : ""}`}
                style={{
                  gridColumn: `span ${isDesktop ? clampW(size.w, widget.minW) : COLS}`,
                  height: isDesktop && size.h ? size.h : undefined,
                }}
                onDragOver={(e) => {
                  if (editMode && dragId) {
                    e.preventDefault();
                    reorderTo(widget.id);
                  }
                }}
              >
                {editMode && (
                  <div className="absolute inset-x-0 top-0 z-20 flex items-center gap-1 bg-[#0b0e12]/90 px-2 py-1 backdrop-blur">
                    <span
                      draggable
                      onDragStart={() => setDragId(widget.id)}
                      onDragEnd={() => setDragId(null)}
                      className="flex cursor-grab items-center gap-1 text-xs font-medium text-[#7bd0ff] active:cursor-grabbing"
                      title="Drag to move"
                    >
                      <GripVertical className="h-4 w-4" />
                      <span className="max-w-[180px] truncate">{widget.title}</span>
                    </span>
                    <span className="ml-auto flex items-center gap-0.5">
                      <button
                        type="button"
                        className="p-1 text-[#bec8d2] hover:text-[#e1e2e8]"
                        onClick={() => move(widget.id, -1)}
                        title="Move earlier"
                        aria-label={`Move ${widget.title} earlier`}
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="p-1 text-[#bec8d2] hover:text-[#e1e2e8]"
                        onClick={() => move(widget.id, 1)}
                        title="Move later"
                        aria-label={`Move ${widget.title} later`}
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="p-1 text-[#bec8d2] hover:text-[#e1e2e8]"
                        onClick={() => toggleHidden(widget.id)}
                        title="Hide card"
                        aria-label={`Hide ${widget.title}`}
                      >
                        <EyeOff className="h-4 w-4" />
                      </button>
                    </span>
                  </div>
                )}
                <div
                  className={
                    isDesktop && size.h
                      ? "h-full overflow-auto"
                      : "min-h-0 flex-1 [&>*]:h-full"
                  }
                >
                  {widget.content}
                </div>
                {editMode && isDesktop && (
                  <span
                    role="slider"
                    aria-label={`Resize ${widget.title}`}
                    aria-valuetext={`${clampW(size.w, widget.minW)} of 12 columns`}
                    tabIndex={0}
                    onPointerDown={(e) => startResize(e, widget)}
                    onKeyDown={(e) => {
                      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                      e.preventDefault();
                      const delta = e.key === "ArrowRight" ? 1 : -1;
                      setLayout((l) => ({
                        ...l,
                        sizes: {
                          ...l.sizes,
                          [widget.id]: {
                            ...size,
                            w: clampW(size.w + delta, widget.minW),
                          },
                        },
                      }));
                    }}
                    className="absolute bottom-0 right-0 z-20 h-5 w-5 cursor-nwse-resize touch-none"
                    title="Drag to resize"
                    style={{
                      background:
                        "linear-gradient(135deg, transparent 50%, #7bd0ff 50%, #7bd0ff 60%, transparent 60%, transparent 72%, #7bd0ff 72%, #7bd0ff 82%, transparent 82%)",
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {editMode && layout.hidden.length > 0 && (
        <p className="flex items-center gap-1.5 text-xs text-[#88929b]">
          <Eye className="h-3.5 w-3.5" />
          {layout.hidden.length} card{layout.hidden.length === 1 ? "" : "s"}{" "}
          hidden — restore via Show / hide cards.
        </p>
      )}
    </div>
  );
}
