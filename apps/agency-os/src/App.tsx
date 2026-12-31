import { ThemeProvider } from "@openuidev/react-ui/ThemeProvider";
import {
  Activity,
  ChevronUp,
  ExternalLink,
  Maximize2,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Stethoscope,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import SystemAdminView from "@/components/admin/SystemAdminView";
import ArtifactsView from "@/components/artifacts/ArtifactsView";
import SessionAuthModal, { type AuthUser } from "@/components/auth/SessionAuthModal";
import SignInPage from "@/components/auth/SignInPage";
import NurseCalendarView from "@/components/calendar/NurseCalendarView";
import CommandStream from "@/components/chat/CommandStream";
import AssessmentsView from "@/components/clinical/AssessmentsView";
import CareMaximizerView from "@/components/clinical/CareMaximizerView";
import EmailCenterView from "@/components/communications/EmailCenterView";
import FaxCenterView from "@/components/communications/FaxCenterView";
import InterofficeChatView from "@/components/communications/InterofficeChatView";
import VoipPhoneView from "@/components/communications/VoipPhoneView";
import ComplianceHubView from "@/components/compliance/ComplianceHubView";
import CortexTelemetryPluginView from "@/components/cortex/CortexTelemetryPluginView";
import ContactsPageView from "@/components/crm/ContactsPageView";
import NpiRegistryView from "@/components/crm/NpiRegistryView";
import PcwCrmView from "@/components/crm/PcwCrmView";
import BirdsEyeDashboard from "@/components/dashboard/BirdsEyeDashboard";
import ClientEHRView from "@/components/ehr/ClientEHRView";
import ForwardHealthEligibilityView from "@/components/eligibility/ForwardHealthEligibilityView";
import ESignCenterView from "@/components/esign/ESignCenterView";
import SandataEvvView from "@/components/evv/SandataEvvView";
import FileBrowserView from "@/components/files/FileBrowserView";
import FormsModuleView from "@/components/forms/FormsModuleView";
import GenerativeCanvas from "@/components/generative/GenerativeCanvas";
import GenerativeUIStudioView from "@/components/generative/GenerativeUIStudioView";
import ReferralIntakeIAView from "@/components/intake/ReferralIntakeIAView";
import IntegrityPilotView from "@/components/integrity/IntegrityPilotView";
import LandingPage from "@/components/landing/LandingPage";
import { ModuleIntro, PriorAuthorizationView, SixtyDayView } from "@/components/modules/DedicatedModules";
import PcstModuleView from "@/components/modules/PcstModuleView";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import IncidentsGrievancesView from "@/components/operations/EraIncidentsView";
import SchedulingPayrollView from "@/components/operations/SchedulingPayrollView";
import PriorAuthCopilot from "@/components/pa/PriorAuthCopilot";
import OpenUIPlayground from "@/components/playground/OpenUIPlayground";
import PortalsWorkspaceView from "@/components/portals/PortalsWorkspaceView";
import ProfileSettingsDialog from "@/components/settings/ProfileSettingsDialog";
import GlobalContactAutofillMenu from "@/components/shared/GlobalContactAutofillMenu";
import CommandPalette from "@/components/shell/CommandPalette";
import NotificationsDrawer from "@/components/shell/NotificationsDrawer";
import TopHeaderBar from "@/components/shell/TopHeaderBar";
import { ModalDialog } from "@/components/ui/Overlays";
import AuditWorkspace from "@/components/workspaces/AuditWorkspace";
import BillingWorkspace from "@/components/workspaces/BillingWorkspace";
import OpenUIWorkspaceView from "@/components/workspaces/OpenUIWorkspaceView";
import { FONT_OPTIONS, formatRole, initialsOf, type FontId } from "@/config/appearance";
import { pcaOpenUIDarkTheme, pcaOpenUILightTheme } from "@/config/openui/theme";
import { installGlobalUiAuditLogger } from "@/lib/auditLogger";
import { NAV_SECTIONS } from "@/lib/navModules";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { type AgencyView, useAgencyStore, viewFromHash } from "@/store/agencyStore";

const RACHEL_CONTEXT: Partial<Record<AgencyView, { label: string; suggestions: string[] }>> = {
  dashboard: { label: "Agency Dashboard", suggestions: ["What needs my attention today?", "Summarize census & staffing", "Any compliance risks?"] },
  ehr: { label: "Client Roster", suggestions: ["Who is due for reassessment?", "Check a client's care plan", "Flag expiring authorizations"] },
  assessments: { label: "Assessments & Goal Banks", suggestions: ["Which 60-day reviews are due soon?", "Recommend ADL goal protocols", "PCST reassessment tips"] },
  clinical: { label: "Care Plans & e-MAR", suggestions: ["Review this care plan", "60-day summary help", "PCST documentation tips"] },
  billing: { label: "837P Billing & 835 ERA", suggestions: ["Scrub 837P Medicaid claims & payer mix", "Why was this claim denied?", "A/R aging over 60 days"] },
  "incidents-grievances": { label: "Incidents & Grievances", suggestions: ["Open incidents needing RN review", "DHS 105.17 reporting deadlines", "Log a client grievance"] },
  evv: { label: "Sandata EVV Console", suggestions: ["Show live EVV shifts & geofence", "Fix a missed clock-out", "EVV rounding rules"] },
  scheduling: { label: "Scheduling & Payroll", suggestions: ["Who can cover this shift?", "Overtime risks this week", "Unfilled shifts"] },
  calendar: { label: "Nurse Visits Calendar", suggestions: ["Today's RN visits", "Overdue supervisory visits", "Schedule a visit"] },
  compliance: { label: "Compliance & BID Gate", suggestions: ["Run DHS 105.17 readiness check", "Exclusion screening status", "ROI forms expiring"] },
  audit: { label: "Audit & QA", suggestions: ["DQA audit readiness", "Recent deficiencies", "Documentation gaps"] },
  "referral-intake": { label: "Referral & Intake", suggestions: ["Intake checklist", "MCO referral status", "Who needs 271 verification?"] },
  "prior-auth": { label: "Prior Authorization", suggestions: ["Walk me through a Prior Auth", "PA compile queue", "PA denial appeal"] },
  "sixty-day": { label: "60-Day Recerts", suggestions: ["Who is due for a 60-day visit?", "Overdue supervisory visits", "Recert checklist"] },
  pcst: { label: "PCST (F-11133)", suggestions: ["PCST documentation tips", "ADL scoring help", "T1019 units calculation"] },
  "pa-copilot": { label: "PA Copilot", suggestions: ["Draft a PA justification", "Units calculation help", "PA denial appeal"] },
  "forwardhealth-eligibility": { label: "Eligibility (270/271)", suggestions: ["Who needs 271 verification?", "T1019 coverage check", "What does a 271 prove?"] },
  "submitted-pas": { label: "Submitted PAs", suggestions: ["Submitted PA status", "Which PAs are approved?", "PA packet checklist"] },
  "fh-forms": { label: "State Forms", suggestions: ["Which form do I need?", "Show fillable forms", "Open F-82009 HIPAA ROI"] },
  forms: { label: "Forms Studio", suggestions: ["Which form do I need?", "Open F-82009 HIPAA ROI", "Form deadlines"] },
  "release-of-information": { label: "Release of Info", suggestions: ["Hospital ROI fax numbers", "Autofill F-82009 for a client", "PA packet checklist"] },
  esign: { label: "e-Sign & PDFs", suggestions: ["Pending signatures", "Send a document for signing", "Signature compliance"] },
  email: { label: "Agency Email", suggestions: ["Draft a HIPAA email to an MCO", "Summarize my inbox", "Follow-ups due"] },
  fax: { label: "HIPAA Fax Center", suggestions: ["Open SRFax queue & cover sheet", "Failed faxes", "Fax a PA packet"] },
  voip: { label: "Agency VoIP Phone", suggestions: ["Show VoIP calls & SMS", "Telehealth script", "Missed calls"] },
};
const RACHEL_DEFAULT_CONTEXT = {
  label: "PCA OS Assistant",
  suggestions: ["Walk me through a Prior Auth", "Run DHS 105.17 readiness check", "Show live EVV shifts", "Scrub 837P claims"],
};

const FULL_HEIGHT_VIEWS = new Set<AgencyView>([
  "chat",
  "email",
  "fax",
  "files",
  "forms",
  "fh-forms",
  "release-of-information",
  "calendar",
  "billing",
  "forwardhealth-eligibility",
  "submitted-pas",
]);

export default function App() {
  const {
    theme,
    setTheme,
    activeView,
    setActiveView,
    sidebarCollapsed,
    toggleSidebar,
    backendHealthy,
    loadDashboard,
    loadArtifacts,
    appendComposerText,
    sendChat,
    executeAgencyAction,
    chatPopupOpen,
    setChatPopupOpen,
    toggleChatPopup,
    activePdfDoc,
    openPdfSigner,
    toasts,
    dismissToast,
  } = useAgencyStore();

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [publicScreen, setPublicScreen] = useState<"landing" | "signin" | "signup">(() => {
    if (typeof window !== "undefined") {
      const h = window.location.hash || "";
      if (h.includes("access_token=") || h.includes("id_token=") || h.includes("error=") || h === "#signin") return "signin";
      if (h === "#signup") return "signup";
    }
    return "landing";
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [sessionLocked, setSessionLocked] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [alertCount, setAlertCount] = useState(0);
  const [navFilter, setNavFilter] = useState("");
  const [fontId, setFontId] = useState<FontId>(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("pca-font") : null;
    return FONT_OPTIONS.some((f) => f.id === saved) ? (saved as FontId) : "inter";
  });

  useEffect(() => {
    if (!document.getElementById("pca-fonts")) {
      const link = document.createElement("link");
      link.id = "pca-fonts";
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Public+Sans:wght@400;500;600;700&family=Source+Sans+3:wght@400;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&family=Atkinson+Hyperlegible:wght@400;700&display=swap";
      document.head.appendChild(link);
    }
    const stack = FONT_OPTIONS.find((f) => f.id === fontId)?.stack ?? FONT_OPTIONS[0].stack;
    document.documentElement.style.setProperty("--pca-font", stack);
    document.documentElement.style.setProperty("--font-inter", stack);
    document.documentElement.style.setProperty("--font-serif", stack);
    document.body.style.fontFamily = stack;
    try { localStorage.setItem("pca-font", fontId); } catch { /* private mode */ }
  }, [fontId]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle("dark", theme === "clinical-dark");
  }, [theme]);

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    if (!authUser) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [authUser]);

  useEffect(() => {
    const onHash = () => {
      const v = viewFromHash();
      if (v && v !== activeView) setActiveView(v);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [activeView, setActiveView]);

  const [visitedViews, setVisitedViews] = useState<ReadonlySet<string>>(() => new Set([activeView]));
  useEffect(() => {
    setVisitedViews((prev) => (prev.has(activeView) ? prev : new Set(prev).add(activeView)));
  }, [activeView]);

  const mainRef = useRef<HTMLElement | null>(null);
  const scrollByView = useRef<Record<string, number>>({});
  const prevViewRef = useRef(activeView);
  useEffect(() => {
    const el = mainRef.current;
    if (el && prevViewRef.current !== activeView) {
      el.scrollTop = scrollByView.current[activeView] ?? 0;
    }
    prevViewRef.current = activeView;
  }, [activeView]);

  useEffect(() => {
    const checkSession = async () => {
      const hash = window.location.hash || "";
      const params = new URLSearchParams(window.location.search);
      if (params.get("auth0_error") || params.get("error")) {
        setPublicScreen("signin");
        setAuthChecked(true);
        return;
      }
      if (hash.includes("access_token=") || hash.includes("id_token=") || hash.includes("error=")) {
        setPublicScreen("signin");
        setAuthChecked(true);
        return;
      }
      try {
        const storedToken = localStorage.getItem("pca_auth_token") || "";
        const headers: Record<string, string> = {};
        if (storedToken) headers.Authorization = `Bearer ${storedToken}`;
        const res = await fetch("/api/auth/me", { credentials: "include", headers });
        if (res.ok) {
          const user = await res.json();
          if (params.get("auth0") === "complete") {
            window.history.replaceState(null, "", window.location.pathname + window.location.hash);
          }
          setAuthUser(user);
        } else {
          localStorage.removeItem("pca_auth_token");
          localStorage.removeItem("pca_auth_user");
          setAuthUser(null);
        }
      } catch {
        setAuthUser(null);
      } finally {
        setAuthChecked(true);
      }
    };
    void checkSession();
  }, []);

  useEffect(() => {
    if (!authUser) return;
    installGlobalUiAuditLogger();
    void loadDashboard();
    void loadArtifacts();
  }, [authUser, loadDashboard, loadArtifacts]);

  const handleSignOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch { /* ignore */ }
    localStorage.removeItem("pca_auth_token");
    localStorage.removeItem("pca_auth_user");
    setAuthUser(null);
    setPublicScreen("landing");
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch { /* ignore */ }
  };

  const actionHandlers = useMemo<OpenUIActionHandlers>(
    () => ({
      appendToInput: (msg) => {
        appendComposerText(msg);
        setActiveView("chat");
      },
      sendCommand: (msg) => void sendChat(msg),
      openUrl: (url) => window.open(url, "_blank", "noopener,noreferrer"),
      navigateView: (view) => setActiveView(view as AgencyView),
      executeAgencyAction,
    }),
    [appendComposerText, setActiveView, sendChat, executeAgencyAction],
  );

  const filteredSections = useMemo(() => {
    const q = navFilter.trim().toLowerCase();
    if (!q) return NAV_SECTIONS;
    return NAV_SECTIONS.map((s) => ({
      ...s,
      items: s.items.filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          (i.full ?? "").toLowerCase().includes(q) ||
          s.heading.toLowerCase().includes(q),
      ),
    })).filter((s) => s.items.length > 0);
  }, [navFilter]);

  const pdfModalDsl = activePdfDoc
    ? `root = Stack([v], "column", "m")\nv = PdfSignatureViewer(${JSON.stringify(activePdfDoc.id)}, ${JSON.stringify(activePdfDoc.title)}, ${JSON.stringify(activePdfDoc.form_number)}, ${JSON.stringify(activePdfDoc.client_name)}, ${JSON.stringify(activePdfDoc.signer_role)}, ${JSON.stringify(activePdfDoc.pdf_url)}, ${JSON.stringify(activePdfDoc.status)})`
    : "";

  if (!authChecked) {
    return (
      <div
        className="flex h-screen w-screen flex-col items-center justify-center gap-3"
        style={{ backgroundColor: "var(--pca-canvas)", color: "var(--pca-ink)" }}
      >
        <span
          className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-md"
          style={{ backgroundColor: "var(--pca-accent)" }}
        >
          <Activity className="h-5 w-5 animate-pulse" />
        </span>
        <span className="text-xs font-medium" style={{ color: "var(--pca-muted)" }}>
          Verifying PCA OS session…
        </span>
      </div>
    );
  }

  if (!authUser) {
    if (publicScreen === "signin" || publicScreen === "signup") {
      return (
        <SignInPage
          initialMode={publicScreen === "signup" ? "signup" : "login"}
          onBack={() => {
            setPublicScreen("landing");
            try {
              window.history.replaceState(null, "", window.location.pathname);
            } catch { /* ignore */ }
          }}
          onAuthenticated={(user) => {
            setAuthUser(user);
            setActiveView(viewFromHash() ?? activeView);
          }}
        />
      );
    }
    return (
      <LandingPage
        theme={theme}
        onSetTheme={setTheme}
        onSignIn={() => {
          setPublicScreen("signin");
          try { window.location.hash = "#signin"; } catch { /* ignore */ }
        }}
        onSignUp={() => {
          setPublicScreen("signup");
          try { window.location.hash = "#signup"; } catch { /* ignore */ }
        }}
      />
    );
  }

  const sidebarContent = (isMobileDrawer = false) => (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div
        className="flex h-14 shrink-0 items-center justify-between border-b px-4"
        style={{ borderColor: "var(--pca-border)" }}
      >
        {(!sidebarCollapsed || isMobileDrawer) && (
          <div className="flex min-w-0 items-center gap-2.5 overflow-hidden">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              <Activity className="h-4 w-4" />
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[14px] font-semibold tracking-tight" style={{ color: "var(--pca-ink)" }}>
                PCA OS
              </p>
              <p className="truncate text-[10px] font-medium" style={{ color: "var(--pca-subtle)" }}>
                Agency Platform
              </p>
            </div>
          </div>
        )}
        {isMobileDrawer ? (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--pca-hover)]"
            style={{ color: "var(--pca-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleSidebar}
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--pca-hover)]"
            style={{ color: "var(--pca-muted)" }}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Quick Nav Filter */}
      {(!sidebarCollapsed || isMobileDrawer) && (
        <div className="px-3 pt-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: "var(--pca-subtle)" }} />
            <input
              type="text"
              value={navFilter}
              onChange={(e) => setNavFilter(e.target.value)}
              placeholder="Filter modules…"
              aria-label="Filter navigation modules"
              className="w-full rounded-xl border py-1.5 pl-8 pr-3 text-xs outline-none transition-colors focus:border-[var(--pca-accent)]"
              style={{
                backgroundColor: "var(--pca-inset)",
                borderColor: "var(--pca-border)",
                color: "var(--pca-ink)",
              }}
            />
          </div>
        </div>
      )}

      {/* Navigation Sections */}
      <nav aria-label="Primary" className="flex flex-1 flex-col gap-3 overflow-y-auto px-2.5 py-3">
        {filteredSections.map((section) => (
          <div key={section.heading}>
            {!sidebarCollapsed || isMobileDrawer ? (
              <p
                className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-[0.07em]"
                style={{ color: "var(--pca-subtle)" }}
              >
                {section.heading}
              </p>
            ) : (
              <div className="mx-auto mb-1.5 h-px w-6" style={{ backgroundColor: "var(--pca-border)" }} />
            )}
            <div className="flex flex-col gap-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                const collapsed = sidebarCollapsed && !isMobileDrawer;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      if (isMobileDrawer) setMobileNavOpen(false);
                    }}
                    title={collapsed ? (item.full ?? item.label) : undefined}
                    aria-current={active ? "page" : undefined}
                    className={`group flex w-full min-w-0 items-center gap-2.5 rounded-xl py-1.5 text-[13px] outline-none transition-all focus-visible:ring-2 focus-visible:ring-[var(--pca-accent)] ${
                      collapsed ? "justify-center px-0" : "px-2.5"
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: "var(--pca-accent-soft)",
                            color: "var(--pca-accent)",
                            fontWeight: 600,
                          }
                        : { color: "var(--pca-muted)" }
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Dock */}
      <div className="shrink-0 border-t p-2.5" style={{ borderColor: "var(--pca-border)" }}>
        {(!sidebarCollapsed || isMobileDrawer) && (
          <a
            href="/"
            className="mb-1.5 flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--pca-hover)]"
            style={{ color: "var(--pca-accent)" }}
          >
            <span className="truncate">Overview Landing</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </a>
        )}
        <button
          type="button"
          onClick={() => {
            setSettingsOpen(true);
            if (isMobileDrawer) setMobileNavOpen(false);
          }}
          aria-haspopup="dialog"
          aria-expanded={settingsOpen}
          title="Profile & settings"
          className={`flex w-full items-center gap-2.5 rounded-xl py-2 text-left transition-colors hover:bg-[var(--pca-hover)] ${
            sidebarCollapsed && !isMobileDrawer ? "justify-center px-0" : "px-2.5"
          }`}
        >
          <span
            className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
            style={{ backgroundColor: "var(--pca-accent)" }}
          >
            {initialsOf(authUser?.name)}
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2"
              style={{
                backgroundColor:
                  backendHealthy === true
                    ? "var(--pca-success)"
                    : backendHealthy === false
                      ? "var(--pca-danger)"
                      : "var(--pca-warning)",
                boxShadow: "0 0 0 2px var(--pca-sidebar)",
              }}
            />
          </span>
          {(!sidebarCollapsed || isMobileDrawer) && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>
                  {authUser?.name ?? "Signed-in user"}
                </span>
                <span className="block truncate text-[11px]" style={{ color: "var(--pca-subtle)" }}>
                  {formatRole(authUser?.role)}
                </span>
              </span>
              <ChevronUp className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--pca-subtle)" }} />
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <ThemeProvider
      mode={theme === "clinical-dark" ? "dark" : "light"}
      lightTheme={pcaOpenUILightTheme}
      darkTheme={pcaOpenUIDarkTheme}
    >
      <div
        className="flex h-dvh w-full overflow-hidden transition-colors duration-200"
        style={{
          backgroundColor: "var(--pca-canvas)",
          color: "var(--pca-ink)",
          fontFamily: "var(--pca-font, Inter, system-ui, sans-serif)",
        }}
      >
        {/* Desktop Sidebar */}
        <aside
          className={`hidden shrink-0 border-r transition-all duration-200 lg:flex lg:flex-col ${
            sidebarCollapsed ? "w-[68px]" : "w-[244px]"
          }`}
          style={{
            backgroundColor: "var(--pca-sidebar)",
            borderColor: "var(--pca-border)",
          }}
        >
          {sidebarContent(false)}
        </aside>

        {/* Mobile Slide-Over Navigation Drawer */}
        {mobileNavOpen && (
          <div
            className="pca-animate-backdrop fixed inset-0 z-[95] flex backdrop-blur-sm lg:hidden"
            style={{ backgroundColor: "var(--pca-backdrop)" }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setMobileNavOpen(false);
            }}
          >
            <aside
              className="flex h-full w-[264px] max-w-[82vw] flex-col border-r shadow-2xl"
              style={{
                backgroundColor: "var(--pca-sidebar)",
                borderColor: "var(--pca-border)",
              }}
            >
              {sidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Right Column: Sticky TopHeaderBar + Scrollable Main Workspace */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <TopHeaderBar
            activeView={activeView}
            theme={theme}
            onSetTheme={setTheme}
            backendHealthy={backendHealthy}
            alertCount={alertCount}
            userName={authUser?.name}
            userRole={authUser?.role}
            onOpenMobileNav={() => setMobileNavOpen(true)}
            onOpenCommandPalette={() => setCommandOpen(true)}
            onOpenNotifications={() => setNotificationsOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
          />

          <main
            ref={mainRef}
            onScroll={(e) => { scrollByView.current[activeView] = e.currentTarget.scrollTop; }}
            className={
              FULL_HEIGHT_VIEWS.has(activeView)
                ? "relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
                : "relative min-w-0 flex-1 overflow-y-auto pb-24"
            }
          >
            {(visitedViews.has("dashboard") || activeView === "dashboard") && (
              <div className={activeView === "dashboard" ? "contents" : "hidden"} aria-hidden={activeView !== "dashboard"}>
                <BirdsEyeDashboard actionHandlers={actionHandlers} />
              </div>
            )}
            {(visitedViews.has("assessments") || activeView === "assessments") && (
              <div className={activeView === "assessments" ? "contents" : "hidden"} aria-hidden={activeView !== "assessments"}>
                <AssessmentsView />
              </div>
            )}
            {(visitedViews.has("generative-ui") || activeView === "generative-ui") && (
              <div className={activeView === "generative-ui" ? "contents" : "hidden"} aria-hidden={activeView !== "generative-ui"}>
                <GenerativeUIStudioView actionHandlers={actionHandlers} />
              </div>
            )}
            {(visitedViews.has("integrity-pilot") || activeView === "integrity-pilot") && (
              <div className={activeView === "integrity-pilot" ? "contents" : "hidden"} aria-hidden={activeView !== "integrity-pilot"}>
                <IntegrityPilotView />
              </div>
            )}
            {(visitedViews.has("cortex-telemetry") || activeView === "cortex-telemetry") && (
              <div className={activeView === "cortex-telemetry" ? "contents" : "hidden"} aria-hidden={activeView !== "cortex-telemetry"}>
                <CortexTelemetryPluginView />
              </div>
            )}
            {(visitedViews.has("workflows") || activeView === "workflows") && (
              <div className={activeView === "workflows" ? "contents" : "hidden"} aria-hidden={activeView !== "workflows"}>
                <div className="mx-auto max-w-[1440px] space-y-4 p-5 lg:p-6">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--pca-accent)" }}>
                      Generative Workflow Studio · OpenUI
                    </span>
                    <h1 className="mt-1 text-2xl font-semibold tracking-tight" style={{ color: "var(--pca-ink)" }}>
                      Generative Workflow Studio
                    </h1>
                    <p className="mt-0.5 text-xs" style={{ color: "var(--pca-muted)" }}>
                      Select any workflow to dynamically render live OpenUI clinical surfaces.
                    </p>
                  </div>
                  <GenerativeCanvas actionHandlers={actionHandlers} externalTrigger={{ intent: "referrals", seq: 1 }} />
                </div>
              </div>
            )}
            {(visitedViews.has("pa-copilot") || activeView === "pa-copilot") && (
              <div className={activeView === "pa-copilot" ? "contents" : "hidden"} aria-hidden={activeView !== "pa-copilot"}>
                <PriorAuthCopilot actionHandlers={actionHandlers} />
              </div>
            )}
            {(visitedViews.has("referral-intake") || activeView === "referral-intake") && (
              <div className={activeView === "referral-intake" ? "contents" : "hidden"} aria-hidden={activeView !== "referral-intake"}>
                <ReferralIntakeIAView />
              </div>
            )}
            {(visitedViews.has("prior-auth") || activeView === "prior-auth") && (
              <div className={activeView === "prior-auth" ? "contents" : "hidden"} aria-hidden={activeView !== "prior-auth"}>
                <PriorAuthorizationView />
              </div>
            )}
            {(visitedViews.has("sixty-day") || activeView === "sixty-day") && (
              <div className={activeView === "sixty-day" ? "contents" : "hidden"} aria-hidden={activeView !== "sixty-day"}>
                <SixtyDayView />
              </div>
            )}
            {(visitedViews.has("pcst") || activeView === "pcst") && (
              <div className={activeView === "pcst" ? "contents" : "hidden"} aria-hidden={activeView !== "pcst"}>
                <div className="flex min-h-0 flex-1 flex-col">
                  <ModuleIntro />
                  <PcstModuleView localWorkspace={<ReferralIntakeIAView focus="pcst" />} />
                </div>
              </div>
            )}
            {(visitedViews.has("forwardhealth-eligibility") || activeView === "forwardhealth-eligibility") && (
              <div className={activeView === "forwardhealth-eligibility" ? "contents" : "hidden"} aria-hidden={activeView !== "forwardhealth-eligibility"}>
                <div className="flex min-h-0 flex-1 flex-col">
                  <ForwardHealthEligibilityView mode="eligibility" />
                </div>
              </div>
            )}
            {(visitedViews.has("submitted-pas") || activeView === "submitted-pas") && (
              <div className={activeView === "submitted-pas" ? "contents" : "hidden"} aria-hidden={activeView !== "submitted-pas"}>
                <div className="flex min-h-0 flex-1 flex-col">
                  <ForwardHealthEligibilityView mode="submitted-pas" />
                </div>
              </div>
            )}
            {(visitedViews.has("chat") || activeView === "chat") && (
              <div className={activeView === "chat" ? "contents" : "hidden"} aria-hidden={activeView !== "chat"}>
                <div className="flex min-h-0 flex-1 flex-col">
                  <CommandStream actionHandlers={actionHandlers} />
                </div>
              </div>
            )}
            {(visitedViews.has("calendar") || activeView === "calendar") && (
              <div className={activeView === "calendar" ? "contents" : "hidden"} aria-hidden={activeView !== "calendar"}>
                <NurseCalendarView />
              </div>
            )}
            {(visitedViews.has("ehr") || activeView === "ehr") && (
              <div className={activeView === "ehr" ? "contents" : "hidden"} aria-hidden={activeView !== "ehr"}>
                <ClientEHRView />
              </div>
            )}
            {(visitedViews.has("pcw-crm") || activeView === "pcw-crm") && (
              <div className={activeView === "pcw-crm" ? "contents" : "hidden"} aria-hidden={activeView !== "pcw-crm"}>
                <PcwCrmView />
              </div>
            )}
            {(visitedViews.has("contacts") || activeView === "contacts") && (
              <div className={activeView === "contacts" ? "contents" : "hidden"} aria-hidden={activeView !== "contacts"}>
                <ContactsPageView />
              </div>
            )}
            {(visitedViews.has("npi") || activeView === "npi") && (
              <div className={activeView === "npi" ? "contents" : "hidden"} aria-hidden={activeView !== "npi"}>
                <NpiRegistryView />
              </div>
            )}
            {(visitedViews.has("email") || activeView === "email") && (
              <div className={activeView === "email" ? "contents" : "hidden"} aria-hidden={activeView !== "email"}>
                <div className="flex min-h-0 flex-1 flex-col">
                  <EmailCenterView />
                </div>
              </div>
            )}
            {(visitedViews.has("fax") || activeView === "fax") && (
              <div className={activeView === "fax" ? "contents" : "hidden"} aria-hidden={activeView !== "fax"}>
                <div className="flex min-h-0 flex-1 flex-col">
                  <FaxCenterView />
                </div>
              </div>
            )}
            {(visitedViews.has("voip") || activeView === "voip") && (
              <div className={activeView === "voip" ? "contents" : "hidden"} aria-hidden={activeView !== "voip"}>
                <VoipPhoneView />
              </div>
            )}
            {(visitedViews.has("interoffice") || activeView === "interoffice") && (
              <div className={activeView === "interoffice" ? "contents" : "hidden"} aria-hidden={activeView !== "interoffice"}>
                <InterofficeChatView />
              </div>
            )}
            {(visitedViews.has("files") || activeView === "files") && (
              <div className={activeView === "files" ? "contents" : "hidden"} aria-hidden={activeView !== "files"}>
                <div className="flex min-h-0 flex-1 flex-col">
                  <FileBrowserView />
                </div>
              </div>
            )}
            {(visitedViews.has("fh-forms") || activeView === "fh-forms") && (
              <div className={activeView === "fh-forms" ? "contents" : "hidden"} aria-hidden={activeView !== "fh-forms"}>
                <div className="flex min-h-0 flex-1 flex-col">
                  <FormsModuleView catalogOnly />
                </div>
              </div>
            )}
            {(visitedViews.has("forms") || activeView === "forms") && (
              <div className={activeView === "forms" ? "contents" : "hidden"} aria-hidden={activeView !== "forms"}>
                <div className="flex min-h-0 flex-1 flex-col">
                  <FormsModuleView />
                </div>
              </div>
            )}
            {(visitedViews.has("release-of-information") || activeView === "release-of-information") && (
              <div className={activeView === "release-of-information" ? "contents" : "hidden"} aria-hidden={activeView !== "release-of-information"}>
                <div className="flex min-h-0 flex-1 flex-col">
                  <FormsModuleView roiOnly />
                </div>
              </div>
            )}
            {(visitedViews.has("esign") || activeView === "esign") && (
              <div className={activeView === "esign" ? "contents" : "hidden"} aria-hidden={activeView !== "esign"}>
                <ESignCenterView actionHandlers={actionHandlers} />
              </div>
            )}
            {(visitedViews.has("billing") || activeView === "billing") && (
              <div className={activeView === "billing" ? "contents" : "hidden"} aria-hidden={activeView !== "billing"}>
                <BillingWorkspace actionHandlers={actionHandlers} />
              </div>
            )}
            {(visitedViews.has("scheduling") || activeView === "scheduling") && (
              <div className={activeView === "scheduling" ? "contents" : "hidden"} aria-hidden={activeView !== "scheduling"}>
                <SchedulingPayrollView />
              </div>
            )}
            {(visitedViews.has("incidents-grievances") || activeView === "incidents-grievances") && (
              <div className={activeView === "incidents-grievances" ? "contents" : "hidden"} aria-hidden={activeView !== "incidents-grievances"}>
                <IncidentsGrievancesView />
              </div>
            )}
            {(visitedViews.has("care-maximizer") || activeView === "care-maximizer") && (
              <div className={activeView === "care-maximizer" ? "contents" : "hidden"} aria-hidden={activeView !== "care-maximizer"}>
                <CareMaximizerView />
              </div>
            )}
            {(visitedViews.has("audit") || activeView === "audit") && (
              <div className={activeView === "audit" ? "contents" : "hidden"} aria-hidden={activeView !== "audit"}>
                <AuditWorkspace actionHandlers={actionHandlers} />
              </div>
            )}
            {(visitedViews.has("compliance") || activeView === "compliance") && (
              <div className={activeView === "compliance" ? "contents" : "hidden"} aria-hidden={activeView !== "compliance"}>
                <ComplianceHubView />
              </div>
            )}
            {(visitedViews.has("evv") || activeView === "evv") && (
              <div className={activeView === "evv" ? "contents" : "hidden"} aria-hidden={activeView !== "evv"}>
                <SandataEvvView />
              </div>
            )}
            {(visitedViews.has("portals") || activeView === "portals") && (
              <div className={activeView === "portals" ? "contents" : "hidden"} aria-hidden={activeView !== "portals"}>
                <PortalsWorkspaceView />
              </div>
            )}
            {(visitedViews.has("system-admin") || activeView === "system-admin") && (
              <div className={activeView === "system-admin" ? "contents" : "hidden"} aria-hidden={activeView !== "system-admin"}>
                <SystemAdminView />
              </div>
            )}
            {(visitedViews.has("clinical") || activeView === "clinical") && (
              <div className={activeView === "clinical" ? "contents" : "hidden"} aria-hidden={activeView !== "clinical"}>
                <OpenUIWorkspaceView view="clinical" actionHandlers={actionHandlers} />
              </div>
            )}
            {(visitedViews.has("artifacts") || activeView === "artifacts") && (
              <div className={activeView === "artifacts" ? "contents" : "hidden"} aria-hidden={activeView !== "artifacts"}>
                <ArtifactsView actionHandlers={actionHandlers} />
              </div>
            )}
            {(visitedViews.has("playground") || activeView === "playground") && (
              <div className={activeView === "playground" ? "contents" : "hidden"} aria-hidden={activeView !== "playground"}>
                <OpenUIPlayground actionHandlers={actionHandlers} />
              </div>
            )}
          </main>
        </div>

        {/* Global PDF e-Signature Window Pop-Up */}
        <ModalDialog
          open={Boolean(activePdfDoc)}
          onClose={() => openPdfSigner(null)}
          eyebrow="OpenUI Document Signing"
          title={activePdfDoc ? `${activePdfDoc.form_number} · ${activePdfDoc.title}` : "PDF e-Signature"}
          subtitle={activePdfDoc ? `${activePdfDoc.client_name} · ${activePdfDoc.signer_role}` : undefined}
          size="xl"
        >
          {activePdfDoc && (
            <OpenUIRenderer
              code={pdfModalDsl}
              actionHandlers={actionHandlers}
              showToolbar={false}
            />
          )}
        </ModalDialog>

        {/* Floating Nurse Rachel Assistant */}
        {activeView !== "chat" && (
          <>
            {chatPopupOpen && (
              <div
                role="dialog"
                aria-label="Nurse Rachel chat"
                className="pca-animate-modal pca-glass fixed bottom-[5.25rem] right-4 z-40 flex h-[min(560px,calc(100dvh-7rem))] w-[min(392px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[24px] border sm:right-5"
                style={{
                  borderColor: "var(--pca-border-strong)",
                  boxShadow: "var(--pca-shadow-lg)",
                }}
              >
                <div
                  className="flex shrink-0 items-center gap-3 border-b px-4 py-3"
                  style={{ borderColor: "var(--pca-border)" }}
                >
                  <span
                    className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                    style={{ backgroundColor: "var(--pca-teal)" }}
                  >
                    <Stethoscope className="h-[18px] w-[18px]" />
                    <span
                      className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: "var(--pca-success)", boxShadow: "0 0 0 2px var(--pca-surface)" }}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold leading-tight" style={{ color: "var(--pca-ink)" }}>
                      Nurse Rachel
                    </p>
                    <p className="truncate text-[11px] leading-tight" style={{ color: "var(--pca-teal)" }}>
                      Viewing: {(RACHEL_CONTEXT[activeView] ?? RACHEL_DEFAULT_CONTEXT).label}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setChatPopupOpen(false); setActiveView("chat"); }}
                    title="Open full chat"
                    aria-label="Open full chat"
                    className="rounded-full p-2 transition-colors hover:bg-[var(--pca-hover)]"
                    style={{ color: "var(--pca-muted)" }}
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatPopupOpen(false)}
                    title="Close chat"
                    aria-label="Close chat"
                    className="rounded-full p-2 transition-colors hover:bg-[var(--pca-hover)]"
                    style={{ color: "var(--pca-muted)" }}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="min-h-0 flex-1" style={{ backgroundColor: "var(--pca-surface)" }}>
                  <CommandStream
                    actionHandlers={actionHandlers}
                    variant="widget"
                    contextLabel={(RACHEL_CONTEXT[activeView] ?? RACHEL_DEFAULT_CONTEXT).label}
                    suggestions={(RACHEL_CONTEXT[activeView] ?? RACHEL_DEFAULT_CONTEXT).suggestions}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={toggleChatPopup}
              aria-label={chatPopupOpen ? "Close Nurse Rachel chat" : "Ask Nurse Rachel"}
              aria-expanded={chatPopupOpen}
              className="fixed bottom-5 right-4 z-40 flex h-12 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white transition-all hover:opacity-92 sm:right-5"
              style={{
                backgroundColor: "var(--pca-accent)",
                boxShadow: "var(--pca-shadow-md)",
              }}
            >
              {chatPopupOpen ? <X className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
              <span className="hidden sm:inline">{chatPopupOpen ? "Close" : "Ask Rachel"}</span>
            </button>
          </>
        )}

        {/* Toast Notifications */}
        {toasts.length > 0 && (
          <div className="pointer-events-none fixed bottom-5 left-1/2 z-[130] flex -translate-x-1/2 flex-col items-center gap-2">
            {toasts.map((t) => (
              <div
                key={t.id}
                className="pointer-events-auto flex items-center gap-3 rounded-full border px-4 py-2 text-xs font-medium shadow-lg backdrop-blur-md"
                style={{
                  backgroundColor:
                    t.tone === "success"
                      ? "var(--pca-surface-elevated)"
                      : t.tone === "error"
                        ? "var(--pca-surface-elevated)"
                        : "var(--pca-surface-elevated)",
                  borderColor:
                    t.tone === "success"
                      ? "var(--pca-success)"
                      : t.tone === "error"
                        ? "var(--pca-danger)"
                        : "var(--pca-border-strong)",
                  color:
                    t.tone === "success"
                      ? "var(--pca-success)"
                      : t.tone === "error"
                        ? "var(--pca-danger)"
                        : "var(--pca-ink)",
                }}
              >
                <span>{t.text}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  aria-label="Dismiss notification"
                  className="opacity-60 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Global Overlays: Command Palette, Notifications Drawer, Autofill, Auth & Settings */}
        <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
        <NotificationsDrawer
          open={notificationsOpen}
          onClose={() => setNotificationsOpen(false)}
          onCountChange={setAlertCount}
        />
        <GlobalContactAutofillMenu />
        <SessionAuthModal
          open={authModalOpen}
          locked={sessionLocked}
          onClose={() => {
            setAuthModalOpen(false);
            setSessionLocked(false);
          }}
          onAuthenticated={(user) => {
            setAuthUser(user);
            setSessionLocked(false);
          }}
        />
        <ProfileSettingsDialog
          open={settingsOpen}
          user={authUser}
          theme={theme}
          fontId={fontId}
          onClose={() => setSettingsOpen(false)}
          onSetTheme={setTheme}
          onSetFont={setFontId}
          onSwitchRole={() => {
            setSettingsOpen(false);
            setAuthModalOpen(true);
          }}
          onLock={() => {
            setSettingsOpen(false);
            setSessionLocked(true);
          }}
          onSignOut={() => {
            setSettingsOpen(false);
            void handleSignOut();
          }}
        />
      </div>
    </ThemeProvider>
  );
}
