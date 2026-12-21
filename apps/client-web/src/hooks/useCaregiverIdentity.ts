import { useCallback, useEffect, useState } from 'react';
import { ApiError, getSessionUser, type ApiAuthUser } from '../services/clinicalApi';
import type { UserRoleType, UserSession } from '../components/AuthIdentityModal';

export type IdentityStatus =
  | 'loading'
  | 'authenticated'
  | 'unauthenticated'
  | 'forbidden'
  | 'error';

/**
 * Roles that may operate the caregiver kiosk. Everything else (billing,
 * client/family tablet, unknown role) gets a blocked state instead of a
 * fabricated identity.
 */
export const KIOSK_CAREGIVER_ROLES = ['PCW', 'RN_SUPERVISOR', 'ADMIN'] as const;

export const ROLE_LABELS: Record<string, string> = {
  PCW: 'Personal Care Worker (PCW)',
  RN_SUPERVISOR: 'RN Supervisor / Case Manager',
  ADMIN: 'Agency Administrator',
  BILLING: 'Billing Specialist',
  CLIENT_FAMILY: 'Client / Family',
};

export interface CaregiverIdentity {
  status: IdentityStatus;
  user: ApiAuthUser | null;
  session: UserSession | null;
  isCaregiver: boolean;
  error: string | null;
  refresh: () => void;
}

export function isKioskCaregiverRole(role: string | undefined | null): boolean {
  if (!role) return false;
  return (KIOSK_CAREGIVER_ROLES as readonly string[]).includes(role);
}

function toSessionRole(role: string): UserRoleType {
  if (role === 'PCW') return 'pcw_caregiver';
  if (role === 'CLIENT_FAMILY') return 'client_family';
  return 'agency_rn';
}

/** Build the UI session strictly from the backend identity (no invented DID). */
export function sessionFromAuthUser(user: ApiAuthUser): UserSession {
  return {
    role: toSessionRole(user.role),
    provider: 'auth0',
    name: user.name || user.email,
    email: user.email,
    domain: user.email.split('@')[1],
    title: ROLE_LABELS[user.role] ?? user.role,
    did: user.id,
    authenticatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

/**
 * Resolves the signed-in caregiver from GET /api/auth/me using the HttpOnly
 * session cookie. Nothing is cached in localStorage and no token is read.
 */
export function useCaregiverIdentity(): CaregiverIdentity {
  const [status, setStatus] = useState<IdentityStatus>('loading');
  const [user, setUser] = useState<ApiAuthUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setStatus('loading');
    setError(null);
    getSessionUser()
      .then((resolved) => {
        setUser(resolved);
        setStatus(isKioskCaregiverRole(resolved.role) ? 'authenticated' : 'forbidden');
      })
      .catch((err: unknown) => {
        setUser(null);
        if (err instanceof ApiError && err.status === 401) {
          setStatus('unauthenticated');
          return;
        }
        if (err instanceof ApiError && err.status === 403) {
          setStatus('forbidden');
          return;
        }
        setError(err instanceof Error ? err.message : String(err));
        setStatus('error');
      });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    status,
    user,
    session: user ? sessionFromAuthUser(user) : null,
    isCaregiver: status === 'authenticated',
    error,
    refresh,
  };
}
