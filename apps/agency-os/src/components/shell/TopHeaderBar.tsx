import { Bell, Menu, Search } from "lucide-react";
import { ThemeToggle } from "@/components/ui/ClinicalStates";
import { formatRole, initialsOf } from "@/config/appearance";
import { findNavModule } from "@/lib/navModules";
import type { AgencyTheme, AgencyView } from "@/store/agencyStore";

export interface TopHeaderBarProps {
  activeView: AgencyView;
  theme: AgencyTheme;
  onSetTheme: (theme: AgencyTheme) => void;
  backendHealthy: boolean | null;
  alertCount: number;
  userName?: string;
  userRole?: string;
  onOpenMobileNav: () => void;
  onOpenCommandPalette: () => void;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
}

export default function TopHeaderBar({
  activeView,
  theme,
  onSetTheme,
  backendHealthy,
  alertCount,
  userName,
  userRole,
  onOpenMobileNav,
  onOpenCommandPalette,
  onOpenNotifications,
  onOpenSettings,
}: TopHeaderBarProps) {
  const mod = findNavModule(activeView);
  const statusColor =
    backendHealthy === true
      ? "var(--pca-success)"
      : backendHealthy === false
        ? "var(--pca-danger)"
        : "var(--pca-warning)";
  const statusLabel =
    backendHealthy === true ? "Online" : backendHealthy === false ? "Offline" : "Syncing";

  return (
    <header
      className="pca-glass sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4 lg:px-6"
      style={{ borderColor: "var(--pca-border)" }}
    >
      {/* Left: Mobile toggle + Breadcrumb */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--pca-hover)] lg:hidden"
          style={{ color: "var(--pca-ink)" }}
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 items-center gap-1.5 text-[13px]">
          <span className="hidden truncate font-medium sm:inline" style={{ color: "var(--pca-subtle)" }}>
            {mod?.section ?? "Workspace"}
          </span>
          <span className="hidden sm:inline" style={{ color: "var(--pca-border-strong)" }}>
            /
          </span>
          <span className="truncate font-semibold tracking-tight" style={{ color: "var(--pca-ink)" }}>
            {mod?.full ?? mod?.label ?? activeView}
          </span>
        </div>
      </div>

      {/* Center: Global Search Pill */}
      <button
        type="button"
        onClick={onOpenCommandPalette}
        aria-label="Open global search"
        className="hidden h-9 w-full max-w-sm items-center justify-between gap-3 rounded-full border px-3.5 text-xs transition-all hover:border-[var(--pca-border-strong)] md:flex"
        style={{
          backgroundColor: "var(--pca-inset)",
          borderColor: "var(--pca-border)",
          color: "var(--pca-subtle)",
        }}
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Search clients, modules, actions…</span>
        </span>
        <kbd
          className="shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium"
          style={{
            backgroundColor: "var(--pca-surface)",
            borderColor: "var(--pca-border)",
            color: "var(--pca-muted)",
          }}
        >
          ⌘K
        </kbd>
      </button>

      {/* Right: Controls */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Search"
          className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors hover:bg-[var(--pca-hover)] md:hidden"
          style={{
            borderColor: "var(--pca-border)",
            backgroundColor: "var(--pca-surface)",
            color: "var(--pca-ink)",
          }}
        >
          <Search className="h-3.5 w-3.5" />
        </button>

        {/* Live API Health Pill */}
        <span
          className="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium xl:inline-flex"
          style={{
            borderColor: "var(--pca-border)",
            backgroundColor: "var(--pca-surface)",
            color: "var(--pca-muted)",
          }}
          title="Backend health status"
        >
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: statusColor }}
          />
          {statusLabel}
        </span>

        {/* Notifications Bell */}
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label={`Open notifications (${alertCount} active)`}
          className="relative flex h-8 w-8 items-center justify-center rounded-full border transition-colors hover:bg-[var(--pca-hover)]"
          style={{
            borderColor: "var(--pca-border)",
            backgroundColor: "var(--pca-surface)",
            color: "var(--pca-ink)",
          }}
        >
          <Bell className="h-3.5 w-3.5" />
          {alertCount > 0 && (
            <span
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold text-white"
              style={{ backgroundColor: "var(--pca-danger)" }}
            >
              {alertCount > 9 ? "9+" : alertCount}
            </span>
          )}
        </button>

        {/* Theme Toggle */}
        <ThemeToggle theme={theme} onChange={onSetTheme} compact />

        {/* Profile Pill */}
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open profile and settings"
          className="flex h-8 items-center gap-2 rounded-full border pl-1 pr-2.5 transition-colors hover:bg-[var(--pca-hover)]"
          style={{
            borderColor: "var(--pca-border)",
            backgroundColor: "var(--pca-surface)",
          }}
        >
          <span
            className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white"
            style={{ backgroundColor: "var(--pca-accent)" }}
          >
            {initialsOf(userName)}
          </span>
          <span className="hidden max-w-[110px] truncate text-xs font-medium sm:inline" style={{ color: "var(--pca-ink)" }}>
            {userName?.split(" ")[0] ?? formatRole(userRole)}
          </span>
        </button>
      </div>
    </header>
  );
}
