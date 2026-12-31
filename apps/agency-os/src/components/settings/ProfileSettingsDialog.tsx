import { Check, KeyRound, Lock, LogOut, ShieldCheck, Type } from "lucide-react";
import { ModalDialog, StatusPill } from "@/components/ui/ClinicalStates";
import {
  FONT_OPTIONS,
  THEME_OPTIONS,
  formatRole,
  initialsOf,
  type FontId,
} from "@/config/appearance";
import type { AgencyTheme } from "@/store/agencyStore";

export interface ProfileUser {
  name?: string;
  email?: string;
  role?: string;
  permissions?: string[];
}

interface ProfileSettingsDialogProps {
  open: boolean;
  user: ProfileUser | null;
  theme: AgencyTheme;
  fontId: FontId;
  onClose: () => void;
  onSetTheme: (theme: AgencyTheme) => void;
  onSetFont: (font: FontId) => void;
  onSwitchRole: () => void;
  onLock: () => void;
  onSignOut: () => void;
}

export default function ProfileSettingsDialog({
  open,
  user,
  theme,
  fontId,
  onClose,
  onSetTheme,
  onSetFont,
  onSwitchRole,
  onLock,
  onSignOut,
}: ProfileSettingsDialogProps) {
  const name = user?.name ?? "Signed-in user";
  const role = formatRole(user?.role);
  const permissions = user?.permissions?.length ?? 0;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      size="md"
      eyebrow="Preferences"
      title="Profile & Appearance"
      subtitle="Settings are saved locally in this browser."
      icon={<ShieldCheck className="h-4 w-4" />}
    >
      <div className="space-y-6">
        {/* Identity */}
        <section
          className="flex items-center gap-3.5 rounded-2xl border p-4"
          style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
        >
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
            style={{ backgroundColor: "var(--pca-accent)" }}
          >
            {initialsOf(name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
              {name}
            </p>
            <p className="truncate text-xs" style={{ color: "var(--pca-subtle)" }}>
              {user?.email ?? "No email on session"}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <StatusPill tone="success" dot>{role}</StatusPill>
              <span className="text-[11px]" style={{ color: "var(--pca-subtle)" }}>
                {permissions} permission{permissions === 1 ? "" : "s"}
              </span>
            </div>
          </div>
        </section>

        {/* Appearance */}
        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: "var(--pca-subtle)" }}>
            Theme
          </h3>
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {THEME_OPTIONS.map((t) => {
              const active = theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSetTheme(t.id)}
                  aria-pressed={active}
                  className="flex items-center gap-3 rounded-2xl border p-3 text-left transition-all"
                  style={
                    active
                      ? { borderColor: "var(--pca-accent)", backgroundColor: "var(--pca-accent-soft)" }
                      : { borderColor: "var(--pca-border)", backgroundColor: "var(--pca-surface)" }
                  }
                >
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 flex-col justify-end gap-1 rounded-xl border p-1.5"
                    style={{ background: t.canvas, borderColor: active ? t.accent : "rgba(128,128,128,0.25)" }}
                  >
                    <span className="block h-2 w-full rounded-sm" style={{ background: t.surface }} />
                    <span className="block h-1.5 w-2/3 rounded-sm" style={{ background: t.accent }} />
                    <span className="block h-1 w-1/2 rounded-sm" style={{ background: t.ink }} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>
                        {t.label}
                      </span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pca-accent)" }} />}
                    </span>
                    <span className="block truncate text-[11px]" style={{ color: "var(--pca-subtle)" }}>
                      {t.note}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Typography */}
        <section>
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: "var(--pca-subtle)" }}>
            <Type className="h-3.5 w-3.5" /> Interface Font
          </h3>
          <div className="mt-2.5 space-y-1.5">
            {FONT_OPTIONS.map((f) => {
              const active = fontId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onSetFont(f.id)}
                  aria-pressed={active}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all"
                  style={
                    active
                      ? { borderColor: "var(--pca-accent)", backgroundColor: "var(--pca-accent-soft)" }
                      : { borderColor: "var(--pca-border)", backgroundColor: "var(--pca-surface)" }
                  }
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold" style={{ fontFamily: f.stack, color: "var(--pca-ink)" }}>
                      {f.name}
                    </span>
                    <span className="block truncate text-[11px]" style={{ color: "var(--pca-subtle)" }}>
                      {f.note}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs" style={{ fontFamily: f.stack, color: "var(--pca-muted)" }}>
                    Aa 123
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Session */}
        <section>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: "var(--pca-subtle)" }}>
            Session
          </h3>
          <div
            className="mt-2.5 divide-y overflow-hidden rounded-2xl border"
            style={{ borderColor: "var(--pca-border)", backgroundColor: "var(--pca-surface)" }}
          >
            <button
              type="button"
              onClick={onSwitchRole}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-medium transition-colors hover:bg-[var(--pca-hover)]"
              style={{ color: "var(--pca-ink)" }}
            >
              <span className="flex items-center gap-2.5">
                <KeyRound className="h-4 w-4" style={{ color: "var(--pca-accent)" }} />
                Switch role / sign in as another user
              </span>
              <span className="text-[11px]" style={{ color: "var(--pca-subtle)" }}>{role}</span>
            </button>
            <button
              type="button"
              onClick={onLock}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-medium transition-colors hover:bg-[var(--pca-hover)]"
              style={{ color: "var(--pca-ink)" }}
            >
              <span className="flex items-center gap-2.5">
                <Lock className="h-4 w-4" style={{ color: "var(--pca-warning)" }} />
                Lock HIPAA session
              </span>
              <span className="text-[11px]" style={{ color: "var(--pca-subtle)" }}>Requires re-auth</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold transition-colors hover:bg-[var(--pca-danger-soft)]"
              style={{ color: "var(--pca-danger)" }}
            >
              <span className="flex items-center gap-2.5">
                <LogOut className="h-4 w-4" />
                Sign out
              </span>
            </button>
          </div>
        </section>
      </div>
    </ModalDialog>
  );
}
