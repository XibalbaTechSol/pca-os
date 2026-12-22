import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HeartPulse,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCheck,
  UserPlus,
  Users,
  X,
  ChevronRight,
  Search,
  CalendarDays,
  Phone,
  ArrowUpRight,
  AlertTriangle,
  CircleDashed,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import IconGrid from "@/components/shared/IconGrid";
import KanbanBoard, { type KanbanColumn } from "@/components/shared/KanbanBoard";
import ViewSwitcher from "@/components/shared/ViewSwitcher";
import { useViewMode } from "@/hooks/useViewMode";
import { api } from "@/lib/api";
import { initials } from "@/lib/format";
import { useAgencyStore } from "@/store/agencyStore";

interface ReferralRow {
  id: string;
  client_id?: string;
  name: string;
  dob?: string;
  medicaid_id?: string;
  phone?: string;
  referral_source?: string;
  stage: string;
  insurance_271_status?: string;
  initial_assessment_date?: string;
  f2f_status?: string;
  roi_status?: string;
  weekly_hours?: number;
  weekly_units?: number;
  assigned_rn?: string;
  assigned_pcw?: string;
  created_at?: string;
  pa_number?: string;
  pa_expiry_date?: string;
  pa_approved_units?: number;
}

interface AutoCreatedContact {
  id: string;
  name: string;
  category: string;
  role: string;
  organization: string;
  phone?: string;
  fax?: string;
  email?: string;
  relationship: string;
  created: boolean;
}

interface HospitalItem {
  id: string;
  name: string;
  county: string;
  fax: string;
}

type WorkflowStage = "referral" | "intake" | "ia";

const REFERRAL_STAGES = [
  { id: "referral", title: "Referral", accent: "bg-sky-400", badge: "bg-sky-500/15 text-sky-300" },
  { id: "verify_271", title: "271 Verify", accent: "bg-indigo-400", badge: "bg-indigo-500/15 text-indigo-300" },
  { id: "rn_assessment", title: "RN Assessment", accent: "bg-violet-400", badge: "bg-violet-500/15 text-violet-300" },
  { id: "f2f_roi", title: "F2F & ROI", accent: "bg-amber-400", badge: "bg-amber-500/15 text-amber-300" },
  { id: "pa_compile", title: "PA Compile", accent: "bg-orange-400", badge: "bg-orange-500/15 text-orange-300" },
  { id: "pa_approved", title: "PA Approved", accent: "bg-emerald-400", badge: "bg-emerald-500/15 text-emerald-300" },
] as const;

const REFERRAL_STAGE_COLUMNS: KanbanColumn[] = REFERRAL_STAGES.map(
  ({ id, title, accent }) => ({ id, title, accent }),
);

const humanize = (v: string | undefined | null) =>
  !v ? "Not recorded" : v.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
const stageLabel = (stage: string | undefined) =>
  REFERRAL_STAGES.find((s) => s.id === stage)?.title ?? (stage ? humanize(stage) : "Unassigned");
const maskMid = (mid: string | undefined | null) => {
  const d = (mid ?? "").replace(/\D/g, "");
  return d.length >= 4 ? `•••${d.slice(-4)}` : "—";
};
const fmtChicago = (iso: string | undefined | null) => {
  if (!iso) return "—";
  const t = Date.parse(iso);
  return Number.isNaN(t) ? iso : new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "short",
  }).format(new Date(t));
};

const stageBadge = (stage: string | undefined) =>
  REFERRAL_STAGES.find((s) => s.id === stage)?.badge ?? "bg-zinc-800 text-zinc-400";

const stageIndex = (stage: string | undefined) =>
  Math.max(0, REFERRAL_STAGES.findIndex((s) => s.id === stage));

/** Plain-language next step for wherever a referral currently sits. */
const nextStepFor = (r: ReferralRow): { title: string; detail: string; tab: WorkflowStage } => {
  switch (r.stage) {
    case "verify_271":
      return { title: "Check ForwardHealth eligibility", detail: "Run the 270/271 check, then clear intake (F2F + ROI).", tab: "intake" };
    case "rn_assessment":
      return { title: "Complete RN initial assessment", detail: "Score ADLs on the PCST to set T1019 hours and auto-fill PA forms.", tab: "ia" };
    case "f2f_roi":
      return { title: "Finish F2F & ROI paperwork", detail: "Confirm the face-to-face window and signed ROI, then compile the PA.", tab: "intake" };
    case "pa_compile":
      return { title: "Compile & submit prior auth", detail: "Review CMS-485 / PCST / PA-RF in Forms & PA, then submit to ForwardHealth.", tab: "ia" };
    case "pa_approved":
      return { title: "Admit & schedule first visit", detail: "PA approved — open the chart, assign a PCW, and schedule care.", tab: "ia" };
    default:
      return { title: "Verify eligibility", detail: "Start with the ForwardHealth 270/271 check before scheduling the RN visit.", tab: "intake" };
  }
};

/** Honest, plain-language reading of the stored 271 status. Never upgrades it. */
const eligibilityReading = (r: ReferralRow | null) => {
  const raw = (r?.insurance_271_status ?? "").trim();
  if (!r) return { tone: "zinc", headline: "No referral selected", body: "Pick a referral card to see its eligibility state.", verified: false };
  if (/VERIFIED.*Active Coverage/i.test(raw))
    return { tone: "emerald", headline: "Coverage verified active", body: "A real 271 response confirmed active coverage. Safe to proceed to assessment and PA.", verified: true };
  if (/INACTIVE/i.test(raw))
    return { tone: "rose", headline: "Coverage reported inactive", body: "The 271 came back inactive. Resolve coverage with the member/ADRC before investing in assessment or PA.", verified: true };
  if (/NOT_CONFIGURED|Claim\.MD not configured/i.test(raw))
    return { tone: "amber", headline: "Not verified — clearinghouse not connected", body: "No Claim.MD account key is configured, so no 270 was actually sent and nothing was verified. This is not a coverage denial — eligibility is simply unknown until the clearinghouse is connected or checked manually in the ForwardHealth portal.", verified: false };
  if (/missing a 10-digit|MISSING_DATA/i.test(raw))
    return { tone: "amber", headline: "Can't check yet — missing ID or DOB", body: "Eligibility needs a 10-digit ForwardHealth Medicaid ID and date of birth on the referral.", verified: false };
  if (/FAILED|unclear/i.test(raw))
    return { tone: "rose", headline: "Check did not confirm coverage", body: raw, verified: false };
  return { tone: "sky", headline: "Eligibility not checked yet", body: "Run the ForwardHealth 270/271 check. Until a real 271 returns, treat coverage as unknown — not approved.", verified: false };
};

const daysInPipeline = (r: ReferralRow) => {
  if (!r.created_at) return null;
  const t = Date.parse(r.created_at);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86400000));
};

export default function ReferralIntakeIAView({ focus = "referral" }: { focus?: "referral" | "pcst" } = {}) {
  const { loadDashboard, pushToast, setActiveView, openClientEhr } = useAgencyStore();
  const [stageTab, setStageTab] = useState<WorkflowStage>(focus === "pcst" ? "ia" : "referral");
  const [pipelineView, setPipelineView] = useViewMode("referral-pipeline-v2", "kanban");
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [selectedRefId, setSelectedRefId] = useState<string>("");
  const [hospitals, setHospitals] = useState<HospitalItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [eligibilityResult, setEligibilityResult] = useState<string>("");
  const [loadingRefs, setLoadingRefs] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [stageCounts, setStageCounts] = useState<Record<string, number> | null>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);

  const openReferral = (r: ReferralRow) => {
    setSelectedRefId(r.id);
    setEligibilityResult("");
    setDrawerOpen(true);
  };
  const goToWorkspace = (tab: WorkflowStage) => {
    setStageTab(tab);
    setDrawerOpen(false);
    requestAnimationFrame(() =>
      workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };

  // Stage 1: New Client Referral Form (Auto-Creates Contacts)
  const [refForm, setRefForm] = useState({
    name: "",
    dob: "",
    medicaid_id: "",
    phone: "",
    address: "",
    payer_id: "FWD-T19",
    payer_name: "ForwardHealth Title XIX Personal Care",
    primary_icd10: "",
    referral_source: "",
    referrer_name: "",
    referrer_role: "",
    referrer_phone: "",
    referrer_fax: "",
    referrer_email: "",
    physician_name: "",
    physician_npi: "",
    physician_clinic: "",
    physician_phone: "",
    physician_fax: "",
    emergency_contact_name: "",
    emergency_contact_relationship: "",
    emergency_contact_phone: "",
    emergency_contact_email: "",
    assigned_rn: "Patricia Nolan, RN, BSN",
    weekly_hours: 0,
    notes: "",
  });
  const [submittingRef, setSubmittingRef] = useState(false);
  const [autoContacts, setAutoContacts] = useState<AutoCreatedContact[]>([]);

  // Stage 2: Intake Clearance
  const [intakeHospitalId, setIntakeHospitalId] = useState("froedtert-mke");
  const [intakeF2fDate, setIntakeF2fDate] = useState(new Date().toISOString().slice(0, 10));
  const [intakeF2fStatus, setIntakeF2fStatus] = useState("Not verified");
  const [intakeLoading, setIntakeLoading] = useState(false);
  const [verifying271, setVerifying271] = useState(false);
  const [intakeForms, setIntakeForms] = useState<Array<{ form_id: string; form_number: string; title: string; pdf_url?: string }>>([]);

  // Stage 3: RN Initial Assessment (IA) & PCST
  const [iaForm, setIaForm] = useState({
    assessor_rn: "Patricia Nolan, RN, BSN",
    assessment_date: new Date().toISOString().slice(0, 10),
    f2f_date: new Date().toISOString().slice(0, 10),
    bathing_score: 0,
    dressing_score: 0,
    toileting_score: 0,
    transfer_score: 0,
    mobility_score: 0,
    eating_score: 0,
    mots_hours: 0,
    bp: "",
    hr: "",
    spo2: "",
    weight: "",
    primary_icd10: "",
    secondary_icd10: "",
    medications_summary: "",
    safety_hazards: "",
    clinical_narrative: "",
  });
  const [submittingIa, setSubmittingIa] = useState(false);
  const [iaResult, setIaResult] = useState<any | null>(null);

  const fetchReferrals = async () => {
    setLoadingRefs(true);
    try {
      const data = await api.listReferrals();
      const rows: ReferralRow[] = data.referrals || [];
      setReferrals(rows);
      setStageCounts(data.stage_counts ?? null);
      setLoadError("");
      if (!selectedRefId && rows.length > 0) setSelectedRefId(rows[0].id);
    } catch (err) {
      setLoadError(`Could not load referrals (${err instanceof Error ? err.message : String(err)}). Counts below may be stale.`);
    } finally { setLoadingRefs(false); }
  };

  useEffect(() => {
    void fetchReferrals();
    api
      .seWiHospitals()
      .then((d) => setHospitals(d.hospitals || []))
      .catch((err) => pushToast(`Could not load hospital directory: ${err instanceof Error ? err.message : String(err)}`, "error"));
  }, []);

  const activeReferral = referrals.find((r) => r.id === selectedRefId) ?? referrals[0] ?? null;

  const filteredReferrals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return referrals.filter((r) => {
      if (stageFilter !== "all" && r.stage !== stageFilter) return false;
      if (!q) return true;
      return [r.name, r.medicaid_id, r.referral_source, r.assigned_rn]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [referrals, stageFilter, search]);

  const needsEligibility = referrals.filter(
    (r) => !/VERIFIED.*Active Coverage/i.test(r.insurance_271_status ?? ""),
  ).length;
  const stuck = referrals.filter((r) => r.stage !== "pa_approved" && (daysInPipeline(r) ?? 0) >= 3);
  const eligibility = eligibilityReading(activeReferral);

  // Live DHS 107.112 PCST preview calculation
  const calcDailyMin =
    iaForm.bathing_score * 15 +
    iaForm.dressing_score * 12 +
    iaForm.toileting_score * 15 +
    iaForm.transfer_score * 15 +
    iaForm.mobility_score * 10 +
    iaForm.eating_score * 12;
  const calcWeeklyHours = Math.round(((calcDailyMin * 7) / 60 + iaForm.mots_hours) * 10) / 10;
  const calcWeeklyUnits = Math.round(calcWeeklyHours * 4);

  const handleCreateReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refForm.name.trim()) { pushToast("Please enter the referred client's full legal name.", "error"); return; }
    if (refForm.medicaid_id.trim() && !/^\d{10}$/.test(refForm.medicaid_id.trim())) {
      pushToast("Medicaid ID must be exactly 10 digits, or leave it blank until known.", "error"); return;
    }
    if (refForm.dob && new Date(refForm.dob) >= new Date()) {
      pushToast("Date of birth must be in the past.", "error"); return;
    }
    if (!refForm.dob) { pushToast("Date of birth is required — eligibility and duplicate checks depend on it.", "error"); return; }
    if (!refForm.phone.trim() && !refForm.referrer_phone.trim()) { pushToast("Add a client or referrer phone so intake can follow up today.", "error"); return; }
    const mid = refForm.medicaid_id.replace(/\D/g, "");
    if (mid && mid.length !== 10) { pushToast("ForwardHealth Medicaid ID must be 10 digits (or leave blank until known).", "error"); return; }
    const npi = refForm.physician_npi.replace(/\D/g, "");
    if (npi && npi.length !== 10) { pushToast("Physician NPI must be 10 digits (or leave blank).", "error"); return; }
    const dup = referrals.find((r) => (mid && (r.medicaid_id ?? "").replace(/\D/g, "") === mid) ||
      (r.name.trim().toLowerCase() === refForm.name.trim().toLowerCase() && r.dob === refForm.dob));
    if (dup && !window.confirm(`Possible duplicate: ${dup.name} is already in ${stageLabel(dup.stage)}. Create another referral anyway?`)) {
      openReferral(dup); return;
    }
    setSubmittingRef(true);
    try {
      const res = await fetch("/api/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(refForm),
      });
      if (res.status === 409) {
        const dup = await res.json().catch(() => null);
        const msg = dup?.detail?.message ?? "A possible duplicate referral exists.";
        if (!window.confirm(`${msg}\n\nCreate a separate referral anyway?`)) { setSubmittingRef(false); return; }
        const retry = await fetch("/api/referrals", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...refForm, allow_duplicate: true }) });
        if (!retry.ok) throw new Error(`HTTP ${retry.status}`);
        const data = await retry.json();
        setAutoContacts(data.auto_created_contacts || []); setSelectedRefId(data.id);
        pushToast(`Referral created for ${refForm.name} (duplicate confirmed).`, "success");
        await fetchReferrals(); void loadDashboard(); return;
      }
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(typeof errBody?.detail === "string" ? errBody.detail : `HTTP ${res.status}`);
      }
      const data = await res.json();
      setAutoContacts(data.auto_created_contacts || []);
      setSelectedRefId(data.id);
      setRefForm((f) => ({ ...f, name: "", dob: "", medicaid_id: "", phone: "", address: "", primary_icd10: "", referrer_name: "", referrer_phone: "", referrer_fax: "", referrer_email: "", physician_name: "", physician_npi: "", emergency_contact_name: "", emergency_contact_phone: "", emergency_contact_email: "", notes: "" }));
      pushToast(
        `Referral created for ${refForm.name} — ${data.auto_created_contacts_count} directory contact(s) auto-created & linked!`,
        "success",
      );
      await fetchReferrals();
      void loadDashboard();
    } catch (err) {
      pushToast(`Referral submission failed: ${String(err)}`, "error");
    } finally {
      setSubmittingRef(false);
    }
  };

  const handleVerify271 = async (target?: ReferralRow) => {
    const ref = target ?? activeReferral;
    if (!ref) return;
    setSelectedRefId(ref.id);
    setVerifying271(true);
    try {
      const res = await fetch(`/api/referrals/${encodeURIComponent(ref.id)}/verify-271`, {
        method: "POST",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const msg = String(data.eligibility ?? data.status ?? "No result returned");
      setEligibilityResult(msg);
      pushToast(
        `ForwardHealth eligibility: ${msg}`,
        /VERIFIED.*Active/i.test(msg) ? "success" : "info",
      );
      await fetchReferrals();
    } catch (err) {
      pushToast(`Eligibility check failed: ${String(err)}`, "error");
    } finally {
      setVerifying271(false);
    }
  };

  const handleCompleteIntake = async () => {
    if (!activeReferral) return;
    if (!intakeF2fDate || /not verified/i.test(intakeF2fStatus)) { pushToast("Record the actual F2F date and verification before clearing intake — do not clear on an assumed window.", "error"); return; }
    setIntakeLoading(true);
    try {
      const res = await fetch(`/api/referrals/${encodeURIComponent(activeReferral.id)}/intake-complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          f2f_date: intakeF2fDate,
          f2f_status: intakeF2fStatus,
          hospital_id: intakeHospitalId,
          generate_roi: true,
          generate_client_rights: true,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setIntakeForms(data.generated_forms || []);
      pushToast(
        `Intake cleared for ${activeReferral.name} — SE WI Hospital ROI & Client Rights auto-filled. Ready for RN IA!`,
        "success",
      );
      await fetchReferrals();
      void loadDashboard();
      setStageTab("ia");
    } catch (err) {
      pushToast(`Intake clearance failed: ${String(err)}`, "error");
    } finally {
      setIntakeLoading(false);
    }
  };

  const handleCompleteIA = async () => {
    if (!activeReferral) return;
    if (!iaForm.primary_icd10.trim() || !iaForm.clinical_narrative.trim()) { pushToast("IA needs a primary diagnosis and clinical narrative before it can support a PA.", "error"); return; }
    if (calcWeeklyHours <= 0) { pushToast("Score the ADLs first — zero hours cannot support a PA request.", "error"); return; }
    setSubmittingIa(true);
    try {
      const res = await fetch(
        `/api/referrals/${encodeURIComponent(activeReferral.id)}/initial-assessment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...iaForm,
            auto_generate_pa_forms: true,
          }),
        },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setIaResult(data);
      pushToast(
        `Initial Assessment completed (${data.weekly_hours} hrs/wk · ${data.weekly_units} T1019 units) — CMS-485, PCST & PA/RF auto-filled!`,
        "success",
      );
      await fetchReferrals();
      void loadDashboard();
    } catch (err) {
      pushToast(`Initial Assessment failed: ${String(err)}`, "error");
    } finally {
      setSubmittingIa(false);
    }
  };

  const handleStageMove = async (row: ReferralRow, from: string, to: string) => {
    if (from === to) return;
    // Optimistic move first so the card lands where it was dropped.
    setReferrals((prev) =>
      prev.map((r) => (r.id === row.id ? { ...r, stage: to } : r)),
    );
    try {
      try {
        await api.updateReferralStage(row.id, to);
      } catch (gateErr: any) {
        let detail = gateErr?.detail ?? gateErr?.body?.detail;
        if (!detail) { try { detail = JSON.parse(String(gateErr?.message ?? "").replace(/^\d+ [^:]*: /, "")).detail; } catch { /* not JSON */ } }
        const missing: string[] = detail?.missing ?? [];
        if (!missing.length && !String(gateErr?.message ?? "").includes("override")) throw gateErr;
        const reason = window.prompt(
          `Moving ${row.name} to ${stageLabel(to)} needs: ${missing.join("; ") || "prerequisites met"}.\n\nEnter an override reason to move anyway (recorded in the audit log), or cancel:`);
        if (!reason?.trim()) throw new Error("Move cancelled — prerequisites not met.");
        await api.updateReferralStage(row.id, to, undefined, reason.trim());
      }
      pushToast(`${row.name} moved to ${stageLabel(to)}`, "success");
      await fetchReferrals();
      void loadDashboard();
    } catch (err) {
      setReferrals((prev) =>
        prev.map((r) => (r.id === row.id ? { ...r, stage: from } : r)),
      );
      pushToast(
        `Could not move ${row.name}: ${err instanceof Error ? err.message : String(err)}`,
        "error",
      );
      throw err;
    }
  };

  const renderPipelineCard = (r: ReferralRow) => {
    const reading = eligibilityReading(r);
    const days = daysInPipeline(r);
    return (
      <div className="min-w-0 space-y-1.5">
        <div className="flex items-start justify-between gap-1.5">
          <span className="truncate text-[11px] font-semibold text-[#e1e2e8]">{r.name}</span>
          <span className={`shrink-0 px-1 py-0.5 text-[9px] font-semibold ${stageBadge(r.stage)}`}>
            {stageLabel(r.stage)}
          </span>
        </div>
        <p className="truncate font-mono text-[10px] text-[#bec8d2]">MID {maskMid(r.medicaid_id)}</p>
        <p className="truncate text-[10px] text-[#88929b]">{r.referral_source ?? "No referral source"}</p>
        <div className="flex items-center gap-1 pt-0.5" aria-label={`Stage ${stageIndex(r.stage) + 1} of ${REFERRAL_STAGES.length}`}>
          {REFERRAL_STAGES.map((st, i) => (
            <span key={st.id} className={`h-1 flex-1 ${i <= stageIndex(r.stage) ? "bg-[#7bd0ff]" : "bg-[#3e4850]"}`} />
          ))}
        </div>
        <p className={`flex items-center gap-1 text-[10px] font-medium ${reading.verified ? "text-emerald-300" : "text-amber-300"}`}>
          {reading.verified ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : <CircleDashed className="h-3 w-3 shrink-0" />}
          <span className="truncate">{reading.headline}</span>
        </p>
        <p className="flex items-center justify-between text-[10px] text-[#88929b]">
          <span className="truncate">{nextStepFor(r).title}</span>
          {days !== null && <span className={`shrink-0 font-mono ${days >= 7 ? "font-bold text-rose-300" : days >= 3 ? "font-semibold text-amber-300" : ""}`} title={days >= 3 ? "Aging: follow up today" : "Days in pipeline"}>{days}d{days >= 3 ? " ⚠" : ""}</span>}
        </p>
        <p className="flex items-center gap-0.5 text-[10px] font-semibold text-[#7bd0ff]">
          Open details <ChevronRight className="h-3 w-3" />
        </p>
      </div>
    );
  };

  const renderPipelineIcon = (r: ReferralRow) => (
    <div className="min-w-0 space-y-1">
      <div className="flex items-center gap-1.5">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 text-[9px] font-bold text-[#7bd0ff]">
          {initials(r.name)}
        </span>
        <span className="truncate text-[10px] font-semibold text-[#e1e2e8]">{r.name}</span>
      </div>
      <div className={`inline-block px-1 py-0.5 text-[9px] font-semibold ${stageBadge(r.stage)}`}>
        {stageLabel(r.stage)}
      </div>
      <p className="truncate font-mono text-[9px] text-[#88929b]">MID {maskMid(r.medicaid_id)}</p>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1480px] space-y-4 p-5 lg:p-6">
      {/* Sub-header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] pb-3">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#7bd0ff]">
          <ClipboardCheck className="h-3.5 w-3.5" />
          <span>Referral · Intake · Initial Assessment</span>
          <span className="text-[#3e4850]">|</span>
          <span className="normal-case tracking-normal text-[#bec8d2]">
            Heritage Health Services LLC · Wis. Admin. Code § DHS 105.17 &amp; § DHS 107.112
          </span>
        </div>
        <div className="font-mono text-[11px] tabular-nums text-[#88929b]">
          NODE: WI-PCA-44910 · SYNC: LIVE
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-headline text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Client Referral, Intake &amp; Initial Assessment (IA) Workflow
          </h1>
          <p className="mt-0.5 max-w-3xl text-xs text-[#bec8d2]">
            Enter referral data to auto-create &amp; link Directory Contacts (Client, Physician, Hospital Referrer, DPOA-HC), clear Intake &amp; 270/271, and complete the RN Initial Assessment.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => goToWorkspace("referral")}
            className="inline-flex items-center gap-1.5 rounded-none bg-[#7bd0ff] px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#00354a] hover:bg-[#a7e0ff]"
          >
            <UserPlus className="h-3.5 w-3.5" /> New Referral
          </button>
          <button
            type="button"
            onClick={() => setActiveView("contacts")}
            className="inline-flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#bec8d2] transition-colors hover:bg-[#272a2f] hover:text-[#e1e2e8]"
          >
            <Users className="h-3.5 w-3.5 text-[#7bd0ff]" />
            Contacts Directory
          </button>
          <button
            type="button"
            onClick={() => void fetchReferrals()}
            className="inline-flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#bec8d2] transition-colors hover:bg-[#272a2f] hover:text-[#e1e2e8]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI strip — every card is a filter/action */}
      <section aria-label="Referral workflow indicators" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "In pipeline", value: String(referrals.length), hint: "SHOW ALL →",
            tone: "text-[#e1e2e8]",
            action: () => { setStageFilter("all"); setSearch(""); },
          },
          {
            label: "Eligibility unknown", value: String(needsEligibility), hint: "NEEDS 271 CHECK →",
            tone: "text-amber-300",
            action: () => { setStageFilter("all"); const first = referrals.find((r) => !/VERIFIED.*Active Coverage/i.test(r.insurance_271_status ?? "")); if (first) openReferral(first); },
          },
          {
            label: "In PA compile", value: String(referrals.filter((r) => r.stage === "pa_compile").length), hint: "FILTER BOARD →",
            tone: "text-[#7bd0ff]",
            action: () => setStageFilter("pa_compile"),
          },
          {
            label: "PA approved · admit", value: String(referrals.filter((r) => r.stage === "pa_approved").length), hint: "FILTER BOARD →",
            tone: "text-[#4fdbc8]",
            action: () => setStageFilter("pa_approved"),
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.action}
            className="flex flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5 text-left transition hover:border-[#7bd0ff]/60 hover:bg-[#272a2f] focus:outline-none focus:ring-1 focus:ring-[#7bd0ff]"
          >
            <span className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#bec8d2]">{kpi.label}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#7bd0ff]" />
            </span>
            <span className="mt-2 flex items-baseline justify-between gap-2">
              <span className={`font-mono text-2xl font-semibold tabular-nums ${kpi.tone}`}>{kpi.value}</span>
              <span className="truncate font-mono text-[10px] uppercase text-[#88929b]">{kpi.hint}</span>
            </span>
          </button>
        ))}
      </section>

      {stuck.length > 0 && (
        <button type="button" onClick={() => openReferral(stuck[0])} className="w-full border border-amber-500/40 bg-amber-500/10 p-3 text-left text-xs text-amber-200">
          <strong>{stuck.length} referral{stuck.length === 1 ? "" : "s"} aging ≥3 days</strong> — oldest: {stuck[0].name} ({daysInPipeline(stuck[0])}d, {stageLabel(stuck[0].stage)}). Click to work the oldest first; discharge referrals go cold fast.
        </button>
      )}
      {loadingRefs && <p role="status" className="border border-[#3e4850] bg-[#191c20] p-3 text-xs text-[#bec8d2]">Loading referrals…</p>}
      {loadError && <p role="alert" className="border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">{loadError}</p>}
      {!loadingRefs && stageCounts && (() => {
        const staged = REFERRAL_STAGES.reduce((n, st) => n + (stageCounts[st.id] ?? 0), 0);
        const other = stageCounts.other ?? 0;
        return <p className="text-[11px] text-[#88929b]">Count check: {staged} in named stages{other ? ` + ${other} in an unrecognized stage` : ""} = {staged + other} total{staged + other !== referrals.length ? ` (board shows ${referrals.length} — refresh)` : ""}.</p>;
      })()}
      {/* Journey: intake -> eligibility -> assessment -> PA -> admit. Click a stage to filter. */}
      <section aria-label="Referral journey" className="border border-[#3e4850] bg-[#191c20] p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
            How a referral becomes a client — click a stage to filter the board
          </h2>
          {stageFilter !== "all" && (
            <button type="button" onClick={() => setStageFilter("all")} className="font-mono text-[10px] uppercase text-[#7bd0ff] hover:underline">
              Clear filter ✕
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          {REFERRAL_STAGES.map((st, i) => {
            const count = referrals.filter((r) => r.stage === st.id).length;
            const active = stageFilter === st.id;
            const blurb = ["Log the referral", "ForwardHealth 270/271", "RN visit + PCST scoring", "Face-to-face + ROI", "CMS-485 / PA-RF packet", "Admit & schedule care"][i];
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStageFilter(active ? "all" : st.id)}
                aria-pressed={active}
                className={`relative p-3 text-left transition focus:outline-none focus:ring-1 focus:ring-[#7bd0ff] ${active ? "bg-[#272a2f] ring-1 ring-[#7bd0ff]" : "border border-[#3e4850] bg-[#1d2024] hover:bg-[#272a2f]"}`}
              >
                <span className={`absolute inset-x-0 top-0 h-0.5 ${st.accent}`} />
                <span className="flex items-baseline justify-between">
                  <span className="font-mono text-[10px] text-[#88929b]">{i + 1}</span>
                  <span className="font-mono text-lg font-semibold tabular-nums text-[#e1e2e8]">{count}</span>
                </span>
                <span className="mt-1 block text-xs font-semibold text-[#e1e2e8]">{st.title}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-[#bec8d2]">{blurb}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="flex min-w-[220px] flex-1 items-center gap-2 border border-[#3e4850] bg-[#0b0e12] px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#88929b]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, Medicaid ID, hospital, RN…"
              className="w-full bg-transparent text-xs text-[#e1e2e8] outline-none placeholder:text-[#88929b]"
            />
            {search && (
              <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X className="h-3.5 w-3.5 text-[#88929b]" /></button>
            )}
          </label>
          <span className="font-mono text-[11px] text-[#88929b]">
            Showing {filteredReferrals.length} of {referrals.length}
            {stageFilter !== "all" ? ` · ${stageLabel(stageFilter)}` : ""}
          </span>
        </div>
      </section>


      {/* ForwardHealth eligibility, reimagined: plain language, honest state, one action */}
      {activeReferral && (
        <section aria-label="ForwardHealth eligibility" className="border border-[#3e4850] bg-[#191c20]">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="p-4 lg:col-span-5">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#7bd0ff]">
                <ShieldCheck className="h-3.5 w-3.5" /> ForwardHealth eligibility
              </div>
              <button type="button" onClick={() => openReferral(activeReferral)} className="mt-2 text-left">
                <span className="block text-base font-semibold text-[#e1e2e8] hover:underline">{activeReferral.name}</span>
                <span className="font-mono text-[11px] text-[#bec8d2]">
                  MID {maskMid(activeReferral.medicaid_id)} · DOB {activeReferral.dob ?? "—"} · {stageLabel(activeReferral.stage)}
                </span>
              </button>
              <p className={`mt-3 flex items-start gap-2 text-sm font-semibold ${eligibility.verified ? "text-emerald-300" : "text-amber-300"}`}>
                {eligibility.verified ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
                {eligibility.headline}
              </p>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[#bec8d2]">{eligibility.body}</p>
              {(eligibilityResult || activeReferral.insurance_271_status) && (
                <p className="mt-2 break-words border border-[#3e4850] bg-[#0b0e12] p-2 font-mono text-[10px] text-[#88929b]">
                  Stored status: {eligibilityResult || activeReferral.insurance_271_status}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={verifying271}
                  onClick={() => void handleVerify271(activeReferral)}
                  className="inline-flex items-center gap-1.5 bg-[#7bd0ff] px-4 py-2 text-xs font-bold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {verifying271 ? "Sending 270 inquiry…" : "Run eligibility check (270/271)"}
                </button>
                <button type="button" onClick={() => goToWorkspace("intake")} className="border border-[#3e4850] bg-[#1d2024] px-3 py-2 text-xs font-semibold text-[#e1e2e8] hover:bg-[#272a2f]">
                  Continue to intake clearance →
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-px bg-[#3e4850] sm:grid-cols-3 lg:col-span-7">
              {[
                { title: "What this checks", body: "Whether ForwardHealth (WI Medicaid) shows active coverage for this member ID + DOB, via an EDI 270 inquiry and 271 response through Claim.MD." },
                { title: "What it doesn't prove", body: "Active coverage alone doesn't authorize personal care hours. That still needs the RN assessment/PCST, F2F, and an approved prior authorization." },
                { title: "If it can't verify", body: "Unknown ≠ denied. Check the ForwardHealth portal manually, confirm the 10-digit ID and DOB, and don't promise start dates until coverage is confirmed." },
              ].map((c) => (
                <div key={c.title} className="bg-[#1d2024] p-4">
                  <h3 className="text-xs font-semibold text-[#e1e2e8]">{c.title}</h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#bec8d2]">{c.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 3-Stage Stepper */}
      <section
        aria-label="Referral intake progress"
        className="grid grid-cols-1 border border-[#3e4850] bg-[#191c20] md:grid-cols-3"
      >
        {[
          {
            id: "referral" as WorkflowStage,
            step: "Step 01",
            title: "Client Referral & Auto-Contacts",
            desc: "Log referral → auto-creates Client, PCP, Referrer & DPOA contacts",
            icon: UserPlus,
          },
          {
            id: "intake" as WorkflowStage,
            step: "Step 02",
            title: "Intake Clearance & SE WI ROI",
            desc: "Verify ForwardHealth 270/271, F2F window, F-82009 & F-11049",
            icon: ShieldCheck,
          },
          {
            id: "ia" as WorkflowStage,
            step: "Step 03",
            title: "RN Initial Assessment (IA) & PCST",
            desc: "ADL scoring → T1019 hours/units → auto-fill CMS-485, PCST & PA/RF",
            icon: Stethoscope,
          },
        ].map((s, idx) => {
          const Icon = s.icon;
          const active = stageTab === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStageTab(s.id)}
              className={`flex items-center gap-3 border-[#3e4850] p-3.5 text-left transition-colors ${
                idx < 2 ? "border-b md:border-b-0 md:border-r" : ""
              } ${
                active
                  ? "border-b-2 border-b-[#7bd0ff] bg-[#1d2024]"
                  : "bg-[#191c20] opacity-70 hover:opacity-100 hover:bg-[#1d2024]"
              }`}
            >
              <div
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-none border font-mono text-xs tabular-nums ${
                  active
                    ? "border-[#7bd0ff] bg-[#7bd0ff]/15 text-[#7bd0ff]"
                    : "border-[#3e4850] text-[#88929b]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <div
                  className={`font-mono text-[10px] uppercase tracking-wider ${
                    active ? "text-[#7bd0ff]" : "text-[#88929b]"
                  }`}
                >
                  {s.step} · {active ? "Active" : "Pending"}
                </div>
                <div className="truncate font-headline text-xs font-semibold text-[#e1e2e8]">
                  {s.title}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-[#bec8d2]">{s.desc}</div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Full-width pipeline board: kanban needs room a sidebar cannot give it */}
      {pipelineView === "kanban" && (
        <section className="space-y-3 border border-[#3e4850] bg-[#191c20] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[#88929b]">
                Referral Pipeline Board ({filteredReferrals.length})
              </h2>
              <p className="text-[11px] text-[#bec8d2]">
                Click any card for full details & next step · drag between stages to advance · Alt + ←/→ moves a focused card
              </p>
            </div>
            <ViewSwitcher value={pipelineView} onChange={setPipelineView} />
          </div>
          <KanbanBoard
            items={filteredReferrals}
            columns={REFERRAL_STAGE_COLUMNS}
            getItemId={(r) => r.id}
            getColumnId={(r) => r.stage}
            getItemLabel={(r) => r.name}
            selectedId={activeReferral?.id ?? null}
            onCardClick={openReferral}
            onMove={handleStageMove}
            renderCard={renderPipelineCard}
            emptyColumnLabel="No referrals"
          />
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Pipeline Queue */}
        {pipelineView !== "kanban" && (
          <aside className="space-y-2.5 border border-[#3e4850] bg-[#1d2024] p-4 lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[#88929b]">
                Active Referral Pipeline ({referrals.length})
              </h2>
              <ViewSwitcher value={pipelineView} onChange={setPipelineView} />
            </div>
            {pipelineView === "list" ? (
              <div className="max-h-[620px] space-y-2 overflow-y-auto pr-1">
                {filteredReferrals.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => openReferral(r)}
                    className={`w-full p-3 text-left text-xs transition ${
                      activeReferral?.id === r.id
                        ? "bg-[#272a2f] text-[#e1e2e8] ring-1 ring-[#7bd0ff]"
                        : "border border-[#3e4850] bg-[#1d2024] text-[#bec8d2] hover:bg-[#272a2f]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#e1e2e8]">{r.name}</span>
                      <span className="bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#7bd0ff]">
                        {stageLabel(r.stage)}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[#bec8d2]">
                      MID: {maskMid(r.medicaid_id)}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#88929b]">
                      {r.referral_source}
                    </div>
                  </button>
                ))}
                {filteredReferrals.length === 0 && (
                  <p className="px-1 py-6 text-center text-[11px] text-[#88929b]">
                    No referrals match — clear search/filter or add a new referral.
                  </p>
                )}
              </div>
            ) : (
              <IconGrid
                items={filteredReferrals}
                getItemId={(r) => r.id}
                renderItem={renderPipelineIcon}
                onItemClick={openReferral}
                selectedId={activeReferral?.id ?? null}
                emptyLabel="No referrals in the pipeline yet"
                className="max-h-[620px] overflow-y-auto pr-1"
              />
            )}
          </aside>
        )}

        {/* Main Active Stage Surface */}
        <div ref={workspaceRef} className={`scroll-mt-4 ${pipelineView === "kanban" ? "lg:col-span-12" : "lg:col-span-8"}`}>
          {/* STAGE 1: NEW REFERRAL + AUTO CONTACT CREATION */}
          {stageTab === "referral" && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => void handleCreateReferral(e)}
                className="space-y-4 rounded-none border border-[#3e4850] bg-[#191c20] p-5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] pb-3">
                  <div>
                    <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                      New Client Referral Intake Form
                    </h2>
                    <p className="text-[11px] text-[#bec8d2]">
                      Submitting automatically initializes the Client EHR chart and creates linked Contacts in the Directory.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setRefForm((prev) => ({
                        ...prev,
                        name: "Margaret Kowalczyk",
                        dob: "1944-09-18",
                        medicaid_id: "4490772814",
                        phone: "(414) 555-0244",
                        address: "3120 E Hampshire St, Milwaukee, WI 53211",
                        primary_icd10: "I50.9 Heart failure, unspecified",
                        referral_source: "",
                        referrer_name: "Amanda Brooks, MSW",
                        referrer_phone: "",
                        referrer_fax: "",
                        referrer_email: "abrooks@froedtert.com",
                        physician_name: "Dr. Elena Vance, MD",
                        physician_npi: "1528394012",
                        physician_clinic: "Froedtert & MCW Internal Medicine",
                        physician_phone: "(414) 805-3666",
                        physician_fax: "(414) 805-3690",
                        emergency_contact_name: "David Kowalczyk",
                        emergency_contact_relationship: "Son / Activated DPOA-HC",
                        emergency_contact_phone: "(414) 555-0299",
                        emergency_contact_email: "dkowalczyk@example.com",
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-none bg-[#272a2f] px-3 py-1.5 text-[11px] font-medium text-[#7bd0ff] hover:bg-[#32353a]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Load Sample Referral
                  </button>
                </div>

                {/* Section A: Client Demographics */}
                <div className="space-y-2">
                  <h3 className="font-mono text-[11px] uppercase tracking-wider text-[#7bd0ff]">1. Referred Client (Auto-creates Client EHR + Client Contact)</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Client Full Legal Name *</label>
                      <input
                        required
                        value={refForm.name}
                        onChange={(e) => setRefForm({ ...refForm, name: e.target.value })}
                        placeholder="e.g. Margaret Kowalczyk"
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">ForwardHealth Medicaid ID (10-digit)</label>
                      <input
                        value={refForm.medicaid_id}
                        onChange={(e) => setRefForm({ ...refForm, medicaid_id: e.target.value })}
                        placeholder="10 digits, e.g. 4490••••••"
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 font-mono text-[#e1e2e8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Date of Birth</label>
                      <input
                        type="date"
                        value={refForm.dob}
                        onChange={(e) => setRefForm({ ...refForm, dob: e.target.value })}
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Client Phone</label>
                      <input
                        value={refForm.phone}
                        onChange={(e) => setRefForm({ ...refForm, phone: e.target.value })}
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Home Address</label>
                      <input
                        value={refForm.address}
                        onChange={(e) => setRefForm({ ...refForm, address: e.target.value })}
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                  </div>
                </div>

                {/* Section B: Referral Source Contact */}
                <div className="space-y-2 border-t border-[#3e4850] pt-3">
                  <h3 className="font-mono text-[11px] uppercase tracking-wider text-[#7bd0ff]">2. Referral Source / Discharge Planner (Auto-creates Hospital Contact)</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Hospital / Organization</label>
                      <input
                        value={refForm.referral_source}
                        onChange={(e) => setRefForm({ ...refForm, referral_source: e.target.value })}
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Referrer / Planner Name</label>
                      <input
                        value={refForm.referrer_name}
                        onChange={(e) => setRefForm({ ...refForm, referrer_name: e.target.value })}
                        placeholder="e.g. Amanda Brooks, MSW"
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Referrer Phone / Fax</label>
                      <input
                        value={refForm.referrer_fax}
                        onChange={(e) => setRefForm({ ...refForm, referrer_fax: e.target.value })}
                        placeholder="Fax (414) 805-2960"
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                  </div>
                </div>

                {/* Section C: Attending Physician Contact */}
                <div className="space-y-2 border-t border-[#3e4850] pt-3">
                  <h3 className="font-mono text-[11px] uppercase tracking-wider text-[#7bd0ff]">3. Attending Physician / PCP (Auto-creates Physician Contact)</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Physician Name</label>
                      <input
                        value={refForm.physician_name}
                        onChange={(e) => setRefForm({ ...refForm, physician_name: e.target.value })}
                        placeholder="e.g. Dr. Elena Vance, MD"
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">10-Digit NPI</label>
                      <input
                        value={refForm.physician_npi}
                        onChange={(e) => setRefForm({ ...refForm, physician_npi: e.target.value })}
                        placeholder="1528394012"
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 font-mono text-[#e1e2e8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Clinic / Group</label>
                      <input
                        value={refForm.physician_clinic}
                        onChange={(e) => setRefForm({ ...refForm, physician_clinic: e.target.value })}
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Physician Fax</label>
                      <input
                        value={refForm.physician_fax}
                        onChange={(e) => setRefForm({ ...refForm, physician_fax: e.target.value })}
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                  </div>
                </div>

                {/* Section D: Emergency Contact / DPOA-HC */}
                <div className="space-y-2 border-t border-[#3e4850] pt-3">
                  <h3 className="font-mono text-[11px] uppercase tracking-wider text-[#7bd0ff]">4. Emergency Contact / DPOA-HC (Auto-creates Family/DPOA Contact)</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Contact Full Name</label>
                      <input
                        value={refForm.emergency_contact_name}
                        onChange={(e) => setRefForm({ ...refForm, emergency_contact_name: e.target.value })}
                        placeholder="e.g. David Kowalczyk"
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Relationship</label>
                      <input
                        value={refForm.emergency_contact_relationship}
                        onChange={(e) => setRefForm({ ...refForm, emergency_contact_relationship: e.target.value })}
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Phone</label>
                      <input
                        value={refForm.emergency_contact_phone}
                        onChange={(e) => setRefForm({ ...refForm, emergency_contact_phone: e.target.value })}
                        className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#3e4850] pt-3">
                  <button
                    type="submit"
                    disabled={submittingRef}
                    className="inline-flex items-center gap-2 rounded-none bg-[#7bd0ff] px-5 py-2.5 text-xs font-bold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50"
                  >
                    <UserPlus className="h-4 w-4" />
                    {submittingRef ? "Creating Referral & Contacts..." : "Submit Referral & Auto-Create Contacts"}
                  </button>
                </div>
              </form>

              {/* Auto-Created Contacts Confirmation Card */}
              {autoContacts.length > 0 && (
                <div className="rounded-none border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-[#4fdbc8]">
                      <UserCheck className="h-4 w-4" />
                      <span>
                        Auto-Created &amp; Linked {autoContacts.length} Directory Contacts
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStageTab("intake")}
                      className="inline-flex items-center gap-1 rounded-none bg-[#4fdbc8] px-3 py-1.5 font-semibold text-[#00354a] hover:bg-[#8be9dc]"
                    >
                      Proceed to Step 2: Intake Clearance
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {autoContacts.map((c) => (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => setActiveView("contacts")}
                        title="Open in Contacts Directory"
                        className="rounded-none border border-[#4fdbc8]/40 bg-[#191c20] p-2.5 text-left transition hover:bg-[#272a2f]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#e1e2e8]">{c.name}</span>
                          <span className="rounded-none bg-[#4fdbc8]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#4fdbc8]">
                            {c.category}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#bec8d2]">
                          {c.role} · {c.organization}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#88929b]">
                          ID: {c.id} · Linked as: {c.relationship}
                        </div>
                        <div className="mt-1 flex items-center gap-0.5 text-[10px] font-semibold text-[#7bd0ff]">Open in Contacts <ChevronRight className="h-3 w-3" /></div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STAGE 2: INTAKE CLEARANCE & SE WI ROI */}
          {stageTab === "intake" && activeReferral && (
            <div className="space-y-4 rounded-none border border-[#3e4850] bg-[#191c20] p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] pb-3">
                <div>
                  <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                    Intake Clearance: {activeReferral.name}
                  </h2>
                  <p className="font-mono text-[11px] text-[#bec8d2]">
                    Referral {activeReferral.id} · MID {maskMid(activeReferral.medicaid_id)} · Stage: {stageLabel(activeReferral.stage)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={verifying271}
                  onClick={() => void handleVerify271()}
                  className="inline-flex items-center gap-1.5 rounded-none bg-[#7bd0ff] px-4 py-2 font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {verifying271 ? "Running 270/271..." : "Run ForwardHealth 270/271 Eligibility"}
                </button>
              </div>

              <div className="rounded-none border border-[#3e4850] bg-[#0b0e12] p-3">
                <span className="text-[#bec8d2]">271 Eligibility Status: </span>
                <strong className="text-[#4fdbc8]">{activeReferral.insurance_271_status}</strong>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">SE WI Hospital for HIPAA ROI (F-82009)</label>
                  <select
                    value={intakeHospitalId}
                    onChange={(e) => setIntakeHospitalId(e.target.value)}
                    className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
                  >
                    {hospitals.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.county})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">ACA § 6407 Face-to-Face (F2F) Date</label>
                  <input
                    type="date"
                    value={intakeF2fDate}
                    onChange={(e) => setIntakeF2fDate(e.target.value)}
                    className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">F2F Verification Status</label>
                  <input
                    value={intakeF2fStatus}
                    onChange={(e) => setIntakeF2fStatus(e.target.value)}
                    className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={intakeLoading}
                  onClick={() => void handleCompleteIntake()}
                  className="inline-flex items-center gap-2 rounded-none bg-[#4fdbc8] px-5 py-2.5 font-bold text-[#00354a] hover:bg-[#8be9dc] disabled:opacity-50"
                >
                  <Building2 className="h-4 w-4" />
                  {intakeLoading
                    ? "Clearing Intake & Generating Forms..."
                    : "Clear Intake, Auto-Fill ROI & Rights → Start RN IA"}
                </button>
              </div>

              {intakeForms.length > 0 && (
                <div className="rounded-none border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 p-3">
                  <div className="font-semibold text-[#4fdbc8]">Auto-Filled Intake Forms:</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {intakeForms.map((f) => (
                      <a
                        key={f.form_id}
                        href={f.pdf_url || `/api/forms/${f.form_id}/pdf`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-none bg-[#272a2f] px-3 py-1.5 text-[#e1e2e8] hover:bg-[#32353a]"
                      >
                        <FileText className="h-3.5 w-3.5 text-[#7bd0ff]" />
                        {f.form_number} — {f.title}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STAGE 3: RN INITIAL ASSESSMENT (IA) & PCST SCORING */}
          {stageTab === "ia" && activeReferral && (
            <div className="space-y-4 rounded-none border border-[#3e4850] bg-[#191c20] p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] pb-3">
                <div>
                  <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                    RN Initial Assessment (IA) &amp; PCST Allocation: {activeReferral.name}
                  </h2>
                  <p className="text-[11px] text-[#bec8d2]">
                    Scores ADLs (0–4), records baseline vitals, activates the Care Plan, and auto-fills CMS-485, PCST (F-11133) &amp; PA/RF (F-11018).
                  </p>
                </div>
                <div className="rounded-none bg-[#272a2f] px-4 py-2 text-right">
                  <div className="text-[10px] uppercase text-[#7bd0ff]">Computed DHS 107.112 T1019</div>
                  <div className="text-sm font-bold text-[#e1e2e8]">
                    {calcWeeklyHours.toFixed(1)} hrs/wk ({calcWeeklyUnits} units)
                  </div>
                </div>
              </div>

              {/* ADL Scoring Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { key: "bathing_score", label: "Bathing (0–4)" },
                  { key: "dressing_score", label: "Dressing (0–4)" },
                  { key: "toileting_score", label: "Toileting (0–4)" },
                  { key: "transfer_score", label: "Transfers (0–4)" },
                  { key: "mobility_score", label: "Mobility / Ambulation (0–4)" },
                  { key: "eating_score", label: "Eating (0–4)" },
                ].map((adl) => (
                  <div
                    key={adl.key}
                    role="button"
                    tabIndex={0}
                    title="Click to raise score (wraps 4 → 0), or use the slider"
                    onClick={() => setIaForm({ ...iaForm, [adl.key]: (((iaForm as any)[adl.key] + 1) % 5) })}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setIaForm({ ...iaForm, [adl.key]: (((iaForm as any)[adl.key] + 1) % 5) }); } }}
                    className="cursor-pointer rounded-none border border-[#3e4850] bg-[#0b0e12] p-3 transition hover:border-[#7bd0ff]/60"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#bec8d2]">{adl.label}</span>
                      <span className="font-mono font-bold text-[#7bd0ff]">
                        {(iaForm as any)[adl.key]}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={4}
                      value={(iaForm as any)[adl.key]}
                      onChange={(e) =>
                        setIaForm({ ...iaForm, [adl.key]: Number(e.target.value) })
                      }
                      onClick={(e) => e.stopPropagation()}
                      className="mt-2 w-full accent-[#7bd0ff]"
                    />
                    <div className="mt-1 text-[10px] text-[#88929b]">Click card to raise · slider to set</div>
                  </div>
                ))}
              </div>

              {/* Vitals & Clinical Findings */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Assessor RN</label>
                  <input
                    value={iaForm.assessor_rn}
                    onChange={(e) => setIaForm({ ...iaForm, assessor_rn: e.target.value })}
                    className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">MOT Hours / Week</label>
                  <input
                    type="number"
                    step="0.5"
                    value={iaForm.mots_hours}
                    onChange={(e) => setIaForm({ ...iaForm, mots_hours: Number(e.target.value) })}
                    className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 font-mono text-[#e1e2e8]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Baseline BP / HR</label>
                  <input
                    value={iaForm.bp}
                    onChange={(e) => setIaForm({ ...iaForm, bp: e.target.value })}
                    className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">SpO2</label>
                  <input
                    value={iaForm.spo2}
                    onChange={(e) => setIaForm({ ...iaForm, spo2: e.target.value })}
                    className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Weight</label>
                  <input
                    value={iaForm.weight}
                    onChange={(e) => setIaForm({ ...iaForm, weight: e.target.value })}
                    className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Primary ICD-10-CM Diagnosis</label>
                  <input
                    value={iaForm.primary_icd10}
                    onChange={(e) => setIaForm({ ...iaForm, primary_icd10: e.target.value })}
                    className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Active Medications (semicolon-separated)</label>
                  <input
                    value={iaForm.medications_summary}
                    onChange={(e) => setIaForm({ ...iaForm, medications_summary: e.target.value })}
                    className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Clinical narrative * — why personal care, what happens without it</label>
                <textarea rows={4} value={iaForm.clinical_narrative} onChange={(e) => setIaForm({ ...iaForm, clinical_narrative: e.target.value })}
                  placeholder="Functional limits observed in the home, fall/skin/nutrition risk, informal supports and their limits, tasks the PCW must do…"
                  className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]" />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Safety hazards in the home</label>
                <input value={iaForm.safety_hazards} onChange={(e) => setIaForm({ ...iaForm, safety_hazards: e.target.value })}
                  placeholder="Stairs, rugs, pets, smoking/oxygen, transfer equipment…"
                  className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-[#e1e2e8]" />
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-[#3e4850] pt-3">
                <button
                  type="button"
                  disabled={submittingIa}
                  onClick={() => void handleCompleteIA()}
                  className="inline-flex items-center gap-2 rounded-none bg-[#7bd0ff] px-5 py-2.5 font-bold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50"
                >
                  <HeartPulse className="h-4 w-4" />
                  {submittingIa
                    ? "Completing IA & Generating PA Forms..."
                    : "Complete Initial Assessment & Auto-Fill CMS-485 + PCST + PA/RF"}
                </button>
              </div>

              {iaResult && (
                <div className="rounded-none border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 p-4">
                  <div className="flex items-center gap-2 font-bold text-[#4fdbc8]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      Initial Assessment Complete — Care Plan Active ({iaResult.weekly_hours} hrs/wk · {iaResult.weekly_units} T1019 units)
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {(iaResult.generated_forms || []).map((f: any) => (
                      <a
                        key={f.form_id}
                        href={f.pdf_url || `/api/forms/${f.form_id}/pdf`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-none bg-[#272a2f] px-3 py-1.5 font-semibold text-[#e1e2e8] hover:bg-[#32353a]"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5 text-[#7bd0ff]" />
                        Open Filled {f.form_number} PDF
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Referral detail drawer — every card opens this */}
      {drawerOpen && activeReferral && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`Referral details for ${activeReferral.name}`}>
          <button type="button" aria-label="Close details" onClick={() => setDrawerOpen(false)} className="absolute inset-0 bg-black/60" />
          <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-[#3e4850] bg-[#191c20] shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#3e4850] p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 text-xs font-bold text-[#7bd0ff]">{initials(activeReferral.name)}</span>
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-[#e1e2e8]">{activeReferral.name}</h2>
                    <p className="font-mono text-[11px] text-[#bec8d2]">MID {maskMid(activeReferral.medicaid_id)} · DOB {activeReferral.dob ?? "—"}</p>
                  </div>
                </div>
                <span className={`mt-2 inline-block px-1.5 py-0.5 text-[10px] font-semibold ${stageBadge(activeReferral.stage)}`}>
                  {stageLabel(activeReferral.stage)} · step {stageIndex(activeReferral.stage) + 1} of {REFERRAL_STAGES.length}
                  {daysInPipeline(activeReferral) !== null ? ` · ${daysInPipeline(activeReferral)}d in pipeline` : ""}
                </span>
              </div>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close" className="border border-[#3e4850] bg-[#1d2024] p-1.5 text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs">
              <div className="border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 p-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#7bd0ff]">Next step</div>
                <div className="mt-1 text-sm font-semibold text-[#e1e2e8]">{nextStepFor(activeReferral).title}</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#bec8d2]">{nextStepFor(activeReferral).detail}</p>
                <button type="button" onClick={() => goToWorkspace(nextStepFor(activeReferral).tab)} className="mt-2 inline-flex items-center gap-1 bg-[#7bd0ff] px-3 py-1.5 font-bold text-[#00354a] hover:bg-[#a7e0ff]">
                  Go there <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div>
                <h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Journey</h3>
                <ol className="space-y-1">
                  {REFERRAL_STAGES.map((st, i) => {
                    const state = i < stageIndex(activeReferral.stage) ? "done" : i === stageIndex(activeReferral.stage) ? "current" : "todo";
                    return (
                      <li key={st.id}>
                        <button
                          type="button"
                          onClick={() => void handleStageMove(activeReferral, activeReferral.stage, st.id)}
                          title={`Move to ${st.title}`}
                          className={`flex w-full items-center gap-2 border p-2 text-left transition hover:bg-[#272a2f] ${state === "current" ? "border-[#7bd0ff]/60 bg-[#272a2f]" : "border-[#3e4850] bg-[#1d2024]"}`}
                        >
                          {state === "done" ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" /> : state === "current" ? <span className="h-2 w-2 shrink-0 rounded-full bg-[#7bd0ff] ml-1 mr-1" /> : <CircleDashed className="h-4 w-4 shrink-0 text-[#88929b]" />}
                          <span className={`flex-1 font-medium ${state === "todo" ? "text-[#88929b]" : "text-[#e1e2e8]"}`}>{st.title}</span>
                          <span className="font-mono text-[10px] uppercase text-[#88929b]">{state === "current" ? "current" : "move →"}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className={`border p-3 ${eligibility.verified ? "border-emerald-400/40 bg-emerald-400/10" : "border-amber-400/40 bg-amber-400/10"}`}>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#bec8d2]">ForwardHealth eligibility</div>
                <div className="mt-1 font-semibold text-[#e1e2e8]">{eligibility.headline}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#bec8d2]">{eligibility.body}</p>
                <button type="button" disabled={verifying271} onClick={() => void handleVerify271(activeReferral)} className="mt-2 bg-[#7bd0ff] px-3 py-1.5 font-bold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50">
                  {verifying271 ? "Checking…" : "Run 270/271 check"}
                </button>
              </div>

              <dl className="grid grid-cols-2 gap-2">
                {[
                  ["Referral source", activeReferral.referral_source ?? "—"],
                  ["Phone", activeReferral.phone ?? "—"],
                  ["Assigned RN", activeReferral.assigned_rn ?? "Unassigned"],
                  ["Assigned PCW", activeReferral.assigned_pcw ?? "Unassigned"],
                  ["Weekly hours", activeReferral.weekly_hours ? `${activeReferral.weekly_hours} hrs (${activeReferral.weekly_units ?? "—"} units)` : "Not assessed"],
                  ["Assessment", activeReferral.initial_assessment_date ?? "Not done"],
                  ["Face-to-face", humanize(activeReferral.f2f_status)],
                  ["Release of information", humanize(activeReferral.roi_status)],
                  ["Received", fmtChicago(activeReferral.created_at)],
                  ["PA authorization", activeReferral.pa_number ?? "Not recorded"],
                  ["PA expires", activeReferral.pa_expiry_date ?? "Not recorded"],
                ].map(([k, v]) => (
                  <div key={k} className="border border-[#3e4850] bg-[#1d2024] p-2.5">
                    <dt className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">{k}</dt>
                    <dd className="mt-0.5 break-words font-medium text-[#e1e2e8]">{v}</dd>
                  </div>
                ))}
              </dl>

              <div>
                <h3 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Open in…</h3>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={!activeReferral.client_id} onClick={() => activeReferral.client_id && openClientEhr(activeReferral.client_id)} className="flex items-center gap-2 border border-[#3e4850] bg-[#1d2024] p-2.5 text-left font-medium text-[#e1e2e8] hover:bg-[#272a2f] disabled:opacity-40">
                    <HeartPulse className="h-4 w-4 text-[#7bd0ff]" /> Client chart
                  </button>
                  <button type="button" onClick={() => setActiveView("forms")} className="flex items-center gap-2 border border-[#3e4850] bg-[#1d2024] p-2.5 text-left font-medium text-[#e1e2e8] hover:bg-[#272a2f]">
                    <FileText className="h-4 w-4 text-[#7bd0ff]" /> Forms & PA
                  </button>
                  <button type="button" onClick={() => setActiveView("calendar")} className="flex items-center gap-2 border border-[#3e4850] bg-[#1d2024] p-2.5 text-left font-medium text-[#e1e2e8] hover:bg-[#272a2f]">
                    <CalendarDays className="h-4 w-4 text-[#7bd0ff]" /> Schedule RN visit
                  </button>
                  <button type="button" onClick={() => setActiveView("contacts")} className="flex items-center gap-2 border border-[#3e4850] bg-[#1d2024] p-2.5 text-left font-medium text-[#e1e2e8] hover:bg-[#272a2f]">
                    <Users className="h-4 w-4 text-[#7bd0ff]" /> Contacts
                  </button>
                  <button type="button" onClick={() => goToWorkspace("intake")} className="flex items-center gap-2 border border-[#3e4850] bg-[#1d2024] p-2.5 text-left font-medium text-[#e1e2e8] hover:bg-[#272a2f]">
                    <ShieldCheck className="h-4 w-4 text-[#7bd0ff]" /> Intake clearance
                  </button>
                  <button type="button" onClick={() => goToWorkspace("ia")} className="flex items-center gap-2 border border-[#3e4850] bg-[#1d2024] p-2.5 text-left font-medium text-[#e1e2e8] hover:bg-[#272a2f]">
                    <Stethoscope className="h-4 w-4 text-[#7bd0ff]" /> RN assessment
                  </button>
                  {activeReferral.phone && (
                    <a href={`tel:${activeReferral.phone}`} className="flex items-center gap-2 border border-[#3e4850] bg-[#1d2024] p-2.5 font-medium text-[#e1e2e8] hover:bg-[#272a2f]">
                      <Phone className="h-4 w-4 text-[#7bd0ff]" /> Call {activeReferral.phone}
                    </a>
                  )}
                  <button type="button" onClick={() => setActiveView("billing")} className="flex items-center gap-2 border border-[#3e4850] bg-[#1d2024] p-2.5 text-left font-medium text-[#e1e2e8] hover:bg-[#272a2f]">
                    <ClipboardCheck className="h-4 w-4 text-[#7bd0ff]" /> Billing & claims
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
