import { useEffect, useState } from "react";
import { Activity, ArrowLeft, LockKeyhole, ShieldCheck } from "lucide-react";
import type { AuthUser } from "@/components/auth/SessionAuthModal";
import { StatusPill, ThemeToggle } from "@/components/ui/ClinicalStates";
import { useAgencyStore } from "@/store/agencyStore";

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
  const theme = useAgencyStore((s) => s.theme);
  const setTheme = useAgencyStore((s) => s.setTheme);

  const isSignup = initialMode === "signup";
  const [role, setRole] = useState<"ADMIN" | "RN_SUPERVISOR" | "BILLING" | "PCW">("RN_SUPERVISOR");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [providers, setProviders] = useState({ google: true, github: true });

  useEffect(() => {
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
    { id: "ADMIN" as const, label: "Administrator", meta: "Agency & RBAC" },
    { id: "RN_SUPERVISOR" as const, label: "RN Supervisor", meta: "Clinical & PCST" },
    { id: "BILLING" as const, label: "Billing", meta: "837P & Prior Auth" },
    { id: "PCW" as const, label: "PCW", meta: "EVV & Field Care" },
  ];

  const providerButtons = [
    providers.google && {
      id: "google" as const,
      glyph: "G",
      label: "Continue with Google Workspace",
      meta: "OIDC",
    },
    providers.github && {
      id: "github" as const,
      glyph: "GH",
      label: "Continue with GitHub",
      meta: "SSO",
    },
    {
      id: "auth0" as const,
      glyph: "✉",
      label: "Continue with Email (Auth0)",
      meta: "Hosted Login",
    },
  ].filter(Boolean) as Array<{ id: "google" | "github" | "auth0"; glyph: string; label: string; meta: string }>;

  const posture = [
    {
      title: "HttpOnly Session Cookies",
      badge: "Active",
      body: "Session tokens are stored in Secure, HttpOnly cookies with CSRF protection on mutations.",
    },
    {
      title: "Server-Side RBAC",
      badge: "Least Privilege",
      body: "API routes enforce role boundaries across clinical EHR, EVV, billing, and administration.",
    },
    {
      title: "Hash-Chained Audit Log",
      badge: "Tamper-Evident",
      body: "Authentication events, mutations, and PHI reads are recorded to the agency audit store.",
    },
  ];

  return (
    <main
      className="flex min-h-screen w-full flex-col transition-colors duration-200"
      style={{ backgroundColor: "var(--pca-canvas)", color: "var(--pca-ink)" }}
    >
      <header
        className="pca-glass flex h-16 shrink-0 items-center justify-between border-b px-5 lg:px-8"
        style={{ borderColor: "var(--pca-border)" }}
      >
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: "var(--pca-accent)" }}
          >
            <Activity className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <p className="text-[15px] font-semibold tracking-tight">PCA OS</p>
            <p className="text-[10px] font-medium" style={{ color: "var(--pca-subtle)" }}>
              Auth0 Identity Gateway
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <ThemeToggle theme={theme} onChange={setTheme} compact />
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--pca-hover)]"
            style={{
              backgroundColor: "var(--pca-surface)",
              borderColor: "var(--pca-border-strong)",
              color: "var(--pca-ink)",
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-5xl flex-1 items-center px-5 py-10">
        <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Sign-In Card */}
          <section className="pca-surface flex flex-col overflow-hidden rounded-[26px] lg:col-span-7">
            <div className="border-b p-7" style={{ borderColor: "var(--pca-border)" }}>
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-xl"
                  style={{ backgroundColor: "var(--pca-accent-soft)", color: "var(--pca-accent)" }}
                >
                  <LockKeyhole className="h-4 w-4" />
                </span>
                <StatusPill tone="info" dot>
                  Secure Operator Access
                </StatusPill>
              </div>
              <h1 className="mt-4 text-2xl font-semibold tracking-tight" style={{ color: "var(--pca-ink)" }}>
                {isSignup ? "Create your PCA OS account" : "Sign in to PCA OS"}
              </h1>
              <p className="mt-1.5 text-[13px] leading-relaxed" style={{ color: "var(--pca-muted)" }}>
                {isSignup
                  ? "Select your requested role and continue with Auth0 to provision your operator session."
                  : "Choose your active clinical role and authenticate with your identity provider."}
              </p>
            </div>

            <div className="space-y-2.5 p-7 pb-4">
              {providerButtons.map((provider) => (
                <a
                  key={provider.id}
                  id={provider.id === "auth0" ? undefined : `${provider.id}-sso-login-btn`}
                  href={oauthHref(provider.id)}
                  className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-all hover:bg-[var(--pca-hover)]"
                  style={{
                    backgroundColor: "var(--pca-inset)",
                    borderColor: "var(--pca-border-strong)",
                  }}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-semibold"
                      style={{ backgroundColor: "var(--pca-surface)", color: "var(--pca-accent)", boxShadow: "var(--pca-shadow-sm)" }}
                    >
                      {provider.glyph}
                    </span>
                    <span className="truncate text-[13px] font-semibold" style={{ color: "var(--pca-ink)" }}>
                      {provider.label}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] font-medium uppercase tracking-wider" style={{ color: "var(--pca-subtle)" }}>
                    {busy && provider.id === "auth0" ? "Checking…" : provider.meta}
                  </span>
                </a>
              ))}
            </div>

            <div className="px-7 pb-7 pt-2">
              <div className="mb-2.5 flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--pca-subtle)" }}>
                  Requested Role Context
                </p>
                <span className="text-[11px] font-semibold" style={{ color: "var(--pca-teal)" }}>
                  {roleOptions.find((r) => r.id === role)?.label}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {roleOptions.map((option) => {
                  const active = role === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setRole(option.id)}
                      aria-pressed={active}
                      className="rounded-2xl border px-3.5 py-2.5 text-left transition-all"
                      style={
                        active
                          ? {
                              borderColor: "var(--pca-accent)",
                              backgroundColor: "var(--pca-accent-soft)",
                            }
                          : {
                              borderColor: "var(--pca-border)",
                              backgroundColor: "var(--pca-surface)",
                            }
                      }
                    >
                      <span
                        className="block text-[13px] font-semibold"
                        style={{ color: active ? "var(--pca-accent)" : "var(--pca-ink)" }}
                      >
                        {option.label}
                      </span>
                      <span className="mt-0.5 block text-[11px]" style={{ color: "var(--pca-subtle)" }}>
                        {option.meta}
                      </span>
                    </button>
                  );
                })}
              </div>

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--pca-danger-soft)",
                    borderColor: "rgba(220,38,38,0.25)",
                    color: "var(--pca-danger)",
                  }}
                >
                  {error}
                </div>
              )}
            </div>
          </section>

          {/* Security Posture Panel */}
          <aside className="pca-surface flex flex-col overflow-hidden rounded-[26px] lg:col-span-5">
            <div className="flex items-start justify-between gap-3 border-b p-7" style={{ borderColor: "var(--pca-border)" }}>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--pca-teal)" }}>
                  Session Controls
                </p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight" style={{ color: "var(--pca-ink)" }}>
                  HIPAA-Aligned Security Posture
                </h2>
              </div>
              <ShieldCheck className="h-5 w-5 shrink-0" style={{ color: "var(--pca-teal)" }} />
            </div>

            <div className="flex-1 space-y-3 p-6">
              {posture.map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border p-4"
                  style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold" style={{ color: "var(--pca-ink)" }}>{item.title}</p>
                    <StatusPill tone="success">{item.badge}</StatusPill>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--pca-muted)" }}>
                    {item.body}
                  </p>
                </div>
              ))}
            </div>

            <div
              className="flex items-center justify-between border-t px-6 py-3.5 text-[11px]"
              style={{ borderColor: "var(--pca-border)", color: "var(--pca-subtle)" }}
            >
              <span>Idle timeout enforced</span>
              <span className="font-mono">45 CFR § 164.312</span>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
