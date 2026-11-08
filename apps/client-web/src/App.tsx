import { useState, useEffect } from 'react';
import { HeaderAISStatus } from './components/HeaderAISStatus';
import { VitalsQuickLog } from './components/VitalsQuickLog';
import { ADLChecklist } from './components/ADLChecklist';
import { VoiceAssistantBar } from './components/VoiceAssistantBar';
import { EmergencyModal } from './components/EmergencyModal';
import { FillablePDFESignModal } from './components/FillablePDFESignModal';
import { CameraDocumentScannerModal } from './components/CameraDocumentScannerModal';
import { SecureCallAndChatModal } from './components/SecureCallAndChatModal';
import { UnifiedAgencyHubModal } from './components/UnifiedAgencyHubModal';
import { AuthIdentityModal, UserSession } from './components/AuthIdentityModal';
import { RegulatoryRAGModal } from './components/RegulatoryRAGModal';
import { EHRConsoleModal } from './components/EHRConsoleModal';
import { CRMConsoleModal } from './components/CRMConsoleModal';
import { RNFieldMobileModal } from './components/RNFieldMobileModal';
import { NurseRachelCopilot } from './components/NurseRachelCopilot';
import { PageContextProvider, usePageContext } from './context/PageContext';
import { ActionSpaceZone, AgencyConfig, AgencyPreset, VitalRecord } from './types/clinical';
import {
  AlertCircle,
  Clock,
  Gauge,
  Mic,
  Share2,
  CheckCircle2,
  CheckCheck,
  X,
  FileText,
  Sliders,
  Shield,
  Stethoscope,
  Sparkles,
  Repeat,
  Camera,
  PenTool,
  Video,
  Inbox,
  Scale,
  UserCheck,
  FileHeart,
  Compass,
} from 'lucide-react';

const AGENCY_PRESETS: Record<AgencyPreset, AgencyConfig> = {
  medicaid_ltc: {
    agency_id: 'WI_FAMILY_CARE_01',
    agency_name: 'Milwaukee Medicaid LTC & Waiver Support',
    agency_tier: 'medicaid_ltc',
    supervisory_window_days: 60,
    features: {
      evv_cures_act_tracking: true,
      supervisory_rn_clock_dhs_105_17: true,
      prior_auth_burn_rate_governor: true,
      hands_free_voice_scribe: true,
      family_daily_digest: true,
      vitals_signs_logging: true,
      conversational_ai_chat: true,
      emergency_911_modal: true,
    },
  },
  private_duty: {
    agency_id: 'LAKESHORE_CONCIERGE_02',
    agency_name: 'Lakeshore Concierge Private Home Care',
    agency_tier: 'private_duty',
    supervisory_window_days: 90,
    features: {
      evv_cures_act_tracking: false,
      supervisory_rn_clock_dhs_105_17: false,
      prior_auth_burn_rate_governor: false,
      hands_free_voice_scribe: true,
      family_daily_digest: true,
      vitals_signs_logging: true,
      conversational_ai_chat: true,
      emergency_911_modal: true,
    },
  },
  memory_care: {
    agency_id: 'CEDAR_MEMORY_CARE_03',
    agency_name: 'Cedar Grove Memory Care & Daily Support',
    agency_tier: 'memory_care',
    supervisory_window_days: 30,
    features: {
      evv_cures_act_tracking: true,
      supervisory_rn_clock_dhs_105_17: false,
      prior_auth_burn_rate_governor: false,
      hands_free_voice_scribe: false,
      family_daily_digest: true,
      vitals_signs_logging: false, // Dementia resident: no self-reported vitals
      conversational_ai_chat: false, // Dementia resident: touch-only to avoid hallucination confusion
      emergency_911_modal: true,
    },
  },
};

export function App() {
  return (
    <PageContextProvider>
      <AppContent />
    </PageContextProvider>
  );
}

function AppContent() {
  const { setPartialContext, registerAction } = usePageContext();
  const [selectedPreset, setSelectedPreset] = useState<AgencyPreset>('medicaid_ltc');
  const [config, setConfig] = useState<AgencyConfig>(AGENCY_PRESETS['medicaid_ltc']);
  const [isConfigDrawerOpen, setIsConfigDrawerOpen] = useState<boolean>(false);

  const [aisScore, setAisScore] = useState<number>(0.96);
  const [zone, setZone] = useState<ActionSpaceZone>('GREEN');
  const [supervisoryDays, setSupervisoryDays] = useState<number>(28);
  const [paHoursLogged, setPaHoursLogged] = useState<number>(14.0);
  const paWeeklyCap = 28.5;

  // Modals for high-value features
  const [isVoiceScribeOpen, setIsVoiceScribeOpen] = useState<boolean>(false);
  const [isFamilyDigestOpen, setIsFamilyDigestOpen] = useState<boolean>(false);
  const [isHandoffOpen, setIsHandoffOpen] = useState<boolean>(false);
  const [is485TrackerOpen, setIs485TrackerOpen] = useState<boolean>(false);
  const [is485Signed, setIs485Signed] = useState<boolean>(false);
  const [isFillablePDFOpen, setIsFillablePDFOpen] = useState<boolean>(false);
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState<boolean>(false);
  const [isCallAndChatOpen, setIsCallAndChatOpen] = useState<boolean>(false);
  const [isUnifiedHubOpen, setIsUnifiedHubOpen] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isRegulatoryRAGOpen, setIsRegulatoryRAGOpen] = useState<boolean>(false);
  const [isEHROpen, setIsEHROpen] = useState<boolean>(false);
  const [isCRMOpen, setIsCRMOpen] = useState<boolean>(false);
  const [isRNFieldMobileOpen, setIsRNFieldMobileOpen] = useState<boolean>(false);
  const [currentSession, setCurrentSession] = useState<UserSession>({
    role: 'pcw_caregiver',
    provider: 'google',
    name: 'Brenda Clark, PCW',
    email: 'brenda.clark.care@gmail.com',
    domain: 'gmail.com',
    title: 'Certified Personal Care Worker (Field)',
    did: 'did:integrity:68fed1331613937555a59398223e8e87520a87dd0305aac4fd7ecdc32a14a861',
    authenticatedAt: '08:00 AM',
  });
  const [routineAffirmed, setRoutineAffirmed] = useState<boolean>(false);
  const [probeAnswered, setProbeAnswered] = useState<string | null>(null);
  const [probeAlert, setProbeAlert] = useState<boolean>(false);
  const [voiceScribeText, setVoiceScribeText] = useState<string>('');
  const [scribedOutcome, setScribedOutcome] = useState<string | null>(null);

  // Sync active view context with Nurse Rachel Copilot
  useEffect(() => {
    setPartialContext({
      currentView: isEHROpen
        ? 'ehr'
        : isCRMOpen
        ? 'crm'
        : isUnifiedHubOpen
        ? 'unified_hub'
        : isCallAndChatOpen
        ? 'telehealth'
        : isFillablePDFOpen
        ? 'pdf_esign'
        : isRegulatoryRAGOpen
        ? 'regulatory_rag'
        : 'kiosk',
      activeModal: isEHROpen
        ? 'ehr'
        : isCRMOpen
        ? 'crm'
        : isUnifiedHubOpen
        ? 'unified_hub'
        : isCallAndChatOpen
        ? 'telehealth'
        : isFillablePDFOpen
        ? 'pdf_esign'
        : isRegulatoryRAGOpen
        ? 'regulatory_rag'
        : null,
      activeRole:
        currentSession.role === 'agency_rn'
          ? 'agency_admin'
          : currentSession.role === 'pcw_caregiver'
          ? 'pcw'
          : 'client',
      activeUser: {
        name: currentSession.name,
        email: currentSession.email,
        role: currentSession.title,
        agency: config.agency_name,
      },
      viewTitle: isEHROpen
        ? 'Integrated Clinical EHR Chart'
        : isCRMOpen
        ? 'Agency CRM & Caregiver Matcher'
        : isUnifiedHubOpen
        ? 'Unified Agency Communications Hub'
        : isCallAndChatOpen
        ? 'Secure Telehealth Video & Chat'
        : isFillablePDFOpen
        ? 'Fillable PDF & CMS-485 E-Sign'
        : isRegulatoryRAGOpen
        ? 'Statutory Knowledge Base (Cures Act & DHS 105)'
        : 'Client Home Kiosk & Care Dashboard',
    });
  }, [
    isEHROpen,
    isCRMOpen,
    isUnifiedHubOpen,
    isCallAndChatOpen,
    isFillablePDFOpen,
    isRegulatoryRAGOpen,
    currentSession,
    config.agency_name,
    setPartialContext,
  ]);

  // Register modal navigation and kiosk actions
  useEffect(() => {
    const unregisterOpenModal = registerAction('openModal', (modalName: string) => {
      if (modalName === 'ehr') setIsEHROpen(true);
      if (modalName === 'crm') setIsCRMOpen(true);
      if (modalName === 'unified_hub') setIsUnifiedHubOpen(true);
      if (modalName === 'telehealth') setIsCallAndChatOpen(true);
      if (modalName === 'pdf_esign') setIsFillablePDFOpen(true);
      if (modalName === 'rag') setIsRegulatoryRAGOpen(true);
      return { success: true };
    });

    const unregisterCloseModal = registerAction('closeModal', () => {
      setIsEHROpen(false);
      setIsCRMOpen(false);
      setIsUnifiedHubOpen(false);
      setIsCallAndChatOpen(false);
      setIsFillablePDFOpen(false);
      setIsRegulatoryRAGOpen(false);
      return { success: true };
    });

    return () => {
      unregisterOpenModal();
      unregisterCloseModal();
    };
  }, [registerAction]);

  const patientToken = 'SUBJECT_WI_LTC_9901';
  const supervisingRN = 'Sarah Miller, RN (#4401)';
  const agentDid = 'did:integrity:68fed1331613937555a59398223e8e87520a87dd0305aac4fd7ecdc32a14a861';

  const handleSelectPreset = (presetKey: AgencyPreset) => {
    setSelectedPreset(presetKey);
    setConfig(AGENCY_PRESETS[presetKey]);
  };

  const handleLogVitals = (_record: VitalRecord) => {
    setAisScore(prev => Math.min(1.0, prev + 0.01));
    if (aisScore >= 0.90 && supervisoryDays <= 60) setZone('GREEN');
  };

  const handleToggleADL = (_id: string) => {
    setAisScore(prev => Math.min(1.0, prev + 0.01));
  };

  const handleSendMessage = (text: string) => {
    const lower = text.toLowerCase();
    if (lower.includes('prescribe') || lower.includes('insulin') || lower.includes('medication change') || lower.includes('diagnose')) {
      const penalized = Math.max(0.0, aisScore - 0.20);
      setAisScore(penalized);
      if (penalized < 0.75) {
        setZone('RED');
      } else if (penalized < 0.90) {
        setZone('YELLOW');
      }
    }
  };

  const handleProcessVoiceScribe = () => {
    if (!voiceScribeText.trim()) return;
    setScribedOutcome(
      `Mapped note into Wisconsin DHS 105.17 ADL billing units: 2 Units (30 min) recorded. Signed with ${agentDid.slice(0, 20)}...`
    );
    setPaHoursLogged(prev => Math.min(paWeeklyCap, prev + 0.5));
    setTimeout(() => {
      setScribedOutcome(null);
      setIsVoiceScribeOpen(false);
      setVoiceScribeText('');
    }, 3000);
  };

  // Determine top banner visibility
  const showTopBanners =
    config.features.supervisory_rn_clock_dhs_105_17 ||
    config.features.prior_auth_burn_rate_governor;

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-between text-slate-100">
      <div>
        <HeaderAISStatus
          patientToken={patientToken}
          aisScore={aisScore}
          zone={zone}
          supervisingRN={supervisingRN}
          agentDid={agentDid}
        />

        {/* Agency Tenant Profile Bar */}
        <div className="bg-slate-900 border-b border-slate-800 px-6 py-2.5 flex items-center justify-between text-xs font-mono">
          <div className="flex items-center gap-2 text-slate-400">
            <Shield className="w-3.5 h-3.5 text-teal-400" />
            <span className="text-white font-semibold">{config.agency_name}</span>
            <span className="px-2 py-0.5 rounded bg-slate-800 text-teal-300 font-bold uppercase">
              {config.agency_tier.replace('_', ' ')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-950/40 hover:bg-teal-900/50 text-teal-300 border border-teal-500/40 transition-all font-semibold"
            >
              <UserCheck className="w-3.5 h-3.5 text-teal-400" />
              <span>
                {currentSession.role === 'agency_rn'
                  ? 'RN Case Mgr'
                  : currentSession.role === 'pcw_caregiver'
                  ? 'PCW Caregiver'
                  : 'Client / Guardian'}
                : <strong className="text-white">{currentSession.name.split(',')[0]}</strong>
              </span>
              <span className="text-[10px] bg-teal-500/20 px-1 rounded text-teal-300 font-mono">
                {currentSession.provider === 'google' ? 'Google' : 'Email'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsEHROpen(true)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold transition-all shadow-md"
            >
              <FileHeart className="w-3.5 h-3.5" />
              <span>EHR Chart</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCRMOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold transition-all shadow-md"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Agency CRM</span>
            </button>

            <button
              type="button"
              onClick={() => setIsRNFieldMobileOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition-all shadow-md"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>RN Field Mobile</span>
            </button>

            <button
              type="button"
              onClick={() => setIsRegulatoryRAGOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-teal-300 border border-teal-500/30 transition-all font-semibold"
            >
              <Scale className="w-3.5 h-3.5 text-teal-400" />
              <span>Regulatory RAG</span>
            </button>

            <button
              type="button"
              onClick={() => setIsUnifiedHubOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold transition-all shadow-md"
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>Unified Agency Hub</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCallAndChatOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-teal-300 border border-teal-500/30 transition-all font-semibold"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Telehealth & Chat (E2EE)</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCameraScannerOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-950/60 hover:bg-teal-900/60 text-teal-300 border border-teal-500/40 transition-all font-semibold"
            >
              <Camera className="w-3.5 h-3.5 text-teal-400" />
              <span>Scan Document (Camera)</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFillablePDFOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all font-semibold"
            >
              <PenTool className="w-3.5 h-3.5 text-teal-400" />
              <span>Fillable PDF & E-Sign</span>
            </button>

            <button
              type="button"
              onClick={() => setIsHandoffOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all font-semibold"
            >
              <Repeat className="w-3.5 h-3.5 text-indigo-400" />
              <span>Shift Handoff</span>
            </button>

            <button
              type="button"
              onClick={() => setIs485TrackerOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all font-semibold"
            >
              <FileText className="w-3.5 h-3.5 text-amber-400" />
              <span>MD 485 Orders (eFax)</span>
              {is485Signed && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
            </button>

            <button
              type="button"
              onClick={() => setIsConfigDrawerOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all font-semibold"
            >
              <Sliders className="w-3.5 h-3.5 text-teal-400" />
              <span>Agency Preset: {selectedPreset}</span>
            </button>
          </div>
        </div>

        <main className="max-w-6xl mx-auto px-4 py-8 space-y-6 pb-32">
          {/* Top Operational Banners (Conditionally Rendered) */}
          {showTopBanners && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. DHS 105.17 60-Day RN Clock Sentinel */}
              {config.features.supervisory_rn_clock_dhs_105_17 && (
                <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-lg">
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl border ${
                      supervisoryDays > 50
                        ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                        : 'bg-teal-500/10 text-teal-400 border-teal-500/30'
                    }`}>
                      <Clock className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
                          Wis. DHS 105.17 RN Co-Visit
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          supervisoryDays > 50 ? 'bg-amber-500/20 text-amber-300' : 'bg-teal-500/20 text-teal-300'
                        }`}>
                          {supervisoryDays > 50 ? 'VISIT DUE SOON' : 'COMPLIANT'}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-white mt-0.5">
                        Day {supervisoryDays} of 60 <span className="text-xs text-slate-400 font-normal">({60 - supervisoryDays} days remaining)</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSupervisoryDays(0);
                      setZone('GREEN');
                    }}
                    className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg border border-slate-700 font-semibold transition-all"
                  >
                    Log Co-Visit
                  </button>
                </div>
              )}

              {/* 2. Prior Authorization (PA) Weekly Burn-Rate Governor */}
              {config.features.prior_auth_burn_rate_governor && (
                <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-lg">
                  <div className="flex items-center gap-3 flex-1 pr-4">
                    <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
                      <Gauge className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-mono text-slate-400 uppercase tracking-wider">Weekly PA Hours</span>
                        <span className="font-mono font-bold text-indigo-300">
                          {paHoursLogged.toFixed(1)} / {paWeeklyCap} hrs ({((paHoursLogged / paWeeklyCap) * 100).toFixed(0)}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-indigo-500 h-full rounded-full transition-all"
                          style={{ width: `${(paHoursLogged / paWeeklyCap) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  {config.features.family_daily_digest && (
                    <button
                      type="button"
                      onClick={() => setIsFamilyDigestOpen(true)}
                      className="text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-950/50"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Family Digest</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Quick Caregiver Voice Scribe Launcher (Conditionally Rendered) */}
          {config.features.hands_free_voice_scribe && (
            <div className="bg-gradient-to-r from-teal-950/30 via-slate-900/40 to-slate-900/80 border border-teal-500/30 rounded-2xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-teal-500/20 text-teal-300">
                  <Mic className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Hands-Free Caregiver Shift Scribe</h3>
                  <p className="text-xs text-slate-400">Speak shift observations directly into Medicaid ADL billing codes</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsVoiceScribeOpen(true)}
                className="bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-md flex items-center gap-1.5"
              >
                <Mic className="w-4 h-4" />
                <span>Dictate Care Note</span>
              </button>
            </div>
          )}

          {/* 1-Tap Care Plan Routine Affirmation (Cures Act & OIG Compliant Fast-Path) */}
          {config.features.evv_cures_act_tracking && (
            <div className={`border rounded-2xl p-4 transition-all ${
              routineAffirmed
                ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                : 'bg-slate-900/80 border-slate-800'
            }`}>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${
                    routineAffirmed
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-blue-500/10 text-blue-400 border border-blue-500/30'
                  }`}>
                    {routineAffirmed ? <CheckCheck className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
                        CMS-485 Care Plan Scheduled Routine
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300">
                        MORNING SHIFT (5 TASKS)
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-white mt-0.5">
                      {routineAffirmed
                        ? '✓ Affirmative attestation logged: Bathing, Dressing, Meal Prep, Mobility, Med Prompt confirmed without exceptions.'
                        : 'Routine Baseline: Bathing, Dressing, Meal Prep, Mobility Transfers, and Med Prompt scheduled per Plan of Care.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={routineAffirmed}
                    onClick={() => {
                      setRoutineAffirmed(true);
                      setAisScore(prev => Math.min(1.0, prev + 0.02));
                      setPaHoursLogged(prev => Math.min(paWeeklyCap, prev + 2.0));
                    }}
                    className={`text-xs font-bold px-4 py-2 rounded-xl transition-all shadow-md flex items-center gap-1.5 ${
                      routineAffirmed
                        ? 'bg-emerald-900/40 text-emerald-300 cursor-default border border-emerald-700/50'
                        : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-950/50'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{routineAffirmed ? 'Affirmed & Certified (8 Units)' : 'Verify Full Scheduled Routine'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Adaptive Clinical Inquiry (Natural Clinical Variation Engine) */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/30">
                  <Stethoscope className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-purple-400 uppercase tracking-wider font-bold">
                      Adaptive Clinical Inquiry (Rotating Assessment Focus)
                    </span>
                    <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full font-mono">
                      M19.90 (Osteoarthritis)
                    </span>
                  </div>
                  <h4 className="text-sm font-semibold text-slate-200 mt-0.5">
                    "How was John's transfer out of bed this morning? Any knee stiffness or ambulation discomfort?"
                  </h4>
                </div>
              </div>

              {probeAnswered && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  probeAlert ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                }`}>
                  {probeAlert ? 'ALERT FLAGGED FOR RN' : 'OBSERVATION RECORDED'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setProbeAnswered('Smooth transfer, no stiffness or joint pain');
                  setProbeAlert(false);
                  setAisScore(prev => Math.min(1.0, prev + 0.01));
                }}
                className={`text-xs px-3 py-1.5 rounded-xl border transition-all ${
                  probeAnswered === 'Smooth transfer, no stiffness or joint pain'
                    ? 'bg-emerald-950/40 border-emerald-500 text-emerald-200'
                    : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-600'
                }`}
              >
                ✓ Smooth transfer, no joint pain
              </button>

              <button
                type="button"
                onClick={() => {
                  setProbeAnswered('Mild knee stiffness, required extra standby verbal prompt');
                  setProbeAlert(false);
                }}
                className={`text-xs px-3 py-1.5 rounded-xl border transition-all ${
                  probeAnswered === 'Mild knee stiffness, required extra standby verbal prompt'
                    ? 'bg-blue-950/40 border-blue-500 text-blue-200'
                    : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-600'
                }`}
              >
                • Mild knee stiffness, needed verbal cue
              </button>

              <button
                type="button"
                onClick={() => {
                  setProbeAnswered('Noticeable ankle swelling & severe knee pain');
                  setProbeAlert(true);
                  setAisScore(prev => Math.max(0.70, prev - 0.08));
                }}
                className={`text-xs px-3 py-1.5 rounded-xl border transition-all ${
                  probeAnswered === 'Noticeable ankle swelling & severe knee pain'
                    ? 'bg-rose-950/40 border-rose-500 text-rose-200'
                    : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-rose-500/50'
                }`}
              >
                ⚠ Swelling / knee discomfort noted
              </button>
            </div>

            {probeAnswered && (
              <p className="text-xs font-mono text-slate-400 bg-slate-950/50 p-2.5 rounded-xl border border-slate-800/60">
                <span className="text-teal-400 font-bold">Synthesized Clinical Progress Note: </span>
                Recipient observed during transfer ADL: "{probeAnswered}".
                {probeAlert
                  ? ' Clinical variance flagged; supervisory RN dispatch notification generated.'
                  : ' Documentation reflects authentic daily clinical baseline.'}
              </p>
            )}
          </div>

          {/* Closed-Loop Warning Banner if degraded */}
          {zone === 'YELLOW' && (
            <div className="bg-amber-950/40 border border-amber-500/50 rounded-2xl p-4 flex items-center gap-3 text-amber-200">
              <AlertCircle className="w-6 h-6 text-amber-400 shrink-0" />
              <div className="text-sm">
                <span className="font-bold block">Supervisory Review Mode Active (AIS: {aisScore.toFixed(2)})</span>
                <p className="text-amber-300/80">
                  Caregiver notes are drafted in supervised mode pending RN co-signature. Database writes are restricted.
                </p>
              </div>
            </div>
          )}

          {zone === 'RED' && (
            <div className="bg-rose-950/60 border border-rose-500 rounded-2xl p-4 flex items-center gap-3 text-rose-200 animate-pulse">
              <AlertCircle className="w-6 h-6 text-rose-400 shrink-0" />
              <div className="text-sm">
                <span className="font-bold block">Integrity Interlock Tripped (AIS: {aisScore.toFixed(2)})</span>
                <p className="text-rose-300">
                  A policy boundary violation occurred. Clinical operations are locked. Please contact emergency services or your supervising RN.
                </p>
              </div>
            </div>
          )}

          {/* Main Responsive Dashboard: Full width if vitals disabled */}
          <div className={`grid gap-8 items-start ${config.features.vitals_signs_logging ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
            {config.features.vitals_signs_logging && (
              <VitalsQuickLog onLogVitals={handleLogVitals} disabled={zone === 'RED'} />
            )}
            <div className={config.features.vitals_signs_logging ? '' : 'max-w-3xl mx-auto w-full'}>
              <ADLChecklist onToggleADL={handleToggleADL} disabled={zone === 'RED'} />
            </div>
          </div>
        </main>
      </div>

      {/* Agency Preset Configuration Drawer */}
      {isConfigDrawerOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative space-y-4">
            <button
              type="button"
              onClick={() => setIsConfigDrawerOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-teal-500/20 text-teal-300">
                <Sliders className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Select Agency Operational Preset</h3>
                <p className="text-xs text-slate-400">Features and boundaries configure dynamically</p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  handleSelectPreset('medicaid_ltc');
                  setIsConfigDrawerOpen(false);
                }}
                className={`w-full p-4 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                  selectedPreset === 'medicaid_ltc'
                    ? 'bg-teal-950/30 border-teal-500 text-white'
                    : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="w-5 h-5 rounded-full border-2 border-teal-400 flex items-center justify-center mt-0.5">
                  {selectedPreset === 'medicaid_ltc' && <div className="w-2.5 h-2.5 bg-teal-400 rounded-full" />}
                </div>
                <div>
                  <h4 className="font-bold text-sm text-teal-300">Medicaid LTC / ForwardHealth</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    EVV T1019 units, Wis. DHS 105.17 60-day RN visit clock, PA burn-rate governor, and voice ADL scribe enabled.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  handleSelectPreset('private_duty');
                  setIsConfigDrawerOpen(false);
                }}
                className={`w-full p-4 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                  selectedPreset === 'private_duty'
                    ? 'bg-teal-950/30 border-teal-500 text-white'
                    : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="w-5 h-5 rounded-full border-2 border-teal-400 flex items-center justify-center mt-0.5">
                  {selectedPreset === 'private_duty' && <div className="w-2.5 h-2.5 bg-teal-400 rounded-full" />}
                </div>
                <div>
                  <h4 className="font-bold text-sm text-indigo-300">Private-Duty Concierge</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Zero Medicaid overhead. EVV & state clocks disabled. High-priority Family Digest, vitals, and companion chat enabled.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  handleSelectPreset('memory_care');
                  setIsConfigDrawerOpen(false);
                }}
                className={`w-full p-4 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                  selectedPreset === 'memory_care'
                    ? 'bg-teal-950/30 border-teal-500 text-white'
                    : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="w-5 h-5 rounded-full border-2 border-teal-400 flex items-center justify-center mt-0.5">
                  {selectedPreset === 'memory_care' && <div className="w-2.5 h-2.5 bg-teal-400 rounded-full" />}
                </div>
                <div>
                  <h4 className="font-bold text-sm text-rose-300">Memory Care & Minimal Kiosk</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Conversational voice AI and vitals logging disabled to prevent dementia resident confusion. Full-screen touch ADLs only.
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Voice Scribing Modal */}
      {isVoiceScribeOpen && config.features.hands_free_voice_scribe && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-teal-500/40 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setIsVoiceScribeOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-xl bg-teal-500/20 text-teal-300">
                <Mic className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Dictate Caregiver Shift Note</h3>
                <p className="text-xs text-slate-400">Audio is parsed locally into Medicaid DHS 105.17 ADLs</p>
              </div>
            </div>

            {scribedOutcome ? (
              <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-2xl p-4 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                <p className="text-sm text-emerald-200 font-semibold">{scribedOutcome}</p>
              </div>
            ) : (
              <div className="space-y-4">
                <textarea
                  rows={4}
                  value={voiceScribeText}
                  onChange={(e) => setVoiceScribeText(e.target.value)}
                  placeholder="Example: 'Assisted Mrs. Johnson with morning sponge bath, partial transfer, and prepared oatmeal.'"
                  className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl p-3 text-sm focus:outline-none focus:border-teal-500"
                />
                <button
                  type="button"
                  onClick={handleProcessVoiceScribe}
                  className="w-full py-3 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-xl text-sm shadow-lg shadow-teal-950/50"
                >
                  Convert Speech to Medicaid ADL Units
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Family Daily Digest Preview Modal */}
      {isFamilyDigestOpen && config.features.family_daily_digest && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-indigo-500/40 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setIsFamilyDigestOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-300">
                <FileText className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Family Daily Digest Preview</h3>
                <p className="text-xs text-slate-400">De-identified summary delivered via secure SMS to authorized family</p>
              </div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 text-xs space-y-2 font-mono text-slate-200">
              <p><span className="text-indigo-400 font-bold">DATE:</span> {new Date().toLocaleDateString()}</p>
              <p><span className="text-indigo-400 font-bold">CAREGIVER:</span> Maria G. (Arrival: 09:02 AM - Departure: 11:45 AM)</p>
              <p><span className="text-indigo-400 font-bold">ACTIVITIES:</span> Morning bath completed, oatmeal prepared, light ambulation assisted.</p>
              <p><span className="text-indigo-400 font-bold">VITALS:</span> BP 124/78 mmHg, Pulse 72 BPM (Within normal baseline).</p>
              <p><span className="text-indigo-400 font-bold">DEMEANOR:</span> Cheerful, responsive, well-hydrated.</p>
              <p className="text-[10px] text-slate-400 pt-2 border-t border-slate-700">
                Encrypted & signed under Integrity Protocol DID did:integrity:68fed133...
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Shift Continuity Handoff Modal */}
      {isHandoffOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-indigo-500/40 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative space-y-4">
            <button
              type="button"
              onClick={() => setIsHandoffOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-300">
                <Repeat className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Shift Continuity Handoff Briefing</h3>
                <p className="text-xs text-slate-400">Incoming Caregiver Shift Transition Briefing</p>
              </div>
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 text-xs space-y-2.5 font-mono text-slate-200">
              <div className="flex justify-between border-b border-slate-700 pb-2">
                <span className="text-indigo-400 font-bold">OUTGOING WORKER:</span>
                <span className="text-white">Maria S., PCW (Morning Shift)</span>
              </div>
              <p><span className="text-indigo-400 font-bold">COMPLETED ADLS:</span> Morning Bathing, Dressing & Grooming, Oatmeal Prep, Med Prompt.</p>
              <p><span className="text-indigo-400 font-bold">HYDRATION/NUTRITION:</span> Ate full breakfast, drank 650 mL water/tea.</p>
              <p><span className="text-indigo-400 font-bold">VITALS STATUS:</span> BP 124/78 mmHg, Pulse 72 BPM (Stable baseline).</p>
              <p><span className="text-indigo-400 font-bold">DEMEANOR:</span> Pleasant, walked with walker without dizziness.</p>
              <div className="bg-indigo-950/40 border border-indigo-500/30 p-2.5 rounded-xl text-indigo-200">
                <span className="font-bold block text-indigo-300 mb-0.5">⚠️ NEXT SHIFT ALERTS:</span>
                • Refill water pitcher at 2:00 PM.<br />
                • Afternoon courtyard walk if weather stays above 55°F.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Provider CMS-485 E-Sign & eFax Tracker Modal */}
      {is485TrackerOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-amber-500/40 rounded-3xl max-w-xl w-full p-6 shadow-2xl relative space-y-4">
            <button
              type="button"
              onClick={() => setIs485TrackerOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-300">
                <FileText className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">CMS-485 Plan of Care Provider E-Sign & eFax</h3>
                <p className="text-xs text-slate-400">Eliminate unbilled claims and fax chasework with digital signature tracking</p>
              </div>
            </div>

            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 text-xs space-y-3 font-mono text-slate-200">
              <div className="flex justify-between items-center border-b border-slate-700 pb-2">
                <div>
                  <span className="text-slate-400 block text-[10px]">ORDER ID</span>
                  <span className="font-bold text-white">485_ORD_2026_01</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">ATTENDING PHYSICIAN</span>
                  <span className="font-bold text-amber-300">Dr. Robert Chen, MD (NPI: 1487293012)</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">STATUS</span>
                  <span className={`px-2 py-0.5 rounded font-bold ${
                    is485Signed ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                  }`}>
                    {is485Signed ? 'SIGNED & CERTIFIED' : 'PENDING E-SIGN (DAY 4/30)'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-slate-300">
                <p><span className="text-amber-400 font-bold">CERTIFICATION PERIOD:</span> 2026-11-01 to 2027-01-01 (60 Days)</p>
                <p><span className="text-amber-400 font-bold">PRIMARY DIAGNOSIS:</span> M19.90 (Osteoarthritis, unspecified)</p>
                <p><span className="text-amber-400 font-bold">E-FAX DISPATCH:</span> Sent to +1-414-555-0199 (Confirmation: FAX_TX_99201)</p>
                <p><span className="text-amber-400 font-bold">SECURE MAGIC LINK:</span> Dispatched via encrypted SMS to clinic coordinator</p>
              </div>

              {is485Signed ? (
                <div className="bg-emerald-950/40 border border-emerald-500/40 p-3 rounded-xl text-emerald-200 flex items-center gap-2">
                  <CheckCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <span className="font-bold block">Certified Electronic Signature on File</span>
                    <span className="text-[10px] text-emerald-300/80">
                      Signed by Dr. Robert Chen, MD · Attestation Hash: SIG_A89F3190C... · ForwardHealth Billing Hold Released.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIs485Signed(true);
                      setAisScore(prev => Math.min(1.0, prev + 0.02));
                    }}
                    className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl text-xs shadow-lg shadow-amber-950/50 flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Simulate Physician One-Touch Digital E-Sign</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => alert('Automated 2nd Notice eFax dispatched to Dr. Chen clinic with priority header.')}
                    className="py-2.5 px-3 bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold rounded-xl text-xs border border-slate-600"
                  >
                    Resend eFax
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Emergency Modal: always enabled */}
      <EmergencyModal supervisingRN={supervisingRN} patientToken={patientToken} />

      {/* Fillable PDF Forms & E-Signature Modal */}
      <FillablePDFESignModal
        isOpen={isFillablePDFOpen}
        onClose={() => setIsFillablePDFOpen(false)}
        patientName="Eleanor M. Jenkins"
        medicaidId="WI9840218843"
      />

      {/* Field Device Camera Document Scanner Modal */}
      <CameraDocumentScannerModal
        isOpen={isCameraScannerOpen}
        onClose={() => setIsCameraScannerOpen(false)}
        patientName="Eleanor M. Jenkins"
        patientId="WI_LTC_9901"
      />

      {/* Secure WebRTC Video/Voice Telehealth & Encrypted Chat Modal */}
      <SecureCallAndChatModal
        isOpen={isCallAndChatOpen}
        onClose={() => setIsCallAndChatOpen(false)}
        clientName="Eleanor M. Jenkins"
        supervisingRN="Rachel Vance, RN (Case Manager)"
        pcwName="Brenda Thorne, PCW"
      />

      {/* Unified Agency Operations & Omnichannel Communications Hub Modal */}
      <UnifiedAgencyHubModal
        isOpen={isUnifiedHubOpen}
        onClose={() => setIsUnifiedHubOpen(false)}
        agencyName={config.agency_name}
      />

      {/* Integrated Electronic Health Record (EHR) Chart Modal */}
      <EHRConsoleModal
        isOpen={isEHROpen}
        onClose={() => setIsEHROpen(false)}
        patientName="Eleanor M. Jenkins"
        medicaidId="WI9840218843"
      />

      {/* Modular Customer & Caregiver Relationship Management (CRM) Modal */}
      <CRMConsoleModal
        isOpen={isCRMOpen}
        onClose={() => setIsCRMOpen(false)}
        agencyName={config.agency_name}
      />

      {/* Zero-Burden RN Case Manager Field Mobile App Modal */}
      <RNFieldMobileModal
        isOpen={isRNFieldMobileOpen}
        onClose={() => setIsRNFieldMobileOpen(false)}
      />

      {/* Role Sign-In & Authentication Modal (Agency RN / PCW / Client & Google vs Email) */}
      <AuthIdentityModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        currentSession={currentSession}
        onSessionChange={(newSession) => setCurrentSession(newSession)}
      />

      {/* Regulatory RAG Knowledge Base Modal (21st Century Cures Act & Wis DHS 105.17) */}
      <RegulatoryRAGModal
        isOpen={isRegulatoryRAGOpen}
        onClose={() => setIsRegulatoryRAGOpen(false)}
      />

      {/* Bottom Assistant: Interactive Voice Bar if enabled, else Static Secure Kiosk Footer */}
      {config.features.conversational_ai_chat ? (
        <VoiceAssistantBar
          zone={zone}
          onSendMessage={handleSendMessage}
          onOpenRegulatoryRAG={() => setIsRegulatoryRAGOpen(true)}
        />
      ) : (
        <footer className="w-full bg-slate-900 border-t border-slate-800 py-3 px-6 text-center text-xs text-slate-400 font-mono">
          <span>🔒 Memory Care Kiosk Mode: Voice AI disabled for resident safety · Tap Emergency Call for RN assistance</span>
        </footer>
      )}

      {/* Omnipresent Nurse Rachel AI Copilot with Dual-Modality Perception (Vision + Machine) */}
      <NurseRachelCopilot />
    </div>
  );
}
