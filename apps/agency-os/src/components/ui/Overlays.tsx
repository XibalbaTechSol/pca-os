import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

export type OverlaySize = "sm" | "md" | "lg" | "xl";

const DRAWER_WIDTH: Record<OverlaySize, string> = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

const MODAL_WIDTH: Record<OverlaySize, string> = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

export interface SlideOverDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  eyebrow?: string;
  badge?: ReactNode;
  size?: OverlaySize;
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * Apple-styled frosted slide-out drawer for inspecting records, timelines,
 * calculators, queues, and contextual clinical workflows without losing place.
 */
export function SlideOverDrawer({
  open,
  onClose,
  title,
  subtitle,
  eyebrow,
  badge,
  size = "md",
  footer,
  children,
}: SlideOverDrawerProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="pca-animate-backdrop fixed inset-0 z-[90] flex justify-end backdrop-blur-[6px]"
      style={{ backgroundColor: "var(--pca-backdrop)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`pca-animate-drawer flex h-full w-full ${DRAWER_WIDTH[size]} flex-col border-l shadow-2xl`}
        style={{
          backgroundColor: "var(--pca-surface)",
          borderColor: "var(--pca-border)",
          boxShadow: "var(--pca-shadow-lg)",
          color: "var(--pca-ink)",
        }}
      >
        {/* Sticky frosted header */}
        <header
          className="pca-glass flex shrink-0 items-start justify-between gap-4 border-b px-6 py-4"
          style={{ borderColor: "var(--pca-border)" }}
        >
          <div className="min-w-0 flex-1">
            {(eyebrow || badge) && (
              <div className="mb-1 flex flex-wrap items-center gap-2">
                {eyebrow && (
                  <span
                    className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                    style={{ color: "var(--pca-accent)" }}
                  >
                    {eyebrow}
                  </span>
                )}
                {badge}
              </div>
            )}
            <h2
              id={titleId}
              className="truncate text-[17px] font-semibold tracking-tight"
              style={{ color: "var(--pca-ink)" }}
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs" style={{ color: "var(--pca-muted)" }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--pca-hover)]"
            style={{ color: "var(--pca-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {/* Optional sticky footer */}
        {footer && (
          <footer
            className="pca-glass flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t px-6 py-3.5"
            style={{ borderColor: "var(--pca-border)" }}
          >
            {footer}
          </footer>
        )}
      </aside>
    </div>
  );
}

export interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  eyebrow?: string;
  icon?: ReactNode;
  size?: OverlaySize;
  locked?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

/**
 * Apple-styled centered window pop-up modal for creation workflows,
 * confirmations, previews, e-signature signing, and settings.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  eyebrow,
  icon,
  size = "md",
  locked = false,
  footer,
  children,
}: ModalDialogProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, locked, onClose]);

  if (!open) return null;

  return (
    <div
      className="pca-animate-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 backdrop-blur-[8px] sm:p-6"
      style={{ backgroundColor: "var(--pca-backdrop)" }}
      onMouseDown={(e) => {
        if (!locked && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`pca-animate-modal flex max-h-[90vh] w-full ${MODAL_WIDTH[size]} flex-col overflow-hidden rounded-[22px] border`}
        style={{
          backgroundColor: "var(--pca-surface)",
          borderColor: "var(--pca-border)",
          boxShadow: "var(--pca-shadow-lg)",
          color: "var(--pca-ink)",
        }}
      >
        <header
          className="pca-glass flex shrink-0 items-start justify-between gap-4 border-b px-6 py-4"
          style={{ borderColor: "var(--pca-border)" }}
        >
          <div className="flex min-w-0 items-start gap-3">
            {icon && (
              <span
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: "var(--pca-accent-soft)",
                  color: "var(--pca-accent)",
                }}
              >
                {icon}
              </span>
            )}
            <div className="min-w-0">
              {eyebrow && (
                <p
                  className="text-[11px] font-semibold uppercase tracking-[0.06em]"
                  style={{ color: "var(--pca-accent)" }}
                >
                  {eyebrow}
                </p>
              )}
              <h2
                id={titleId}
                className="truncate text-[17px] font-semibold tracking-tight"
                style={{ color: "var(--pca-ink)" }}
              >
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 text-xs" style={{ color: "var(--pca-muted)" }}>
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          {!locked && (
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--pca-hover)]"
              style={{ color: "var(--pca-muted)" }}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {footer && (
          <footer
            className="pca-glass flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t px-6 py-3.5"
            style={{ borderColor: "var(--pca-border)" }}
          >
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
