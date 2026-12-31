import {
  Activity,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  FileSignature,
  HeartPulse,
  Lock,
  MapPin,
  Minus,
  Phone,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
} from "lucide-react";
import { useEffect, useState } from "react";
import { ModalDialog, StatusPill, ThemeToggle } from "@/components/ui/ClinicalStates";
import { api } from "@/lib/api";
import { useAgencyStore, type AgencyTheme } from "@/store/agencyStore";

export interface LandingPageProps {
  onSignIn: () => void;
  onSignUp: () => void;
  theme?: AgencyTheme;
  onSetTheme?: (theme: AgencyTheme) => void;
}

type PlatformStatus = "checking" | "online" | "unreachable";
type ShowcaseTab = "command" | "ehr" | "evv" | "billing";
type ModuleCategory = "Care & Clinical" | "Workforce & Field" | "Revenue & EVV" | "Forms & Comms" | "Governance & AI";

interface ModuleItem {
  name: string;
  tag: string;
  summary: string;
  capabilities: string[];
}

const SHOWCASE_TABS: Array<{ id: ShowcaseTab; label: string; subtitle: string }> = [
  { id: "command", label: "Operations Command", subtitle: "Real-time census, 60-day clocks & alerts" },
  { id: "ehr", label: "EHR & Assessments", subtitle: "Longitudinal charts, goals & e-MAR" },
  { id: "evv", label: "EVV & Dispatch", subtitle: "Geofence verification & shift board" },
  { id: "billing", label: "Billing & Prior Auth", subtitle: "X12 270/271, 837P scrub & 835 ERA" },
];

const BENTO_PILLARS = [
  {
    icon: Workflow,
    tag: "Intake & Assessments",
    title: "Referrals to RN Initial Assessments in one flow.",
    description:
      "Convert hospital discharges or family referrals into linked 360° care contacts, run clinical assessments with standardized goal banks, and calculate T1019 weekly units from PCST (F-11133).",
    chips: ["360° Auto-Contacts", "Goal Bank STOs", "60-Day Clocks"],
  },
  {
    icon: FileSignature,
    tag: "Forms & e-Signature",
    title: "Stop re-keying state PDFs by hand.",
    description:
      "Autofill official ForwardHealth and CMS-485 packets directly from the chart, collect remote signatures via tokenized links, and seal documents with SHA-256 tamper-evident records.",
    chips: ["126 State Forms", "CMS-485 Dual Sign", "SHA-256 Sealed"],
  },
  {
    icon: HeartPulse,
    tag: "Clinical EHR",
    title: "Charts built for personal care, not hospitals.",
    description:
      "Track ADLs, vitals, diagnoses, medications, care plans, and RN supervisory notes alongside automated cloned-note similarity checks and 60-day reassessment reminders.",
    chips: ["Vitals & e-MAR", "Similarity QA", "Client Timeline"],
  },
  {
    icon: Users,
    tag: "Workforce & Payroll",
    title: "Onboard, clear, schedule, and pay caregivers.",
    description:
      "Manage PCW onboarding checklists, DHS 12 BID orders, OIG/SAM exclusion sweeps, shift scheduling with drive-time buffers, and split-rate payroll exports with mileage.",
    chips: ["BID F-00180 Gate", "Drive-Time Buffer", "Split-Rate Payroll"],
  },
  {
    icon: DollarSign,
    tag: "EVV & Revenue Cycle",
    title: "Close the loop from home visit to clean claim.",
    description:
      "Verify eligibility with X12 270/271, resolve Sandata EVV geofence exceptions with CMS reason codes, scrub 837P claims from verified shifts, and post 835 ERA remittances.",
    chips: ["Alt-EVV Queue", "837P Scrubber", "835 ERA & A/R"],
  },
  {
    icon: Sparkles,
    tag: "Comms & Governed AI",
    title: "HIPAA-bounded messaging and Nurse Rachel AI.",
    description:
      "Unify SRFax eFax, encrypted agency mail, VoIP/SMS, and team chat inside one audited workspace. Nurse Rachel operates with policy gating and Ed25519 signed action logs.",
    chips: ["SRFax + Cover Sheet", "Live NPI Lookup", "Hash-Chained Audit"],
  },
];

const COMPARISON_ROWS = [
  {
    capability: "Referral → Care Plan → Form Autofill",
    legacy: "Re-keyed across spreadsheets and standalone PDFs",
    pca: "Single relational record autofills packets & contacts",
  },
  {
    capability: "60-Day RN Supervisory Tracking",
    legacy: "Manual calendar alerts discovered after deadline",
    pca: "Live Day-60 countdown, escalation drawer & rescue workflow",
  },
  {
    capability: "EVV Exceptions & Claim Matching",
    legacy: "Disconnected aggregator exports & manual billing edits",
    pca: "Verified EVV shifts feed directly into 837P claim scrub queue",
  },
  {
    capability: "Caregiver Background & Exclusion Gates",
    legacy: "Scattered binders and annual spreadsheet sweeps",
    pca: "Integrated BID F-00180, OIG/SAM sweep & RN licensure dossier",
  },
  {
    capability: "AI Assistant Governance",
    legacy: "Unbounded chat tools with no clinical audit trail",
    pca: "Policy-gated harness, RBAC scoping & tamper-evident logs",
  },
];

const MODULE_EXPLORER: Record<ModuleCategory, ModuleItem[]> = {
  "Care & Clinical": [
    {
      name: "Referral & Intake",
      tag: "Pipeline",
      summary: "Structured Kanban & list intake from discharge packet to active chart.",
      capabilities: ["Auto-creates linked care contacts", "271 eligibility & F2F checklist", "Slide-over referral inspector"],
    },
    {
      name: "Client Roster & EHR",
      tag: "Clinical",
      summary: "Longitudinal charts with vitals, medications, notes, and milestone timelines.",
      capabilities: ["MRN generation & allergies", "Pinned RN clinical notes", "Medication & fall-risk tracking"],
    },
    {
      name: "Assessments & Goal Banks",
      tag: "New",
      summary: "60-day clinical reassessments with standardized Short Term Objectives.",
      capabilities: ["Goal Bank protocol library", "Mastery progress tracking", "Modal assessment builder"],
    },
    {
      name: "PCST (F-11133) & Care Plans",
      tag: "Statutory",
      summary: "ADL scoring crosswalk to T1019 weekly units and care plan matrices.",
      capabilities: ["15-minute unit calculations", "Local companion automation plan", "Care-note similarity QA"],
    },
  ],
  "Workforce & Field": [
    {
      name: "PCW Workforce CRM",
      tag: "HR",
      summary: "Track onboarding milestones, credentials, training hours, and active rosters.",
      capabilities: ["Kanban onboarding stages", "TB/CPR/40h training status", "Direct chart & dossier links"],
    },
    {
      name: "Scheduling & Split-Rate Payroll",
      tag: "Ops",
      summary: "Master shift board, calendar sessions, drive-time estimator, and timesheet approval.",
      capabilities: ["CMS cancellation reason codes", "IRS mileage & drive-time calc", "One-click payroll CSV export"],
    },
    {
      name: "Sandata EVV Console",
      tag: "EVV",
      summary: "Live shift oversight, geofence exception resolution, and visit maintenance logs.",
      capabilities: ["Geofence map & status feed", "Exception reason-code audit", "Aggregator sync controls"],
    },
    {
      name: "Client, PCW & RN Portals",
      tag: "Mobile",
      summary: "Interactive companion previews for families, frontline caregivers, and field RNs.",
      capabilities: ["Remote consent signing", "Offline punch queue sync", "60-day supervisory form"],
    },
  ],
  "Revenue & EVV": [
    {
      name: "ForwardHealth Eligibility (270/271)",
      tag: "EDI",
      summary: "Real-time coverage verification and saved eligibility PDF records.",
      capabilities: ["X12 270/271 check history", "Active coverage status pills", "Linked referral readiness"],
    },
    {
      name: "Prior Authorization & PA Copilot",
      tag: "PA",
      summary: "Guided step-by-step PA compile queue, expiry tracking, and justification drafting.",
      capabilities: ["Expiry countdown badges", "Inline PA record editor", "AI-assisted draft workflow"],
    },
    {
      name: "837P Billing & 835 ERA",
      tag: "RCM",
      summary: "Scrubbed Medicaid claims, billable EVV shift queue, and remittance aging.",
      capabilities: ["Ready-to-bill EVV shifts drawer", "Real scrub pass/fail KPIs", "CMS-1500 & 837 export"],
    },
    {
      name: "Care Maximizer",
      tag: "Analytics",
      summary: "Evaluate authorized hours against assessed ADL needs and eligibility rules.",
      capabilities: ["271 coverage crosswalk", "Unit utilization visibility", "Direct link to PA compile"],
    },
  ],
  "Forms & Comms": [
    {
      name: "Forms Studio & State Catalog",
      tag: "126 PDFs",
      summary: "Browse, autofill, annotate, and download official ForwardHealth & CMS packets.",
      capabilities: ["Fillable AcroForm engine", "12 SE WI Hospital ROI templates", "Dual RN / MD signing"],
    },
    {
      name: "e-Signature & SHA-256 Vault",
      tag: "Audit",
      summary: "Envelope management, tokenized signing links, and integrity-verified file storage.",
      capabilities: ["Live vault hash verification", "Auto-filed client/PCW folders", "Signer role tracking"],
    },
    {
      name: "SRFax eFax & HIPAA Email",
      tag: "Comms",
      summary: "Outbound clinical faxing with cover pages, annotations, and delivery status polling.",
      capabilities: ["PDF fax annotator modal", "Live SRFax status checks", "Encrypted email templates"],
    },
    {
      name: "VoIP Phone, SMS & Team Chat",
      tag: "Care Circle",
      summary: "Unified clinical phone log, voicemail playback, telehealth rooms, and staff chat.",
      capabilities: ["Channel-based team chat", "Pinned operational alerts", "Voicemail audio streaming"],
    },
  ],
  "Governance & AI": [
    {
      name: "Nurse Rachel AI & Generative UI",
      tag: "AI",
      summary: "Context-aware clinical assistant rendering interactive tables, KPIs, and forms.",
      capabilities: ["Floating context widget", "OpenUI Lang studio", "Saved dashboard artifacts"],
    },
    {
      name: "Compliance, BID Gate & Exclusions",
      tag: "Safety",
      summary: "Unified OIG LEIE / SAM.gov sweeps, WI DOJ BID orders, RN licensure, and ROI links.",
      capabilities: ["BID F-00180 ordering modal", "Per-staff licensure dossier", "Incomplete-check honesty"],
    },
    {
      name: "Audit, DQA Binder & Supervision QA",
      tag: "QA",
      summary: "Mock DHS 105.17 sweeps, 5% RN supervision ratios, and 4-part surveyor binders.",
      capabilities: ["Binder manifest slide-out", "QA flag remediation queue", "Hash-chain verification"],
    },
    {
      name: "System Admin, Agents & Logs",
      tag: "Platform",
      summary: "Agency profile, vendor readiness, MongoDB Atlas status, and persistent AI memory.",
      capabilities: ["Agent session inspector", "Context memory CRUD modal", "Immutable audit trail"],
    },
  ],
};

const CATEGORIES = Object.keys(MODULE_EXPLORER) as ModuleCategory[];

export default function LandingPage({
  onSignIn,
  onSignUp,
  theme: propTheme,
  onSetTheme: propOnSetTheme,
}: LandingPageProps) {
  const storeTheme = useAgencyStore((s) => s.theme);
  const storeSetTheme = useAgencyStore((s) => s.setTheme);
  const activeTheme = propTheme ?? storeTheme;
  const setTheme = propOnSetTheme ?? storeSetTheme;

  const [platformStatus, setPlatformStatus] = useState<PlatformStatus>("checking");
  const [modulesActive, setModulesActive] = useState<number | null>(null);
  const [showcaseTab, setShowcaseTab] = useState<ShowcaseTab>("command");
  const [moduleCategory, setModuleCategory] = useState<ModuleCategory>("Care & Clinical");
  const [previewModule, setPreviewModule] = useState<ModuleItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .health()
      .then((health) => {
        if (cancelled) return;
        setPlatformStatus("online");
        setModulesActive(typeof health.modules_active === "number" ? health.modules_active : null);
      })
      .catch(() => {
        if (!cancelled) setPlatformStatus("unreachable");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const statusText =
    platformStatus === "online"
      ? `API Online${modulesActive != null ? ` · ${modulesActive} modules` : ""}`
      : platformStatus === "unreachable"
        ? "Status unavailable"
        : "Checking status…";

  return (
    <div
      className="min-h-screen w-full overflow-x-hidden transition-colors duration-200"
      style={{
        backgroundColor: "var(--pca-canvas)",
        color: "var(--pca-ink)",
      }}
    >
      {/* Apple Frosted Sticky Navigation */}
      <header
        className="pca-glass sticky top-0 z-40 border-b"
        style={{ borderColor: "var(--pca-border)" }}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 lg:px-8">
          <a href="#top" className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              <Activity className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <p className="text-[15px] font-semibold tracking-tight" style={{ color: "var(--pca-ink)" }}>
                PCA OS
              </p>
              <p className="text-[10px] font-medium" style={{ color: "var(--pca-subtle)" }}>
                Personal Care Agency Platform
              </p>
            </div>
          </a>

          <nav
            aria-label="Landing navigation"
            className="hidden items-center gap-7 text-[13px] font-medium md:flex"
            style={{ color: "var(--pca-muted)" }}
          >
            <a href="#platform" className="transition-colors hover:text-[var(--pca-ink)]">
              Platform
            </a>
            <a href="#compare" className="transition-colors hover:text-[var(--pca-ink)]">
              Why PCA OS
            </a>
            <a href="#modules" className="transition-colors hover:text-[var(--pca-ink)]">
              Modules
            </a>
            <a href="#security" className="transition-colors hover:text-[var(--pca-ink)]">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle theme={activeTheme} onChange={setTheme} compact />
            <button
              type="button"
              onClick={onSignIn}
              className="rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors hover:bg-[var(--pca-hover)]"
              style={{ color: "var(--pca-ink)" }}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onSignUp}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              Get Started
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Editorial Hero Section */}
      <section id="top" className="mx-auto max-w-7xl px-5 pb-16 pt-16 sm:pt-24 lg:px-8">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-6 flex flex-wrap items-center justify-center gap-2">
            <StatusPill tone="info" dot>
              All-in-One Operating System for Personal Care Agencies
            </StatusPill>
            <StatusPill
              tone={
                platformStatus === "online"
                  ? "success"
                  : platformStatus === "unreachable"
                    ? "warning"
                    : "neutral"
              }
              dot
            >
              {statusText}
            </StatusPill>
          </div>

          <h1
            className="text-4xl font-semibold leading-[1.06] tracking-[-0.035em] sm:text-6xl lg:text-[4.25rem]"
            style={{ color: "var(--pca-ink)" }}
          >
            Every clinical workflow.
            <br />
            <span style={{ color: "var(--pca-muted)" }}>One calm, unified OS.</span>
          </h1>

          <p
            className="mx-auto mt-6 max-w-2xl text-base leading-relaxed sm:text-[18px]"
            style={{ color: "var(--pca-muted)" }}
          >
            PCA OS unifies referral intake, client EHR, clinical assessments, official ForwardHealth
            &amp; CMS-485 forms, caregiver workforce management, Sandata EVV, 837P/835 billing,
            HIPAA-aligned communications, and policy-gated AI — designed for clarity in light or dark.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:opacity-92"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              Sign In to PCA OS
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onSignUp}
              className="inline-flex items-center gap-2 rounded-full border px-7 py-3 text-sm font-semibold transition-colors hover:bg-[var(--pca-hover)]"
              style={{
                backgroundColor: "var(--pca-surface)",
                borderColor: "var(--pca-border-strong)",
                color: "var(--pca-ink)",
              }}
            >
              Create Operator Account
            </button>
          </div>

          <div
            className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium"
            style={{ color: "var(--pca-subtle)" }}
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" style={{ color: "var(--pca-teal)" }} />
              Auth0 SSO (Google, GitHub, Email)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" style={{ color: "var(--pca-teal)" }} />
              Role-Based Access Controls
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" style={{ color: "var(--pca-teal)" }} />
              Light &amp; Dark Clinical Themes
            </span>
          </div>
        </div>

        {/* Interactive Workspace Showcase Frame */}
        <div className="mx-auto mt-14 max-w-6xl">
          <div className="mb-4 flex flex-wrap items-center justify-center gap-1.5">
            <div
              role="tablist"
              aria-label="Platform workspace preview"
              className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full border p-1"
              style={{
                backgroundColor: "var(--pca-surface)",
                borderColor: "var(--pca-border)",
                boxShadow: "var(--pca-shadow-sm)",
              }}
            >
              {SHOWCASE_TABS.map((t) => {
                const active = showcaseTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setShowcaseTab(t.id)}
                    className="rounded-full px-4 py-1.5 text-xs font-semibold transition-all"
                    style={
                      active
                        ? {
                            backgroundColor: "var(--pca-accent)",
                            color: "#ffffff",
                          }
                        : { color: "var(--pca-muted)" }
                    }
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="overflow-hidden rounded-[26px] border"
            style={{
              backgroundColor: "var(--pca-surface)",
              borderColor: "var(--pca-border)",
              boxShadow: "var(--pca-shadow-lg)",
            }}
          >
            {/* Mock window chrome */}
            <div
              className="pca-glass flex items-center justify-between border-b px-5 py-3"
              style={{ borderColor: "var(--pca-border)" }}
            >
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                <span
                  className="ml-3 text-xs font-medium"
                  style={{ color: "var(--pca-muted)" }}
                >
                  PCA OS — {SHOWCASE_TABS.find((t) => t.id === showcaseTab)?.label}
                </span>
              </div>
              <ThemeToggle theme={activeTheme} onChange={setTheme} />
            </div>

            {/* Interactive preview content */}
            <div className="p-6 sm:p-8" style={{ backgroundColor: "var(--pca-canvas)" }}>
              {showcaseTab === "command" && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                    {[
                      { label: "Active Modules", value: "35+", sub: "Unified clinical & ops", tone: "info" as const },
                      { label: "Official Forms", value: "126", sub: "ForwardHealth & CMS-485", tone: "success" as const },
                      { label: "Fillable Fields", value: "6,914", sub: "AcroForm auto-population", tone: "neutral" as const },
                      { label: "Hospital ROIs", value: "12", sub: "SE WI templates ready", tone: "warning" as const },
                    ].map((k) => (
                      <div key={k.label} className="pca-surface rounded-2xl p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium" style={{ color: "var(--pca-subtle)" }}>
                            {k.label}
                          </span>
                          <StatusPill tone={k.tone} dot>{k.label.split(" ")[0]}</StatusPill>
                        </div>
                        <p className="mt-2.5 text-3xl font-semibold tabular-nums tracking-tight" style={{ color: "var(--pca-ink)" }}>
                          {k.value}
                        </p>
                        <p className="mt-1 text-[11px]" style={{ color: "var(--pca-muted)" }}>{k.sub}</p>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="pca-surface rounded-2xl p-5 lg:col-span-7">
                      <p className="text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>
                        Referral → Admission Lifecycle
                      </p>
                      <div className="mt-4 space-y-3">
                        {[
                          { label: "Referral Intake & 360° Contacts", pct: 92, color: "var(--pca-accent)" },
                          { label: "270/271 Eligibility Verification", pct: 78, color: "var(--pca-teal)" },
                          { label: "RN Initial Assessment & PCST", pct: 64, color: "var(--pca-accent)" },
                          { label: "CMS-485 Dual e-Sign & Admit", pct: 51, color: "var(--pca-success)" },
                        ].map((row) => (
                          <div key={row.label} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span style={{ color: "var(--pca-muted)" }}>{row.label}</span>
                              <span className="font-mono font-medium tabular-nums" style={{ color: "var(--pca-ink)" }}>
                                {row.pct}%
                              </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full" style={{ backgroundColor: "var(--pca-inset)" }}>
                              <div className="h-full rounded-full" style={{ width: `${row.pct}%`, backgroundColor: row.color }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="pca-surface rounded-2xl p-5 lg:col-span-5">
                      <p className="text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>
                        Slide-Out Command Alerts
                      </p>
                      <div className="mt-3 space-y-2.5">
                        {[
                          { title: "60-Day RN Supervisory Clock", meta: "Proactive countdown & rescue drawer", tone: "warning" as const },
                          { title: "EVV Geofence Exception Queue", meta: "CMS reason-code maintenance log", tone: "danger" as const },
                          { title: "e-Sign & ROI Packet Ready", meta: "One-click SHA-256 verification", tone: "success" as const },
                        ].map((a) => (
                          <div
                            key={a.title}
                            className="flex items-start justify-between gap-2 rounded-xl border p-3"
                            style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
                          >
                            <div>
                              <p className="text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>{a.title}</p>
                              <p className="mt-0.5 text-[11px]" style={{ color: "var(--pca-muted)" }}>{a.meta}</p>
                            </div>
                            <StatusPill tone={a.tone}>{a.tone}</StatusPill>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {showcaseTab === "ehr" && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="pca-surface rounded-2xl p-5 lg:col-span-8">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--pca-accent)" }}>
                          Illustrative Clinical Workflow
                        </p>
                        <h3 className="mt-0.5 text-lg font-semibold" style={{ color: "var(--pca-ink)" }}>
                          60-Day Reassessment &amp; Goal Bank Progress
                        </h3>
                      </div>
                      <StatusPill tone="success" dot>Active Care Plan</StatusPill>
                    </div>
                    <div className="mt-5 space-y-3.5">
                      {[
                        { domain: "Mobility & Fall Prevention", obj: "Sit-to-stand transfer with walker (4/5 attempts)", pct: 81 },
                        { domain: "ADL · Upper Body Dressing", obj: "Adaptive button hook routine (3 consecutive days)", pct: 100 },
                        { domain: "Cognitive & Safety Routine", obj: "Follow 3-step morning hygiene checklist", pct: 67 },
                      ].map((g) => (
                        <div
                          key={g.domain}
                          className="rounded-xl border p-3.5"
                          style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>{g.domain}</span>
                            <span className="font-mono text-xs font-semibold tabular-nums" style={{ color: "var(--pca-teal)" }}>
                              {g.pct}% target
                            </span>
                          </div>
                          <p className="mt-1 text-[11px]" style={{ color: "var(--pca-muted)" }}>{g.obj}</p>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: "var(--pca-surface)" }}>
                            <div className="h-full rounded-full" style={{ width: `${g.pct}%`, backgroundColor: "var(--pca-teal)" }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="pca-surface space-y-3 rounded-2xl p-5 lg:col-span-4">
                    <p className="text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>Chart Modules Linked</p>
                    {["Vitals & Trend Log", "Medications & e-MAR", "PCST F-11133 Units", "Cloned-Note Similarity QA", "SHA-256 Document Vault"].map((item) => (
                      <div key={item} className="flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium" style={{ borderColor: "var(--pca-border)", color: "var(--pca-ink)" }}>
                        <ClipboardList className="h-3.5 w-3.5" style={{ color: "var(--pca-accent)" }} />
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {showcaseTab === "evv" && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  {[
                    { icon: MapPin, title: "Geofence & Clock Verification", detail: "Six statutory Cures Act elements captured per visit with exception tracking and CMS reason codes." },
                    { icon: CalendarClock, title: "Drive-Time & Transit Buffers", detail: "Automatic transit duration, mileage estimate, and IRS standard reimbursement calculation between client homes." },
                    { icon: DollarSign, title: "Split-Rate Payroll Export", detail: "Separate direct care, driving time, overtime (>40h), and mileage line items with batch approval and CSV export." },
                  ].map((c) => {
                    const Icon = c.icon;
                    return (
                      <div key={c.title} className="pca-surface rounded-2xl p-5">
                        <span
                          className="flex h-10 w-10 items-center justify-center rounded-xl"
                          style={{ backgroundColor: "var(--pca-accent-soft)", color: "var(--pca-accent)" }}
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        <h3 className="mt-4 text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>{c.title}</h3>
                        <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--pca-muted)" }}>{c.detail}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {showcaseTab === "billing" && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="pca-surface rounded-2xl p-5 lg:col-span-5">
                    <p className="text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>End-to-End Revenue Pipeline</p>
                    <ol className="mt-4 space-y-3 text-xs">
                      {[
                        "Verify ForwardHealth eligibility (X12 270/271)",
                        "Track Prior Auth compile, submission & expiry",
                        "Pull verified completed EVV shifts into queue",
                        "Scrub 837P claims with honest pass/fail reporting",
                        "Post 835 ERA remittances & monitor A/R aging",
                      ].map((step, i) => (
                        <li key={step} className="flex items-center gap-3">
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold"
                            style={{ backgroundColor: "var(--pca-accent-soft)", color: "var(--pca-accent)" }}
                          >
                            {i + 1}
                          </span>
                          <span style={{ color: "var(--pca-muted)" }}>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                  <div className="pca-surface rounded-2xl p-5 lg:col-span-7">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>Billable Shifts &amp; Scrubber Status</p>
                      <StatusPill tone="info">X12 837P · T1019</StatusPill>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {[
                        { label: "Clean-Claim Metric", value: "Live Scrub", desc: "Computed from real claims" },
                        { label: "EVV Shift Queue", value: "1-Click", desc: "Attach shift to claim" },
                        { label: "CMS-1500 / 837", value: "Export", desc: "Direct PDF & EDI output" },
                      ].map((m) => (
                        <div key={m.label} className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}>
                          <p className="text-[11px]" style={{ color: "var(--pca-subtle)" }}>{m.label}</p>
                          <p className="mt-1 text-base font-semibold" style={{ color: "var(--pca-ink)" }}>{m.value}</p>
                          <p className="mt-0.5 text-[11px]" style={{ color: "var(--pca-muted)" }}>{m.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          <p className="mt-3 text-center text-[11px]" style={{ color: "var(--pca-subtle)" }}>
            Illustrative product walkthrough above. Capability counts reflect current repository modules; live API status is shown in the hero badge.
          </p>
        </div>
      </section>

      {/* Bento Architecture Grid */}
      <section id="platform" className="mx-auto max-w-7xl px-5 py-20 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: "var(--pca-accent)" }}>
            Platform Architecture
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl" style={{ color: "var(--pca-ink)" }}>
            Designed around how personal care agencies actually operate.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed" style={{ color: "var(--pca-muted)" }}>
            Replace disconnected point tools with one coherent system spanning intake, bedside care,
            workforce compliance, electronic visit verification, and billing.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {BENTO_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.title}
                className="pca-surface flex flex-col rounded-3xl p-6 transition-all duration-200 hover:-translate-y-0.5"
                style={{ boxShadow: "var(--pca-shadow-sm)" }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="flex h-11 w-11 items-center justify-center rounded-2xl"
                    style={{ backgroundColor: "var(--pca-accent-soft)", color: "var(--pca-accent)" }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-[11px] font-semibold" style={{ color: "var(--pca-subtle)" }}>
                    {pillar.tag}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-semibold leading-snug tracking-tight" style={{ color: "var(--pca-ink)" }}>
                  {pillar.title}
                </h3>
                <p className="mt-2.5 flex-1 text-[13px] leading-relaxed" style={{ color: "var(--pca-muted)" }}>
                  {pillar.description}
                </p>
                <div className="mt-5 flex flex-wrap gap-1.5 border-t pt-4" style={{ borderColor: "var(--pca-border)" }}>
                  {pillar.chips.map((c) => (
                    <span
                      key={c}
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                      style={{ backgroundColor: "var(--pca-inset)", color: "var(--pca-muted)" }}
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Comparison Matrix */}
      <section
        id="compare"
        className="border-y py-20"
        style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border)" }}
      >
        <div className="mx-auto max-w-6xl px-5 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: "var(--pca-accent)" }}>
              Why Consolidate
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl" style={{ color: "var(--pca-ink)" }}>
              PCA OS vs. fragmented agency workflows
            </h2>
          </div>

          <div
            className="mt-10 overflow-hidden rounded-3xl border"
            style={{ borderColor: "var(--pca-border)", backgroundColor: "var(--pca-canvas)" }}
          >
            <div
              className="grid grid-cols-1 border-b px-6 py-3.5 text-xs font-semibold uppercase tracking-wider sm:grid-cols-12"
              style={{ borderColor: "var(--pca-border)", color: "var(--pca-subtle)" }}
            >
              <div className="sm:col-span-4">Workflow</div>
              <div className="hidden sm:col-span-4 sm:block">Traditional Stack</div>
              <div className="hidden sm:col-span-4 sm:block" style={{ color: "var(--pca-accent)" }}>
                PCA OS
              </div>
            </div>
            <div className="divide-y" style={{ borderColor: "var(--pca-border)" }}>
              {COMPARISON_ROWS.map((row) => (
                <div key={row.capability} className="grid grid-cols-1 gap-2 px-6 py-4 text-[13px] sm:grid-cols-12 sm:items-center sm:gap-4">
                  <div className="font-semibold sm:col-span-4" style={{ color: "var(--pca-ink)" }}>
                    {row.capability}
                  </div>
                  <div className="flex items-start gap-2 sm:col-span-4" style={{ color: "var(--pca-subtle)" }}>
                    <Minus className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{row.legacy}</span>
                  </div>
                  <div className="flex items-start gap-2 font-medium sm:col-span-4" style={{ color: "var(--pca-ink)" }}>
                    <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: "var(--pca-teal)" }} />
                    <span>{row.pca}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Module Explorer with Window Pop-Up Preview */}
      <section id="modules" className="mx-auto max-w-7xl px-5 py-20 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: "var(--pca-accent)" }}>
              Module Explorer
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl" style={{ color: "var(--pca-ink)" }}>
              Every agency workspace under one login.
            </h2>
            <p className="mt-2 text-sm" style={{ color: "var(--pca-muted)" }}>
              Click any module card to inspect its capabilities before signing in.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)]"
            style={{ borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)", backgroundColor: "var(--pca-surface)" }}
          >
            Launch Workspace
            <ArrowRight className="h-3.5 w-3.5" style={{ color: "var(--pca-accent)" }} />
          </button>
        </div>

        <div className="mt-8 flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = moduleCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setModuleCategory(cat)}
                className="rounded-full px-4 py-1.5 text-xs font-semibold transition-all"
                style={
                  active
                    ? { backgroundColor: "var(--pca-ink)", color: "var(--pca-surface)" }
                    : {
                        backgroundColor: "var(--pca-surface)",
                        color: "var(--pca-muted)",
                        border: "1px solid var(--pca-border)",
                      }
                }
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MODULE_EXPLORER[moduleCategory].map((mod) => (
            <button
              key={mod.name}
              type="button"
              onClick={() => setPreviewModule(mod)}
              className="pca-surface group flex flex-col rounded-2xl p-5 text-left transition-all duration-150 hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <StatusPill tone={mod.tag === "New" ? "info" : "neutral"}>{mod.tag}</StatusPill>
                <ArrowRight
                  className="h-3.5 w-3.5 opacity-40 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100"
                  style={{ color: "var(--pca-accent)" }}
                />
              </div>
              <h3 className="mt-3.5 text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
                {mod.name}
              </h3>
              <p className="mt-1.5 flex-1 text-xs leading-relaxed" style={{ color: "var(--pca-muted)" }}>
                {mod.summary}
              </p>
              <span className="mt-3 text-[11px] font-medium" style={{ color: "var(--pca-accent)" }}>
                Preview capabilities
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Security & RBAC Band (Claims-Disciplined) */}
      <section id="security" className="mx-auto max-w-7xl px-5 pb-20 lg:px-8">
        <div
          className="overflow-hidden rounded-[28px] border p-8 sm:p-12"
          style={{
            backgroundColor: "var(--pca-surface)",
            borderColor: "var(--pca-border)",
            boxShadow: "var(--pca-shadow-md)",
          }}
        >
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <StatusPill tone="success" dot>
                Security &amp; Governance Engineering
              </StatusPill>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight" style={{ color: "var(--pca-ink)" }}>
                Built with HIPAA-aligned controls and auditable AI governance.
              </h2>
              <p className="mt-3 text-sm leading-relaxed" style={{ color: "var(--pca-muted)" }}>
                PCA OS is engineered with Auth0 SSO, signed{" "}
                <code
                  className="rounded px-1.5 py-0.5 font-mono text-xs"
                  style={{ backgroundColor: "var(--pca-inset)", color: "var(--pca-ink)" }}
                >
                  HttpOnly
                </code>{" "}
                session cookies, server-side RBAC, CSRF protection, AES-256-GCM field-level PHI
                encryption, and hash-chained audit logs. Regulatory certification gates (Sandata,
                Cures Act § 12006, DHS 105.17 survey readiness) are owner-held milestones and are not
                claimed as achieved.
              </p>

              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { role: "ADMIN", desc: "Agency profile, RBAC & logs" },
                  { role: "RN_SUPERVISOR", desc: "EHR, PCST & CMS-485 sign" },
                  { role: "BILLING", desc: "837P, 835 ERA, 271 & PA" },
                  { role: "PCW", desc: "Field EVV, shifts & vault" },
                ].map((r) => (
                  <div
                    key={r.role}
                    className="rounded-2xl border p-3.5"
                    style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
                  >
                    <p className="font-mono text-[11px] font-semibold" style={{ color: "var(--pca-accent)" }}>
                      {r.role}
                    </p>
                    <p className="mt-1 text-[11px]" style={{ color: "var(--pca-muted)" }}>{r.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div
              className="rounded-2xl border p-6 lg:col-span-5"
              style={{ backgroundColor: "var(--pca-canvas)", borderColor: "var(--pca-border)" }}
            >
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4" style={{ color: "var(--pca-teal)" }} />
                <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--pca-teal)" }}>
                  Ready to Operate
                </span>
              </div>
              <h3 className="mt-2.5 text-2xl font-semibold tracking-tight" style={{ color: "var(--pca-ink)" }}>
                Open PCA OS Workspace
              </h3>
              <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--pca-muted)" }}>
                Sign in with your organization account via Auth0 SSO (Google, GitHub, or email) or
                create a new operator account.
              </p>
              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                  style={{ backgroundColor: "var(--pca-accent)" }}
                >
                  Sign In to Workspace
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onSignUp}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-[var(--pca-hover)]"
                  style={{
                    backgroundColor: "var(--pca-surface)",
                    borderColor: "var(--pca-border-strong)",
                    color: "var(--pca-ink)",
                  }}
                >
                  Create New Account
                </button>
              </div>
              <div className="mt-4 flex items-center gap-2 text-[11px]" style={{ color: "var(--pca-subtle)" }}>
                <ShieldCheck className="h-3.5 w-3.5" style={{ color: "var(--pca-teal)" }} />
                <span>Audit-logged sessions · Role-scoped API access</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer
        className="border-t py-8"
        style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border)" }}
      >
        <div
          className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 text-xs lg:px-8"
          style={{ color: "var(--pca-subtle)" }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-6 w-6 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              <Activity className="h-3.5 w-3.5" />
            </span>
            <span className="font-semibold" style={{ color: "var(--pca-ink)" }}>
              PCA OS
            </span>
            <span>· All-in-one platform for personal care agencies</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3 w-3" />
              HIPAA-aligned engineering controls
            </span>
            <span>·</span>
            <span>Pilot system governed by Integrity Protocol</span>
          </div>
        </div>
      </footer>

      {/* Module Preview Window Pop-Up */}
      <ModalDialog
        open={Boolean(previewModule)}
        onClose={() => setPreviewModule(null)}
        title={previewModule?.name ?? ""}
        eyebrow={moduleCategory}
        subtitle={previewModule?.summary}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPreviewModule(null)}
              className="rounded-full border px-4 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--pca-hover)]"
              style={{ borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" }}
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                setPreviewModule(null);
                onSignIn();
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              Sign In to Open
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </>
        }
      >
        {previewModule && (
          <div className="space-y-4">
            <StatusPill tone={previewModule.tag === "New" ? "info" : "success"} dot>
              {previewModule.tag} Module
            </StatusPill>
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--pca-subtle)" }}>
                Included Capabilities
              </p>
              {previewModule.capabilities.map((cap) => (
                <div
                  key={cap}
                  className="flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--pca-inset)",
                    borderColor: "var(--pca-border)",
                    color: "var(--pca-ink)",
                  }}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: "var(--pca-teal)" }} />
                  <span>{cap}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
