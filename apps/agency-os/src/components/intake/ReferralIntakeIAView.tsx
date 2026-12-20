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
} from "lucide-react";
import React, { useEffect, useState } from "react";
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

const stageLabel = (stage: string | undefined) =>
  REFERRAL_STAGES.find((s) => s.id === stage)?.title ?? stage ?? "Unassigned";

const stageBadge = (stage: string | undefined) =>
  REFERRAL_STAGES.find((s) => s.id === stage)?.badge ?? "bg-zinc-800 text-zinc-400";

export default function ReferralIntakeIAView() {
  const { loadDashboard, pushToast, setActiveView } = useAgencyStore();
  const [stageTab, setStageTab] = useState<WorkflowStage>("referral");
  const [pipelineView, setPipelineView] = useViewMode("referral-pipeline", "list");
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [selectedRefId, setSelectedRefId] = useState<string>("");
  const [hospitals, setHospitals] = useState<HospitalItem[]>([]);

  // Stage 1: New Client Referral Form (Auto-Creates Contacts)
  const [refForm, setRefForm] = useState({
    name: "",
    dob: "1948-05-14",
    medicaid_id: "",
    phone: "(414) 555-0190",
    address: "2410 N Farwell Ave, Milwaukee, WI 53211",
    payer_id: "FWD-T19",
    payer_name: "ForwardHealth Title XIX Personal Care",
    primary_icd10: "M19.90 Primary generalized osteoarthritis",
    referral_source: "Froedtert Hospital — Discharge Planning",
    referrer_name: "",
    referrer_role: "Hospital Discharge Planner",
    referrer_phone: "(414) 805-2909",
    referrer_fax: "(414) 805-2960",
    referrer_email: "",
    physician_name: "",
    physician_npi: "",
    physician_clinic: "Aurora Medical Group — Milwaukee",
    physician_phone: "(414) 555-0142",
    physician_fax: "(414) 555-0144",
    emergency_contact_name: "",
    emergency_contact_relationship: "Daughter / DPOA-HC",
    emergency_contact_phone: "(414) 555-0199",
    emergency_contact_email: "",
    assigned_rn: "Patricia Nolan, RN, BSN",
    weekly_hours: 28,
    notes: "",
  });
  const [submittingRef, setSubmittingRef] = useState(false);
  const [autoContacts, setAutoContacts] = useState<AutoCreatedContact[]>([]);

  // Stage 2: Intake Clearance
  const [intakeHospitalId, setIntakeHospitalId] = useState("froedtert-mke");
  const [intakeF2fDate, setIntakeF2fDate] = useState(new Date().toISOString().slice(0, 10));
  const [intakeF2fStatus, setIntakeF2fStatus] = useState("Verified (ACA § 6407 30-Day Window)");
  const [intakeLoading, setIntakeLoading] = useState(false);
  const [verifying271, setVerifying271] = useState(false);
  const [intakeForms, setIntakeForms] = useState<Array<{ form_id: string; form_number: string; title: string; pdf_url?: string }>>([]);

  // Stage 3: RN Initial Assessment (IA) & PCST
  const [iaForm, setIaForm] = useState({
    assessor_rn: "Patricia Nolan, RN, BSN",
    assessment_date: new Date().toISOString().slice(0, 10),
    f2f_date: new Date().toISOString().slice(0, 10),
    bathing_score: 3,
    dressing_score: 2,
    toileting_score: 2,
    transfer_score: 2,
    mobility_score: 2,
    eating_score: 1,
    mots_hours: 2.5,
    bp: "128/76 mmHg",
    hr: "72 bpm",
    spo2: "98%",
    weight: "168 lbs",
    primary_icd10: "M19.90 Primary generalized osteoarthritis",
    secondary_icd10: "I10 Essential hypertension",
    medications_summary: "Eliquis 5mg BID; Lisinopril 10mg daily; Metformin 500mg BID",
    safety_hazards: "Fall precautions, gait belt mandatory for transfers, shower bench, non-skid footwear",
    clinical_narrative: "",
  });
  const [submittingIa, setSubmittingIa] = useState(false);
  const [iaResult, setIaResult] = useState<any | null>(null);

  const fetchReferrals = async () => {
    try {
      const res = await fetch("/api/referrals");
      if (res.ok) {
        const data = await res.json();
        const rows: ReferralRow[] = data.referrals || [];
        setReferrals(rows);
        if (!selectedRefId && rows.length > 0) {
          setSelectedRefId(rows[0].id);
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void fetchReferrals();
    fetch("/api/forms/se-wi-hospitals")
      .then((r) => (r.ok ? r.json() : { hospitals: [] }))
      .then((d) => setHospitals(d.hospitals || []))
      .catch(() => {});
  }, []);

  const activeReferral = referrals.find((r) => r.id === selectedRefId) ?? referrals[0] ?? null;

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
    if (!refForm.name.trim()) {
      pushToast("Please enter the referred client's full legal name.", "error");
      return;
    }
    setSubmittingRef(true);
    try {
      const res = await fetch("/api/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(refForm),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setAutoContacts(data.auto_created_contacts || []);
      setSelectedRefId(data.id);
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

  const handleVerify271 = async () => {
    if (!activeReferral?.client_id) return;
    setVerifying271(true);
    try {
      const res = await fetch(
        `/api/forms/forwardhealth/verify-eligibility/${encodeURIComponent(activeReferral.client_id)}`,
        { method: "POST" },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      pushToast(`ForwardHealth 270/271: ${data.eligibility_status}`, "success");
      await fetchReferrals();
    } catch (err) {
      pushToast(`270/271 check failed: ${String(err)}`, "error");
    } finally {
      setVerifying271(false);
    }
  };

  const handleCompleteIntake = async () => {
    if (!activeReferral) return;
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
      await api.updateReferralStage(row.id, to);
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

  const renderPipelineCard = (r: ReferralRow) => (
    <div className="min-w-0 space-y-1">
      <div className="flex items-start justify-between gap-1.5">
        <span className="truncate text-[11px] font-semibold text-[#e1e2e8]">{r.name}</span>
        <span className={`shrink-0 px-1 py-0.5 text-[9px] font-semibold ${stageBadge(r.stage)}`}>
          {stageLabel(r.stage)}
        </span>
      </div>
      <p className="truncate font-mono text-[10px] text-[#bec8d2]">
        MID {r.medicaid_id ?? "—"}
      </p>
      <p className="truncate text-[10px] text-[#88929b]">
        {r.referral_source ?? "No referral source"}
      </p>
    </div>
  );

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
      <p className="truncate font-mono text-[9px] text-[#88929b]">{r.medicaid_id}</p>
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

      {/* KPI strip */}
      <section aria-label="Referral workflow indicators" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Pipeline", value: String(referrals.length), hint: "ACTIVE REFERRALS", tone: "text-[#e1e2e8]" },
          {
            label: "Selected MID",
            value: activeReferral?.medicaid_id ?? "—",
            hint: activeReferral?.name ?? "NO SELECTION",
            tone: "text-[#7bd0ff]",
          },
          {
            label: "Weekly T1019",
            value: `${activeReferral?.weekly_hours ?? 0} hrs`,
            hint: activeReferral?.assigned_rn ?? "UNASSIGNED",
            tone: "text-[#e1e2e8]",
          },
          {
            label: "271 Eligibility",
            value: (activeReferral?.insurance_271_status ?? "PENDING").split(":")[0].trim(),
            hint: "FORWARDHEALTH EDI",
            tone: "text-[#4fdbc8]",
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="flex flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#bec8d2]">
                {kpi.label}
              </span>
              <span className="h-1.5 w-1.5 bg-[#7bd0ff]" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span
                title={kpi.value}
                className={`truncate font-mono text-lg font-semibold tabular-nums ${kpi.tone}`}
              >
                {kpi.value}
              </span>
              <span className="truncate font-mono text-[10px] uppercase text-[#88929b]">
                {kpi.hint}
              </span>
            </div>
          </div>
        ))}
      </section>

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
                Referral Pipeline Board ({referrals.length})
              </h2>
              <p className="text-[11px] text-[#bec8d2]">
                Drag a card between stages to advance the referral · Alt + ←/→ moves a focused card
              </p>
            </div>
            <ViewSwitcher value={pipelineView} onChange={setPipelineView} />
          </div>
          <KanbanBoard
            items={referrals}
            columns={REFERRAL_STAGE_COLUMNS}
            getItemId={(r) => r.id}
            getColumnId={(r) => r.stage}
            getItemLabel={(r) => r.name}
            selectedId={activeReferral?.id ?? null}
            onCardClick={(r) => setSelectedRefId(r.id)}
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
                {referrals.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRefId(r.id)}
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
                      MID: {r.medicaid_id}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#88929b]">
                      {r.referral_source}
                    </div>
                  </button>
                ))}
                {referrals.length === 0 && (
                  <p className="px-1 py-6 text-center text-[11px] text-[#88929b]">
                    No referrals in the pipeline yet.
                  </p>
                )}
              </div>
            ) : (
              <IconGrid
                items={referrals}
                getItemId={(r) => r.id}
                renderItem={renderPipelineIcon}
                onItemClick={(r) => setSelectedRefId(r.id)}
                selectedId={activeReferral?.id ?? null}
                emptyLabel="No referrals in the pipeline yet"
                className="max-h-[620px] overflow-y-auto pr-1"
              />
            )}
          </aside>
        )}

        {/* Main Active Stage Surface */}
        <div className={pipelineView === "kanban" ? "lg:col-span-12" : "lg:col-span-8"}>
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
                        referral_source: "Froedtert Hospital — Discharge Planning",
                        referrer_name: "Amanda Brooks, MSW",
                        referrer_phone: "(414) 805-2909",
                        referrer_fax: "(414) 805-2960",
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
                        placeholder="4490772814"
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
                      <div
                        key={c.id}
                        className="rounded-none border border-[#4fdbc8]/40 bg-[#191c20] p-2.5"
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
                      </div>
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
                    Referral {activeReferral.id} · MID {activeReferral.medicaid_id} · Stage: {activeReferral.stage}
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
                  <div key={adl.key} className="rounded-none border border-[#3e4850] bg-[#0b0e12] p-3">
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
                      className="mt-2 w-full accent-[#7bd0ff]"
                    />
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
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">SpO2 / Weight</label>
                  <input
                    value={`${iaForm.spo2} · ${iaForm.weight}`}
                    onChange={(e) => setIaForm({ ...iaForm, spo2: e.target.value })}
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
    </div>
  );
}
