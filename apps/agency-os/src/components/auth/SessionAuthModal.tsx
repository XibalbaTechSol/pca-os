import { KeyRound, Lock, ShieldCheck, X } from "lucide-react";
import React, { useState } from "react";
import { api } from "@/lib/api";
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

const DEMO_ACCOUNTS = [
  { label: "Admin (Elena Rostova)", email: "admin@lakeshorecare.wi.us", pwd: "Agency2026!" },
  { label: "RN Supervisor (Rachel Vance)", email: "rachel.rn@lakeshorecare.wi.us", pwd: "Nurse2026!" },
  { label: "Billing (Marcus Thorne)", email: "billing@lakeshorecare.wi.us", pwd: "Billing2026!" },
  { label: "PCW (Dana Whitfield)", email: "dana.pcw@lakeshorecare.wi.us", pwd: "Care2026!" },
];

export default function SessionAuthModal({
  open,
  locked,
  onClose,
  onAuthenticated,
}: SessionAuthModalProps) {
  const { pushToast } = useAgencyStore();
  const [email, setEmail] = useState("admin@lakeshorecare.wi.us");
  const [password, setPassword] = useState("Agency2026!");
  const [busy, setBusy] = useState(false);

  if (!open && !locked) return null;

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.login(email.trim(), password);
      try {
        localStorage.setItem("pca_auth_token", res.access_token);
        localStorage.setItem("pca_auth_actor", `${res.user.name} (${res.user.role})`);
      } catch {
        // ignore storage errors
      }
      onAuthenticated(res.user, res.access_token);
      pushToast(`Signed in as ${res.user.name} (${res.user.role})`, "success");
      onClose();
    } catch (err) {
      pushToast(`Login failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-sky-500/30 bg-[#101820] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-400/15 pb-3">
          <div className="flex items-center gap-2">
            {locked ? (
              <Lock className="h-4 w-4 text-amber-400" />
            ) : (
              <KeyRound className="h-4 w-4 text-sky-400" />
            )}
            <h2 className="text-sm font-bold text-slate-100">
              {locked ? "HIPAA Session Locked — Re-Authenticate" : "Agency RBAC Sign-In / Switch Role"}
            </h2>
          </div>
          {!locked && (
            <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-100">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleLogin} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="text-[11px] text-slate-400">Work Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400">Password</label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2.5 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            {busy ? "Verifying PBKDF2 + HMAC..." : locked ? "Unlock HIPAA Session" : "Sign In"}
          </button>
        </form>

        <div className="mt-4 border-t border-slate-400/15 pt-3">
          <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Quick Role Presets (PBKDF2 Verified)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pwd);
                }}
                className="rounded-lg bg-[#0b1117] px-2.5 py-1.5 text-left text-[11px] text-slate-300 hover:bg-slate-800 hover:text-sky-300"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
