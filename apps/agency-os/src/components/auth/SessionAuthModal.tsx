import { KeyRound, Lock } from "lucide-react";
import { useState } from "react";
import { ModalDialog } from "@/components/ui/Overlays";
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

export default function SessionAuthModal({
  open,
  locked,
  onClose,
}: SessionAuthModalProps) {
  const { pushToast } = useAgencyStore();
  const [role, setRole] = useState("RN_SUPERVISOR");

  function handleOAuth(provider: "google" | "github" | "auth0") {
    pushToast("Redirecting to Auth0 sign-in…", "info");
    const redirectTo = encodeURIComponent(`${window.location.origin}/`);
    window.location.href = `/api/auth/oauth/${provider}/authorize?redirect_to=${redirectTo}&role=${role}`;
  }

  return (
    <ModalDialog
      open={open || locked}
      locked={locked}
      onClose={onClose}
      size="sm"
      eyebrow={locked ? "Session Locked" : "Role Switcher"}
      title={locked ? "Re-Authenticate Session" : "Switch Agency Role"}
      subtitle="Auth0 handles sign-in and sets a signed HttpOnly session cookie."
      icon={locked ? <Lock className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}
    >
      <div className="space-y-3 text-xs">
        <div>
          <label
            htmlFor="agency-role"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--pca-subtle)" }}
          >
            Agency Role (requested at sign-in)
          </label>
          <select
            id="agency-role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="pca-input"
          >
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => handleOAuth("google")}
          className="w-full rounded-full py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: "var(--pca-accent)" }}
        >
          Continue with Google
        </button>
        <button
          type="button"
          onClick={() => handleOAuth("github")}
          className="w-full rounded-full border py-2.5 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)]"
          style={{
            backgroundColor: "var(--pca-inset)",
            borderColor: "var(--pca-border-strong)",
            color: "var(--pca-ink)",
          }}
        >
          Continue with GitHub
        </button>
        <button
          type="button"
          onClick={() => handleOAuth("auth0")}
          className="w-full rounded-full border py-2.5 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)]"
          style={{
            backgroundColor: "var(--pca-inset)",
            borderColor: "var(--pca-border-strong)",
            color: "var(--pca-ink)",
          }}
        >
          Continue with Email (Auth0)
        </button>
      </div>
    </ModalDialog>
  );
}
