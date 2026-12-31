import { create } from "zustand";
import {
  api,
  type DashboardSnapshot,
  type ESignItem,
  type OpenUIArtifact,
  type PAWalkthrough,
} from "@/lib/api";
import { logUserAction } from "@/lib/auditLogger";
import { getDeviceLocation } from "@/lib/geo";

export type AgencyTheme =
  | "clinical-dark"
  | "clinical-light"
  | "clinical-mint"
  | "clinical-warm";

export type AgencyView =
  | "dashboard"
  | "generative-ui"
  | "integrity-pilot"
  | "cortex-telemetry"
  | "workflows"
  | "referral-intake"
  | "prior-auth"
  | "pa-copilot"
  | "sixty-day"
  | "pcst"
  | "forwardhealth-eligibility"
  | "submitted-pas"
  | "chat"
  | "calendar"
  | "ehr"
  | "pcw-crm"
  | "contacts"
  | "npi"
  | "email"
  | "fax"
  | "voip"
  | "interoffice"
  | "files"
  | "forms"
  | "fh-forms"
  | "release-of-information"
  | "esign"
  | "billing"
  | "audit"
  | "compliance"
  | "care-maximizer"
  | "scheduling"
  | "incidents-grievances"
  | "portals"
  | "system-admin"
  | "evv"
  | "clinical"
  | "assessments"
  | "artifacts"
  | "playground";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  source?: string;
  timestamp: string;
  inferenceLabel?: string;
  memoryLabel?: string;
}

export interface ToastNotice {
  id: string;
  text: string;
  tone: "success" | "info" | "error";
}

interface AgencyState {
  theme: AgencyTheme;
  activeView: AgencyView;
  sidebarCollapsed: boolean;
  backendHealthy: boolean | null;
  dashboard: DashboardSnapshot | null;
  dashboardLoading: boolean;
  paWalkthrough: PAWalkthrough | null;
  paLoading: boolean;
  artifacts: OpenUIArtifact[];
  artifactsLoading: boolean;
  artifactsError: string | null;
  messages: ChatMessage[];
  composerText: string;
  chatBusy: boolean;
  useHarness: boolean;
  chatPopupOpen: boolean;
  selectedEhrClientId: string | null;
  selectedStaffId: string | null;
  selectedContactId: string | null;
  selectedInterofficeRoomId: string | null;
  activePdfDoc: ESignItem | null;
  toasts: ToastNotice[];

  setTheme: (theme: AgencyTheme) => void;
  setActiveView: (view: AgencyView) => void;
  openClientEhr: (clientId: string) => void;
  openStaffCrm: (staffId: string) => void;
  openContactRecord: (contactId: string) => void;
  openInterofficeRoom: (roomId: string) => void;
  toggleSidebar: () => void;
  setChatPopupOpen: (open: boolean) => void;
  toggleChatPopup: () => void;
  setComposerText: (text: string) => void;
  appendComposerText: (text: string) => void;
  setUseHarness: (enabled: boolean) => void;
  openPdfSigner: (doc: ESignItem | null) => void;
  pushToast: (text: string, tone?: "success" | "info" | "error") => void;
  dismissToast: (id: string) => void;

  loadDashboard: () => Promise<void>;
  loadPAWalkthrough: (clientId?: string) => Promise<void>;
  advancePAStep: (clientId: string, stepKey: string, notes?: string) => Promise<void>;
  loadArtifacts: () => Promise<void>;
  saveArtifact: (title: string, dslCode: string, sourcePrompt?: string) => Promise<void>;
  deleteArtifact: (id: string) => Promise<void>;
  sendChat: (text?: string, clientId?: string) => Promise<void>;
  executeAgencyAction: (
    actionName: string,
    params: Record<string, unknown>,
    humanFriendlyMessage: string,
  ) => Promise<void>;
}

const AGENCY_VIEWS: readonly AgencyView[] = [
  "dashboard","generative-ui","integrity-pilot","cortex-telemetry","workflows",
  "referral-intake","prior-auth","pa-copilot","sixty-day","pcst",
  "forwardhealth-eligibility","submitted-pas","chat","calendar","ehr","pcw-crm",
  "contacts","npi","email","fax","voip","interoffice","files","forms","fh-forms",
  "release-of-information","esign","billing","audit","compliance","care-maximizer",
  "scheduling","incidents-grievances","portals","system-admin","evv","clinical",
  "assessments","artifacts","playground",
];
const THEMES: readonly AgencyTheme[] = ["clinical-light","clinical-dark","clinical-mint","clinical-warm"];
function stored(key: string): string | null {
  try { return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null; } catch { return null; }
}
function persist(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* private mode */ }
}
const WELCOME: ChatMessage = {
  id: "welcome-1", role: "assistant", source: "agency-os",
  timestamp: new Date().toISOString(),
  content: "Welcome to **Personal Care Agency OS** on GAIA OpenUI. Ask me to walk through a **Wisconsin Medicaid Prior Authorization**, open a **PDF with live e-signature**, run a **DHS 105.17 DQA deficiency sweep**, or scrub **837P claims**.",
};
function initialMessages(): ChatMessage[] {
  try {
    const raw = stored("pca-rachel-messages");
    if (raw) {
      const parsed = JSON.parse(raw) as ChatMessage[];
      if (Array.isArray(parsed) && parsed.length) return parsed.slice(-100);
    }
  } catch { /* ignore */ }
  return [WELCOME];
}
function persistMessages(messages: ChatMessage[]) {
  persist("pca-rachel-messages", JSON.stringify(messages.slice(-100)));
}
function chatSessionId(): string {
  let id = stored("pca-rachel-session");
  if (!id) { id = `rachel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; persist("pca-rachel-session", id); }
  return id;
}
/** Hash route (#/billing) wins, then last view, then dashboard. */
export function viewFromHash(): AgencyView | null {
  if (typeof window === "undefined") return null;
  const m = window.location.hash.match(/^#\/([a-z0-9-]+)$/);
  return m && (AGENCY_VIEWS as readonly string[]).includes(m[1]) ? (m[1] as AgencyView) : null;
}
function initialView(): AgencyView {
  const fromHash = viewFromHash();
  if (fromHash) return fromHash;
  const saved = stored("pca-active-view");
  return saved && (AGENCY_VIEWS as readonly string[]).includes(saved) ? (saved as AgencyView) : "dashboard";
}
function persistView(view: AgencyView) {
  persist("pca-active-view", view);
  try {
    const target = `#/${view}`;
    if (window.location.hash !== target) window.history.replaceState(null, "", target);
  } catch { /* ignore */ }
}

export const useAgencyStore = create<AgencyState>((set, get) => ({
  theme: (() => { const t = stored("pca_theme"); return t && (THEMES as readonly string[]).includes(t) ? (t as AgencyTheme) : "clinical-light"; })(),
  activeView: initialView(),
  sidebarCollapsed: stored("pca-sidebar-collapsed") === "1",
  backendHealthy: null,
  dashboard: null,
  dashboardLoading: false,
  paWalkthrough: null,
  paLoading: false,
  artifacts: [],
  artifactsLoading: false,
  artifactsError: null,
  messages: initialMessages(),
  composerText: "",
  chatBusy: false,
  // Default ON (persisted): live provider answers; synthesizer is fallback only.
  useHarness: stored("pca-rachel-harness") !== "0",
  chatPopupOpen: false,
  selectedEhrClientId: null,
  selectedStaffId: null,
  selectedContactId: null,
  selectedInterofficeRoomId: null,
  activePdfDoc: null,
  toasts: [],

  setTheme: (theme) => {
    try {
      const root = document.documentElement;
      root.classList.add("pca-theme-switching");
      localStorage.setItem("pca_theme", theme);
      root.dataset.theme = theme;
      root.classList.toggle("dark", theme === "clinical-dark");
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => root.classList.remove("pca-theme-switching"));
      });
    } catch {
      // ignore
    }
    logUserAction("SWITCH_THEME", "THEME", theme);
    set({ theme });
  },
  setActiveView: (view) => {
    logUserAction("NAVIGATE_VIEW", "VIEW", view);
    persistView(view);
    set({ activeView: view });
  },
  openClientEhr: (clientId) => {
    logUserAction("OPEN_CLIENT_EHR", "CLIENT", clientId);
    persistView("ehr"); set({ selectedEhrClientId: clientId, activeView: "ehr" });
  },
  openStaffCrm: (staffId) => {
    logUserAction("OPEN_STAFF_CRM", "STAFF", staffId);
    persistView("pcw-crm"); set({ selectedStaffId: staffId, activeView: "pcw-crm" });
  },
  openContactRecord: (contactId) => {
    logUserAction("OPEN_CONTACT", "CONTACT", contactId);
    persistView("contacts"); set({ selectedContactId: contactId, activeView: "contacts" });
  },
  openInterofficeRoom: (roomId) => {
    logUserAction("OPEN_INTEROFFICE_ROOM", "INTEROFFICE", roomId);
    persistView("interoffice"); set({ selectedInterofficeRoomId: roomId, activeView: "interoffice" });
  },
  toggleSidebar: () => set((s) => { persist("pca-sidebar-collapsed", s.sidebarCollapsed ? "0" : "1"); return { sidebarCollapsed: !s.sidebarCollapsed }; }),
  setChatPopupOpen: (open) => set({ chatPopupOpen: open }),
  toggleChatPopup: () => set((s) => ({ chatPopupOpen: !s.chatPopupOpen })),
  setComposerText: (text) => set({ composerText: text }),
  appendComposerText: (text) =>
    set((s) => ({
      composerText: s.composerText ? `${s.composerText} ${text}` : text,
    })),
  setUseHarness: (enabled) => { persist("pca-rachel-harness", enabled ? "1" : "0"); set({ useHarness: enabled }); },
  openPdfSigner: (doc) => set({ activePdfDoc: doc }),

  pushToast: (text, tone = "info") => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4500);
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  loadDashboard: async () => {
    set({ dashboardLoading: true });
    try {
      const [health, snap] = await Promise.all([api.health(), api.dashboard()]);
      set({
        backendHealthy: health.status === "HEALTHY",
        dashboard: snap,
        dashboardLoading: false,
      });
    } catch (err) {
      set({ backendHealthy: false, dashboardLoading: false });
      get().pushToast(
        `Backend unreachable (Port 7005): ${err instanceof Error ? err.message : String(err)}`,
        "error",
      );
    }
  },

  loadPAWalkthrough: async (clientId) => {
    set({ paLoading: true });
    try {
      const wt = await api.paWalkthrough(clientId);
      set({ paWalkthrough: wt, paLoading: false });
    } catch (err) {
      set({ paLoading: false });
      get().pushToast(
        `Failed to load Prior Auth walkthrough: ${err instanceof Error ? err.message : String(err)}`,
        "error",
      );
    }
  },

  advancePAStep: async (clientId, stepKey, notes) => {
    set({ paLoading: true });
    try {
      const res = await api.advancePAStep({
        client_id: clientId,
        step_key: stepKey,
        notes,
      });
      set({ paWalkthrough: res.walkthrough, paLoading: false });
      get().pushToast(res.action_message, "success");
      void get().loadDashboard();
    } catch (err) {
      set({ paLoading: false });
      get().pushToast(
        `PA step failed: ${err instanceof Error ? err.message : String(err)}`,
        "error",
      );
    }
  },

  loadArtifacts: async () => {
    set({ artifactsLoading: true, artifactsError: null });
    try {
      const res = await api.listArtifacts();
      set({ artifacts: res.artifacts, artifactsLoading: false });
    } catch (err) {
      set({
        artifactsError: err instanceof Error ? err.message : String(err),
        artifactsLoading: false,
      });
    }
  },

  saveArtifact: async (title, dslCode, sourcePrompt) => {
    try {
      await api.createArtifact({
        title,
        kind: "dashboard",
        dsl_code: dslCode,
        source_prompt: sourcePrompt,
      });
      get().pushToast(`Pinned artifact "${title}"`, "success");
      void get().loadArtifacts();
    } catch (err) {
      get().pushToast(
        `Could not save artifact: ${err instanceof Error ? err.message : String(err)}`,
        "error",
      );
    }
  },

  deleteArtifact: async (id) => {
    try {
      await api.deleteArtifact(id);
      set((s) => ({ artifacts: s.artifacts.filter((a) => a.id !== id) }));
      get().pushToast("Artifact removed", "info");
    } catch (err) {
      get().pushToast(
        `Delete failed: ${err instanceof Error ? err.message : String(err)}`,
        "error",
      );
    }
  },

  sendChat: async (overrideText, clientId) => {
    const text = (overrideText ?? get().composerText).trim();
    if (!text || get().chatBusy) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };
    const history = get().messages
      .filter((m) => m.id !== "welcome-1")
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));
    set((s) => {
      const messages = [...s.messages, userMsg];
      persistMessages(messages);
      return {
        messages,
        composerText: "",
        chatBusy: true,
        activeView: s.chatPopupOpen ? s.activeView : (persistView("chat"), "chat" as AgencyView),
      };
    });

    try {
      const res = await api.chat({
        message: text,
        client_id: clientId,
        view_context: get().activeView,
        use_harness: get().useHarness,
        history,
        session_id: chatSessionId(),
      });
      const mw = res.memory_write?.status;
      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: res.reply,
        source: res.source,
        timestamp: new Date().toISOString(),
        inferenceLabel: res.source === "nurse-rachel-harness"
          ? `Live LLM${res.inference?.model ? ` · ${res.inference.model}` : ""}`
          : "Live-DB synthesizer (fallback)",
        memoryLabel: mw === "OK" ? "Memory saved to Super-Cortex"
          : mw === "NOT_CONFIGURED" ? "Memory not configured (Super-Cortex key needed)"
          : mw ? `Memory: ${mw}` : undefined,
      };
      set((s) => {
        const messages = [...s.messages, assistantMsg];
        persistMessages(messages);
        return {
          messages,
          chatBusy: false,
          ...(res.pa_walkthrough ? { paWalkthrough: res.pa_walkthrough } : {}),
        };
      });
    } catch (err) {
      set((s) => ({
        messages: [
          ...s.messages,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            source: "error",
            content: `Unable to reach Agency OS backend: ${err instanceof Error ? err.message : String(err)}`,
            timestamp: new Date().toISOString(),
          },
        ],
        chatBusy: false,
      }));
    }
  },

  executeAgencyAction: async (actionName, params, humanFriendlyMessage) => {
    const toast = get().pushToast;
    try {
      if (actionName === "sandata_sync") {
        await api.sandataSync(params.shiftId ? String(params.shiftId) : undefined);
        toast("Synced EVV visit(s) with Wisconsin Sandata aggregator", "success");
      } else if (actionName === "evv_clock_out" && params.shiftId) {
        const location = await getDeviceLocation();
        if (!location) {
          toast("Clock-out needs your device location. Enable location access and retry.", "error");
          return;
        }
        await api.clockOutShift(String(params.shiftId), location);
        toast(`Clocked out shift ${params.shiftId}`, "success");
      } else if (actionName === "scrub_claim" && params.claimId) {
        const res = await api.scrubClaim(String(params.claimId));
        toast(`837P Scrubber completed: ${res.scrub_status ?? "CHECKED"}`, "success");
      } else if (actionName === "submit_claim" && params.claimId) {
        await api.submitClaim(String(params.claimId));
        toast(`Submitted 837P claim ${params.claimId} to clearinghouse`, "success");
      } else if (actionName === "deficiency_sweep") {
        const res = await api.deficiencySweep();
        toast(
          `DHS 105.17 Deficiency Sweep complete (Score: ${res.score ?? 100}%)`,
          "success",
        );
      } else if (actionName === "sign_pdf") {
        await api.completeESign({
          document_id: String(params.documentId ?? "doc-unknown"),
          form_number: String(params.formNumber ?? "F-82009"),
          client_name: String(params.clientName ?? "Client"),
          signer_name: String(params.signerName ?? "Rachel Vance, RN"),
          signature_data: String(params.signatureData ?? ""),
        });
        toast(
          `Signed & sealed ${params.formNumber ?? "PDF"} for ${params.clientName ?? "client"}`,
          "success",
        );
      } else {
        await get().sendChat(humanFriendlyMessage);
        return;
      }
      void get().loadDashboard();
    } catch (err) {
      toast(
        `Action failed: ${err instanceof Error ? err.message : String(err)}`,
        "error",
      );
    }
  },
}));
