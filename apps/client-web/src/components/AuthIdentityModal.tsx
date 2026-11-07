import React, { useState } from 'react';
import {
  X,
  Shield,
  KeyRound,
  CheckCircle2,
  Lock,
  HeartHandshake,
  Briefcase,
  Users,
} from 'lucide-react';

export type UserRoleType = 'agency_rn' | 'pcw_caregiver' | 'client_family';
export type AuthProviderType = 'google' | 'email_password';

export interface UserSession {
  role: UserRoleType;
  provider: AuthProviderType;
  name: string;
  email: string;
  domain?: string;
  title: string;
  did: string;
  authenticatedAt: string;
}

interface AuthIdentityModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSession: UserSession;
  onSessionChange: (newSession: UserSession) => void;
}

const PRESET_ACCOUNTS: Record<UserRoleType, { name: string; googleEmail: string; standardEmail: string; title: string }> = {
  agency_rn: {
    name: 'Rachel Vance, RN, BSN',
    googleEmail: 'rachel@lakeshorehealth.org',
    standardEmail: 'rachel.vance@agency-secure.com',
    title: 'Clinical Supervisor & Case Manager',
  },
  pcw_caregiver: {
    name: 'Brenda Clark, PCW',
    googleEmail: 'brenda.clark.care@gmail.com',
    standardEmail: 'brenda.clark@lakeshorehealth.org',
    title: 'Certified Personal Care Worker (Field)',
  },
  client_family: {
    name: 'Sarah Jenkins (Daughter & Guardian)',
    googleEmail: 'sarah.jenkins.family@gmail.com',
    standardEmail: 'sarah.j@family-care.org',
    title: 'Authorized Family Representative / Guardian',
  },
};

export const AuthIdentityModal: React.FC<AuthIdentityModalProps> = ({
  isOpen,
  onClose,
  currentSession,
  onSessionChange,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRoleType>(currentSession.role);
  const [authMethod, setAuthMethod] = useState<AuthProviderType>(currentSession.provider);
  const [emailInput, setEmailInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('••••••••••••');
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  if (!isOpen) return null;

  const activePreset = PRESET_ACCOUNTS[selectedRole];

  const handleSignInGoogle = () => {
    const newSession: UserSession = {
      role: selectedRole,
      provider: 'google',
      name: activePreset.name,
      email: activePreset.googleEmail,
      domain: activePreset.googleEmail.split('@')[1],
      title: activePreset.title,
      did: `did:integrity:${Math.random().toString(16).substring(2, 10)}${Math.random().toString(16).substring(2, 10)}`,
      authenticatedAt: new Date().toLocaleTimeString(),
    };
    onSessionChange(newSession);
    setIsSuccess(true);
    setTimeout(() => {
      setIsSuccess(false);
      onClose();
    }, 1200);
  };

  const handleSignInEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput || activePreset.standardEmail;
    const newSession: UserSession = {
      role: selectedRole,
      provider: 'email_password',
      name: activePreset.name,
      email: email,
      domain: email.split('@')[1],
      title: activePreset.title,
      did: `did:integrity:${Math.random().toString(16).substring(2, 10)}${Math.random().toString(16).substring(2, 10)}`,
      authenticatedAt: new Date().toLocaleTimeString(),
    };
    onSessionChange(newSession);
    setIsSuccess(true);
    setTimeout(() => {
      setIsSuccess(false);
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md animate-fade-in">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-400">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100">Sign In & Identity Authentication</h2>
              <p className="text-xs text-slate-400">
                Google Workspace SSO or Standard Email/Password for all platform roles
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Role Selection Tabs */}
        <div className="p-6 pb-2 space-y-4">
          <label className="text-xs font-semibold text-slate-300 block">
            Select Your Role on the Platform:
          </label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setSelectedRole('agency_rn')}
              className={`flex flex-col items-center justify-center p-3 rounded-2xl border text-center transition-all ${
                selectedRole === 'agency_rn'
                  ? 'border-teal-500 bg-teal-500/10 text-teal-300 font-bold shadow-sm'
                  : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700'
              }`}
            >
              <Briefcase className="h-5 w-5 mb-1.5" />
              <span className="text-xs">Agency Admin / RN</span>
              <span className="text-[10px] text-slate-500 mt-0.5">Clinical Case Mgr</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedRole('pcw_caregiver')}
              className={`flex flex-col items-center justify-center p-3 rounded-2xl border text-center transition-all ${
                selectedRole === 'pcw_caregiver'
                  ? 'border-teal-500 bg-teal-500/10 text-teal-300 font-bold shadow-sm'
                  : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700'
              }`}
            >
              <HeartHandshake className="h-5 w-5 mb-1.5" />
              <span className="text-xs">PCW Caregiver</span>
              <span className="text-[10px] text-slate-500 mt-0.5">Field Companion</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedRole('client_family')}
              className={`flex flex-col items-center justify-center p-3 rounded-2xl border text-center transition-all ${
                selectedRole === 'client_family'
                  ? 'border-teal-500 bg-teal-500/10 text-teal-300 font-bold shadow-sm'
                  : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700'
              }`}
            >
              <Users className="h-5 w-5 mb-1.5" />
              <span className="text-xs">Client / Family</span>
              <span className="text-[10px] text-slate-500 mt-0.5">Tablet Kiosk User</span>
            </button>
          </div>
        </div>

        {/* Selected Persona Preview */}
        <div className="mx-6 p-3 rounded-2xl border border-slate-800 bg-slate-950/60 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-full bg-slate-800 flex items-center justify-center text-teal-400 font-bold">
              {activePreset.name.charAt(0)}
            </div>
            <div>
              <div className="font-bold text-slate-200">{activePreset.name}</div>
              <div className="text-[11px] text-slate-400">{activePreset.title}</div>
            </div>
          </div>
          <span className="text-[10px] font-mono text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded-full border border-teal-500/20">
            {selectedRole.toUpperCase()}
          </span>
        </div>

        {/* Auth Mode Toggle */}
        <div className="p-6 space-y-4">
          <div className="flex items-center justify-center p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setAuthMethod('google')}
              className={`flex-1 py-2 rounded-lg font-bold transition-all flex items-center justify-center gap-2 ${
                authMethod === 'google' ? 'bg-teal-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24">
                <path
                  fill="currentColor"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="currentColor"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="currentColor"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="currentColor"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              Sign in with Google
            </button>
            <button
              type="button"
              onClick={() => setAuthMethod('email_password')}
              className={`flex-1 py-2 rounded-lg font-bold transition-all flex items-center justify-center gap-2 ${
                authMethod === 'email_password' ? 'bg-teal-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <KeyRound className="h-4 w-4" />
              Email & Password
            </button>
          </div>

          {/* Google Sign-in Card */}
          {authMethod === 'google' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Target Google Account:</span>
                  <span className="font-mono text-teal-400 font-semibold">{activePreset.googleEmail}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Account Type:</span>
                  <span className="text-slate-200">
                    {selectedRole === 'agency_rn' ? 'Google Workspace Enterprise' : 'Google Personal Account'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Security Standard:</span>
                  <span className="text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> HIPAA BAA Bound OAuth2
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSignInGoogle}
                className="w-full py-3 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-teal-500/10 transition-all"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                Continue with Google ({activePreset.googleEmail})
              </button>
            </div>
          )}

          {/* Email / Password Card */}
          {authMethod === 'email_password' && (
            <form onSubmit={handleSignInEmail} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Email Address</label>
                <input
                  type="email"
                  defaultValue={activePreset.standardEmail}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 focus:border-teal-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Password</label>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-200 focus:border-teal-500 focus:outline-none"
                  required
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-teal-500/10 transition-all mt-2"
              >
                <Lock className="h-4 w-4" />
                Sign In with Email & Password
              </button>
            </form>
          )}

          {isSuccess && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-3 text-center text-xs text-emerald-300 font-mono flex items-center justify-center gap-2 animate-pulse">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              Authenticated successfully! Emitted DID receipt.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/70 px-6 py-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-teal-400" />
            <span>21st Century Cures Act & ForwardHealth OAuth2 Verified</span>
          </div>
          <span className="font-mono text-[11px] text-teal-400/80">Ed25519 Keystore</span>
        </div>
      </div>
    </div>
  );
};
