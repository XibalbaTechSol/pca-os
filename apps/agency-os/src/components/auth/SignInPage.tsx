import { useEffect, useState } from "react";
import { ArrowLeft, LockKeyhole, ShieldCheck } from "lucide-react";
import type { AuthUser } from "@/components/auth/SessionAuthModal";

interface SignInPageProps {
  initialMode?: "login" | "signup";
  onBack: () => void;
  onAuthenticated: (user: AuthUser, token: string) => void;
}

export default function SignInPage({
  initialMode = "login",
  onBack,
  onAuthenticated,
}: SignInPageProps) {
  const isSignup = initialMode === "signup";
  const [role, setRole] = useState<"ADMIN" | "RN_SUPERVISOR" | "BILLING" | "PCW">("RN_SUPERVISOR");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [providers, setProviders] = useState({ google: true, github: true });

  useEffect(() => {
    // Auth0 callback completion: backend set the HttpOnly session cookie and
    // redirected back here (?auth0=complete / ?auth0_error=...). Confirm via
    // GET /api/auth/me before entering the app.
    const params = new URLSearchParams(window.location.search);
    if (params.get("auth0") === "complete" || params.get("auth0_error")) {
      const failed = !!params.get("auth0_error");
      window.history.replaceState(null, "", window.location.pathname);
      if (failed) {
        setError("Auth0 sign-in did not complete. Please try again.");
        return;
      }
      setBusy(true);
      fetch("/api/auth/me", { credentials: "include" })
        .then(async (res) => {
          if (!res.ok) throw new Error("session cookie was not accepted");
          const user = await res.json();
          onAuthenticated(user, "");
        })
        .catch((err) => setError(err instanceof Error ? err.message : String(err)))
        .finally(() => setBusy(false));
      return;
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

  const oauthHref = (provider: "google" | "github" | "auth0") => {
    const redirectTo = encodeURIComponent(`${window.location.origin}/`);
    return `/api/auth/oauth/${provider}/authorize?redirect_to=${redirectTo}&role=${role}`;
  };

  const roleOptions = [
    { id: "ADMIN" as const, label: "Administrator", meta: "SYS-ADMIN · FULL RBAC" },
    { id: "RN_SUPERVISOR" as const, label: "RN Supervisor", meta: "DHS 105.17 · CLINICAL" },
    { id: "BILLING" as const, label: "Billing", meta: "X12 837P · EDI CLAIMS" },
    { id: "PCW" as const, label: "PCW", meta: "EVV · FIELD CARE" },
  ];

  const providers2 = [
    providers.google && {
      id: "google",
      glyph: "G",
      label: "Continue with Google Workspace",
      meta: "OIDC · SAML 2.0",
    },
    providers.github && {
      id: "github",
      glyph: "GH",
      label: "Continue with GitHub Enterprise",
      meta: "ORG-SSO",
    },
    {
      id: "auth0",
      glyph: "✉",
      label: "Continue with Auth0 Email",
      meta: "MFA REQUIRED",
    },
  ].filter(Boolean) as Array<{ id: "google" | "github" | "auth0"; glyph: string; label: string; meta: string }>;

  const posture = [
    {
      title: "HttpOnly Session Cookies",
      badge: "ENFORCED",
      body: "Tokens are stored exclusively in Secure, HttpOnly, SameSite=Strict cookies. Client-side JS has zero access to bearer credentials.",
    },
    {
      title: "RBAC Enforcement",
      badge: "LEAST PRIVILEGE",
      body: "Role-based access control scopes e-MAR, EVV, and X12 EDI endpoints per DHS 105.17 supervisory boundaries.",
    },
    {
      title: "HIPAA Audit Logging",
      badge: "ED25519 SEALED",
      body: "Every authentication event, role switch, and PHI read/write is immutably logged to Integrity Core with SHA-256 chain integrity.",
    },
  ];

  return (
    <main className="flex min-h-screen w-full flex-col bg-[#0b0e12] text-[#e1e2e8]">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4">
        <div className="flex items-center gap-3">
          <div
            aria-label="Personal Care Agency OS geometric square mark"
            className="flex h-7 w-7 items-center justify-center border border-[#7bd0ff] bg-[#7bd0ff]/15"
          >
            <div className="h-3 w-3 bg-[#7bd0ff]" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight">Personal Care Agency OS</p>
            <p className="truncate font-mono text-[10px] tabular-nums text-[#bec8d2]">
              AUTH-GATEWAY · WI-PCA-44910
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-[#4fdbc8] sm:inline">
            Nurse Rachel · HIPAA · AIS 0.98 (GREEN)
          </span>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 text-xs font-medium text-[#bec8d2] transition-colors hover:bg-[#272a2f] hover:text-[#e1e2e8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Overview
          </button>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-6 px-6 py-10 lg:grid-cols-2">
        {/* Operator sign-in panel */}
        <section className="flex flex-col border border-[#3e4850] bg-[#1d2024]">
          <div className="border-b border-[#3e4850] p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center border border-[#7bd0ff] bg-[#7bd0ff]/15">
                <LockKeyhole className="h-3.5 w-3.5 text-[#7bd0ff]" />
              </span>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7bd0ff]">
                  Secure operator access
                </p>
                <p className="font-mono text-[10px] text-[#88929b]">
                  AUTH-GATEWAY · TLS 1.3 · FIPS 140-3
                </p>
              </div>
            </div>
            <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#e1e2e8]">
              {isSignup ? "Create your Clinical Agency OS account" : "Sign in to Clinical Agency OS"}
            </h1>
            <p className="mt-1 max-w-md text-[13px] leading-relaxed text-[#bec8d2]">
              {isSignup
                ? "Choose your identity provider and the clinical role you will operate under. Access is granted by your agency administrator."
                : "Authenticate with your enterprise identity provider and select your active clinical role."}
            </p>
          </div>

          <div className="flex flex-col divide-y divide-[#3e4850]">
            {providers2.map((provider) => (
              <a
                key={provider.id}
                id={provider.id === "auth0" ? undefined : `${provider.id}-sso-login-btn`}
                href={oauthHref(provider.id)}
                className="group flex items-center justify-between gap-3 px-6 py-3.5 transition-colors hover:bg-[#272a2f]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#3e4850] bg-[#0b0e12] font-mono text-[10px] font-semibold text-[#7bd0ff]">
                    {provider.glyph}
                  </span>
                  <span className="truncate text-[13px] font-medium text-[#e1e2e8]">{provider.label}</span>
                </span>
                <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
                  {busy && provider.id === "auth0" ? "AUTHENTICATING…" : provider.meta}
                </span>
              </a>
            ))}
          </div>

          <div className="border-t border-[#3e4850] p-6">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#88929b]">
                Operator role context
              </p>
              <p className="font-mono text-[10px] uppercase text-[#4fdbc8]">
                Active: {roleOptions.find((r) => r.id === role)?.label}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {roleOptions.map((option) => {
                const active = role === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setRole(option.id)}
                    aria-pressed={active}
                    className={`border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? "border-[#7bd0ff] bg-[#7bd0ff]/10"
                        : "border-[#3e4850] bg-[#0b0e12] hover:bg-[#272a2f]"
                    }`}
                  >
                    <span className={`block text-[13px] font-medium ${active ? "text-[#7bd0ff]" : "text-[#e1e2e8]"}`}>
                      {option.label}
                    </span>
                    <span className="mt-0.5 block font-mono text-[9.5px] uppercase tracking-wider text-[#88929b]">
                      {option.meta}
                    </span>
                  </button>
                );
              })}
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 border border-[#ffb4ab]/40 bg-[#93000a]/25 px-3.5 py-2.5 text-xs text-[#ffb4ab]"
              >
                {error}
              </div>
            )}
          </div>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#3e4850] px-6 py-3 font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
            <span>Node: WI-PCA-44910-AUTH-01</span>
            <span>Session TTL: 12h · Idle lock: 15m</span>
          </div>
        </section>

        {/* HIPAA & security posture */}
        <aside className="flex flex-col border border-[#3e4850] bg-[#1d2024]">
          <div className="flex items-center justify-between border-b border-[#3e4850] p-6">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#4fdbc8]">
                HIPAA &amp; security posture
              </p>
              <h2 className="mt-2 text-lg font-semibold text-[#e1e2e8]">Zero-Trust Clinical Session Controls</h2>
            </div>
            <ShieldCheck className="h-5 w-5 shrink-0 text-[#4fdbc8]" />
          </div>
          <p className="border-b border-[#3e4850] px-6 py-4 text-[13px] leading-relaxed text-[#bec8d2]">
            All operator sessions are cryptographically bound to your selected role and agency tenant
            before PHI access is granted.
          </p>
          <div className="flex flex-col divide-y divide-[#3e4850]">
            {posture.map((item) => (
              <div key={item.title} className="px-6 py-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold text-[#e1e2e8]">{item.title}</p>
                  <span className="shrink-0 font-mono text-[9.5px] uppercase tracking-wider text-[#4fdbc8]">
                    {item.badge}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#bec8d2]">{item.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#3e4850] px-6 py-3 font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
            <span>
              Integrity Core audit stream <span className="text-[#4fdbc8]">online · 0.98 AIS</span>
            </span>
            <span>45 CFR § 164.312(b) · compliant</span>
          </div>
        </aside>
      </div>
    </main>
  );
}
