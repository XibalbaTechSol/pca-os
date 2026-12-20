import { Columns3, LayoutGrid, List } from "lucide-react";
import type { ViewMode } from "@/hooks/useViewMode";

const MODE_META = {
  list: { label: "List view", Icon: List },
  icons: { label: "Icon view", Icon: LayoutGrid },
  kanban: { label: "Kanban view", Icon: Columns3 },
} as const;

interface ViewSwitcherProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  modes?: readonly ViewMode[];
  className?: string;
}

export default function ViewSwitcher({
  value,
  onChange,
  modes = ["list", "icons", "kanban"],
  className = "",
}: ViewSwitcherProps) {
  return (
    <div
      role="group"
      aria-label="Switch collection view"
      className={`inline-flex shrink-0 items-center gap-0.5 border border-[#3e4850] bg-[#0b0e12] p-0.5 ${className}`}
    >
      {modes.map((mode) => {
        const { label, Icon } = MODE_META[mode];
        const active = value === mode;
        return (
          <button
            key={mode}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active}
            onClick={() => onChange(mode)}
            className={`p-1.5 transition-colors ${
              active
                ? "bg-[#272a2f] text-[#7bd0ff]"
                : "text-[#88929b] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        );
      })}
    </div>
  );
}
