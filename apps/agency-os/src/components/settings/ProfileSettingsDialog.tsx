import { Check, KeyRound, Lock, LogOut, ShieldCheck, Type, X } from "lucide-react";
import { useEffect, useRef } from "react";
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

const SECTION = "font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]";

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
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const name = user?.name ?? "Signed-in user";
  const role = formatRole(user?.role);
  const permissions = user?.permissions?.length ?? 0;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-settings-title"
        className="flex max-h-[88vh] w-full max-w-lg flex-col border border-[#3e4850] bg-[#191c20] shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#3e4850] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#4fdbc8]" />
            <h2 id="profile-settings-title" className="truncate text-sm font-semibold text-[#e1e2e8]">
              Profile &amp; Settings
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close profile and settings"
            className="p-1.5 text-[#88929b] transition-colors hover:bg-[#272a2f] hover:text-[#e1e2e8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Identity */}
          <section className="flex items-center gap-3 border border-[#3e4850] bg-[#0b0e12] p-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#7bd0ff]/50 bg-[#7bd0ff]/10 font-mono text-sm font-semibold text-[#7bd0ff]">
              {initialsOf(name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[#e1e2e8]">{name}</p>
              <p className="truncate font-mono text-[11px] text-[#88929b]">{user?.email ?? "No email on session"}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#4fdbc8]">
                  {role}
                </span>
                <span className="font-mono text-[10px] text-[#88929b]">
                  {permissions} permission{permissions === 1 ? "" : "s"}
                </span>
              </div>
            </div>
          </section>

          {/* Appearance */}
          <section>
            <h3 className={SECTION}>Appearance</h3>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {THEME_OPTIONS.map((t) => {
                const active = theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSetTheme(t.id)}
                    aria-pressed={active}
                    className={`flex items-center gap-3 border p-2.5 text-left transition-colors ${
                      active
                        ? "border-[#7bd0ff] bg-[#7bd0ff]/10"
                        : "border-[#3e4850] hover:border-[#7bd0ff]/50 hover:bg-[#272a2f]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 shrink-0 flex-col justify-end gap-1 border p-1"
                      style={{ background: t.canvas, borderColor: t.accent }}
                    >
                      <span className="block h-2 w-full" style={{ background: t.surface }} />
                      <span className="block h-1.5 w-2/3" style={{ background: t.accent }} />
                      <span className="block h-1 w-1/2" style={{ background: t.ink }} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-medium text-[#e1e2e8]">{t.label}</span>
                        {active && <Check className="h-3 w-3 shrink-0 text-[#7bd0ff]" />}
                      </span>
                      <span className="block truncate text-[10px] text-[#88929b]">{t.note}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Typography */}
          <section>
            <h3 className={`${SECTION} flex items-center gap-1.5`}>
              <Type className="h-3 w-3" /> Interface font
            </h3>
            <div className="mt-2 space-y-1.5">
              {FONT_OPTIONS.map((f) => {
                const active = fontId === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSetFont(f.id)}
                    aria-pressed={active}
                    className={`flex w-full min-w-0 items-center justify-between gap-3 border px-3 py-2 text-left transition-colors ${
                      active
                        ? "border-[#7bd0ff] bg-[#7bd0ff]/10"
                        : "border-[#3e4850] hover:bg-[#272a2f]"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-xs text-[#e1e2e8]" style={{ fontFamily: f.stack }}>
                        {f.name}
                      </span>
                      <span className="block truncate text-[10px] text-[#88929b]">{f.note}</span>
                    </span>
                    <span className="shrink-0 text-xs text-[#bec8d2]" style={{ fontFamily: f.stack }}>
                      Aa 123
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[#88929b]">
              Saved on this device. Codes, IDs, and EDI data stay monospace for accuracy.
            </p>
          </section>

          {/* Session */}
          <section>
            <h3 className={SECTION}>Session</h3>
            <div className="mt-2 divide-y divide-[#3e4850] border border-[#3e4850]">
              <button
                type="button"
                onClick={onSwitchRole}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs text-[#e1e2e8] transition-colors hover:bg-[#272a2f]"
              >
                <span className="flex items-center gap-2">
                  <KeyRound className="h-3.5 w-3.5 text-[#7bd0ff]" />
                  Switch role / sign in as another user
                </span>
                <span className="font-mono text-[10px] text-[#88929b]">{role}</span>
              </button>
              <button
                type="button"
                onClick={onLock}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs text-[#e1e2e8] transition-colors hover:bg-[#272a2f]"
              >
                <span className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-amber-300" />
                  Lock HIPAA session
                </span>
                <span className="font-mono text-[10px] text-[#88929b]">requires re-auth</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs text-[#ffb4ab] transition-colors hover:bg-[#93000a]/20"
              >
                <span className="flex items-center gap-2">
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </span>
              </button>
            </div>
          </section>
        </div>

        <div className="shrink-0 border-t border-[#3e4850] px-5 py-2.5 font-mono text-[10px] text-[#88929b]">
          HERITAGE HEALTH SERVICES · WI-PCA-44910 · SETTINGS ARE LOCAL TO THIS BROWSER
        </div>
      </div>
    </div>
  );
}
