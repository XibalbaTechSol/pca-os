import { ThemeProvider } from "@openuidev/react-ui/ThemeProvider";
import {
  Activity,
  BadgeCheck,
  Bookmark,
  Building2,
  Calculator,
  Calendar,
  CalendarClock,
  ClipboardCheck,
  Code2,
  DollarSign,
  FileSignature,
  FolderOpen,
  HeartPulse,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Maximize2,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Printer,
  Receipt,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Stethoscope,
  Users,
  Workflow,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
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
import ReferralIntakeIAView from "@/components/intake/ReferralIntakeIAView";
import GenerativeCanvas from "@/components/generative/GenerativeCanvas";
import GenerativeUIStudioView from "@/components/generative/GenerativeUIStudioView";
import CortexTelemetryPluginView from "@/components/cortex/CortexTelemetryPluginView";
import IntegrityPilotView from "@/components/integrity/IntegrityPilotView";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import EraIncidentsView from "@/components/operations/EraIncidentsView";
import SchedulingPayrollView from "@/components/operations/SchedulingPayrollView";
import PriorAuthCopilot from "@/components/pa/PriorAuthCopilot";
import OpenUIPlayground from "@/components/playground/OpenUIPlayground";
import PortalsWorkspaceView from "@/components/portals/PortalsWorkspaceView";
import GlobalContactAutofillMenu from "@/components/shared/GlobalContactAutofillMenu";
import AuditWorkspace from "@/components/workspaces/AuditWorkspace";
import BillingWorkspace from "@/components/workspaces/BillingWorkspace";
import OpenUIWorkspaceView from "@/components/workspaces/OpenUIWorkspaceView";
import { pcaOpenUITheme } from "@/config/openui/theme";
import { installGlobalUiAuditLogger } from "@/lib/auditLogger";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { type AgencyTheme, type AgencyView, useAgencyStore } from "@/store/agencyStore";

const NAV_SECTIONS: Array<{
  heading: string;
  items: Array<{
    id: AgencyView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}> = [
  {
    heading: "Command",
    items: [
      { id: "dashboard", label: "Agency Dashboard", icon: LayoutDashboard },
      { id: "generative-ui", label: "Generative UI Studio", icon: Sparkles },
      { id: "integrity-pilot", label: "Integrity Protocol Pilot", icon: ShieldCheck },
      { id: "cortex-telemetry", label: "Cortex Telemetry", icon: Activity },
    ],
  },
  {
    heading: "Generative Workflows",
    items: [
      { id: "workflows", label: "Intake, 60-Day & PCST", icon: Workflow },
      { id: "referral-intake", label: "Referral, Intake & IA", icon: Users },
      { id: "pa-copilot", label: "AI Prior Auth Copilot", icon: ClipboardCheck },
      { id: "chat", label: "Nurse Rachel AI", icon: Sparkles },
    ],
  },
  {
    heading: "Dedicated Modules",
    items: [
      { id: "ehr", label: "Client EHR", icon: HeartPulse },
      { id: "pcw-crm", label: "PCW Workforce CRM", icon: Users },
      { id: "contacts", label: "Contacts Directory", icon: Building2 },
      { id: "npi", label: "NPI Registry", icon: Stethoscope },
      { id: "email", label: "Agency Email", icon: Mail },
      { id: "fax", label: "HIPAA Fax Center", icon: Printer },
      { id: "voip", label: "Agency VoIP Phone", icon: Phone },
      { id: "interoffice", label: "Interoffice Team Chat", icon: MessageSquare },
      { id: "files", label: "Client & PCW Files", icon: FolderOpen },
      { id: "forms", label: "ForwardHealth Forms & PA", icon: ClipboardCheck },
      { id: "esign", label: "e-Signature & PDFs", icon: FileSignature },
      { id: "calendar", label: "Nurse Visits Calendar", icon: Calendar },
      { id: "scheduling", label: "Shift Scheduler & Payroll", icon: CalendarClock },
      { id: "billing", label: "837P Billing & Claims", icon: DollarSign },
      { id: "era-incidents", label: "835 ERA & Incidents", icon: Receipt },
      { id: "care-maximizer", label: "Care Maximizer & 271", icon: Calculator },
      { id: "audit", label: "Audit & DQA Compliance", icon: ShieldCheck },
      { id: "compliance", label: "Exclusions, RN & ROI", icon: BadgeCheck },
      { id: "evv", label: "Sandata EVV Console", icon: MapPin },
      { id: "portals", label: "Client & Field Portals", icon: Smartphone },
      { id: "clinical", label: "Care Plans Matrix", icon: Stethoscope },
      { id: "system-admin", label: "System Admin & Logs", icon: Server },
    ],
  },
  {
    heading: "OpenUI Studio",
    items: [
      { id: "artifacts", label: "Saved Artifacts", icon: Bookmark },
      { id: "playground", label: "OpenUI Playground", icon: Code2 },
    ],
  },
];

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

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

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
            setActiveView("dashboard");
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
      <div className="flex h-screen w-screen overflow-hidden bg-[#0b1117] text-slate-100">
        {/* Clinical Precision Left Rail */}
        <aside
          className={`flex shrink-0 flex-col border-r border-[#C9A84C]/25 bg-[#0A1F3A] transition-all duration-200 ${
            sidebarCollapsed ? "w-16" : "w-64"
          }`}
        >
          {/* Brand Header — Heritage Health Services Navy & Gold */}
          <div className="flex h-16 items-center justify-between border-b border-[#C9A84C]/20 px-3.5">
            {!sidebarCollapsed && (
              <div className="flex items-center gap-2.5 overflow-hidden">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#06101F] p-1 ring-1 ring-[#C9A84C]/40">
                  <img
                    src="/logo-header-light.png"
                    alt="Heritage Health Services Logo"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <p
                    className="truncate text-sm font-bold tracking-tight text-[#FAFAF8]"
                    style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                  >
                    Heritage Health
                  </p>
                  <p className="truncate text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#C9A84C]">
                    Services · wihhs.com
                  </p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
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
          <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-2">
            {NAV_SECTIONS.map((section) => (
              <div key={section.heading} className="space-y-1">
                {!sidebarCollapsed && (
                  <p className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    {section.heading}
                  </p>
                )}
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveView(item.id)}
                      title={item.label}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
                        active
                          ? "bg-[#132D50] !text-[#E6CFA0] ring-1 ring-[#C9A84C]/40"
                          : "!text-slate-200 hover:bg-[#132D50]/70 hover:!text-[#FAFAF8]"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!sidebarCollapsed && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Theme Switcher & Session Footer */}
          <div className="space-y-2 p-3">
            {!sidebarCollapsed && (
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: "clinical-dark", label: "Dark", dot: "bg-[#0b1117] ring-1 ring-sky-400" },
                    { id: "clinical-light", label: "Light", dot: "bg-[#f4f7fb] ring-1 ring-sky-600" },
                    { id: "clinical-mint", label: "Mint", dot: "bg-[#e6f1ed] ring-1 ring-teal-600" },
                    { id: "clinical-warm", label: "Warm", dot: "bg-[#f7f4ef] ring-1 ring-amber-600" },
                  ] as Array<{ id: AgencyTheme; label: string; dot: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTheme(t.id)}
                    title={`Switch to ${t.label} clinical theme`}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg px-1 py-1 text-[10px] font-medium transition ${
                      theme === t.id
                        ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40"
                        : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <span className={`h-2 w-2 shrink-0 rounded-full ${t.dot}`} />
                    {t.label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2 rounded-xl bg-zinc-900 px-2.5 py-2">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  backendHealthy === true
                    ? "bg-emerald-400"
                    : backendHealthy === false
                      ? "bg-red-400"
                      : "bg-amber-400"
                }`}
              />
              {!sidebarCollapsed && (
                <div className="flex min-w-0 flex-1 items-center justify-between gap-1">
                  <span className="truncate text-[11px] text-zinc-400">
                    {backendHealthy === true
                      ? `${authUser.name.split(",")[0]} (${authUser.role})`
                      : backendHealthy === false
                        ? "Backend Offline"
                        : "Connecting..."}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      title="Switch Role / Sign In"
                      className="rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] text-sky-300 hover:bg-zinc-700"
                    >
                      Role
                    </button>
                    <button
                      type="button"
                      onClick={() => setSessionLocked(true)}
                      title="Lock HIPAA Session"
                      className="rounded bg-zinc-800 p-1 text-amber-400 hover:bg-zinc-700"
                    >
                      <Lock className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      title="Sign Out"
                      className="rounded bg-zinc-800 p-1 text-rose-400 hover:bg-zinc-700"
                    >
                      <LogOut className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Main Clinical Workspace Area */}
        <main className="relative flex-1 overflow-y-auto bg-[#0b1117]">
          {activeView === "dashboard" && (
            <BirdsEyeDashboard actionHandlers={actionHandlers} />
          )}
          {activeView === "generative-ui" && (
            <GenerativeUIStudioView actionHandlers={actionHandlers} />
          )}
          {activeView === "integrity-pilot" && <IntegrityPilotView />}
          {activeView === "cortex-telemetry" && <CortexTelemetryPluginView />}
          {activeView === "workflows" && (
            <div className="mx-auto max-w-[1440px] space-y-4 p-5 lg:p-6">
              <div>
                <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
                  Generative Workflow Studio · GAIA OpenUI
                </span>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
                  New Client Intake, 60-Day Recerts, Prior Auth & PCST Workflows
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
          )}
          {activeView === "pa-copilot" && (
            <PriorAuthCopilot actionHandlers={actionHandlers} />
          )}
          {activeView === "referral-intake" && <ReferralIntakeIAView />}
          {activeView === "chat" && (
            <CommandStream actionHandlers={actionHandlers} />
          )}
          {activeView === "calendar" && <NurseCalendarView />}
          {activeView === "ehr" && <ClientEHRView />}
          {activeView === "pcw-crm" && <PcwCrmView />}
          {activeView === "contacts" && <ContactsPageView />}
          {activeView === "npi" && <NpiRegistryView />}
          {activeView === "email" && <EmailCenterView />}
          {activeView === "fax" && <FaxCenterView />}
          {activeView === "voip" && <VoipPhoneView />}
          {activeView === "interoffice" && <InterofficeChatView />}
          {activeView === "files" && <FileBrowserView />}
          {activeView === "forms" && <FormsModuleView />}
          {activeView === "esign" && (
            <ESignCenterView actionHandlers={actionHandlers} />
          )}
          {activeView === "billing" && (
            <BillingWorkspace actionHandlers={actionHandlers} />
          )}
          {activeView === "scheduling" && <SchedulingPayrollView />}
          {activeView === "era-incidents" && <EraIncidentsView />}
          {activeView === "care-maximizer" && <CareMaximizerView />}
          {activeView === "audit" && (
            <AuditWorkspace actionHandlers={actionHandlers} />
          )}
          {activeView === "compliance" && <ComplianceHubView />}
          {activeView === "evv" && <SandataEvvView />}
          {activeView === "portals" && <PortalsWorkspaceView />}
          {activeView === "system-admin" && <SystemAdminView />}
          {activeView === "clinical" && (
            <OpenUIWorkspaceView
              view={activeView}
              actionHandlers={actionHandlers}
            />
          )}
          {activeView === "artifacts" && (
            <ArtifactsView actionHandlers={actionHandlers} />
          )}
          {activeView === "playground" && (
            <OpenUIPlayground actionHandlers={actionHandlers} />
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

        {/* Global Floating Generative UI Chat Button & Pop-Up Window */}
        {activeView !== "chat" && (
          <>
            {chatPopupOpen && (
              <div className="fixed bottom-20 right-5 z-40 flex h-[640px] w-[92vw] max-w-[540px] flex-col overflow-hidden rounded-2xl border border-slate-400/20 bg-[#101820] shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-400/15 bg-[#15202b] px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#0ea5e9]" />
                    <span className="text-xs font-semibold text-slate-100">
                      Nurse Rachel AI · Live Generative UI
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setChatPopupOpen(false);
                        setActiveView("chat");
                      }}
                      title="Expand to full screen"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setChatPopupOpen(false)}
                      title="Close chat window"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-hidden">
                  <CommandStream actionHandlers={actionHandlers} />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={toggleChatPopup}
              aria-label="Toggle Generative AI Chat"
              className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#C9A84C] px-4 py-3 text-xs font-bold text-[#06101F] shadow-lg ring-1 ring-[#E6CFA0]/50 transition hover:bg-[#E6CFA0]"
            >
              {chatPopupOpen ? (
                <>
                  <X className="h-4 w-4" />
                  Close AI Chat
                </>
              ) : (
                <>
                  <MessageSquare className="h-4 w-4" />
                  Nurse Rachel AI
                </>
              )}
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
    </ThemeProvider>
  );
}
