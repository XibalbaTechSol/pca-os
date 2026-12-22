import { ThemeProvider } from "@openuidev/react-ui/ThemeProvider";
import {
  ExternalLink,
  Lock,
  LogOut,
  Maximize2,
  MessageSquare,
  Palette,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Stethoscope,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import SystemAdminView from "@/components/admin/SystemAdminView";
import ArtifactsView from "@/components/artifacts/ArtifactsView";
import SessionAuthModal, { type AuthUser } from "@/components/auth/SessionAuthModal";
import SignInPage from "@/components/auth/SignInPage";
import LandingPage from "@/components/landing/LandingPage";
import NurseCalendarView from "@/components/calendar/NurseCalendarView";
import CommandStream from "@/components/chat/CommandStream";
import CareMaximizerView from "@/components/clinical/CareMaximizerView";
import EmailCenterView from "@/components/communications/EmailCenterView";
import FaxCenterView from "@/components/communications/FaxCenterView";
import InterofficeChatView from "@/components/communications/InterofficeChatView";
import VoipPhoneView from "@/components/communications/VoipPhoneView";
import ComplianceHubView from "@/components/compliance/ComplianceHubView";
import ContactsPageView from "@/components/crm/ContactsPageView";
import NpiRegistryView from "@/components/crm/NpiRegistryView";
import PcwCrmView from "@/components/crm/PcwCrmView";
import BirdsEyeDashboard from "@/components/dashboard/BirdsEyeDashboard";
import ClientEHRView from "@/components/ehr/ClientEHRView";
import ESignCenterView from "@/components/esign/ESignCenterView";
import SandataEvvView from "@/components/evv/SandataEvvView";
import FileBrowserView from "@/components/files/FileBrowserView";
import FormsModuleView from "@/components/forms/FormsModuleView";
import ForwardHealthEligibilityView from "@/components/eligibility/ForwardHealthEligibilityView";
import ReferralIntakeIAView from "@/components/intake/ReferralIntakeIAView";
import GenerativeCanvas from "@/components/generative/GenerativeCanvas";
import GenerativeUIStudioView from "@/components/generative/GenerativeUIStudioView";
import CortexTelemetryPluginView from "@/components/cortex/CortexTelemetryPluginView";
import IntegrityPilotView from "@/components/integrity/IntegrityPilotView";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import IncidentsGrievancesView from "@/components/operations/EraIncidentsView";
import SchedulingPayrollView from "@/components/operations/SchedulingPayrollView";
import PriorAuthCopilot from "@/components/pa/PriorAuthCopilot";
import { ModuleIntro, PriorAuthorizationView, SixtyDayView } from "@/components/modules/DedicatedModules";
import PcstModuleView from "@/components/modules/PcstModuleView";
import OpenUIPlayground from "@/components/playground/OpenUIPlayground";
import PortalsWorkspaceView from "@/components/portals/PortalsWorkspaceView";
import GlobalContactAutofillMenu from "@/components/shared/GlobalContactAutofillMenu";
import AuditWorkspace from "@/components/workspaces/AuditWorkspace";
import BillingWorkspace from "@/components/workspaces/BillingWorkspace";
import OpenUIWorkspaceView from "@/components/workspaces/OpenUIWorkspaceView";
import { pcaOpenUITheme } from "@/config/openui/theme";
import { installGlobalUiAuditLogger } from "@/lib/auditLogger";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { type AgencyTheme, type AgencyView, useAgencyStore, viewFromHash } from "@/store/agencyStore";
import { NAV_SECTIONS } from "@/lib/navModules";



/** Nurse Rachel widget context: what the user is looking at right now.
 *  `view_context` is also sent to the backend on every chat (agencyStore),
 *  so Rachel answers about the current module, not in a vacuum. */
const RACHEL_CONTEXT: Partial<Record<AgencyView, { label: string; suggestions: string[] }>> = {
  dashboard: { label: "Agency Dashboard", suggestions: ["What needs my attention today?", "Summarize census & staffing", "Any compliance risks?"] },
  ehr: { label: "Client Roster", suggestions: ["Who is due for reassessment?", "Check a client's care plan", "Flag expiring authorizations"] },
  clinical: { label: "Care Plans & e-MAR", suggestions: ["Review this care plan", "60-day summary help", "PCST documentation tips"] },
  billing: { label: "837P Billing, Claims & 835 ERA", suggestions: ["Scrub 837P Medicaid claims & payer mix", "Why was this claim denied?", "A/R aging over 60 days"] },
  "incidents-grievances": { label: "Incidents & Grievances", suggestions: ["Open incidents needing RN review", "DHS 105.17 reporting deadlines", "Log a client grievance"] },
  evv: { label: "Sandata EVV Console", suggestions: ["Show live EVV shifts & geofence", "Fix a missed clock-out", "EVV rounding rules"] },
  scheduling: { label: "Shift Scheduler & Payroll", suggestions: ["Who can cover this shift?", "Overtime risks this week", "Unfilled shifts"] },
  calendar: { label: "Nurse Visits Calendar", suggestions: ["Today's RN visits", "Overdue supervisory visits", "Schedule a visit"] },
  compliance: { label: "Exclusions, RN & ROI", suggestions: ["Run DHS 105.17 readiness check", "Exclusion screening status", "ROI forms expiring"] },
  audit: { label: "Audit & DQA Compliance", suggestions: ["DQA audit readiness", "Recent deficiencies", "Documentation gaps"] },
  "referral-intake": { label: "Referral & Intake", suggestions: ["Intake checklist", "MCO referral status", "Who needs 271 verification?"] },
  "prior-auth": { label: "Prior Authorization", suggestions: ["Walk me through a Prior Auth", "PA compile queue", "PA denial appeal"] },
  "sixty-day": { label: "60-Day Recerts & Supervisory", suggestions: ["Who is due for a 60-day visit?", "Overdue supervisory visits", "Recert checklist"] },
  pcst: { label: "PCST (F-11133)", suggestions: ["PCST documentation tips", "ADL scoring help", "T1019 units calculation"] },
  "pa-copilot": { label: "PA Copilot", suggestions: ["Draft a PA justification", "Units calculation help", "PA denial appeal"] },
  "forwardhealth-eligibility": { label: "ForwardHealth Eligibility", suggestions: ["Who needs 271 verification?", "T1019 coverage check", "What does a 271 prove?"] },
  "submitted-pas": { label: "Submitted PAs", suggestions: ["Submitted PA status", "Which PAs are approved?", "PA packet checklist"] },
  "fh-forms": { label: "ForwardHealth Forms", suggestions: ["Which form do I need?", "Show fillable forms", "Open F-82009 HIPAA ROI"] },
  forms: { label: "Forms Studio", suggestions: ["Which form do I need?", "Open F-82009 HIPAA ROI", "Form deadlines"] },
  "release-of-information": { label: "Release of Information", suggestions: ["Hospital ROI fax numbers", "Autofill F-82009 for a client", "PA packet checklist"] },
  esign: { label: "e-Signature & PDFs", suggestions: ["Pending signatures", "Send a document for signing", "Signature compliance"] },
  email: { label: "Agency Email", suggestions: ["Draft a HIPAA email to an MCO", "Summarize my inbox", "Follow-ups due"] },
  fax: { label: "HIPAA Fax Center", suggestions: ["Open SRFax queue & cover sheet", "Failed faxes", "Fax a PA packet"] },
  voip: { label: "Agency VoIP Phone", suggestions: ["Show VoIP calls & SMS", "Telehealth script", "Missed calls"] },
};
const RACHEL_DEFAULT_CONTEXT = {
  label: "WI Medicaid / PCA",
  suggestions: ["Walk me through a Prior Auth", "Run DHS 105.17 readiness check", "Show live EVV shifts", "Scrub 837P claims"],
};

const THEME_CYCLE: AgencyTheme[] = [
  "clinical-dark",
  "clinical-light",
  "clinical-mint",
  "clinical-warm",
];

/** Settings → Font. Inter default: neutral, dense-UI legible, tabular figures.
 *  Mono/technical text (EDI, codes, IDs) intentionally stays monospace. */
const FONT_OPTIONS = [
  { id: "inter", name: "Inter", note: "Default · clean, dense UI", stack: "'Inter', system-ui, sans-serif" },
  { id: "public-sans", name: "Public Sans", note: "USWDS · government forms feel", stack: "'Public Sans', system-ui, sans-serif" },
  { id: "source-sans", name: "Source Sans 3", note: "Warm, highly readable", stack: "'Source Sans 3', system-ui, sans-serif" },
  { id: "ibm-plex", name: "IBM Plex Sans", note: "Technical, clinical", stack: "'IBM Plex Sans', system-ui, sans-serif" },
  { id: "atkinson", name: "Atkinson Hyperlegible", note: "Maximum letter clarity", stack: "'Atkinson Hyperlegible', system-ui, sans-serif" },
] as const;
type FontId = (typeof FONT_OPTIONS)[number]["id"];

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
  const [fontId, setFontId] = useState<FontId>(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("pca-font") : null;
    return FONT_OPTIONS.some((f) => f.id === saved) ? (saved as FontId) : "inter";
  });
  useEffect(() => {
    if (!document.getElementById("pca-fonts")) {
      const link = document.createElement("link");
      link.id = "pca-fonts"; link.rel = "stylesheet";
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
  }, [theme]);

  // Hash routing: back/forward + deep links restore the module.
  useEffect(() => {
    const onHash = () => { const v = viewFromHash(); if (v && v !== activeView) setActiveView(v); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [activeView, setActiveView]);

  // Keep visited modules mounted (hidden) so filters/tabs/drafts/scroll
  // survive navigating away and back instead of resetting on unmount.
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
    // Check live HttpOnly session cookie or saved Bearer token
    const checkSession = async () => {
      const hash = window.location.hash || "";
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
    } catch {
      /* ignore */
    }
    localStorage.removeItem("pca_auth_token");
    localStorage.removeItem("pca_auth_user");
    setAuthUser(null);
    setPublicScreen("landing");
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch {
      /* ignore */
    }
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

  // Build OpenUI DSL for the global PDF Signature Modal so even modal signing uses OpenUI!
  const pdfModalDsl = activePdfDoc
    ? `root = Stack([v], "column", "m")\nv = PdfSignatureViewer(${JSON.stringify(activePdfDoc.id)}, ${JSON.stringify(activePdfDoc.title)}, ${JSON.stringify(activePdfDoc.form_number)}, ${JSON.stringify(activePdfDoc.client_name)}, ${JSON.stringify(activePdfDoc.signer_role)}, ${JSON.stringify(activePdfDoc.pdf_url)}, ${JSON.stringify(activePdfDoc.status)})`
    : "";

  if (!authChecked) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#06101F] text-[#E6CFA0]">
        <div className="flex items-center gap-3 text-sm font-medium">
          <img src="/logo-header-light.png" alt="Heritage Health" className="h-8 w-8 object-contain" />
          <span>Verifying Heritage Health Services session...</span>
        </div>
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
            } catch {
              /* ignore */
            }
          }}
          onAuthenticated={(user) => {
            setAuthUser(user);
            // Keep the persisted/deep-linked module instead of resetting.
            setActiveView(viewFromHash() ?? activeView);
          }}
        />
      );
    }
    return (
      <LandingPage
        onSignIn={() => {
          setPublicScreen("signin");
          try {
            window.location.hash = "#signin";
          } catch {
            /* ignore */
          }
        }}
        onSignUp={() => {
          setPublicScreen("signup");
          try {
            window.location.hash = "#signup";
          } catch {
            /* ignore */
          }
        }}
      />
    );
  }

  return (
    <ThemeProvider
      mode={theme === "clinical-dark" ? "dark" : "light"}
      darkTheme={pcaOpenUITheme}
    >
      <div className="flex h-dvh w-full overflow-hidden bg-[#0b1117] text-slate-100" style={{ fontFamily: "var(--pca-font, Inter, system-ui, sans-serif)" }}>
        {/* Clinical Precision Left Rail */}
        <aside
          className={`flex shrink-0 flex-col border-r border-[#3e4850] bg-[#191c20] transition-all duration-200 ${
            sidebarCollapsed ? "w-16" : "w-[232px]"
          }`}
        >
          {/* Brand Header — Clinical Obsidian */}
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#3e4850] px-4">
            {!sidebarCollapsed && (
              <div className="flex min-w-0 items-center gap-3 overflow-hidden">
                <div
                  aria-label="Personal Care Agency OS geometric square mark"
                  className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#7bd0ff] bg-[#7bd0ff]/15"
                >
                  <div className="h-3 w-3 bg-[#7bd0ff]" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold tracking-tight text-[#e1e2e8]">
                    Personal Care Agency OS
                  </p>
                  <p className="truncate font-mono text-[9px] tabular-nums text-[#bec8d2]">
                    WI-PCA-44910 · Clinical Core
                  </p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              className="p-1.5 text-[#88929b] transition-colors hover:bg-[#272a2f] hover:text-[#e1e2e8]"
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Nav Links grouped into Command, Generative Workflows, Dedicated Modules, and OpenUI Studio */}
          <nav className="flex flex-1 flex-col gap-4 overflow-y-auto py-3">
            {NAV_SECTIONS.map((section) => (
              <div key={section.heading}>
                {!sidebarCollapsed && (
                  <p className="px-4 pb-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
                    {section.heading}
                  </p>
                )}
                <div className="flex flex-col">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveView(item.id)}
                        title={item.full ?? item.label}
                        className={`flex w-full min-w-0 items-center gap-2.5 border-l-2 px-4 py-2 text-[13px] transition-colors duration-150 ${
                          active
                            ? "border-[#7bd0ff] bg-[#272a2f] font-medium text-[#e1e2e8]"
                            : "border-transparent text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#7bd0ff]" : ""}`} />
                        {!sidebarCollapsed && (
                          <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          {/* Bottom Pinned Dock — single nav, matches the Stitch shell */}
          <div className="shrink-0 border-t border-[#3e4850] bg-[#191c20]">
            <a
              href="/"
              className="flex w-full items-center justify-between border-b border-[#3e4850] px-4 py-2 text-xs text-[#7bd0ff] transition-colors hover:bg-[#272a2f]"
            >
              {!sidebarCollapsed && <span className="truncate font-mono">Agency Desktop</span>}
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
            <div className="flex items-center gap-2.5 px-4 py-2.5">
              <UserRound className="h-4 w-4 shrink-0 text-[#4fdbc8]" />
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 shrink-0 ${
                        backendHealthy === true
                          ? "bg-emerald-400"
                          : backendHealthy === false
                            ? "bg-red-400"
                            : "bg-amber-400"
                      }`}
                    />
                    <span className="truncate text-xs font-medium text-[#e1e2e8]">
                      {authUser?.name ?? "Patricia Nolan, RN, BSN"}
                    </span>
                  </div>
                  <span className="mt-0.5 block truncate font-mono text-[10px] text-[#88929b]">
                    {authUser?.role ?? "Supervising RN"}
                  </span>
                  <div className="mt-1 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      title="Switch Role / Sign In"
                      className="border border-[#3e4850] px-1.5 py-0.5 font-mono text-[9px] text-[#7bd0ff] hover:bg-[#272a2f]"
                    >
                      ROLE
                    </button>
                    <button
                      type="button"
                      onClick={() => setSessionLocked(true)}
                      title="Lock HIPAA Session"
                      className="border border-[#3e4850] p-1 text-amber-400 hover:bg-[#272a2f]"
                    >
                      <Lock className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      title="Sign Out"
                      className="border border-[#3e4850] p-1 text-rose-400 hover:bg-[#272a2f]"
                    >
                      <LogOut className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => setSettingsOpen(true)} title="Settings"
                      className="border border-[#3e4850] p-1 text-[#88929b] hover:bg-[#272a2f] hover:text-[#e1e2e8]">
                      <Settings className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setTheme(THEME_CYCLE[(THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length])
                      }
                      title="Cycle clinical theme"
                      className="ml-auto border border-[#3e4850] p-1 text-[#88929b] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                    >
                      <Palette className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Main Clinical Workspace Area */}
        <main
          ref={mainRef}
          onScroll={(e) => { scrollByView.current[activeView] = e.currentTarget.scrollTop; }}
          className={
            (activeView === "chat" || activeView === "email" || activeView === "fax" || activeView === "files" || activeView === "forms" || activeView === "fh-forms" || activeView === "release-of-information" || activeView === "calendar" || activeView === "billing" || activeView === "forwardhealth-eligibility" || activeView === "submitted-pas")
              ? "relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#0b0e12]"
              : "relative min-w-0 flex-1 overflow-y-auto bg-[#0b1117] pb-24"
          }
        >
          {(visitedViews.has("dashboard") || activeView === "dashboard") && (
            <div className={activeView === "dashboard" ? "contents" : "hidden"} aria-hidden={activeView !== "dashboard"}>
            <BirdsEyeDashboard actionHandlers={actionHandlers} />
            </div>
          )}
          {(visitedViews.has("generative-ui") || activeView === "generative-ui") && (
            <div className={activeView === "generative-ui" ? "contents" : "hidden"} aria-hidden={activeView !== "generative-ui"}>
            <GenerativeUIStudioView actionHandlers={actionHandlers} />
            </div>
          )}
          {(visitedViews.has("integrity-pilot") || activeView === "integrity-pilot") && (
            <div className={activeView === "integrity-pilot" ? "contents" : "hidden"} aria-hidden={activeView !== "integrity-pilot"}><IntegrityPilotView /></div>
          )}
          {(visitedViews.has("cortex-telemetry") || activeView === "cortex-telemetry") && (
            <div className={activeView === "cortex-telemetry" ? "contents" : "hidden"} aria-hidden={activeView !== "cortex-telemetry"}><CortexTelemetryPluginView /></div>
          )}
          {(visitedViews.has("workflows") || activeView === "workflows") && (
            <div className={activeView === "workflows" ? "contents" : "hidden"} aria-hidden={activeView !== "workflows"}>
            <div className="mx-auto max-w-[1440px] space-y-4 p-5 lg:p-6">
              <div>
                <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
                  Generative Workflow Studio · GAIA OpenUI
                </span>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
                  Generative Workflow Studio (legacy combined view)
                </h1>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Click any workflow or option below to dynamically generate and step through live OpenUI clinical surfaces.
                </p>
              </div>
              <GenerativeCanvas
                actionHandlers={actionHandlers}
                externalTrigger={{ intent: "referrals", seq: 1 }}
              />
            </div>
            </div>
          )}
          {(visitedViews.has("pa-copilot") || activeView === "pa-copilot") && (
            <div className={activeView === "pa-copilot" ? "contents" : "hidden"} aria-hidden={activeView !== "pa-copilot"}>
            <PriorAuthCopilot actionHandlers={actionHandlers} />
            </div>
          )}
          {(visitedViews.has("referral-intake") || activeView === "referral-intake") && (
            <div className={activeView === "referral-intake" ? "contents" : "hidden"} aria-hidden={activeView !== "referral-intake"}><ReferralIntakeIAView /></div>
          )}
          {(visitedViews.has("prior-auth") || activeView === "prior-auth") && (
            <div className={activeView === "prior-auth" ? "contents" : "hidden"} aria-hidden={activeView !== "prior-auth"}><PriorAuthorizationView /></div>
          )}
          {(visitedViews.has("sixty-day") || activeView === "sixty-day") && (
            <div className={activeView === "sixty-day" ? "contents" : "hidden"} aria-hidden={activeView !== "sixty-day"}><SixtyDayView /></div>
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
            <div className={activeView === "calendar" ? "contents" : "hidden"} aria-hidden={activeView !== "calendar"}><NurseCalendarView /></div>
          )}
          {(visitedViews.has("ehr") || activeView === "ehr") && (
            <div className={activeView === "ehr" ? "contents" : "hidden"} aria-hidden={activeView !== "ehr"}><ClientEHRView /></div>
          )}
          {(visitedViews.has("pcw-crm") || activeView === "pcw-crm") && (
            <div className={activeView === "pcw-crm" ? "contents" : "hidden"} aria-hidden={activeView !== "pcw-crm"}><PcwCrmView /></div>
          )}
          {(visitedViews.has("contacts") || activeView === "contacts") && (
            <div className={activeView === "contacts" ? "contents" : "hidden"} aria-hidden={activeView !== "contacts"}><ContactsPageView /></div>
          )}
          {(visitedViews.has("npi") || activeView === "npi") && (
            <div className={activeView === "npi" ? "contents" : "hidden"} aria-hidden={activeView !== "npi"}><NpiRegistryView /></div>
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
            <div className={activeView === "voip" ? "contents" : "hidden"} aria-hidden={activeView !== "voip"}><VoipPhoneView /></div>
          )}
          {(visitedViews.has("interoffice") || activeView === "interoffice") && (
            <div className={activeView === "interoffice" ? "contents" : "hidden"} aria-hidden={activeView !== "interoffice"}><InterofficeChatView /></div>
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
            <div className={activeView === "scheduling" ? "contents" : "hidden"} aria-hidden={activeView !== "scheduling"}><SchedulingPayrollView /></div>
          )}
          {(visitedViews.has("incidents-grievances") || activeView === "incidents-grievances") && (
            <div className={activeView === "incidents-grievances" ? "contents" : "hidden"} aria-hidden={activeView !== "incidents-grievances"}><IncidentsGrievancesView /></div>
          )}
          {(visitedViews.has("care-maximizer") || activeView === "care-maximizer") && (
            <div className={activeView === "care-maximizer" ? "contents" : "hidden"} aria-hidden={activeView !== "care-maximizer"}><CareMaximizerView /></div>
          )}
          {(visitedViews.has("audit") || activeView === "audit") && (
            <div className={activeView === "audit" ? "contents" : "hidden"} aria-hidden={activeView !== "audit"}>
            <AuditWorkspace actionHandlers={actionHandlers} />
            </div>
          )}
          {(visitedViews.has("compliance") || activeView === "compliance") && (
            <div className={activeView === "compliance" ? "contents" : "hidden"} aria-hidden={activeView !== "compliance"}><ComplianceHubView /></div>
          )}
          {(visitedViews.has("evv") || activeView === "evv") && (
            <div className={activeView === "evv" ? "contents" : "hidden"} aria-hidden={activeView !== "evv"}><SandataEvvView /></div>
          )}
          {(visitedViews.has("portals") || activeView === "portals") && (
            <div className={activeView === "portals" ? "contents" : "hidden"} aria-hidden={activeView !== "portals"}><PortalsWorkspaceView /></div>
          )}
          {(visitedViews.has("system-admin") || activeView === "system-admin") && (
            <div className={activeView === "system-admin" ? "contents" : "hidden"} aria-hidden={activeView !== "system-admin"}><SystemAdminView /></div>
          )}
          {(visitedViews.has("clinical") || activeView === "clinical") && (
            <div className={activeView === "clinical" ? "contents" : "hidden"} aria-hidden={activeView !== "clinical"}>
            <OpenUIWorkspaceView
              view="clinical"
              actionHandlers={actionHandlers}
            />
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

        {/* Global Interactive PDF e-Signature Modal (Rendered natively via OpenUI!) */}
        {activePdfDoc && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
            <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-[#18181b] p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#00bbff]">
                  OpenUI Dynamic PDF e-Signature Surface
                </span>
                <button
                  type="button"
                  onClick={() => openPdfSigner(null)}
                  className="rounded-lg bg-zinc-800 p-1.5 text-zinc-400 hover:text-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <OpenUIRenderer
                code={pdfModalDsl}
                actionHandlers={actionHandlers}
                showToolbar={false}
              />
            </div>
          </div>
        )}

        {/* Nurse Rachel — floating context-aware chat widget */}
        {activeView !== "chat" && (
          <>
            {chatPopupOpen && (
              <div
                role="dialog"
                aria-label="Nurse Rachel chat"
                className="fixed bottom-[5.5rem] right-4 z-40 flex h-[min(560px,calc(100dvh-7rem))] w-[min(384px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl bg-[#0f1720]/95 shadow-2xl shadow-black/50 ring-1 ring-white/10 backdrop-blur-xl sm:right-5"
              >
                <div className="flex shrink-0 items-center gap-3 px-4 pb-2 pt-3.5">
                  <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-500/15 ring-1 ring-teal-400/40">
                    <Stethoscope className="h-[18px] w-[18px] text-teal-300" />
                    <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0f1720]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold leading-tight text-slate-50">Nurse Rachel</p>
                    <p className="truncate text-[11px] leading-tight text-teal-300/90">
                      Viewing: {(RACHEL_CONTEXT[activeView] ?? RACHEL_DEFAULT_CONTEXT).label}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setChatPopupOpen(false); setActiveView("chat"); }}
                    title="Open full chat"
                    aria-label="Open full chat"
                    className="rounded-full p-2 text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatPopupOpen(false)}
                    title="Close chat"
                    aria-label="Close chat"
                    className="rounded-full p-2 text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="min-h-0 flex-1">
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
              className="group fixed bottom-5 right-4 z-40 flex h-14 items-center gap-2.5 rounded-full bg-teal-600 pl-4 pr-5 text-sm font-semibold text-white shadow-xl shadow-teal-950/40 ring-1 ring-teal-300/40 transition hover:bg-teal-500 sm:right-5"
            >
              {chatPopupOpen ? <X className="h-5 w-5" /> : <MessageSquare className="h-5 w-5" />}
              <span className="hidden sm:inline">{chatPopupOpen ? "Close" : "Ask Rachel"}</span>
            </button>
          </>
        )}

        {/* Google-Style Bottom-Center Snackbar Toasts (never intercepts top-right headers or bottom-right AI button) */}
        {toasts.length > 0 && (
          <div className="pointer-events-none fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`pointer-events-auto flex items-center gap-3 rounded-xl px-4 py-2.5 text-xs font-medium shadow-lg ${
                  t.tone === "success"
                    ? "bg-emerald-950/95 text-emerald-300 ring-1 ring-emerald-500/30"
                    : t.tone === "error"
                      ? "bg-red-950/95 text-red-300 ring-1 ring-red-500/30"
                      : "bg-zinc-800 text-zinc-200 ring-1 ring-zinc-700"
                }`}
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
      </div>

        {settingsOpen && (
          <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-label="Settings">
            <div className="w-full max-w-md rounded-2xl border border-[#3e4850] bg-[#191c20] p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#e1e2e8]">Settings</h2>
                <button type="button" onClick={() => setSettingsOpen(false)} title="Close" className="p-1 text-[#88929b] hover:text-white"><X className="h-4 w-4" /></button>
              </div>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-[#88929b]">Font</p>
              <div className="mt-2 space-y-1.5">
                {FONT_OPTIONS.map((f) => (
                  <button key={f.id} type="button" onClick={() => setFontId(f.id)}
                    className={`flex w-full min-w-0 items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left ${fontId === f.id ? "border-[#7bd0ff] bg-[#272a2f]" : "border-[#3e4850] hover:bg-[#272a2f]"}`}>
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-[#e1e2e8]" style={{ fontFamily: f.stack }}>{f.name}</span>
                      <span className="block truncate text-[11px] text-[#88929b]">{f.note}</span>
                    </span>
                    <span className="shrink-0 text-sm text-[#bec8d2]" style={{ fontFamily: f.stack }}>Aa 123</span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-[#88929b]">Saved on this device. Codes, IDs, and EDI data stay monospace for accuracy.</p>
            </div>
          </div>
        )}
    </ThemeProvider>
  );
}
