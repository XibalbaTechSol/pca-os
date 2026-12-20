import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Inbox,
  Plus,
} from "lucide-react";
import React, { useMemo, useState } from "react";

export interface KanbanColumn {
  id: string;
  title: string;
  description?: string;
  /** Tailwind classes for the stage dot, e.g. "bg-sky-400". */
  accent?: string;
  /** Soft warning threshold; the column turns amber when exceeded. */
  wipLimit?: number;
}

export interface KanbanCardState {
  selected: boolean;
  moving: boolean;
}

interface KanbanBoardProps<T> {
  items: readonly T[];
  columns: readonly KanbanColumn[];
  getItemId: (item: T) => string;
  getColumnId: (item: T) => string;
  getItemLabel?: (item: T) => string;
  renderCard: (item: T, state: KanbanCardState) => React.ReactNode;
  onMove?: (item: T, fromColumnId: string, toColumnId: string) => void | Promise<void>;
  onCardClick?: (item: T) => void;
  onCreate?: (columnId: string) => void;
  createLabel?: string;
  selectedId?: string | null;
  emptyColumnLabel?: string;
  className?: string;
}

/**
 * Dependency-free kanban board with pointer drag & drop, keyboard moves
 * (Alt + ArrowLeft/Right), collapsible columns, WIP limits and selection.
 * Grouping is delegated to the caller through getColumnId, so the same board
 * works for workflow stages, statuses or any other bucketing.
 */
export default function KanbanBoard<T>({
  items,
  columns,
  getItemId,
  getColumnId,
  getItemLabel,
  renderCard,
  onMove,
  onCardClick,
  onCreate,
  createLabel = "Add item",
  selectedId = null,
  emptyColumnLabel = "Drop items here",
  className = "",
}: KanbanBoardProps<T>) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overColumnId, setOverColumnId] = useState<string | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [announcement, setAnnouncement] = useState("");

  const labelFor = (item: T) => (getItemLabel ? getItemLabel(item) : getItemId(item));

  const grouped = useMemo(() => {
    const map = new Map<string, T[]>();
    for (const column of columns) map.set(column.id, []);
    for (const item of items) {
      const bucket = map.get(getColumnId(item));
      if (bucket) bucket.push(item);
    }
    return map;
  }, [items, columns, getColumnId]);

  const columnTitle = (columnId: string) =>
    columns.find((column) => column.id === columnId)?.title ?? columnId;

  const toggleCollapsed = (columnId: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(columnId)) next.delete(columnId);
      else next.add(columnId);
      return next;
    });
  };

  const moveItem = async (item: T, toColumnId: string) => {
    if (!onMove || movingId) return;
    const fromColumnId = getColumnId(item);
    if (fromColumnId === toColumnId) return;
    setMovingId(getItemId(item));
    try {
      await onMove(item, fromColumnId, toColumnId);
      setAnnouncement(`Moved ${labelFor(item)} to ${columnTitle(toColumnId)}`);
    } catch {
      setAnnouncement(`Could not move ${labelFor(item)}`);
    } finally {
      setMovingId(null);
    }
  };

  const handleDragStart = (event: React.DragEvent<HTMLDivElement>, item: T) => {
    if (!onMove) {
      event.preventDefault();
      return;
    }
    setDraggingId(getItemId(item));
    event.dataTransfer?.setData("text/plain", getItemId(item));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (event: React.DragEvent<HTMLElement>, columnId: string) => {
    if (!onMove || !draggingId) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    if (overColumnId !== columnId) setOverColumnId(columnId);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLElement>) => {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && event.currentTarget.contains(nextTarget)) return;
    setOverColumnId(null);
  };

  const handleDrop = (event: React.DragEvent<HTMLElement>, columnId: string) => {
    event.preventDefault();
    setOverColumnId(null);
    const id = draggingId ?? event.dataTransfer?.getData("text/plain") ?? null;
    setDraggingId(null);
    if (!id) return;
    const item = items.find((candidate) => getItemId(candidate) === id);
    if (item) void moveItem(item, columnId);
  };

  const handleCardKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, item: T) => {
    if (!onMove || !event.altKey) return;
    const fromColumnId = getColumnId(item);
    const index = columns.findIndex((column) => column.id === fromColumnId);
    if (index < 0) return;
    let targetIndex = index;
    if (event.key === "ArrowRight") targetIndex = Math.min(index + 1, columns.length - 1);
    else if (event.key === "ArrowLeft") targetIndex = Math.max(index - 1, 0);
    else return;
    event.preventDefault();
    if (targetIndex !== index) void moveItem(item, columns[targetIndex].id);
  };

  return (
    <div className={className}>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
      <div className="flex snap-x gap-3 overflow-x-auto pb-2" role="list" aria-label="Kanban board">
        {columns.map((column) => {
          const columnItems = grouped.get(column.id) ?? [];
          const isCollapsed = collapsed.has(column.id);
          const isOver = overColumnId === column.id;
          const overLimit =
            column.wipLimit !== undefined && columnItems.length > column.wipLimit;

          return (
            <section
              key={column.id}
              role="listitem"
              aria-label={column.title}
              className={`flex shrink-0 snap-start flex-col border bg-[#0b0e12] transition-colors ${
                isCollapsed ? "w-12" : "w-[272px]"
              } ${
                isOver
                  ? "border-[#7bd0ff] bg-[#7bd0ff]/10"
                  : overLimit
                    ? "border-[#d9b877]/60"
                    : "border-[#3e4850]"
              }`}
              onDragOver={(event) => handleDragOver(event, column.id)}
              onDragLeave={handleDragLeave}
              onDrop={(event) => handleDrop(event, column.id)}
            >
              <header className="flex items-center gap-1.5 border-b border-[#3e4850] px-2.5 py-2">
                <button
                  type="button"
                  onClick={() => toggleCollapsed(column.id)}
                  title={isCollapsed ? "Expand column" : "Collapse column"}
                  aria-expanded={!isCollapsed}
                  className="p-0.5 text-[#88929b] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronLeft className="h-3.5 w-3.5" />
                  )}
                </button>
                {isCollapsed ? (
                  <span className="font-mono text-[10px] text-[#88929b]">
                    {columnItems.length}
                  </span>
                ) : (
                  <>
                    <span
                      className={`h-2 w-2 shrink-0 ${column.accent ?? "bg-[#88929b]"}`}
                    />
                    <h3 className="min-w-0 flex-1 truncate font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[#bec8d2]">
                      {column.title}
                    </h3>
                    <span
                      className={`px-1.5 py-0.5 font-mono text-[10px] ${
                        overLimit
                          ? "bg-[#d9b877]/15 text-[#d9b877]"
                          : "bg-[#272a2f] text-[#88929b]"
                      }`}
                    >
                      {columnItems.length}
                      {column.wipLimit !== undefined ? `/${column.wipLimit}` : ""}
                    </span>
                    {overLimit && (
                      <AlertTriangle
                        role="img"
                        aria-label="Over WIP limit"
                        className="h-3 w-3 text-[#d9b877]"
                      />
                    )}
                  </>
                )}
              </header>

              {isCollapsed ? (
                <div
                  className="flex-1 px-1 py-2 text-center text-[9px] uppercase tracking-wider text-[#88929b]"
                  style={{ writingMode: "vertical-rl" }}
                >
                  {column.title}
                </div>
              ) : (
                <div className="flex max-h-[560px] flex-1 flex-col gap-2 overflow-y-auto p-2">
                  {columnItems.map((item) => {
                    const id = getItemId(item);
                    const selected = selectedId === id;
                    const moving = movingId === id;
                    return (
                      <div
                        key={id}
                        role="button"
                        tabIndex={0}
                        aria-label={labelFor(item)}
                        aria-current={selected ? "true" : undefined}
                        draggable={Boolean(onMove) && !moving}
                        onDragStart={(event) => handleDragStart(event, item)}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setOverColumnId(null);
                        }}
                        onClick={() => onCardClick?.(item)}
                        onKeyDown={(event) => {
                          handleCardKeyDown(event, item);
                          if (
                            (event.key === "Enter" || event.key === " ") &&
                            onCardClick &&
                            event.target === event.currentTarget
                          ) {
                            event.preventDefault();
                            onCardClick(item);
                          }
                        }}
                        className={`group border p-2.5 text-xs outline-none transition-colors focus-visible:ring-1 focus-visible:ring-[#7bd0ff] ${
                          selected
                            ? "border-[#7bd0ff] bg-[#272a2f]"
                            : "border-[#3e4850] bg-[#191c20] hover:border-[#7bd0ff]/60"
                        } ${draggingId === id ? "opacity-40" : ""} ${
                          moving ? "animate-pulse opacity-60" : ""
                        } ${onMove ? "cursor-grab active:cursor-grabbing" : ""}`}
                      >
                        <div className="flex items-start gap-1.5">
                          {onMove && (
                            <GripVertical
                              aria-hidden="true"
                              className="mt-0.5 h-3 w-3 shrink-0 text-[#3e4850] group-hover:text-[#88929b]"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            {renderCard(item, { selected, moving })}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {columnItems.length === 0 && (
                    <div className="flex flex-1 flex-col items-center justify-center gap-1.5 border border-dashed border-[#3e4850] px-3 py-8 text-center text-[10px] text-[#88929b]">
                      <Inbox className="h-4 w-4" />
                      {emptyColumnLabel}
                    </div>
                  )}

                  {onCreate && (
                    <button
                      type="button"
                      onClick={() => onCreate(column.id)}
                      className="mt-auto inline-flex items-center justify-center gap-1 border border-dashed border-[#3e4850] px-2 py-1.5 text-[10px] font-medium text-[#88929b] hover:border-[#7bd0ff] hover:text-[#7bd0ff]"
                    >
                      <Plus className="h-3 w-3" />
                      {createLabel}
                    </button>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
