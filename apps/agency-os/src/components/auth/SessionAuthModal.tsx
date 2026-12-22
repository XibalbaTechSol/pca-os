import { KeyRound, Lock, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAgencyStore } from "@/store/agencyStore";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: string[];
}

interface SessionAuthModalProps {
  open: boolean;
  locked: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthUser, token: string) => void;
}

const ROLES = [
  { value: "ADMIN", label: "Agency Administrator (ADMIN)" },
  { value: "RN_SUPERVISOR", label: "Supervising RN (RN_SUPERVISOR)" },
  { value: "BILLING", label: "Billing & PA Specialist (BILLING)" },
  { value: "PCW", label: "Personal Care Worker (PCW)" },
];

/**
 * Auth0 is the only identity broker (shared xibalba-auth0 package, same
 * tenant/credentials as Shield/Cortex/Console). This custom modal collects
 * the requested agency role, then sends the browser through the backend
 * PKCE authorize endpoint; the callback sets the HttpOnly session cookie
 * and App.tsx confirms it via GET /api/auth/me on load.
 */
export default function SessionAuthModal({
  open,
  locked,
  onClose,
}: SessionAuthModalProps) {
  const { pushToast } = useAgencyStore();
  const [role, setRole] = useState("RN_SUPERVISOR");
  const roleRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    if (!open && !locked) return;
    roleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, locked, onClose]);

  if (!open && !locked) return null;

  function handleOAuth(provider: "google" | "github" | "auth0") {
    pushToast("Redirecting to Auth0 sign-in…", "info");
    const redirectTo = encodeURIComponent(`${window.location.origin}/`);
    window.location.href = `/api/auth/oauth/${provider}/authorize?redirect_to=${redirectTo}&role=${role}`;
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-auth-title"
        className="w-full max-w-md rounded-2xl border border-sky-500/30 bg-[#101820] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-400/15 pb-3">
          <div className="flex items-center gap-2">
            {locked ? (
              <Lock className="h-4 w-4 text-amber-400" />
            ) : (
              <KeyRound className="h-4 w-4 text-sky-400" />
            )}
            <h2 id="session-auth-title" className="text-sm font-bold text-slate-100">
              {locked ? "HIPAA Session Locked — Re-Authenticate" : "Agency RBAC Sign-In / Switch Role"}
            </h2>
          </div>
          {!locked && (
            <button type="button" onClick={onClose} aria-label="Close sign-in dialog" className="text-slate-400 hover:text-slate-100">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="mt-4 space-y-3 text-xs">
          <div>
            <label htmlFor="agency-role" className="text-[11px] text-slate-400">Agency Role (requested at sign-in)</label>
            <select
              id="agency-role"
              ref={roleRef}
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
            >
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => handleOAuth("google")}
            className="w-full rounded-xl bg-sky-500 py-2.5 font-semibold text-slate-950 hover:bg-sky-400"
          >
            Continue with Google
          </button>
          <button
            type="button"
            onClick={() => handleOAuth("github")}
            className="w-full rounded-xl border border-slate-400/30 bg-[#0b1117] py-2.5 font-semibold text-slate-100 hover:bg-slate-800"
          >
            Continue with GitHub
          </button>
          <button
            type="button"
            onClick={() => handleOAuth("auth0")}
            className="w-full rounded-xl border border-slate-400/30 bg-[#0b1117] py-2.5 font-semibold text-slate-100 hover:bg-slate-800"
          >
            Continue with Email (Auth0)
          </button>
        </div>
      </div>
    </div>
  );
}
