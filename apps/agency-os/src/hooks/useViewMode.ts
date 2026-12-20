import { useCallback, useState } from "react";

export type ViewMode = "list" | "icons" | "kanban";

export const ALL_VIEW_MODES: readonly ViewMode[] = ["list", "icons", "kanban"];

const STORAGE_PREFIX = "pca:view-mode:";

function isViewMode(value: string): value is ViewMode {
  return value === "list" || value === "icons" || value === "kanban";
}

export function readStoredViewMode(
  key: string,
  fallback: ViewMode,
  allowed: readonly ViewMode[] = ALL_VIEW_MODES,
): ViewMode {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key);
    if (raw && isViewMode(raw) && allowed.includes(raw)) return raw;
  } catch {
    // localStorage can be unavailable in private or sandboxed contexts
  }
  return fallback;
}

export function storeViewMode(key: string, mode: ViewMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_PREFIX + key, mode);
  } catch {
    // ignore storage failures; the in-memory mode still works
  }
}

/**
 * Remembers the selected presentation (list / icons / kanban) per surface so a
 * user's choice survives navigation and reloads.
 */
export function useViewMode(
  key: string,
  fallback: ViewMode = "list",
  allowed: readonly ViewMode[] = ALL_VIEW_MODES,
) {
  const [mode, setMode] = useState<ViewMode>(() => readStoredViewMode(key, fallback, allowed));

  const change = useCallback(
    (next: ViewMode) => {
      setMode(next);
      storeViewMode(key, next);
    },
    [key],
  );

  return [mode, change] as const;
}
