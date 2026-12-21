import {
  ArrowRight,
  CheckCircle2,
  DollarSign,
  FileSignature,
  HeartPulse,
  Lock,
  Phone,
  ShieldCheck,
  Workflow,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface LandingPageProps {
  onSignIn: () => void;
  onSignUp: () => void;
}

type PlatformStatus = "checking" | "online" | "unreachable";

const STATS = [
  { value: "32", label: "Integrated Agency Modules" },
  { value: "126", label: "Official ForwardHealth & CMS PDFs" },
  { value: "6,914", label: "Fillable AcroForm Fields" },
  { value: "12", label: "SE WI Hospital HIPAA ROIs" },
  { value: "Ed25519", label: "Signed AI Action Receipts" },
];

const PILLARS = [
  {
    icon: Workflow,
    tag: "INTAKE & ASSESSMENT",
    title: "Referral, Intake & RN Initial Assessment (IA)",
    description:
      "Capture hospital discharge or family referrals and automatically generate linked 360° Directory Contacts (Referral Source, Ordering MD, Family/DPOA, Hospital HIM). Complete intake clearance, 60-day recert tracking, and Wis. Admin. Code § DHS 107.112 PCST (F-11133) T1019 weekly unit calculations in one guided workflow.",
    bullets: [
      "Auto-creates & links 4 Directory Contacts per referral",
      "Built-in PCST F-11133 scoring & 15-min T1019 unit calculator",
      "Automated 60-day RN supervisory & recertification reminders",
    ],
  },
  {
    icon: FileSignature,
    tag: "OFFICIAL FORMS & E-SIGN",
    title: "126 ForwardHealth PDFs, CMS-485 & Fillable Packets",
    description:
      "Stop manually typing the same demographics into state PDFs. One click autofills PA/RF (F-11018), PCST (F-11133), PA/PCA Addendum (F-11136), CMS-485 with dual RN Box 18 & Physician Box 19 ESIGN, the 33-page PFMS IRIS PHW packet (364 fields), and Heritage-branded fillable Client Intake (56 fields) & PCW Onboarding (48 fields) PDFs.",
    bullets: [
      "SHA-256 tamper-evident sealing with Page 2 ESIGN Certificate",
      "12 Southeastern Wisconsin Hospital HIPAA ROI templates (F-82009)",
      "Download blank fillable AcroForms or EHR-populated sealed PDFs",
    ],
  },
  {
    icon: HeartPulse,
    tag: "CLINICAL & WORKFORCE",
    title: "Client EHR, PCW Workforce CRM & Master Scheduling",
    description:
      "Manage active personal care charts—vitals, clinical notes, eMAR, diagnoses, and care plans—side by side with your Personal Care Worker roster. Track 40-hour training, TB/CPR clearances, I-9/W-4/WT-4, DHS 12 Background Information Disclosures (BID), and OIG/SAM exclusion sweeps.",
    bullets: [
      "Full Client EHR with medication & fall-precaution tracking",
      "Automated OIG LEIE & SAM.gov caregiver exclusion sweeps",
      "Master PCW Shift Scheduler with one-click payroll export",
    ],
  },
  {
    icon: DollarSign,
    tag: "REVENUE CYCLE & EVV",
    title: "Sandata EVV, 837P Claims, 835 ERA & 270/271 Eligibility",
    description:
      "Close the loop from home visit to reimbursement. Verify real-time ForwardHealth eligibility via Claim.MD X12 270/271, reconcile 21st Century Cures Act Sandata EVV visits, scrub 837P Medicaid claims before submission, and track 835 ERA remittance and A/R aging.",
    bullets: [
      "Sandata EVV visit maintenance & exception resolution console",
      "Automated 837P claims scrubber & 835 ERA remittance posting",
      "Care Maximizer & AI Prior Auth Copilot for unit optimization",
    ],
  },
  {
    icon: Phone,
    tag: "HIPAA COMMUNICATIONS",
    title: "Unified eFax, HIPAA Mail, VoIP Softphone & Team Chat",
    description:
      "Keep all PHI inside one audited boundary. Send physician orders via SRFax HIPAA eFax with custom cover pages, coordinate over encrypted Agency Mail and VoIP/SMS with RN Telehealth rooms, message staff in Interoffice Chat, and store signed records in the SHA-256 Document Vault.",
    bullets: [
      "Direct SRFax HIPAA eFax with PDF annotation & status polling",
      "Live CMS NPPES v2.1 NPI Registry lookup & 1-click physician import",
      "SHA-256 audited Client EHR & PCW HR folder vault",
    ],
  },
  {
    icon: ShieldCheck,
    tag: "GOVERNED AI & PROVENANCE",
    title: "Nurse Rachel AI, Generative UI Studio & Integrity Protocol",
    description:
      "Query the agency data model and ForwardHealth form catalog through the dedicated Generative UI Studio. Every Nurse Rachel AI action operates under an isolated Ed25519 DID, signing RFC 8785 BCC decision records inspected live in the simplified 2D Super-Cortex Provenance Telemetry view.",
    bullets: [
      "All-data Generative UI Studio with live interactive tables & KPIs",
      "Cryptographic Integrity Protocol guardrails (allow/deny policy packs)",
      "Real-time 2D Cortex Telemetry provenance graph & hash-chained audit trail",
    ],
  },
];

const MODULE_GROUPS = [
  {
    title: "Command & Governed AI",
    items: [
      "Agency Operations Dashboard",
      "Generative UI Studio (37 Tables)",
      "Integrity Protocol Pilot Console",
      "Cortex Telemetry (2D Provenance)",
      "Nurse Rachel AI Copilot",
      "Saved Artifacts & OpenUI Studio",
    ],
  },
  {
    title: "Intake, Clinical & Care Plans",
    items: [
      "Referral, Intake & Initial Assessment",
      "Intake, 60-Day Recerts & PCST",
      "AI Prior Auth Copilot",
      "Client EHR (Vitals, Notes, eMAR)",
      "Care Plans Matrix & 60-Day Tracking",
      "Nurse Visits Clinical Calendar",
    ],
  },
  {
    title: "Workforce, EVV & Revenue Cycle",
    items: [
      "PCW Workforce & Provider CRM",
      "Contacts Directory (360° Links)",
      "Live CMS NPPES NPI Registry",
      "Master Shift Scheduler & Payroll",
      "Sandata EVV Aggregator Console",
      "837P Billing, 835 ERA & Care Maximizer",
    ],
  },
  {
    title: "Forms, Comms & DQA Compliance",
    items: [
      "ForwardHealth Forms & PA Hub (126 PDFs)",
      "e-Signature & Sealed PDF Center",
      "SRFax HIPAA eFax & Agency Mail",
      "Agency VoIP Phone, SMS & Team Chat",
      "Client & PCW SHA-256 File Vault",
      "DQA Audit, OIG/SAM Exclusions & RBAC",
    ],
  },
];

export default function LandingPage({ onSignIn, onSignUp }: LandingPageProps) {
  const [platformStatus, setPlatformStatus] = useState<PlatformStatus>("checking");
  const [modulesActive, setModulesActive] = useState<number | null>(null);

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

  const statusLabel =
    platformStatus === "online"
      ? `Backend online${modulesActive != null ? ` · ${modulesActive} modules active` : ""}`
      : platformStatus === "unreachable"
        ? "Backend status unavailable"
        : "Checking backend status…";

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#0b0e12] text-[#e1e2e8]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#C9A84C]/25 bg-[#06101F]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0A1F3A] p-1.5 ring-1 ring-[#C9A84C]/45">
              <img
                src="/logo-header-light.png"
                alt="Heritage Health Services"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p
                className="text-base font-bold tracking-tight text-[#FAFAF8]"
                style={{ fontFamily: "'IBM Plex Sans', 'Inter', sans-serif" }}
              >
                Heritage Health Services
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C9A84C]">
                Personal Care Agency OS · wihhs.com
              </p>
            </div>
          </div>

          <nav className="hidden items-center gap-7 text-xs font-semibold uppercase tracking-wider text-[#CBD5E1] md:flex">
            <a href="#platform" className="transition hover:text-[#E6CFA0]">
              Platform
            </a>
            <a href="#modules" className="transition hover:text-[#E6CFA0]">
              32 Modules
            </a>
            <a href="#security" className="transition hover:text-[#E6CFA0]">
              HIPAA &amp; Integrity
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onSignIn}
              className="rounded-lg border border-[#C9A84C]/40 px-4 py-2 text-xs font-semibold text-[#FAFAF8] transition hover:border-[#C9A84C] hover:bg-[#0A1F3A]"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={onSignUp}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C9A84C] px-4 py-2 text-xs font-bold text-[#06101F] transition hover:bg-[#a7e0ff]"
            >
              Create account
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative border-b border-[#C9A84C]/25 bg-[#06101F] text-[#FAFAF8]">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#C9A84C]/35 bg-[#0A1F3A] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E6CFA0]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#C9A84C]" />
                  Wisconsin Medicaid Title XIX · DHS 105.17 Compliant OS
                </div>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#0A1F3A]/70 px-3.5 py-1 text-[11px] font-medium text-[#CBD5E1]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      platformStatus === "online"
                        ? "bg-[#4fdbc8]"
                        : platformStatus === "unreachable"
                          ? "bg-[#e3c27e]"
                          : "animate-pulse bg-[#94A3B8]"
                    }`}
                  />
                  {statusLabel}
                </div>
              </div>
              <h1
                className="mt-5 text-4xl font-bold leading-tight tracking-tight text-[#FAFAF8] sm:text-5xl lg:text-[3.25rem]"
                style={{ fontFamily: "'IBM Plex Sans', 'Inter', sans-serif" }}
              >
                One Compliant Operating System for Your Personal Care Agency.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#CBD5E1] sm:text-lg">
                Personal Care Agency OS unifies referral intake, RN Initial Assessments, 126
                official ForwardHealth &amp; CMS-485 fillable PDFs, PCW workforce compliance,
                Sandata EVV, 837P/835 Medicaid billing, HIPAA communications, and cryptographically
                governed Nurse Rachel AI into a single platform.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#C9A84C] px-6 py-3.5 text-sm font-bold text-[#06101F] transition hover:bg-[#a7e0ff]"
                >
                  Sign In to Agency OS
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onSignUp}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#C9A84C]/45 bg-[#0A1F3A] px-6 py-3.5 text-sm font-semibold text-[#FAFAF8] transition hover:border-[#C9A84C]"
                >
                  Create Operator Account
                </button>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#94A3B8]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#C9A84C]" />
                  Google, GitHub &amp; Email SSO
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#C9A84C]" />
                  Role-Based Access (Admin, RN, Billing, PCW)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#C9A84C]" />
                  SHA-256 Sealed PDFs &amp; Audit Logs
                </span>
              </div>
            </div>

            {/* Right Architectural Summary Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#C9A84C]/35 bg-[#0A1F3A] p-6 ">
                <div className="flex items-center justify-between border-b border-[#C9A84C]/20 pb-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#C9A84C]">
                      PRODUCT CAPABILITIES
                    </p>
                    <h2
                      className="mt-1 text-lg font-bold text-[#FAFAF8]"
                      style={{ fontFamily: "'IBM Plex Sans', 'Inter', sans-serif" }}
                    >
                      End-to-End Agency Lifecycle
                    </h2>
                  </div>
                  <img
                    src="/logo-header-light.png"
                    alt="Heritage Crest"
                    className="h-9 w-9 object-contain"
                  />
                </div>

                <div className="mt-5 space-y-3.5">
                  {[
                    {
                      step: "01",
                      title: "Referral → Auto-Contacts → RN IA",
                      sub: "Instant 360° contact creation, PCST F-11133 & T1019 unit sizing",
                    },
                    {
                      step: "02",
                      title: "1-Click Official Forms & Dual E-Sign",
                      sub: "CMS-485, F-11018 PA/RF, PFMS IRIS 33p & Heritage Client/PCW PDFs",
                    },
                    {
                      step: "03",
                      title: "PCW Onboarding, Scheduling & EVV",
                      sub: "DHS 12 BID, OIG/SAM sweeps, shift dispatch & Sandata EVV sync",
                    },
                    {
                      step: "04",
                      title: "837P Billing, 835 ERA & 270/271",
                      sub: "Claim.MD eligibility, claim scrubbing & remittance tracking",
                    },
                    {
                      step: "05",
                      title: "Nurse Rachel AI + Integrity Protocol",
                      sub: "Ed25519 signed BCC commitments & 2D Super-Cortex telemetry",
                    },
                  ].map((row) => (
                    <div
                      key={row.step}
                      className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#06101F]/70 p-3"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#C9A84C]/15 font-mono text-xs font-bold text-[#E6CFA0]">
                        {row.step}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#FAFAF8]">{row.title}</p>
                        <p className="mt-0.5 text-[11px] text-[#94A3B8]">{row.sub}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Metrics Strip */}
          <div className="mt-14 border-t border-[#C9A84C]/20 pt-10">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {STATS.map((s) => (
                <div key={s.label} className="rounded-xl border border-white/10 bg-[#0A1F3A]/60 p-4">
                  <p
                    className="text-2xl font-bold text-[#E6CFA0] sm:text-3xl"
                    style={{ fontFamily: "'IBM Plex Sans', 'Inter', sans-serif" }}
                  >
                    {s.value}
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#CBD5E1]">{s.label}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-[#94A3B8]">
              Product capability figures for the current release. Live backend status is reported
              above and is not a marketing metric.
            </p>
          </div>
        </div>
      </section>

      {/* Detailed Platform Capabilities */}
      <section id="platform" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9A7B2C]">
            WHAT PERSONAL CARE AGENCY OS OFFERS
          </p>
          <h2
            className="mt-2 text-3xl font-bold tracking-tight text-[#e1e2e8] sm:text-4xl"
            style={{ fontFamily: "'IBM Plex Sans', 'Inter', sans-serif" }}
          >
            Built specifically for Wisconsin Medicaid Personal Care operations.
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Every clinical workflow, statutory form, communication channel, and billing feed is
            wired into a single relational data fabric—eliminating fragmented spreadsheets, manual
            PDF re-keying, and DQA audit gaps.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.title}
                className="flex flex-col rounded-2xl border border-[#3e4850] bg-[#1d2024] p-6  transition hover:border-[#C9A84C]/70"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0A1F3A] text-[#E6CFA0]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A7B2C]">
                    {pillar.tag}
                  </span>
                </div>
                <h3
                  className="mt-4 text-lg font-bold text-[#e1e2e8]"
                  style={{ fontFamily: "'IBM Plex Sans', 'Inter', sans-serif" }}
                >
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{pillar.description}</p>
                <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-700">
                  {pillar.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A7B2C]" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      {/* Complete 32-Module Architecture */}
      <section id="modules" className="border-y border-[#3e4850] bg-[#111418] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9A7B2C]">
                COMPLETE SYSTEM INVENTORY
              </p>
              <h2
                className="mt-2 text-3xl font-bold text-[#e1e2e8]"
                style={{ fontFamily: "'IBM Plex Sans', 'Inter', sans-serif" }}
              >
                Every workspace your agency needs—under one login.
              </h2>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0A1F3A] px-5 py-2.5 text-xs font-bold text-[#FAFAF8] transition hover:bg-[#132D50]"
            >
              Sign in to explore all 32 modules
              <ArrowRight className="h-3.5 w-3.5 text-[#C9A84C]" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {MODULE_GROUPS.map((group) => (
              <div
                key={group.title}
                className="rounded-2xl border border-[#3e4850] bg-[#1d2024] p-5"
              >
                <h3 className="border-b border-slate-100 pb-3 text-sm font-bold text-[#e1e2e8]">
                  {group.title}
                </h3>
                <ul className="mt-3.5 space-y-2.5 text-xs text-slate-700">
                  {group.items.map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C9A84C]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HIPAA Security, RBAC & Integrity Protocol Band */}
      <section id="security" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-[#C9A84C]/35 bg-[#06101F] p-8 text-[#FAFAF8] sm:p-12">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#C9A84C]/35 bg-[#0A1F3A] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#E6CFA0]">
                <Lock className="h-3.5 w-3.5 text-[#C9A84C]" />
                SOVEREIGN AUTHENTICATION &amp; CRYPTOGRAPHIC GOVERNANCE
              </div>
              <h2
                className="mt-4 text-3xl font-bold text-[#FAFAF8]"
                style={{ fontFamily: "'IBM Plex Sans', 'Inter', sans-serif" }}
              >
                Built for HIPAA audits, DQA surveys, and verifiable AI safety.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#CBD5E1]">
                Sign in with Google, GitHub, or agency email credentials backed by signed{" "}
                <code className="rounded bg-[#1d2024]/10 px-1.5 py-0.5 text-xs text-[#E6CFA0]">
                  HttpOnly
                </code>{" "}
                session cookies and role-based permissions. Every AI clinical query, CMS-485
                signature, and PHI access event is cryptographically logged and anchored.
              </p>

              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { role: "ADMIN", desc: "Full agency & RBAC control" },
                  { role: "RN_SUPERVISOR", desc: "EHR, IA/PCST & CMS-485 sign" },
                  { role: "BILLING", desc: "837P, 835 ERA, 270/271 & PA" },
                  { role: "PCW", desc: "Field EVV, shifts & HR vault" },
                ].map((r) => (
                  <div
                    key={r.role}
                    className="rounded-xl border border-white/10 bg-[#0A1F3A]/80 p-3"
                  >
                    <p className="font-mono text-[11px] font-bold text-[#E6CFA0]">{r.role}</p>
                    <p className="mt-1 text-[11px] text-[#94A3B8]">{r.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border border-[#C9A84C]/25 bg-[#0A1F3A] p-6 lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#C9A84C]">
                READY TO OPERATE?
              </p>
              <h3
                className="text-2xl font-bold text-[#FAFAF8]"
                style={{ fontFamily: "'IBM Plex Sans', 'Inter', sans-serif" }}
              >
                Access Heritage Health Services OS
              </h3>
              <p className="text-xs leading-relaxed text-[#CBD5E1]">
                Continue with your existing agency account, sign in with Google or GitHub SSO, or
                create a new operator account to launch the full workspace.
              </p>
              <div className="mt-3 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-5 py-3 text-sm font-bold text-[#06101F] transition hover:bg-[#a7e0ff]"
                >
                  Sign In to Workspace
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onSignUp}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#06101F] px-5 py-3 text-sm font-semibold text-[#FAFAF8] transition hover:border-[#C9A84C]/60"
                >
                  Create New Account
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#3e4850] bg-[#1d2024] py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <img src="/logo-header-dark.png" alt="Heritage Health" className="h-6 w-6 object-contain" />
            <span className="font-semibold text-[#e1e2e8]">
              Heritage Health Services LLC · Personal Care Agency OS
            </span>
          </div>
          <div className="flex items-center gap-5">
            <span>Wisconsin DHS 105.17 &amp; Title XIX Ready</span>
            <span>·</span>
            <span>Powered by Integrity Protocol</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
