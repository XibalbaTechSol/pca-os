import React from "react";

interface IconGridProps<T> {
  items: readonly T[];
  getItemId: (item: T) => string;
  renderItem: (item: T, state: { selected: boolean }) => React.ReactNode;
  onItemClick?: (item: T) => void;
  selectedId?: string | null;
  emptyLabel?: string;
  className?: string;
}

/**
 * Compact card grid used for the "icon" presentation of a collection.
 * The caller owns the card content; this component owns selection and layout.
 */
export default function IconGrid<T>({
  items,
  getItemId,
  renderItem,
  onItemClick,
  selectedId = null,
  emptyLabel = "Nothing here yet",
  className = "",
}: IconGridProps<T>) {
  if (items.length === 0) {
    return (
      <div
        className={`border border-dashed border-[#3e4850] px-3 py-8 text-center text-[10px] text-[#88929b] ${className}`}
      >
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className={`grid grid-cols-2 gap-2 ${className}`}>
      {items.map((item) => {
        const id = getItemId(item);
        const selected = selectedId === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onItemClick?.(item)}
            className={`min-w-0 border p-2.5 text-left text-xs transition-colors ${
              selected
                ? "border-[#7bd0ff] bg-[#272a2f] text-[#e1e2e8]"
                : "border-[#3e4850] bg-[#191c20] text-[#bec8d2] hover:border-[#7bd0ff]"
            }`}
          >
            {renderItem(item, { selected })}
          </button>
        );
      })}
    </div>
  );
}
