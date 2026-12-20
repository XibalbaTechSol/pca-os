import { useState } from 'react';
import {
  X,
  Inbox,
  Mail,
  Phone,
  FileText,
  UserPlus,
  RefreshCw,
  CheckCircle2,
  Shield,
  Play,
  ArrowRight,
  Lock,
  Building2,
} from 'lucide-react';

interface UnifiedAgencyHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  agencyName?: string;
  embedded?: boolean;
}

type ChannelFilter = 'all' | 'referral' | 'fax' | 'phone' | 'renewal' | 'email';
type AuthMode = 'google' | 'github' | 'auth0';

// Auth0 is the only identity broker (shared xibalba-auth0 package); these
// buttons send the browser through the clinical-core backend PKCE flow.
const oauthHref = (provider: AuthMode) => {
  const apiBase = ((import.meta as any).env?.VITE_API_URL ?? '').replace(/\/+$/, '');
  const redirectTo = encodeURIComponent(`${window.location.origin}/`);
  return `${apiBase}/api/auth/oauth/${provider}/authorize?redirect_to=${redirectTo}&role=RN_SUPERVISOR`;
};

export function UnifiedAgencyHubModal({
  isOpen,
  onClose,
  agencyName = 'Lakeshore Health Services LLC',
  embedded = false,
}: UnifiedAgencyHubModalProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('google');
  const [activeFilter, setActiveFilter] = useState<ChannelFilter>('all');
  const [currentUser] = useState({
    name: 'Rachel Vance, RN, BSN',
    email: 'rachel@lakeshorehealth.org',
    role: 'Clinical Supervisor & Case Manager',
    domain: 'lakeshorehealth.org',
    authProvider: 'Google Workspace Enterprise SSO',
  });

  const [t19Status, setT19Status] = useState<Record<string, string>>({});

  const inboxItems = [
    {
      id: 'item_1',
      channel: 'referral' as const,
      priority: 'urgent',
      title: 'Inpatient Hospital Referral (Froedtert Memorial)',
      client: 'Arthur Kowalski (DOB: 08/20/1955)',
      preview: 'Discharge planning referral for 32 hr/wk personal care. ForwardHealth T19/MAPP insurance verification pending.',
      source: 'Froedtert Hospital Social Work (Karen Vance, MSW)',
      time: '14:30 PM',
      actionType: 'verify_t19',
    },
    {
      id: 'item_2',
      channel: 'fax' as const,
      priority: 'normal',
      title: 'Signed CMS-485 Plan of Care Received via eFax',
      client: 'Eleanor M. Jenkins (MID: 9840218843)',
      preview: 'Dr. Robert Chen, MD signed and returned CMS-485 with documented 30-day Face-to-Face encounter attestation.',
      source: 'Fax: (414) 555-0144 (Milwaukee Internal Medicine)',
      time: '12:15 PM',
      actionType: 'view_pdf',
    },
    {
      id: 'item_3',
      channel: 'phone' as const,
      priority: 'normal',
      title: 'Voicemail from Family Guardian (Sarah Jenkins)',
      client: 'Eleanor M. Jenkins (Family Care)',
      preview: 'Daughter called to confirm Thursday supervisory RN visit time and requested a brief care plan review.',
      source: 'Caller ID: (414) 555-0199',
      time: '11:00 AM',
      actionType: 'play_voicemail',
    },
    {
      id: 'item_4',
      channel: 'renewal' as const,
      priority: 'urgent',
      title: 'Wisconsin ForwardHealth PA Renewal Sentinel (Day 305/365)',
      client: 'Arthur Kowalski (PA #99214)',
      preview: 'Prior Auth expires in 60 days. PCST Form F-11133 reassessment required immediately to avoid billing gap.',
      source: 'ForwardHealth InterChange Gateway (EDI 278)',
      time: '08:00 AM',
      actionType: 'start_pcst',
    },
    {
      id: 'item_5',
      channel: 'email' as const,
      priority: 'normal',
      title: 'ForwardHealth Batch 271 Eligibility Update',
      client: 'Lucia Ramirez (MAPP Program)',
      preview: 'Automated 271 remittance confirmed active MAPP premium paid through Nov 30. Zero spenddown delinquent.',
      source: 'provider-notices@forwardhealth.wi.gov',
      time: '07:30 AM',
      actionType: 'view_details',
    },
  ];

  if (!isOpen) return null;

  const filteredItems = inboxItems.filter((item) => {
    if (activeFilter === 'all') return true;
    return item.channel === activeFilter;
  });

  const handleVerifyT19 = (itemId: string) => {
    setT19Status((prev) => ({
      ...prev,
      [itemId]: 'VERIFIED: MAPP Title XIX Active · Premium Current ($25.00/mo) · T1019 Covered',
    }));
  };

  return (
    <div className={embedded ? 'w-full' : 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md animate-fade-in'}>
      <div className={embedded ? 'flex min-h-[calc(100vh-8.5rem)] w-full flex-col rounded-xl border border-slate-700 bg-slate-900 shadow-sm overflow-hidden' : 'flex max-h-[92vh] w-full max-w-5xl flex-col rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden'}>
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-400">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-100">Unified Agency Operations & Communications Hub</h2>
                <span className="rounded-full bg-teal-500/10 px-2 py-0.5 text-[10px] font-bold text-teal-400 border border-teal-500/20">
                  Omnichannel Core
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Agency: {agencyName} &bull; Wisconsin Provider ID: WI-PCA-44910
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Agency Multi-Tenant Identity Banner (Google Workspace / Email) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/50 px-6 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600/20 border border-teal-500/40 text-teal-300 font-bold text-sm">
              G
            </div>
            <div className="text-xs">
              <div className="flex items-center gap-1.5 font-bold text-slate-200">
                <span>{currentUser.name}</span>
                <span className="text-[10px] font-mono text-teal-400">({currentUser.email})</span>
              </div>
              <span className="text-[11px] text-slate-400">
                SSO: <strong className="text-slate-300">{currentUser.authProvider}</strong> &bull; Domain: <span className="font-mono text-slate-300">@{currentUser.domain}</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setAuthMode('google');
                window.location.href = oauthHref('google');
              }}
              className={`px-3 py-1 text-xs rounded-lg font-semibold transition-all ${
                authMode === 'google' ? 'bg-teal-500 text-slate-950 font-bold' : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              Google (Auth0)
            </button>
            <button
              onClick={() => {
                setAuthMode('github');
                window.location.href = oauthHref('github');
              }}
              className={`px-3 py-1 text-xs rounded-lg font-semibold transition-all ${
                authMode === 'github' ? 'bg-teal-500 text-slate-950 font-bold' : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              GitHub (Auth0)
            </button>
            <button
              onClick={() => {
                setAuthMode('auth0');
                window.location.href = oauthHref('auth0');
              }}
              className={`px-3 py-1 text-xs rounded-lg font-semibold transition-all ${
                authMode === 'auth0' ? 'bg-teal-500 text-slate-950 font-bold' : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              Email (Auth0)
            </button>
          </div>
        </div>

        {/* Omnichannel Channel Filter Tabs */}
        <div className="flex border-b border-slate-800 bg-slate-950/30 px-6 py-2 gap-2 overflow-x-auto text-xs">
          <button
            onClick={() => setActiveFilter('all')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeFilter === 'all' ? 'bg-slate-800 text-teal-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Inbox className="h-3.5 w-3.5" /> All Inbox (5)
          </button>
          <button
            onClick={() => setActiveFilter('referral')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeFilter === 'referral' ? 'bg-slate-800 text-teal-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" /> Referrals (1)
          </button>
          <button
            onClick={() => setActiveFilter('fax')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeFilter === 'fax' ? 'bg-slate-800 text-teal-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="h-3.5 w-3.5" /> eFax Orders (1)
          </button>
          <button
            onClick={() => setActiveFilter('phone')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeFilter === 'phone' ? 'bg-slate-800 text-teal-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Phone className="h-3.5 w-3.5" /> Calls / Voicemails (1)
          </button>
          <button
            onClick={() => setActiveFilter('renewal')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeFilter === 'renewal' ? 'bg-slate-800 text-teal-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" /> PA Renewals (1)
          </button>
          <button
            onClick={() => setActiveFilter('email')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeFilter === 'email' ? 'bg-slate-800 text-teal-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Mail className="h-3.5 w-3.5" /> State Notices (1)
          </button>
        </div>

        {/* Omnichannel Inbox Stream */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl border p-4 transition-all ${
                item.priority === 'urgent'
                  ? 'border-amber-500/40 bg-amber-950/10'
                  : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2 mb-2">
                <div className="flex items-center gap-2">
                  {item.channel === 'referral' && <UserPlus className="h-4 w-4 text-emerald-400" />}
                  {item.channel === 'fax' && <FileText className="h-4 w-4 text-teal-400" />}
                  {item.channel === 'phone' && <Phone className="h-4 w-4 text-indigo-400" />}
                  {item.channel === 'renewal' && <RefreshCw className="h-4 w-4 text-amber-400 animate-spin-slow" />}
                  {item.channel === 'email' && <Mail className="h-4 w-4 text-sky-400" />}

                  <span className="text-xs font-bold text-slate-100">{item.title}</span>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-400 uppercase">
                    {item.channel}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {item.priority === 'urgent' && (
                    <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/30">
                      ACTION REQUIRED
                    </span>
                  )}
                  <span className="text-[11px] font-mono text-slate-500">{item.time}</span>
                </div>
              </div>

              <div className="text-xs space-y-1">
                <div className="text-teal-300 font-semibold">{item.client}</div>
                <p className="text-slate-300 leading-relaxed">{item.preview}</p>
                <div className="text-[11px] text-slate-500 font-mono">Source: {item.source}</div>
              </div>

              {/* T19 Verification Status Box */}
              {t19Status[item.id] && (
                <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-2.5 text-xs text-emerald-300 font-mono flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>{t19Status[item.id]}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800/60">
                {item.actionType === 'verify_t19' && (
                  <button
                    onClick={() => handleVerifyT19(item.id)}
                    className="flex items-center gap-1.5 rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-teal-400 shadow-sm"
                  >
                    <Shield className="h-3.5 w-3.5" /> 1-Click Verify T19 / MAPP Coverage
                  </button>
                )}

                {item.actionType === 'view_pdf' && (
                  <button
                    onClick={() => alert('CMS-485 Plan of Care verified and sealed in client HIPAA vault.')}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    <FileText className="h-3.5 w-3.5 text-teal-400" /> View Signed 485 PDF
                  </button>
                )}

                {item.actionType === 'play_voicemail' && (
                  <button
                    onClick={() => alert('Playing 45-second voicemail audio from guardian Sarah Jenkins...')}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    <Play className="h-3.5 w-3.5 text-indigo-400" /> Play Voicemail Audio (45s)
                  </button>
                )}

                {item.actionType === 'start_pcst' && (
                  <button
                    onClick={() => alert('Opening Digital Wisconsin PCST Assessment Module (Form F-11133) for Arthur Kowalski.')}
                    className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 shadow-sm"
                  >
                    <ArrowRight className="h-3.5 w-3.5" /> Launch Renewal PCST (F-11133)
                  </button>
                )}

                <button
                  onClick={() => alert(`Archived item ${item.id} to compliance log.`)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-300 hover:bg-slate-800"
                >
                  Mark Handled
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/70 px-6 py-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-teal-400" />
            <span>ForwardHealth EDI 270/271 Active &bull; SRFax Carrier Connected &bull; WebRTC VoIP Nominal</span>
          </div>
          <span className="font-mono text-slate-500">Auto-Refreshes every 30s</span>
        </div>
      </div>
    </div>
  );
}
