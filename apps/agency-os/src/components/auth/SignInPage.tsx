import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, LockKeyhole, ShieldCheck } from "lucide-react";
import type { AuthUser } from "@/components/auth/SessionAuthModal";

interface SignInPageProps {
  initialMode?: "login" | "signup";
  onBack: () => void;
  onAuthenticated: (user: AuthUser, token: string) => void;
}

const DEMO_ACCOUNTS = [
  { label: "Agency Admin", email: "admin@wihhs.com", password: "Agency2026!", role: "ADMIN" },
  { label: "RN Supervisor", email: "rachel.rn@lakeshorecare.wi.us", password: "Nurse2026!", role: "RN_SUPERVISOR" },
  { label: "Billing Specialist", email: "billing@lakeshorecare.wi.us", password: "Billing2026!", role: "BILLING" },
  { label: "Personal Care Worker", email: "dana.pcw@lakeshorecare.wi.us", password: "Care2026!", role: "PCW" },
];

export default function SignInPage({
  initialMode = "login",
  onBack,
  onAuthenticated,
}: SignInPageProps) {
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<"ADMIN" | "RN_SUPERVISOR" | "BILLING" | "PCW">("ADMIN");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [providers, setProviders] = useState({ google: true, github: true });
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    // Handle Auth0 / Supabase OAuth 2.0 callback hash (#id_token=...&access_token=... or #error=...)
    const hash = window.location.hash || "";
    if (hash && (hash.includes("id_token=") || hash.includes("access_token=") || hash.includes("error="))) {
      const tokenPart = hash.slice(hash.lastIndexOf("#") + 1);
      const params = new URLSearchParams(tokenPart);
      const oauthErr = params.get("error_description") || params.get("error");
      if (oauthErr) {
        setError(oauthErr);
        window.history.replaceState(null, "", window.location.pathname);
        return;
      }
      const accessToken = params.get("access_token");
      const idToken = params.get("id_token");
      if (idToken || accessToken) {
        setBusy(true);
        setError("");
        fetch("/api/auth/auth0/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ id_token: idToken, access_token: accessToken }),
        })
          .then(async (res) => {
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw new Error(data.detail || data.error || "Failed to authenticate with OAuth 2.0");
            }
            window.history.replaceState(null, "", window.location.pathname);
            localStorage.setItem("pca_auth_token", data.access_token || "");
            localStorage.setItem("pca_auth_user", JSON.stringify(data.user));
            onAuthenticated(data.user, data.access_token || "");
          })
          .catch((err) => {
            setError(err instanceof Error ? err.message : String(err));
          })
          .finally(() => {
            setBusy(false);
          });
      }
    }

    fetch("/api/auth/providers")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { google?: boolean; github?: boolean } | null) => {
        if (data && typeof data.google === "boolean") {
          setProviders({
            google: Boolean(data.google),
            github: data.github !== false,
          });
        }
      })
      .catch(() => {});
  }, [onAuthenticated]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const endpoint = mode === "signup" ? "/api/auth/register" : "/api/auth/login";
      const body =
        mode === "signup"
          ? {
              email: email.trim(),
              password,
              display_name: displayName.trim(),
              agency_name: "Heritage Health Services LLC",
              role,
            }
          : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          throw new Error("Invalid email or password. If this is a new account, choose Create account first.");
        }
        throw new Error(data.detail || data.error || `Authentication failed (HTTP ${res.status})`);
      }

      localStorage.setItem("pca_auth_token", data.access_token || "");
      localStorage.setItem("pca_auth_user", JSON.stringify(data.user));
      window.history.replaceState(null, "", window.location.pathname);
      onAuthenticated(data.user, data.access_token || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const oauthHref = (provider: "google" | "github") => {
    const redirectTo = encodeURIComponent(`${window.location.origin}/`);
    return `/api/auth/oauth/${provider}/authorize?mode=${mode}&redirect_to=${redirectTo}`;
  };

  return (
    <main className="grid min-h-screen w-full grid-cols-1 bg-[#06101F] text-[#FAFAF8] lg:grid-cols-12">
      {/* Left Brand Story Panel (identical structure to Xibalba Shield & Integrity Console) */}
      <section className="relative flex flex-col justify-between border-b border-[#C9A84C]/25 bg-[#0A1F3A] p-8 lg:col-span-5 lg:border-b-0 lg:border-r lg:p-12">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#06101F] p-1.5 ring-1 ring-[#C9A84C]/45">
              <img
                src="/logo-header-light.png"
                alt="Heritage Health Services"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p
                className="text-base font-bold text-[#FAFAF8]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                Heritage Health
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">
                Services · wihhs.com
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#06101F]/70 px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition hover:border-[#C9A84C]/50 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Overview
          </button>
        </div>

        <div className="my-12 lg:my-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C9A84C]">
            SECURE OPERATOR ACCESS
          </p>
          <h1
            className="mt-3 text-4xl font-bold leading-tight text-[#FAFAF8]"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            Your agency.
            <br />
            One compliant boundary.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#CBD5E1]">
            Sign in to access Client EHR, ForwardHealth PA &amp; CMS-485 forms, PCW workforce
            compliance, Sandata EVV, 837P billing, and Nurse Rachel Integrity telemetry.
          </p>
        </div>

        <aside className="flex items-start gap-3 rounded-2xl border border-[#C9A84C]/25 bg-[#06101F]/80 p-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C9A84C]" />
          <div>
            <p className="text-xs font-bold text-[#FAFAF8]">Local-first &amp; HIPAA session security</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#94A3B8]">
              Your session is protected by a signed HttpOnly cookie, Auth0 Universal OAuth 2.0
              SSO (Google &amp; GitHub), and role-based access control.
            </p>
          </div>
        </aside>
      </section>

      {/* Right Auth Form Panel */}
      <section className="flex flex-col items-center justify-center bg-[#06101F] p-6 sm:p-10 lg:col-span-7">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0A1F3A]/65 p-7 shadow-2xl sm:p-8">
          <div className="mb-5 flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C9A84C]/15 text-[#E6CFA0] ring-1 ring-[#C9A84C]/35">
              <LockKeyhole className="h-5 w-5" />
            </span>

            <div
              className="inline-flex rounded-xl border border-white/10 bg-[#06101F] p-1"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                onClick={() => {
                  setMode("login");
                  setError("");
                  try {
                    window.location.hash = "#signin";
                  } catch {
                    /* ignore */
                  }
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  mode === "login"
                    ? "bg-[#C9A84C] text-[#06101F]"
                    : "text-[#CBD5E1] hover:text-white"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                onClick={() => {
                  setMode("signup");
                  setError("");
                  try {
                    window.location.hash = "#signup";
                  } catch {
                    /* ignore */
                  }
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  mode === "signup"
                    ? "bg-[#C9A84C] text-[#06101F]"
                    : "text-[#CBD5E1] hover:text-white"
                }`}
              >
                Create account
              </button>
            </div>
          </div>

          <h2
            className="text-2xl font-bold text-[#FAFAF8]"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            {mode === "signup" ? "Create operator account" : "Welcome back"}
          </h2>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {mode === "signup"
              ? "Register your Heritage Health Services agency operator profile."
              : "Enter your credentials or continue with Google or GitHub."}
          </p>

          {/* Shared Supabase OAuth 2.0 Providers (Google & GitHub) */}
          {(providers.google || providers.github) && (
            <>
              <div className="mt-5 grid grid-cols-2 gap-3">
                {providers.google && (
                  <a
                    id="google-sso-login-btn"
                    href={oauthHref("google")}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#06101F] px-4 py-2.5 text-xs font-semibold text-[#FAFAF8] transition hover:border-[#C9A84C]/60 hover:bg-[#0D2545]"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>Google</span>
                  </a>
                )}
                {providers.github && (
                  <a
                    id="github-sso-login-btn"
                    href={oauthHref("github")}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#06101F] px-4 py-2.5 text-xs font-semibold text-[#FAFAF8] transition hover:border-[#C9A84C]/60 hover:bg-[#0D2545]"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.09 3.29 9.4 7.86 10.92.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11.05 11.05 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                    </svg>
                    <span>GitHub</span>
                  </a>
                )}
              </div>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-white/10" />
                <span className="text-[11px] font-medium text-[#94A3B8]">or continue with email</span>
                <div className="h-px flex-1 bg-white/10" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]">
                Email
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@wihhs.com"
                className="w-full rounded-xl border border-white/15 bg-[#06101F] px-3.5 py-2.5 text-sm text-[#FAFAF8] placeholder-slate-500 outline-none transition focus:border-[#C9A84C]"
              />
            </div>

            {mode === "signup" && (
              <>
                <div>
                  <label htmlFor="auth-display-name" className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]">
                    Full Name
                  </label>
                  <input
                    id="auth-display-name"
                    name="displayName"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Elena Rostova, MHA"
                    className="w-full rounded-xl border border-white/15 bg-[#06101F] px-3.5 py-2.5 text-sm text-[#FAFAF8] placeholder-slate-500 outline-none transition focus:border-[#C9A84C]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-role" className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]">
                    Agency Role
                  </label>
                  <select
                    id="auth-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as any)}
                    className="w-full rounded-xl border border-white/15 bg-[#06101F] px-3.5 py-2.5 text-sm text-[#FAFAF8] outline-none transition focus:border-[#C9A84C]"
                  >
                    <option value="ADMIN">Agency Administrator (ADMIN)</option>
                    <option value="RN_SUPERVISOR">Supervising RN (RN_SUPERVISOR)</option>
                    <option value="BILLING">Billing &amp; PA Specialist (BILLING)</option>
                    <option value="PCW">Personal Care Worker (PCW)</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]">
                Password
              </label>
              <input
                id="auth-password"
                name="password"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                required
                minLength={mode === "signup" ? 6 : 4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/15 bg-[#06101F] px-3.5 py-2.5 text-sm text-[#FAFAF8] placeholder-slate-500 outline-none transition focus:border-[#C9A84C]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-5 py-3 text-sm font-bold text-[#06101F] transition hover:bg-[#E6CFA0] disabled:opacity-60"
            >
              {busy ? "Authenticating..." : mode === "signup" ? "Create Account & Enter OS" : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Local / Demo Quick-Fill Drawer */}
          {mode === "login" && (
            <div className="mt-5 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => setShowDemoAccounts((v) => !v)}
                className="flex w-full items-center justify-between text-[11px] font-semibold text-[#94A3B8] hover:text-[#E6CFA0]"
              >
                <span>Quick-fill local agency credentials</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showDemoAccounts ? "rotate-180" : ""}`}
                />
              </button>
              {showDemoAccounts && (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acct) => (
                    <button
                      key={acct.email}
                      type="button"
                      onClick={() => {
                        setEmail(acct.email);
                        setPassword(acct.password);
                        setError("");
                      }}
                      className="rounded-lg border border-white/10 bg-[#06101F] px-2.5 py-2 text-left transition hover:border-[#C9A84C]/60"
                    >
                      <p className="text-[11px] font-bold text-[#FAFAF8]">{acct.label}</p>
                      <p className="truncate text-[10px] text-[#94A3B8]">{acct.email}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
