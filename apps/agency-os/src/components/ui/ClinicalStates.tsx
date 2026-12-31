import { AlertCircle, Moon, RefreshCw, Sun } from "lucide-react";
import type { ReactNode } from "react";
import type { AgencyTheme } from "@/store/agencyStore";

export { ModalDialog, SlideOverDrawer, type ModalDialogProps, type SlideOverDrawerProps } from "./Overlays";

/* -------------------------------------------------------------------------
   ThemeToggle — Apple segmented Light / Dark pill
   ------------------------------------------------------------------------- */
export function ThemeToggle({
  theme,
  onChange,
  compact = false,
}: {
  theme: AgencyTheme;
  onChange: (next: AgencyTheme) => void;
  compact?: boolean;
}) {
  const isDark = theme === "clinical-dark";
  if (compact) {
    return (
      <button
        type="button"
        onClick={() => onChange(isDark ? "clinical-light" : "clinical-dark")}
        aria-label={isDark ? "Switch to Clinical Light theme" : "Switch to Clinical Dark theme"}
        title={isDark ? "Switch to Light mode" : "Switch to Dark mode"}
        className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors hover:bg-[var(--pca-hover)]"
        style={{
          borderColor: "var(--pca-border)",
          backgroundColor: "var(--pca-surface)",
          color: "var(--pca-ink)",
        }}
      >
        {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
      </button>
    );
  }
  return (
    <div
      role="group"
      aria-label="Theme mode"
      className="inline-flex items-center rounded-full border p-0.5"
      style={{
        borderColor: "var(--pca-border)",
        backgroundColor: "var(--pca-inset)",
      }}
    >
      <button
        type="button"
        onClick={() => onChange("clinical-light")}
        aria-pressed={!isDark}
        aria-label="Light theme"
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all"
        style={
          !isDark
            ? {
                backgroundColor: "var(--pca-surface)",
                color: "var(--pca-ink)",
                boxShadow: "var(--pca-shadow-sm)",
              }
            : { color: "var(--pca-muted)" }
        }
      >
        <Sun className="h-3 w-3" />
        Light
      </button>
      <button
        type="button"
        onClick={() => onChange("clinical-dark")}
        aria-pressed={isDark}
        aria-label="Dark theme"
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all"
        style={
          isDark
            ? {
                backgroundColor: "var(--pca-surface-elevated)",
                color: "var(--pca-ink)",
                boxShadow: "var(--pca-shadow-sm)",
              }
            : { color: "var(--pca-muted)" }
        }
      >
        <Moon className="h-3 w-3" />
        Dark
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------
   PageHeader
   ------------------------------------------------------------------------- */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <p
            className="text-[11px] font-semibold uppercase tracking-[0.06em]"
            style={{ color: "var(--pca-accent)" }}
          >
            {eyebrow}
          </p>
        )}
        <h1
          className="mt-0.5 text-2xl font-semibold tracking-tight"
          style={{ color: "var(--pca-ink)" }}
        >
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 max-w-3xl text-[13px]" style={{ color: "var(--pca-muted)" }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------
   StatusPill
   ------------------------------------------------------------------------- */
export type PillTone = "success" | "warning" | "danger" | "info" | "neutral";

const PILL_STYLES: Record<PillTone, { bg: string; fg: string; border: string }> = {
  success: { bg: "var(--pca-success-soft)", fg: "var(--pca-success)", border: "transparent" },
  warning: { bg: "var(--pca-warning-soft)", fg: "var(--pca-warning)", border: "transparent" },
  danger: { bg: "var(--pca-danger-soft)", fg: "var(--pca-danger)", border: "transparent" },
  info: { bg: "var(--pca-accent-soft)", fg: "var(--pca-accent)", border: "transparent" },
  neutral: { bg: "var(--pca-inset)", fg: "var(--pca-muted)", border: "var(--pca-border)" },
};

export function StatusPill({
  tone = "neutral",
  dot = false,
  children,
  className = "",
}: {
  tone?: PillTone;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const s = PILL_STYLES[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${className}`}
      style={{ backgroundColor: s.bg, color: s.fg, borderColor: s.border }}
    >
      {dot && (
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: s.fg }}
        />
      )}
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------
   LoadingSkeleton
   ------------------------------------------------------------------------- */
export function LoadingSkeleton({
  variant = "cards",
  count = 4,
}: {
  variant?: "cards" | "table" | "split";
  count?: number;
}) {
  if (variant === "table") {
    return (
      <div
        role="status"
        aria-label="Loading"
        className="pca-surface overflow-hidden rounded-2xl"
      >
        <div className="h-11 animate-pulse border-b" style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }} />
        <div className="divide-y" style={{ borderColor: "var(--pca-border)" }}>
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-3.5">
              <div className="h-4 w-1/4 animate-pulse rounded-md" style={{ backgroundColor: "var(--pca-inset)" }} />
              <div className="h-4 w-1/5 animate-pulse rounded-md" style={{ backgroundColor: "var(--pca-inset)" }} />
              <div className="h-4 w-1/4 animate-pulse rounded-md" style={{ backgroundColor: "var(--pca-inset)" }} />
              <div className="ml-auto h-6 w-20 animate-pulse rounded-full" style={{ backgroundColor: "var(--pca-inset)" }} />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (variant === "split") {
    return (
      <div role="status" aria-label="Loading" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-72 animate-pulse rounded-2xl border lg:col-span-8" style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border)" }} />
        <div className="h-72 animate-pulse rounded-2xl border lg:col-span-4" style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border)" }} />
      </div>
    );
  }
  return (
    <div
      role="status"
      aria-label="Loading"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-28 animate-pulse rounded-2xl border p-4"
          style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border)" }}
        >
          <div className="h-3 w-24 rounded-md" style={{ backgroundColor: "var(--pca-inset)" }} />
          <div className="mt-4 h-7 w-16 rounded-md" style={{ backgroundColor: "var(--pca-inset)" }} />
          <div className="mt-3 h-2.5 w-32 rounded-md" style={{ backgroundColor: "var(--pca-inset)" }} />
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------
   EmptyState
   ------------------------------------------------------------------------- */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div
      className="pca-surface flex flex-col items-center justify-center rounded-2xl px-6 py-12 text-center"
      style={{ borderStyle: "dashed" }}
    >
      {icon && (
        <div
          className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl"
          style={{ backgroundColor: "var(--pca-inset)", color: "var(--pca-muted)" }}
        >
          {icon}
        </div>
      )}
      <p className="text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
        {title}
      </p>
      {description && (
        <p className="mt-1 max-w-md text-xs leading-relaxed" style={{ color: "var(--pca-muted)" }}>
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------
   ErrorBanner
   ------------------------------------------------------------------------- */
export function ErrorBanner({
  message,
  onRetry,
  busy = false,
}: {
  message: string;
  onRetry?: () => void;
  busy?: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs"
      style={{
        backgroundColor: "var(--pca-danger-soft)",
        borderColor: "rgba(220, 38, 38, 0.25)",
        color: "var(--pca-danger)",
      }}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span className="truncate font-medium">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={busy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-opacity hover:opacity-85 disabled:opacity-50"
          style={{
            backgroundColor: "var(--pca-surface)",
            borderColor: "var(--pca-border-strong)",
            color: "var(--pca-ink)",
          }}
        >
          <RefreshCw className={`h-3 w-3 ${busy ? "animate-spin" : ""}`} />
          Retry
        </button>
      )}
    </div>
  );
}
