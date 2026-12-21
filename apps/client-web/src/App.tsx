import { useState, useEffect, useRef } from 'react';
import { HeaderAISStatus } from './components/HeaderAISStatus';
import { VitalsQuickLog, VitalsSaveState } from './components/VitalsQuickLog';
import { ADLChecklist } from './components/ADLChecklist';
import { VoiceAssistantBar } from './components/VoiceAssistantBar';
import { EmergencyModal } from './components/EmergencyModal';
import { FillablePDFESignModal } from './components/FillablePDFESignModal';
import { CameraDocumentScannerModal } from './components/CameraDocumentScannerModal';
import { SecureCallAndChatModal } from './components/SecureCallAndChatModal';
import { UnifiedAgencyHubModal } from './components/UnifiedAgencyHubModal';
import { UserSession } from './components/AuthIdentityModal';
import { RegulatoryRAGModal } from './components/RegulatoryRAGModal';
import { EHRConsoleModal } from './components/EHRConsoleModal';
import { CRMConsoleModal } from './components/CRMConsoleModal';
import { RNFieldMobileModal } from './components/RNFieldMobileModal';
import { NurseRachelCopilot } from './components/NurseRachelCopilot';
import { CaregiverIdentityBar } from './components/CaregiverIdentityBar';
import { OfflineQueuePanel } from './components/OfflineQueuePanel';
import { PcwEvvCard } from './components/PcwEvvCard';
import { KioskBlocked, KioskLoading } from './components/KioskAccessGate';
import { PageContextProvider, usePageContext } from './context/PageContext';
import { ActionSpaceZone, AgencyConfig, AgencyPreset, VitalRecord } from './types/clinical';
import { getClientById } from './data/clients';
import { getFamilyLockedClientId, useClinicalClients } from './hooks/useClinicalClients';
import { useCaregiverIdentity } from './hooks/useCaregiverIdentity';
import { submitVitals } from './services/mutations';
import { resetAgentSession } from './services/nurseRachelAgent';
import type { ApiAuthUser } from './services/clinicalApi';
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
  LayoutDashboard,
  ChevronLeft,
  ChevronRight,
  Lock,
  Search,
  ArrowLeft,
} from 'lucide-react';

type ActiveWorkspaceView =
  | 'workspace'
  | 'ehr'
  | 'rn_mobile'
  | 'handoff'
  | 'orders_485'
  | 'pdf_esign'
  | 'camera_scanner'
  | 'family_digest'
  | 'telehealth'
  | 'unified_hub'
  | 'crm'
  | 'rag';

const VALID_VIEWS = new Set<ActiveWorkspaceView>([
  'workspace',
  'ehr',
  'rn_mobile',
  'handoff',
  'orders_485',
  'pdf_esign',
  'camera_scanner',
  'family_digest',
  'telehealth',
  'unified_hub',
  'crm',
  'rag',
]);

function allowedViewsForRole(role: UserSession['role']): Set<ActiveWorkspaceView> {
  if (role === 'agency_rn') {
    return VALID_VIEWS;
  }
  if (role === 'pcw_caregiver') {
    return new Set<ActiveWorkspaceView>([
      'workspace',
      'ehr',
      'handoff',
      'pdf_esign',
      'camera_scanner',
      'family_digest',
      'telehealth',
      'rag',
    ]);
  }
  return new Set<ActiveWorkspaceView>([
    'workspace',
    'pdf_esign',
    'family_digest',
    'telehealth',
    'camera_scanner',
    'rag',
  ]);
}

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
      <KioskGate />
    </PageContextProvider>
  );
}

/**
 * Identity gate: the kiosk only renders when /api/auth/me resolves a caregiver.
 * No hardcoded persona is ever used as a fallback.
 */
function KioskGate() {
  const identity = useCaregiverIdentity();
  if (identity.status === 'loading') return <KioskLoading />;
  if (identity.status !== 'authenticated' || !identity.user || !identity.session) {
    return <KioskBlocked identity={identity} />;
  }
  return <AppContent initialSession={identity.session} operator={identity.user} />;
}

interface AppContentProps {
  initialSession: UserSession;
  operator: ApiAuthUser;
}

function AppContent({ initialSession, operator }: AppContentProps) {
  const { setPartialContext, registerAction } = usePageContext();
  const [selectedPreset, setSelectedPreset] = useState<AgencyPreset>('medicaid_ltc');
  const [config, setConfig] = useState<AgencyConfig>(AGENCY_PRESETS['medicaid_ltc']);
  const [isConfigDrawerOpen, setIsConfigDrawerOpen] = useState<boolean>(false);

  const initialParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const requestedClientId = initialParams.get('client');
  const requestedView = initialParams.get('view') as ActiveWorkspaceView | null;
  const initialView: ActiveWorkspaceView =
    requestedView && VALID_VIEWS.has(requestedView) ? requestedView : 'workspace';

  // Session identity first: role decides which clinical data is fetched.
  const [currentSession] = useState<UserSession>(initialSession);
  const isClientFamily = currentSession.role === 'client_family';
  const isAgencyRN = currentSession.role === 'agency_rn';

  // Live clinical-core roster, enriched per active client, with a labelled
  // cached/offline fallback (never presented as live).
  const [activeClientId, setActiveClientId] = useState<string>(requestedClientId ?? '');
  const {
    clients,
    source: clientDataSource,
    lastSyncedAt,
    refresh: refreshClinicalData,
  } = useClinicalClients(activeClientId, isClientFamily);
  const activeClient = getClientById(activeClientId, clients);
  const familyLockedClientId = getFamilyLockedClientId(clients);

  const [aisScore, setAisScore] = useState<number>(0.96);
  const [zone, setZone] = useState<ActionSpaceZone>('GREEN');
  const [supervisoryDays, setSupervisoryDays] = useState<number>(0);
  const [paHoursLogged, setPaHoursLogged] = useState<number>(0);
  const paWeeklyCap = activeClient.paWeeklyCap;
  const paWeeklyCapSafe = paWeeklyCap > 0 ? paWeeklyCap : 1;
  const paBurnPercent = Math.min(100, (paHoursLogged / paWeeklyCapSafe) * 100);

  // Primary clinical navigation state (inline workspace views, synced to URL)
  const [activeView, setActiveView] = useState<ActiveWorkspaceView>(initialView);
  const [navFilter, setNavFilter] = useState<string>('');

  // Transient dialogs only
  const [isVoiceScribeOpen, setIsVoiceScribeOpen] = useState<boolean>(false);
  const [is485Signed, setIs485Signed] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState<boolean>(false);
  const [routineAffirmed, setRoutineAffirmed] = useState<boolean>(false);
  const [probeAnswered, setProbeAnswered] = useState<string | null>(null);
  const [probeAlert, setProbeAlert] = useState<boolean>(false);
  const [voiceScribeText, setVoiceScribeText] = useState<string>('');
  const [scribedOutcome, setScribedOutcome] = useState<string | null>(null);

  // Keep URL query params synced with active clinical view & client scope
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('view', activeView);
    if (activeClientId) {
      url.searchParams.set('client', activeClientId);
    }
    window.history.replaceState(null, '', url.toString());
  }, [activeView, activeClientId]);

  // Adopt the first client when the URL requests an unknown/empty scope.
  useEffect(() => {
    if (clients.length === 0) return;
    if (!clients.some((client) => client.id === activeClientId)) {
      setActiveClientId(clients[0].id);
    }
  }, [clients, activeClientId]);

  // Keep local clinical counters in sync with the backend-backed client
  // record without clobbering in-session edits: the signature only changes
  // when new API data arrives.
  const clientSyncSignature = useRef<string>('');
  useEffect(() => {
    const signature = `${activeClient.id}:${activeClient.supervisoryDays}:${activeClient.paHoursLogged}:${activeClient.supervisoryStatus}`;
    if (clientSyncSignature.current === signature) return;
    clientSyncSignature.current = signature;
    setSupervisoryDays(activeClient.supervisoryDays);
    setPaHoursLogged(activeClient.paHoursLogged);
    setZone(activeClient.supervisoryStatus === 'OVERDUE_AUDIT_RISK' ? 'YELLOW' : 'GREEN');
  }, [activeClient]);

  const handleSelectClient = (clientId: string) => {
    if (isClientFamily && clientId !== familyLockedClientId) return;
    const nextClient = getClientById(clientId, clients);
    setActiveClientId(nextClient.id);
    setSupervisoryDays(nextClient.supervisoryDays);
    setPaHoursLogged(nextClient.paHoursLogged);
    setProbeAnswered(null);
    setProbeAlert(false);
    setRoutineAffirmed(false);
    setZone(nextClient.supervisoryStatus === 'OVERDUE_AUDIT_RISK' ? 'YELLOW' : 'GREEN');
    resetAgentSession();
  };

  // Sync active view, role, and client context with Nurse Rachel Copilot
  useEffect(() => {
    setPartialContext({
      currentView:
        activeView === 'ehr'
          ? 'ehr'
          : activeView === 'crm'
          ? 'crm'
          : activeView === 'unified_hub'
          ? 'unified_hub'
          : activeView === 'telehealth'
          ? 'telehealth'
          : activeView === 'pdf_esign'
          ? 'pdf_esign'
          : activeView === 'camera_scanner'
          ? 'camera_scanner'
          : activeView === 'rag'
          ? 'regulatory_rag'
          : 'kiosk',
      activeModal:
        activeView === 'ehr'
          ? 'ehr'
          : activeView === 'crm'
          ? 'crm'
          : activeView === 'unified_hub'
          ? 'unified_hub'
          : activeView === 'telehealth'
          ? 'telehealth'
          : activeView === 'pdf_esign'
          ? 'pdf_esign'
          : activeView === 'camera_scanner'
          ? 'camera_scanner'
          : activeView === 'rag'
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
      patient: {
        id: activeClient.id,
        name: activeClient.name,
        dob: activeClient.dob,
        medicaidId: activeClient.medicaidId,
        payer: activeClient.payer,
        conditions: activeClient.conditions,
        carePlanHours: activeClient.paWeeklyCap,
        dnrStatus: activeClient.dnrStatus,
        activeAlerts: activeClient.activeAlerts,
        currentVitals: activeClient.vitals,
      },
      visibleAlerts: activeClient.activeAlerts,
      viewTitle:
        activeView === 'ehr'
          ? `EHR Chart: ${activeClient.name}`
          : activeView === 'rn_mobile'
          ? `RN Field Mobile: ${activeClient.name}`
          : activeView === 'handoff'
          ? `Shift Handoff: ${activeClient.name}`
          : activeView === 'orders_485'
          ? `MD 485 Orders (eFax): ${activeClient.name}`
          : activeView === 'family_digest'
          ? `Family Digest: ${activeClient.name}`
          : activeView === 'crm'
          ? 'Agency CRM & Caregiver Matcher'
          : activeView === 'unified_hub'
          ? 'Unified Agency Communications Hub'
          : activeView === 'telehealth'
          ? 'Secure Telehealth Video & Chat'
          : activeView === 'pdf_esign'
          ? isClientFamily
            ? 'Care Plan & E-Sign'
            : 'Fillable PDF & CMS-485 E-Sign'
          : activeView === 'camera_scanner'
          ? 'Document Scanner'
          : activeView === 'rag'
          ? isClientFamily
            ? 'Client Rights & EVV Guide'
            : 'Statutory Knowledge Base (Cures Act & DHS 105)'
          : isClientFamily
          ? `My Care Dashboard: ${activeClient.name}`
          : `Shift Dashboard: ${activeClient.name}`,
    });
  }, [activeView, currentSession, config.agency_name, activeClient, isClientFamily, setPartialContext]);

  // Register navigation actions for Nurse Rachel Copilot with role guards
  useEffect(() => {
    const allowed = allowedViewsForRole(currentSession.role);

    const unregisterOpenModal = registerAction('openModal', (modalName: string) => {
      const normalized = modalName as ActiveWorkspaceView;
      if (!allowed.has(normalized)) {
        return { success: false, error: `Access restricted for role ${currentSession.role}.` };
      }
      setActiveView(normalized);
      return { success: true };
    });

    const unregisterCloseModal = registerAction('closeModal', () => {
      setActiveView('workspace');
      setIsConfigDrawerOpen(false);
      setIsVoiceScribeOpen(false);
      return { success: true };
    });

    return () => {
      unregisterOpenModal();
      unregisterCloseModal();
    };
  }, [registerAction, currentSession.role]);

  const patientToken = activeClient.subjectCode;
  const supervisingRN = activeClient.supervisingRN;
  const agentDid = 'did:integrity:68fed1331613937555a59398223e8e87520a87dd0305aac4fd7ecdc32a14a861';

  const handleSelectPreset = (presetKey: AgencyPreset) => {
    setSelectedPreset(presetKey);
    setConfig(AGENCY_PRESETS[presetKey]);
  };

  const handleLogVitals = async (record: VitalRecord): Promise<VitalsSaveState> => {
    setAisScore(prev => Math.min(1.0, prev + 0.01));
    if (aisScore >= 0.90 && supervisoryDays <= 60) setZone('GREEN');
    try {
      const result = await submitVitals(activeClient.id, record);
      return result.status === 'SENT'
        ? { status: 'SENT' }
        : { status: 'QUEUED', id: result.item?.id };
    } catch (error) {
      return {
        status: 'FAILED',
        message: error instanceof Error ? error.message : String(error),
      };
    }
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
    setPaHoursLogged(prev => (paWeeklyCap > 0 ? Math.min(paWeeklyCap, prev + 0.5) : prev + 0.5));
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

  const initials = currentSession.name
    .split(/[,\s]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const roleLabel =
    currentSession.role === 'agency_rn'
      ? 'RN Case Manager'
      : currentSession.role === 'pcw_caregiver'
      ? 'PCW Caregiver'
      : 'Client / Guardian';

  const openNavSurface = (id: ActiveWorkspaceView) => {
    setActiveView(id);
    setIsMobileNavOpen(false);
  };

  type NavItem = {
    id: ActiveWorkspaceView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeDot?: boolean;
    keywords?: string;
  };
  type NavGroup = { label: string; items: NavItem[] };

  const NAV_GROUPS: NavGroup[] = isAgencyRN
    ? [
        {
          label: 'Clinical Care',
          items: [
            { id: 'workspace', label: 'Shift Dashboard', icon: LayoutDashboard, keywords: 'home vitals adl routine overview' },
            { id: 'ehr', label: 'EHR Chart', icon: FileHeart, keywords: 'soap diagnosis meds wounds incidents chart' },
            { id: 'rn_mobile', label: 'RN Field Mobile', icon: Stethoscope, keywords: 'companion visit route supervisory' },
            { id: 'handoff', label: 'Shift Handoff', icon: Repeat, keywords: 'continuity briefing transition' },
          ],
        },
        {
          label: 'Orders & Documentation',
          items: [
            { id: 'orders_485', label: 'MD 485 Orders (eFax)', icon: FileText, badgeDot: true, keywords: 'cms-485 physician efax order sign' },
            { id: 'pdf_esign', label: 'Fillable PDF & E-Sign', icon: PenTool, keywords: 'parf pcst f-11018 f-11133 forms signature' },
            { id: 'camera_scanner', label: 'Scan Document', icon: Camera, keywords: 'ocr camera upload rx label' },
            { id: 'family_digest', label: 'Family Digest', icon: Share2, keywords: 'sms summary guardian report' },
          ],
        },
        {
          label: 'Coordination & Intake',
          items: [
            { id: 'telehealth', label: 'Telehealth & Chat', icon: Video, keywords: 'video call webrtc message encrypted' },
            { id: 'unified_hub', label: 'Unified Agency Hub', icon: Inbox, keywords: 'inbox omnichannel email phone fax' },
            { id: 'crm', label: 'Agency CRM', icon: Compass, keywords: 'referral intake lead matcher caregiver' },
          ],
        },
        {
          label: 'Compliance & Reference',
          items: [
            { id: 'rag', label: 'Regulatory RAG', icon: Scale, keywords: 'dhs 105 cures act evv statute law' },
          ],
        },
      ]
    : currentSession.role === 'pcw_caregiver'
    ? [
        {
          label: 'Clinical Care',
          items: [
            { id: 'workspace', label: 'Shift Dashboard', icon: LayoutDashboard, keywords: 'home vitals adl routine' },
            { id: 'ehr', label: 'EHR Chart', icon: FileHeart, keywords: 'chart notes meds' },
            { id: 'handoff', label: 'Shift Handoff', icon: Repeat, keywords: 'briefing transition' },
          ],
        },
        {
          label: 'Documentation',
          items: [
            { id: 'pdf_esign', label: 'Fillable PDF & E-Sign', icon: PenTool, keywords: 'forms sign' },
            { id: 'camera_scanner', label: 'Scan Document', icon: Camera, keywords: 'ocr camera' },
            { id: 'family_digest', label: 'Family Digest', icon: Share2, keywords: 'summary sms' },
          ],
        },
        {
          label: 'Support & Compliance',
          items: [
            { id: 'telehealth', label: 'Telehealth & Chat', icon: Video, keywords: 'video call chat' },
            { id: 'rag', label: 'Regulatory RAG', icon: Scale, keywords: 'dhs evv rules' },
          ],
        },
      ]
    : [
        {
          label: 'My Care',
          items: [
            { id: 'workspace', label: 'My Care Dashboard', icon: LayoutDashboard, keywords: 'home schedule vitals' },
            { id: 'pdf_esign', label: 'Care Plan & E-Sign', icon: PenTool, keywords: 'forms sign consent' },
            { id: 'family_digest', label: 'Family Digest', icon: FileText, keywords: 'summary daily' },
          ],
        },
        {
          label: 'Care Team & Rights',
          items: [
            { id: 'telehealth', label: 'Telehealth & Chat', icon: Video, keywords: 'video call rn message' },
            { id: 'camera_scanner', label: 'Scan Document', icon: Camera, keywords: 'upload document' },
            { id: 'rag', label: 'Client Rights & EVV', icon: Scale, keywords: 'rights evv privacy dhs' },
          ],
        },
      ];

  const normalizedFilter = navFilter.trim().toLowerCase();
  const visibleNavGroups = normalizedFilter
    ? NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.label.toLowerCase().includes(normalizedFilter) ||
            group.label.toLowerCase().includes(normalizedFilter) ||
            (item.keywords ?? '').toLowerCase().includes(normalizedFilter)
        ),
      })).filter((group) => group.items.length > 0)
    : NAV_GROUPS;

  const activeNavId: ActiveWorkspaceView = activeView;

  const activeNavLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((item) => item.id === activeNavId)?.label ??
    (isClientFamily ? 'My Care Dashboard' : 'Shift Dashboard');

  const openAndCloseMobileNav = (fn: () => void) => {
    fn();
    setIsMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-[#101828] flex">
      {/* Mobile Sidebar Backdrop */}
      {isMobileNavOpen && (
        <div
          className="fixed inset-0 bg-[#344054]/50 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setIsMobileNavOpen(false)}
        />
      )}

      {/* Left Navigation Sidebar (CareOS Pristine Clinical) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 lg:sticky lg:top-0 lg:h-screen flex flex-col bg-[#FCFCFD] border-r border-[#EAECF0] transition-all duration-200 ${
          isMobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${isSidebarCollapsed ? 'w-[68px]' : 'w-[252px]'}`}
      >
        {/* Brand Header */}
        <div className={`h-16 border-b border-[#EAECF0] flex items-center shrink-0 ${isSidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#EFF8FF] border border-[#D1E9FF] text-[#1570EF] flex items-center justify-center font-semibold text-xs shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            {!isSidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#101828] tracking-tight truncate">Nurse Rachel</div>
                <div className="text-[11px] text-[#667085] truncate">CareOS Clinical</div>
              </div>
            )}
          </div>
          {!isSidebarCollapsed && (
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed(true)}
              title="Collapse sidebar"
              className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded-md text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828] transition-colors shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-md text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Categorized Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4" aria-label="Clinical workspace navigation">
          {isSidebarCollapsed ? (
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed(false)}
              title="Expand sidebar"
              className="hidden lg:flex w-full h-8 items-center justify-center rounded-md text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="relative px-0.5">
              <Search className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={navFilter}
                onChange={(e) => setNavFilter(e.target.value)}
                placeholder="Filter features..."
                aria-label="Filter clinical features"
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-[#EAECF0] bg-white text-xs text-[#101828] placeholder-[#98A2B3] focus:outline-none focus:border-[#84CAFF] focus:ring-2 focus:ring-[#D1E9FF]"
              />
            </div>
          )}

          {visibleNavGroups.length === 0 ? (
            <div className="px-2.5 py-4 text-xs text-[#667085] text-center">
              No features match "{navFilter}"
            </div>
          ) : (
            visibleNavGroups.map((group, groupIdx) => (
            <div key={group.label} className="space-y-1">
              {groupIdx > 0 && <div className="border-t border-[#EAECF0] -mt-2 mb-3" />}
              {!isSidebarCollapsed && (
                <div className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-[#667085]">
                  {group.label}
                </div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeNavId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openNavSurface(item.id)}
                    title={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full h-9 flex items-center gap-2.5 rounded-lg text-[13px] transition-colors ${
                      isActive
                        ? 'font-semibold bg-[#EFF8FF] text-[#1570EF] border-l-2 border-[#1570EF]'
                        : 'font-medium text-[#344054] hover:bg-[#F9FAFB] hover:text-[#101828]'
                    } ${
                      isSidebarCollapsed
                        ? 'justify-center px-0 border-l-0 relative'
                        : 'px-2.5'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#1570EF]' : 'text-[#667085]'
                      }`}
                    />
                    {!isSidebarCollapsed && (
                      <span className="truncate flex-1 text-left">{item.label}</span>
                    )}
                    {item.badgeDot && (
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isSidebarCollapsed ? 'absolute top-2 right-2' : ''
                        } ${is485Signed ? 'bg-[#12B76A]' : 'bg-[#F79009]'}`}
                        title={
                          is485Signed
                            ? 'Signed & Certified'
                            : 'Pending Physician E-Sign'
                        }
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))
          )}
        </nav>

        {/* Sidebar Footer: Agency Preset (RN only) & User Profile */}
        <div className="border-t border-[#EAECF0] p-2.5 space-y-2 shrink-0 bg-[#FCFCFD]">
          {isAgencyRN && (
            <button
              type="button"
              onClick={() => openAndCloseMobileNav(() => setIsConfigDrawerOpen(true))}
              title={`Agency Preset: ${config.agency_name}`}
              className={`w-full flex items-center gap-2.5 rounded-lg border border-[#EAECF0] bg-white hover:bg-[#F9FAFB] transition-colors text-left ${
                isSidebarCollapsed ? 'justify-center p-2' : 'px-2.5 py-2'
              }`}
            >
              <Sliders className="w-4 h-4 text-[#1570EF] shrink-0" />
              {!isSidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-[#667085] uppercase tracking-wider truncate">
                    {config.agency_tier.replace('_', ' ')}
                  </div>
                  <div className="text-xs font-medium text-[#101828] truncate">
                    {config.agency_name}
                  </div>
                </div>
              )}
            </button>
          )}

          <div
            title={`${currentSession.name} (${roleLabel})`}
            className={`w-full flex items-center gap-2.5 rounded-lg text-left ${
              isSidebarCollapsed ? 'justify-center p-1.5' : 'px-2 py-2'
            }`}
          >
            <div className="w-8 h-8 rounded-full bg-[#EFF8FF] border border-[#D1E9FF] text-[#1570EF] font-semibold text-xs flex items-center justify-center shrink-0">
              {initials}
            </div>
            {!isSidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-semibold text-[#101828] truncate">
                    {currentSession.name.split(',')[0]}
                  </span>
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#F2F4F7] text-[#475467] shrink-0">
                    {currentSession.provider === 'google'
                      ? 'Google'
                      : currentSession.provider === 'github'
                        ? 'GitHub'
                        : 'Auth0'}
                  </span>
                </div>
                <div className="text-[11px] text-[#667085] truncate flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 truncate">
                    <UserCheck className="w-3 h-3 shrink-0" />
                    <span className="truncate">{roleLabel}</span>
                  </span>
                  <span className="text-[10px] font-medium text-[#027A48] bg-[#ECFDF3] border border-[#A6F4C5] px-1.5 py-0 rounded shrink-0">
                    Signed in
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <HeaderAISStatus
          patientToken={patientToken}
          aisScore={aisScore}
          zone={zone}
          supervisingRN={supervisingRN}
          agentDid={agentDid}
          patientName={activeClient.name}
          sectionLabel={activeNavLabel}
          clients={clients}
          selectedClientId={activeClient.id}
          onSelectClient={handleSelectClient}
          clientScopeLocked={isClientFamily}
          roleLabel={roleLabel}
          dataSource={clientDataSource}
          lastSyncedAt={lastSyncedAt}
          onRefreshData={refreshClinicalData}
          onToggleMobileNav={() => setIsMobileNavOpen(true)}
          rightAction={
            <EmergencyModal
              variant="header"
              supervisingRN={supervisingRN}
              patientToken={patientToken}
            />
          }
        />

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-24">
          <CaregiverIdentityBar user={operator} />
          <OfflineQueuePanel />
          {activeView !== 'workspace' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#EAECF0]">
                <button
                  type="button"
                  onClick={() => setActiveView('workspace')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475467] hover:text-[#1570EF] transition-colors py-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{isClientFamily ? 'Back to My Care Dashboard' : 'Back to Shift Dashboard'}</span>
                </button>
                <span className="text-[11px] text-[#667085] font-mono">
                  {activeNavLabel} · {activeClient.name} ({activeClient.id})
                </span>
              </div>

              {activeView === 'ehr' && (
                <EHRConsoleModal
                  isOpen
                  embedded
                  onClose={() => setActiveView('workspace')}
                  patientName={activeClient.name}
                  medicaidId={activeClient.medicaidId}
                />
              )}

              {activeView === 'pdf_esign' && (
                <FillablePDFESignModal
                  isOpen
                  embedded
                  onClose={() => setActiveView('workspace')}
                  clientId={activeClient.id}
                  patientName={activeClient.name}
                  medicaidId={activeClient.medicaidId}
                />
              )}

              {activeView === 'camera_scanner' && (
                <CameraDocumentScannerModal
                  isOpen
                  embedded
                  onClose={() => setActiveView('workspace')}
                  patientName={activeClient.name}
                  patientId={activeClient.id}
                />
              )}

              {activeView === 'telehealth' && (
                <SecureCallAndChatModal
                  isOpen
                  embedded
                  onClose={() => setActiveView('workspace')}
                  clientName={activeClient.name}
                  clientId={activeClient.id}
                  senderName={operator.name || operator.email}
                  supervisingRN={activeClient.supervisingRN}
                  pcwName={activeClient.assignedPCW}
                />
              )}

              {activeView === 'unified_hub' && (
                <UnifiedAgencyHubModal
                  isOpen
                  embedded
                  onClose={() => setActiveView('workspace')}
                  agencyName={config.agency_name}
                />
              )}

              {activeView === 'crm' && (
                <CRMConsoleModal
                  isOpen
                  embedded
                  onClose={() => setActiveView('workspace')}
                  agencyName={config.agency_name}
                />
              )}

              {activeView === 'rn_mobile' && (
                <RNFieldMobileModal
                  isOpen
                  embedded
                  onClose={() => setActiveView('workspace')}
                />
              )}

              {activeView === 'rag' && (
                <RegulatoryRAGModal
                  isOpen
                  embedded
                  onClose={() => setActiveView('workspace')}
                />
              )}

              {activeView === 'family_digest' && (
                <div className="bg-white border border-[#EAECF0] rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-[#101828]">Family Daily Digest</h3>
                      <p className="text-xs text-[#667085]">
                        De-identified summary delivered via secure SMS for {activeClient.name} ({activeClient.id})
                      </p>
                    </div>
                  </div>
                  <div className="bg-[#F9FAFB] border border-[#EAECF0] rounded-xl p-4 text-xs space-y-2.5 text-[#344054]">
                    <p><span className="text-[#1570EF] font-semibold uppercase tracking-wider text-[11px] mr-1.5">Date:</span> {new Date().toLocaleDateString()}</p>
                    <p><span className="text-[#1570EF] font-semibold uppercase tracking-wider text-[11px] mr-1.5">Caregiver:</span> {activeClient.assignedPCW} (Next visit: {activeClient.nextVisit})</p>
                    <p><span className="text-[#1570EF] font-semibold uppercase tracking-wider text-[11px] mr-1.5">Active Conditions:</span> {activeClient.conditions.join(', ')}</p>
                    <p><span className="text-[#1570EF] font-semibold uppercase tracking-wider text-[11px] mr-1.5">Latest Vitals:</span> <span className="font-mono tabular-nums">BP {activeClient.vitals.bp} mmHg, Pulse {activeClient.vitals.hr} BPM, SpO2 {activeClient.vitals.spo2}%</span></p>
                    <p><span className="text-[#1570EF] font-semibold uppercase tracking-wider text-[11px] mr-1.5">Demeanor:</span> Alert, comfortable, hydrated.</p>
                    <p className="text-[11px] font-mono text-[#667085] pt-2.5 border-t border-[#EAECF0]">
                      Encrypted &amp; signed under Integrity Protocol DID {agentDid.slice(0, 24)}...
                    </p>
                  </div>
                </div>
              )}

              {activeView === 'handoff' && (
                <div className="bg-white border border-[#EAECF0] rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center">
                      <Repeat className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-[#101828]">Shift Continuity Handoff Briefing</h3>
                      <p className="text-xs text-[#667085]">
                        Incoming caregiver transition briefing for {activeClient.name} ({activeClient.id})
                      </p>
                    </div>
                  </div>
                  <div className="bg-[#F9FAFB] border border-[#EAECF0] rounded-xl p-4 text-xs space-y-2.5 text-[#344054]">
                    <div className="flex justify-between gap-2 border-b border-[#EAECF0] pb-2">
                      <span className="text-[#667085] font-medium uppercase tracking-wider text-[11px]">Outgoing Worker</span>
                      <span className="text-[#101828] font-semibold">{activeClient.assignedPCW}</span>
                    </div>
                    <p><span className="text-[#1570EF] font-semibold uppercase tracking-wider text-[11px] mr-1.5">Supervising RN:</span> {activeClient.supervisingRN}</p>
                    <p><span className="text-[#1570EF] font-semibold uppercase tracking-wider text-[11px] mr-1.5">Primary Diagnosis:</span> {activeClient.primaryIcd10}</p>
                    <p><span className="text-[#1570EF] font-semibold uppercase tracking-wider text-[11px] mr-1.5">Latest Vitals:</span> <span className="font-mono tabular-nums">BP {activeClient.vitals.bp} mmHg, Pulse {activeClient.vitals.hr} BPM, SpO2 {activeClient.vitals.spo2}%</span></p>
                    <p><span className="text-[#1570EF] font-semibold uppercase tracking-wider text-[11px] mr-1.5">Next Visit:</span> {activeClient.nextVisit}</p>
                    {activeClient.activeAlerts.length > 0 && (
                      <div className="bg-[#FFFAEB] border border-[#FEDF89] p-3 rounded-lg text-[#B54708]">
                        <span className="font-semibold block mb-1">Active Clinical Alerts</span>
                        {activeClient.activeAlerts.map((alertItem) => (
                          <div key={alertItem}>• {alertItem}</div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeView === 'orders_485' && (
                <div className="bg-white border border-[#EAECF0] rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-[#101828]">CMS-485 Plan of Care Provider E-Sign &amp; eFax</h3>
                      <p className="text-xs text-[#667085]">
                        Order tracking for {activeClient.name} · ForwardHealth MID {activeClient.medicaidId}
                      </p>
                    </div>
                  </div>
                  <div className="bg-[#F9FAFB] border border-[#EAECF0] rounded-xl p-4 text-xs space-y-3 text-[#344054]">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-b border-[#EAECF0] pb-3">
                      <div>
                        <span className="text-[#667085] block text-[11px] font-medium uppercase tracking-wider">Order ID</span>
                        <span className="font-semibold font-mono text-[#101828]">485_{activeClient.id}_2026</span>
                      </div>
                      <div>
                        <span className="text-[#667085] block text-[11px] font-medium uppercase tracking-wider">Attending Physician</span>
                        <span className="font-semibold text-[#101828]">Dr. Robert Chen, MD</span>
                        <span className="block font-mono text-[11px] text-[#667085]">NPI: 1487293012</span>
                      </div>
                      <div>
                        <span className="text-[#667085] block text-[11px] font-medium uppercase tracking-wider mb-1">Status</span>
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                            is485Signed
                              ? 'bg-[#ECFDF3] text-[#027A48] border-[#A6F4C5]'
                              : 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]'
                          }`}
                        >
                          {is485Signed ? 'Signed & Certified' : 'Pending (Day 4/30)'}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1.5 text-[#344054]">
                      <p><span className="text-[#667085] font-medium">Certification Period:</span> <span className="font-mono">2026-11-01 to 2027-01-01</span> (60 Days)</p>
                      <p><span className="text-[#667085] font-medium">Primary Diagnosis:</span> <span className="font-mono">{activeClient.primaryIcd10}</span></p>
                      <p><span className="text-[#667085] font-medium">Authorized Hours:</span> <span className="font-mono">{activeClient.paWeeklyCap > 0 ? `${activeClient.paWeeklyCap.toFixed(1)} hrs/wk` : 'Pending care plan'}</span></p>
                      <p><span className="text-[#667085] font-medium">eFax Dispatch:</span> Sent to <span className="font-mono">+1-414-555-0199</span> (Confirmation: <span className="font-mono">FAX_TX_99201</span>)</p>
                    </div>
                    {is485Signed ? (
                      <div className="bg-[#ECFDF3] border border-[#A6F4C5] p-3 rounded-lg text-[#027A48] flex items-center gap-2.5">
                        <CheckCheck className="w-5 h-5 text-[#12B76A] shrink-0" />
                        <div>
                          <span className="font-semibold block">Certified Electronic Signature on File</span>
                          <span className="text-[11px] text-[#054F31] font-mono">
                            Signed by Dr. Robert Chen, MD · Hash: SIG_A89F3190C... · Billing Hold Released.
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIs485Signed(true);
                            setAisScore(prev => Math.min(1.0, prev + 0.02));
                          }}
                          className="flex-1 h-10 bg-[#1570EF] hover:bg-[#2E90FA] text-white font-medium rounded-lg text-xs px-4 flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Simulate Physician One-Touch Digital E-Sign</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => alert('Automated 2nd Notice eFax dispatched to Dr. Chen clinic with priority header.')}
                          className="h-10 px-4 bg-white hover:bg-[#F9FAFB] text-[#344054] font-medium rounded-lg text-xs border border-[#D0D5DD] transition-colors"
                        >
                          Resend eFax
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
          {/* Operational Workspace Sub-Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
            <div>
              <h2 className="text-xl font-semibold text-[#101828] tracking-tight">
                {isClientFamily ? 'My Care Dashboard' : 'Active Shift Dashboard'}
              </h2>
              <p className="text-xs text-[#667085] mt-0.5">
                {isClientFamily
                  ? `Authorized Care Overview · ${activeClient.name} (${activeClient.id})`
                  : `${config.agency_name} · ForwardHealth Title XIX Personal Care`}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 self-start sm:self-auto px-2.5 py-1 rounded-full bg-[#EFF8FF] border border-[#D1E9FF] text-[11px] font-medium text-[#175CD3]">
              {isClientFamily ? <Lock className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
              {isClientFamily
                ? `CLIENT SELF-ONLY · ${activeClient.id}`
                : `${config.agency_tier.replace('_', ' ').toUpperCase()} PRESET`}
            </span>
          </div>

          {/* Clinical Quick-Launch Strip (Staff Only) */}
          {!isClientFamily && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                {
                  id: 'ehr' as ActiveWorkspaceView,
                  title: 'EHR Chart',
                  desc: `${activeClient.conditions.length} active conditions · SOAP`,
                  icon: FileHeart,
                },
                {
                  id: (isAgencyRN ? 'orders_485' : 'pdf_esign') as ActiveWorkspaceView,
                  title: isAgencyRN ? 'MD 485 & Forms' : 'Fillable Forms',
                  desc: isAgencyRN
                    ? is485Signed
                      ? 'CMS-485 signed'
                      : 'Pending MD signature'
                    : 'PA/RF & care forms',
                  icon: FileText,
                },
                {
                  id: 'telehealth' as ActiveWorkspaceView,
                  title: 'Telehealth & Chat',
                  desc: 'Encrypted RN / PCW room',
                  icon: Video,
                },
                {
                  id: (isAgencyRN ? 'rn_mobile' : 'handoff') as ActiveWorkspaceView,
                  title: isAgencyRN ? 'RN Field / Handoff' : 'Shift Handoff',
                  desc: isAgencyRN ? '60-day visit workflow' : 'Continuity briefing',
                  icon: isAgencyRN ? Stethoscope : Repeat,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => openNavSurface(card.id)}
                    className="group bg-white border border-[#EAECF0] hover:border-[#84CAFF] hover:bg-[#EFF8FF]/40 rounded-xl p-3.5 text-left flex items-center gap-3 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#EFF8FF] border border-[#D1E9FF] text-[#1570EF] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#101828] group-hover:text-[#1570EF] truncate">
                        {card.title}
                      </div>
                      <div className="text-[11px] text-[#667085] truncate mt-0.5">
                        {card.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* PCW EVV punches authenticated by the kiosk session identity */}
          {currentSession.role === 'pcw_caregiver' && (
            <PcwEvvCard
              caregiver={operator}
              clientId={activeClient.id}
              clientName={activeClient.name}
            />
          )}

          {/* Top Operational Banners (Conditionally Rendered) */}
          {showTopBanners && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. DHS 105.17 60-Day RN Clock Sentinel */}
              {config.features.supervisory_rn_clock_dhs_105_17 && (
                <div className="bg-white border border-[#EAECF0] rounded-xl p-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                        supervisoryDays > 60
                          ? 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                          : supervisoryDays > 50
                          ? 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]'
                          : 'bg-[#ECFDF3] text-[#027A48] border-[#A6F4C5]'
                      }`}
                    >
                      <Clock className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-medium uppercase tracking-wider text-[#667085]">
                          {isClientFamily ? 'RN Supervisory Check-In' : 'Wis. DHS 105.17 RN Co-Visit'}
                        </span>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                            supervisoryDays > 60
                              ? 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                              : supervisoryDays > 50
                              ? 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]'
                              : 'bg-[#ECFDF3] text-[#027A48] border-[#A6F4C5]'
                          }`}
                        >
                          {supervisoryDays > 60
                            ? 'Overdue'
                            : supervisoryDays > 50
                            ? 'Visit Due Soon'
                            : 'Compliant'}
                        </span>
                      </div>
                      <p className="text-lg font-semibold text-[#101828] mt-1 tabular-nums">
                        Day {supervisoryDays} of 60{' '}
                        <span className="text-xs text-[#667085] font-normal">
                          {supervisoryDays > 60
                            ? `(${supervisoryDays - 60} days overdue)`
                            : `(${60 - supervisoryDays} days remaining)`}
                        </span>
                      </p>
                    </div>
                  </div>
                  {!isClientFamily && (
                    <button
                      type="button"
                      onClick={() => {
                        setSupervisoryDays(0);
                        setZone('GREEN');
                      }}
                      className="h-9 text-xs bg-white hover:bg-[#F9FAFB] text-[#344054] px-3 rounded-lg border border-[#D0D5DD] font-medium transition-colors shrink-0"
                    >
                      Log Co-Visit
                    </button>
                  )}
                </div>
              )}

              {/* 2. Prior Authorization (PA) Weekly Burn-Rate Governor */}
              {config.features.prior_auth_burn_rate_governor && (
                <div className="bg-white border border-[#EAECF0] rounded-xl p-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center shrink-0">
                      <Gauge className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 text-xs mb-1.5">
                        <span className="text-[11px] font-medium text-[#667085] uppercase tracking-wider">
                          Weekly PA Hours
                        </span>
                        <span className="font-mono font-semibold text-[#101828] tabular-nums shrink-0">
                          {paHoursLogged.toFixed(1)} / {paWeeklyCap > 0 ? paWeeklyCap : 'pending'} hrs ({paBurnPercent.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="w-full bg-[#F2F4F7] h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-[#1570EF] h-full rounded-full transition-all"
                          style={{ width: `${paBurnPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  {config.features.family_daily_digest && (
                    <button
                      type="button"
                      onClick={() => setActiveView('family_digest')}
                      className="h-9 text-xs bg-white hover:bg-[#F9FAFB] text-[#344054] border border-[#D0D5DD] px-3 rounded-lg font-medium flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#1570EF]" />
                      <span className="hidden sm:inline">Family Digest</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Quick Caregiver Voice Scribe Launcher (Staff Only) */}
          {!isClientFamily && config.features.hands_free_voice_scribe && (
            <div className="bg-white border border-[#EAECF0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center shrink-0">
                  <Mic className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#101828]">Hands-Free Caregiver Shift Scribe</h3>
                  <p className="text-xs text-[#667085] mt-0.5">
                    Speak shift observations directly into Medicaid ADL billing codes for {activeClient.shortName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsVoiceScribeOpen(true)}
                className="h-10 bg-[#1570EF] hover:bg-[#2E90FA] active:bg-[#175CD3] text-white text-sm font-medium px-4 rounded-lg flex items-center justify-center gap-2 transition-colors shrink-0"
              >
                <Mic className="w-4 h-4" />
                <span>Dictate Care Note</span>
              </button>
            </div>
          )}

          {/* Client-Friendly Next Visit Summary (Client / Guardian Only) */}
          {isClientFamily && (
            <div className="bg-white border border-[#EAECF0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#101828]">Your Upcoming Scheduled Visit</h3>
                  <p className="text-xs text-[#475467] mt-0.5">{activeClient.nextVisit}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openNavSurface('telehealth')}
                className="h-9 bg-white hover:bg-[#F9FAFB] text-[#344054] text-xs font-medium px-3.5 rounded-lg border border-[#D0D5DD] flex items-center justify-center gap-1.5 transition-colors shrink-0"
              >
                <Video className="w-3.5 h-3.5 text-[#1570EF]" />
                <span>Message Care Team</span>
              </button>
            </div>
          )}

          {/* 1-Tap Care Plan Routine Affirmation (Cures Act & OIG Compliant Fast-Path) */}
          {config.features.evv_cures_act_tracking && (
            <div
              className={`border rounded-xl p-5 transition-colors ${
                routineAffirmed
                  ? 'bg-[#ECFDF3]/50 border-[#A6F4C5]'
                  : 'bg-white border-[#EAECF0]'
              }`}
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                      routineAffirmed
                        ? 'bg-[#ECFDF3] text-[#027A48] border-[#A6F4C5]'
                        : 'bg-[#EFF8FF] text-[#1570EF] border-[#D1E9FF]'
                    }`}
                  >
                    {routineAffirmed ? <CheckCheck className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-[#667085]">
                        {isClientFamily ? 'My Scheduled Care Routine' : 'CMS-485 Care Plan Scheduled Routine'}
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EFF8FF] text-[#175CD3] border border-[#D1E9FF]">
                        Morning Shift · 5 Tasks
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#101828] mt-1 leading-snug">
                      {routineAffirmed
                        ? 'Affirmative attestation logged: Bathing, Dressing, Meal Prep, Mobility, Med Prompt confirmed without exceptions.'
                        : 'Routine Baseline: Bathing, Dressing, Meal Prep, Mobility Transfers, and Med Prompt scheduled per Plan of Care.'}
                    </p>
                  </div>
                </div>

                {!isClientFamily && (
                  <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                    <button
                      type="button"
                      disabled={routineAffirmed}
                      onClick={() => {
                        setRoutineAffirmed(true);
                        setAisScore(prev => Math.min(1.0, prev + 0.02));
                        setPaHoursLogged(prev => (paWeeklyCap > 0 ? Math.min(paWeeklyCap, prev + 2.0) : prev + 2.0));
                      }}
                      className={`w-full sm:w-auto h-10 text-xs sm:text-sm font-medium px-4 rounded-lg transition-colors flex items-center justify-center gap-2 ${
                        routineAffirmed
                          ? 'bg-[#ECFDF3] text-[#027A48] cursor-default border border-[#A6F4C5]'
                          : 'bg-[#1570EF] hover:bg-[#2E90FA] active:bg-[#175CD3] text-white'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{routineAffirmed ? 'Affirmed & Certified (8 Units)' : 'Verify Full Scheduled Routine'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Adaptive Clinical Inquiry (Natural Clinical Variation Engine) */}
          <div className="bg-white border border-[#EAECF0] rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center shrink-0 mt-0.5">
                  <Stethoscope className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-[#1570EF] uppercase tracking-wider">
                      Adaptive Clinical Inquiry
                    </span>
                    <span className="text-[11px] bg-[#F2F4F7] border border-[#EAECF0] text-[#344054] px-2 py-0.5 rounded-full font-mono">
                      {activeClient.primaryIcd10}
                    </span>
                  </div>
                  <h4 className="text-sm font-semibold text-[#101828] mt-1 leading-snug">
                    "{activeClient.inquiry}"
                  </h4>
                </div>
              </div>

              {probeAnswered && (
                <span
                  className={`self-start text-[11px] font-medium px-2.5 py-0.5 rounded-full border shrink-0 ${
                    probeAlert
                      ? 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]'
                      : 'bg-[#ECFDF3] text-[#027A48] border-[#A6F4C5]'
                  }`}
                >
                  {probeAlert ? 'Alert Flagged for RN' : 'Observation Recorded'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setProbeAnswered('Smooth transfer, no stiffness or joint pain');
                  setProbeAlert(false);
                  setAisScore(prev => Math.min(1.0, prev + 0.01));
                }}
                className={`text-xs font-medium px-3.5 py-2 rounded-lg border transition-colors ${
                  probeAnswered === 'Smooth transfer, no stiffness or joint pain'
                    ? 'bg-[#ECFDF3] border-[#12B76A] text-[#027A48]'
                    : 'bg-white border-[#D0D5DD] text-[#344054] hover:bg-[#F9FAFB]'
                }`}
              >
                Smooth transfer, no joint pain
              </button>

              <button
                type="button"
                onClick={() => {
                  setProbeAnswered('Mild knee stiffness, required extra standby verbal prompt');
                  setProbeAlert(false);
                }}
                className={`text-xs font-medium px-3.5 py-2 rounded-lg border transition-colors ${
                  probeAnswered === 'Mild knee stiffness, required extra standby verbal prompt'
                    ? 'bg-[#EFF8FF] border-[#1570EF] text-[#175CD3]'
                    : 'bg-white border-[#D0D5DD] text-[#344054] hover:bg-[#F9FAFB]'
                }`}
              >
                Mild knee stiffness, needed verbal cue
              </button>

              <button
                type="button"
                onClick={() => {
                  setProbeAnswered('Noticeable ankle swelling & severe knee pain');
                  setProbeAlert(true);
                  setAisScore(prev => Math.max(0.70, prev - 0.08));
                }}
                className={`text-xs font-medium px-3.5 py-2 rounded-lg border transition-colors ${
                  probeAnswered === 'Noticeable ankle swelling & severe knee pain'
                    ? 'bg-[#FEF3F2] border-[#F04438] text-[#B42318]'
                    : 'bg-white border-[#D0D5DD] text-[#344054] hover:bg-[#FEF3F2]/50 hover:border-[#FECDCA]'
                }`}
              >
                Swelling / knee discomfort noted
              </button>
            </div>

            {probeAnswered && (
              <p className="text-xs text-[#475467] bg-[#F9FAFB] p-3 rounded-lg border border-[#EAECF0] leading-relaxed">
                <span className="text-[#1570EF] font-semibold">Synthesized Clinical Progress Note: </span>
                Recipient observed during transfer ADL: "{probeAnswered}".
                {probeAlert
                  ? ' Clinical variance flagged; supervisory RN dispatch notification generated.'
                  : ' Documentation reflects authentic daily clinical baseline.'}
              </p>
            )}
          </div>

          {/* Closed-Loop Warning Banner if degraded */}
          {zone === 'YELLOW' && (
            <div className="bg-[#FFFAEB] border border-[#FEDF89] rounded-xl p-4 flex items-center gap-3 text-[#B54708]">
              <AlertCircle className="w-5 h-5 text-[#F79009] shrink-0" />
              <div className="text-sm">
                <span className="font-semibold block">Supervisory Review Mode Active (AIS: {aisScore.toFixed(2)})</span>
                <p className="text-[#B54708]/90 text-xs mt-0.5">
                  Caregiver notes are drafted in supervised mode pending RN co-signature. Database writes are restricted.
                </p>
              </div>
            </div>
          )}

          {zone === 'RED' && (
            <div className="bg-[#FEF3F2] border border-[#FECDCA] rounded-xl p-4 flex items-center gap-3 text-[#B42318]">
              <AlertCircle className="w-5 h-5 text-[#F04438] shrink-0" />
              <div className="text-sm">
                <span className="font-semibold block">Integrity Interlock Tripped (AIS: {aisScore.toFixed(2)})</span>
                <p className="text-[#912018] text-xs mt-0.5">
                  A policy boundary violation occurred. Clinical operations are locked. Please contact emergency services or your supervising RN.
                </p>
              </div>
            </div>
          )}

          {/* Main Responsive Dashboard: Full width if vitals disabled */}
          <div className={`grid gap-6 items-start ${config.features.vitals_signs_logging ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
            {config.features.vitals_signs_logging && (
              <VitalsQuickLog onLogVitals={handleLogVitals} disabled={zone === 'RED'} />
            )}
            <div className={config.features.vitals_signs_logging ? '' : 'max-w-3xl mx-auto w-full'}>
              <ADLChecklist onToggleADL={handleToggleADL} disabled={zone === 'RED'} />
            </div>
          </div>

          {/* Inline Clinical Assistant / Memory Care Safety Notice */}
          {config.features.conversational_ai_chat ? (
            <VoiceAssistantBar
              zone={zone}
              onSendMessage={handleSendMessage}
              onOpenRegulatoryRAG={() => setActiveView('rag')}
              activeRole={
                currentSession.role === 'agency_rn'
                  ? 'agency_admin'
                  : currentSession.role === 'pcw_caregiver'
                  ? 'pcw'
                  : 'client'
              }
              clientId={activeClient.id}
              clientName={activeClient.name}
            />
          ) : (
            <div className="w-full bg-white border border-[#EAECF0] rounded-xl py-3.5 px-5 flex items-center justify-center gap-2 text-xs text-[#475467]">
              <Lock className="w-3.5 h-3.5 text-[#667085] shrink-0" />
              <span>Memory Care Kiosk Mode: Voice AI disabled for resident safety · Tap Emergency / RN Call for assistance</span>
            </div>
          )}
            </>
          )}
        </main>
      </div>

      {/* Agency Preset Configuration Drawer */}
      {isConfigDrawerOpen && (
        <div className="fixed inset-0 bg-[#344054]/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#EAECF0] rounded-xl max-w-lg w-full p-6 shadow-[0_20px_24px_-4px_rgba(16,24,40,0.08),0_8px_8px_-4px_rgba(16,24,40,0.03)] relative space-y-4">
            <button
              type="button"
              onClick={() => setIsConfigDrawerOpen(false)}
              aria-label="Close preset selector"
              className="absolute top-4 right-4 p-2 rounded-lg text-[#667085] hover:bg-[#F9FAFB] hover:text-[#101828]"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#101828]">Select Agency Operational Preset</h3>
                <p className="text-xs text-[#667085]">Features and boundaries configure dynamically</p>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  handleSelectPreset('medicaid_ltc');
                  setIsConfigDrawerOpen(false);
                }}
                className={`w-full p-4 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                  selectedPreset === 'medicaid_ltc'
                    ? 'bg-[#EFF8FF] border-[#1570EF]'
                    : 'bg-white border-[#EAECF0] hover:bg-[#F9FAFB] hover:border-[#D0D5DD]'
                }`}
              >
                <div className="w-4 h-4 rounded-full border-2 border-[#1570EF] flex items-center justify-center mt-0.5 shrink-0">
                  {selectedPreset === 'medicaid_ltc' && <div className="w-2 h-2 bg-[#1570EF] rounded-full" />}
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-[#101828]">Medicaid LTC / ForwardHealth</h4>
                  <p className="text-xs text-[#475467] mt-1 leading-relaxed">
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
                className={`w-full p-4 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                  selectedPreset === 'private_duty'
                    ? 'bg-[#EFF8FF] border-[#1570EF]'
                    : 'bg-white border-[#EAECF0] hover:bg-[#F9FAFB] hover:border-[#D0D5DD]'
                }`}
              >
                <div className="w-4 h-4 rounded-full border-2 border-[#1570EF] flex items-center justify-center mt-0.5 shrink-0">
                  {selectedPreset === 'private_duty' && <div className="w-2 h-2 bg-[#1570EF] rounded-full" />}
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-[#101828]">Private-Duty Concierge</h4>
                  <p className="text-xs text-[#475467] mt-1 leading-relaxed">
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
                className={`w-full p-4 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                  selectedPreset === 'memory_care'
                    ? 'bg-[#EFF8FF] border-[#1570EF]'
                    : 'bg-white border-[#EAECF0] hover:bg-[#F9FAFB] hover:border-[#D0D5DD]'
                }`}
              >
                <div className="w-4 h-4 rounded-full border-2 border-[#1570EF] flex items-center justify-center mt-0.5 shrink-0">
                  {selectedPreset === 'memory_care' && <div className="w-2 h-2 bg-[#1570EF] rounded-full" />}
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-[#101828]">Memory Care & Minimal Kiosk</h4>
                  <p className="text-xs text-[#475467] mt-1 leading-relaxed">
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
        <div className="fixed inset-0 bg-[#344054]/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#EAECF0] rounded-xl max-w-lg w-full p-6 shadow-[0_20px_24px_-4px_rgba(16,24,40,0.08),0_8px_8px_-4px_rgba(16,24,40,0.03)] relative">
            <button
              type="button"
              onClick={() => setIsVoiceScribeOpen(false)}
              aria-label="Close voice scribe"
              className="absolute top-4 right-4 p-2 rounded-lg text-[#667085] hover:bg-[#F9FAFB] hover:text-[#101828]"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center">
                <Mic className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#101828]">Dictate Caregiver Shift Note</h3>
                <p className="text-xs text-[#667085]">Audio is parsed locally into Medicaid DHS 105.17 ADLs</p>
              </div>
            </div>

            {scribedOutcome ? (
              <div className="bg-[#ECFDF3] border border-[#A6F4C5] rounded-xl p-5 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[#12B76A] mx-auto" />
                <p className="text-sm text-[#027A48] font-medium">{scribedOutcome}</p>
              </div>
            ) : (
              <div className="space-y-4">
                <textarea
                  rows={4}
                  value={voiceScribeText}
                  onChange={(e) => setVoiceScribeText(e.target.value)}
                  placeholder={`Example: 'Assisted ${activeClient.name} with morning sponge bath, partial transfer, and prepared oatmeal.'`}
                  className="w-full bg-white border border-[#D0D5DD] text-[#101828] placeholder-[#667085] rounded-lg p-3 text-sm focus:outline-none focus:border-[#84CAFF] focus:ring-4 focus:ring-[#D1E9FF]"
                />
                <button
                  type="button"
                  onClick={handleProcessVoiceScribe}
                  className="w-full h-10 bg-[#1570EF] hover:bg-[#2E90FA] text-white font-medium rounded-lg text-sm transition-colors"
                >
                  Convert Speech to Medicaid ADL Units
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Omnipresent Nurse Rachel AI Copilot with Dual-Modality Perception (Vision + Machine) */}
      <NurseRachelCopilot />
    </div>
  );
}
