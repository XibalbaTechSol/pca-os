import { Shield, UserX, AlertCircle, RefreshCw, LogIn, Lock } from 'lucide-react';
import { apiUrl } from '../services/clinicalApi';
import {
  ROLE_LABELS,
  type CaregiverIdentity,
} from '../hooks/useCaregiverIdentity';

/** Auth0 PKCE authorize URL for the caregiver kiosk. */
export function caregiverSignInUrl(role: 'PCW' | 'RN_SUPERVISOR' = 'PCW'): string {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const redirectTo = encodeURIComponent(`${origin}/`);
  return apiUrl(`/api/auth/oauth/auth0/authorize?redirect_to=${redirectTo}&role=${role}`);
}

export function KioskLoading() {
  return (
    <div className="min-h-screen bg-[#F9FAFB] flex items-center justify-center p-6">
      <div className="flex items-center gap-3 text-sm text-[#475467]">
        <RefreshCw className="w-4 h-4 animate-spin text-[#1570EF]" />
        <span>Resolving kiosk caregiver identity…</span>
      </div>
    </div>
  );
}

interface KioskBlockedProps {
  identity: CaregiverIdentity;
}

export function KioskBlocked({ identity }: KioskBlockedProps) {
  const { status, user, error, refresh } = identity;
  const roleLabel = user ? ROLE_LABELS[user.role] ?? user.role : null;

  return (
    <div className="min-h-screen bg-[#F9FAFB] flex items-center justify-center p-6">
      <div className="w-full max-w-lg bg-white border border-[#EAECF0] rounded-2xl p-6 sm:p-8 space-y-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#FEF3F2] text-[#B42318] border border-[#FECDCA] flex items-center justify-center shrink-0">
            {status === 'unauthenticated' ? (
              <UserX className="w-5 h-5" />
            ) : status === 'error' ? (
              <AlertCircle className="w-5 h-5" />
            ) : (
              <Shield className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-semibold text-[#101828]">
              {status === 'unauthenticated'
                ? 'Caregiver sign-in required'
                : status === 'forbidden'
                  ? 'No caregiver role on this account'
                  : 'Kiosk identity unavailable'}
            </h1>
            <p className="text-xs text-[#667085] mt-1 leading-relaxed">
              {status === 'unauthenticated'
                ? 'This kiosk has no established caregiver identity. Sign in with your agency account to record EVV punches, vitals, and messages.'
                : status === 'forbidden'
                  ? 'This kiosk only accepts PCW, RN Supervisor, or Agency Administrator roles. The account below cannot operate it.'
                  : 'The kiosk could not reach the identity service. No caregiver identity has been assumed.'}
            </p>
          </div>
        </div>

        {user && (
          <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3.5 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#101828] truncate">{user.name || user.email}</span>
              <span className="font-mono text-[10px] uppercase tracking-wide text-[#475467] bg-white border border-[#EAECF0] rounded px-1.5 py-0.5 shrink-0">
                {user.role}
              </span>
            </div>
            <div className="text-[#667085] truncate">{user.email}</div>
            {roleLabel && <div className="text-[#667085]">{roleLabel}</div>}
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2] p-3 text-xs text-[#B42318] break-words">
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          {status === 'unauthenticated' && (
            <>
              <a
                href={caregiverSignInUrl('PCW')}
                className="flex-1 h-10 rounded-lg bg-[#1570EF] hover:bg-[#2E90FA] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                Sign in as PCW
              </a>
              <a
                href={caregiverSignInUrl('RN_SUPERVISOR')}
                className="flex-1 h-10 rounded-lg bg-white hover:bg-[#F9FAFB] text-[#344054] border border-[#D0D5DD] text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                Sign in as RN
              </a>
            </>
          )}
          {(status === 'forbidden' || status === 'error') && (
            <button
              type="button"
              onClick={refresh}
              className="flex-1 h-10 rounded-lg bg-[#1570EF] hover:bg-[#2E90FA] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Check identity again
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#667085] border-t border-[#EAECF0] pt-3">
          <Lock className="w-3.5 h-3.5 text-[#1570EF] shrink-0" />
          <span>Identity is read from the agency session cookie. No token is stored on this kiosk.</span>
        </div>
      </div>
    </div>
  );
}
