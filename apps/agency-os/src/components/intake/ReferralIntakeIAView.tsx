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

export default function ReferralIntakeIAView() {
  const { loadDashboard, pushToast, setActiveView } = useAgencyStore();
  const [stageTab, setStageTab] = useState<WorkflowStage>("referral");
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

  return (
    <div className="mx-auto max-w-[1480px] space-y-5 p-5 lg:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
            Heritage Health Services LLC · Wis. Admin. Code § DHS 105.17 &amp; § DHS 107.112
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            Client Referral, Intake &amp; Initial Assessment (IA) Workflow
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            Enter referral data to auto-create &amp; link Directory Contacts (Client, Physician, Hospital Referrer, DPOA-HC), clear Intake &amp; 270/271, and complete the RN Initial Assessment.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveView("contacts")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          >
            <Users className="h-3.5 w-3.5 text-[#00bbff]" />
            Open Contacts Directory
          </button>
          <button
            type="button"
            onClick={() => void fetchReferrals()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Pipeline
          </button>
        </div>
      </div>

      {/* 3-Stage Stepper Tabs */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {[
          {
            id: "referral" as WorkflowStage,
            step: "Step 1",
            title: "Client Referral & Auto-Contacts",
            desc: "Log referral → auto-creates Client, PCP, Referrer & DPOA contacts",
            icon: UserPlus,
          },
          {
            id: "intake" as WorkflowStage,
            step: "Step 2",
            title: "Intake Clearance & SE WI ROI",
            desc: "Verify ForwardHealth 270/271, F2F window, F-82009 & F-11049",
            icon: ShieldCheck,
          },
          {
            id: "ia" as WorkflowStage,
            step: "Step 3",
            title: "RN Initial Assessment (IA) & PCST",
            desc: "ADL scoring → T1019 hours/units → auto-fill CMS-485, PCST & PA/RF",
            icon: Stethoscope,
          },
        ].map((s) => {
          const Icon = s.icon;
          const active = stageTab === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStageTab(s.id)}
              className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                active
                  ? "border-[#00bbff] bg-[#00364b]/50 text-zinc-100"
                  : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700"
              }`}
            >
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  active ? "bg-[#00bbff] text-black" : "bg-zinc-800 text-[#00bbff]"
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#00bbff]">
                  {s.step}
                </div>
                <div className="text-sm font-semibold text-zinc-100">{s.title}</div>
                <div className="mt-0.5 text-[11px] text-zinc-400">{s.desc}</div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
        {/* Left Pipeline Queue */}
        <aside className="space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Active Referral Pipeline ({referrals.length})
          </h2>
          <div className="max-h-[620px] space-y-2 overflow-y-auto pr-1">
            {referrals.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRefId(r.id)}
                className={`w-full rounded-xl p-3 text-left text-xs transition ${
                  activeReferral?.id === r.id
                    ? "bg-[#00364b] text-zinc-100 ring-1 ring-[#00bbff]"
                    : "bg-zinc-950 text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-zinc-100">{r.name}</span>
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-[#00bbff]">
                    {r.stage}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-zinc-400">
                  MID: {r.medicaid_id}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-zinc-500">
                  {r.referral_source}
                </div>
              </button>
            ))}
          </div>
        </aside>

        {/* Main Active Stage Surface */}
        <div className="lg:col-span-3">
          {/* STAGE 1: NEW REFERRAL + AUTO CONTACT CREATION */}
          {stageTab === "referral" && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => void handleCreateReferral(e)}
                className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-zinc-100">
                      New Client Referral Intake Form
                    </h2>
                    <p className="text-[11px] text-zinc-400">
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
                    className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-3 py-1.5 text-[11px] font-medium text-[#00bbff] hover:bg-zinc-700"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Load Sample Referral
                  </button>
                </div>

                {/* Section A: Client Demographics */}
                <div className="space-y-2">
                  <h3 className="font-semibold text-[#00bbff]">1. Referred Client (Auto-creates Client EHR + Client Contact)</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-zinc-400">Client Full Legal Name *</label>
                      <input
                        required
                        value={refForm.name}
                        onChange={(e) => setRefForm({ ...refForm, name: e.target.value })}
                        placeholder="e.g. Margaret Kowalczyk"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">ForwardHealth Medicaid ID (10-digit)</label>
                      <input
                        value={refForm.medicaid_id}
                        onChange={(e) => setRefForm({ ...refForm, medicaid_id: e.target.value })}
                        placeholder="4490772814"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 font-mono text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">Date of Birth</label>
                      <input
                        type="date"
                        value={refForm.dob}
                        onChange={(e) => setRefForm({ ...refForm, dob: e.target.value })}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">Client Phone</label>
                      <input
                        value={refForm.phone}
                        onChange={(e) => setRefForm({ ...refForm, phone: e.target.value })}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-zinc-400">Home Address</label>
                      <input
                        value={refForm.address}
                        onChange={(e) => setRefForm({ ...refForm, address: e.target.value })}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                  </div>
                </div>

                {/* Section B: Referral Source Contact */}
                <div className="space-y-2 border-t border-zinc-800 pt-3">
                  <h3 className="font-semibold text-[#00bbff]">2. Referral Source / Discharge Planner (Auto-creates Hospital Contact)</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-zinc-400">Hospital / Organization</label>
                      <input
                        value={refForm.referral_source}
                        onChange={(e) => setRefForm({ ...refForm, referral_source: e.target.value })}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">Referrer / Planner Name</label>
                      <input
                        value={refForm.referrer_name}
                        onChange={(e) => setRefForm({ ...refForm, referrer_name: e.target.value })}
                        placeholder="e.g. Amanda Brooks, MSW"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">Referrer Phone / Fax</label>
                      <input
                        value={refForm.referrer_fax}
                        onChange={(e) => setRefForm({ ...refForm, referrer_fax: e.target.value })}
                        placeholder="Fax (414) 805-2960"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                  </div>
                </div>

                {/* Section C: Attending Physician Contact */}
                <div className="space-y-2 border-t border-zinc-800 pt-3">
                  <h3 className="font-semibold text-[#00bbff]">3. Attending Physician / PCP (Auto-creates Physician Contact)</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-zinc-400">Physician Name</label>
                      <input
                        value={refForm.physician_name}
                        onChange={(e) => setRefForm({ ...refForm, physician_name: e.target.value })}
                        placeholder="e.g. Dr. Elena Vance, MD"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">10-Digit NPI</label>
                      <input
                        value={refForm.physician_npi}
                        onChange={(e) => setRefForm({ ...refForm, physician_npi: e.target.value })}
                        placeholder="1528394012"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 font-mono text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">Clinic / Group</label>
                      <input
                        value={refForm.physician_clinic}
                        onChange={(e) => setRefForm({ ...refForm, physician_clinic: e.target.value })}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">Physician Fax</label>
                      <input
                        value={refForm.physician_fax}
                        onChange={(e) => setRefForm({ ...refForm, physician_fax: e.target.value })}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                  </div>
                </div>

                {/* Section D: Emergency Contact / DPOA-HC */}
                <div className="space-y-2 border-t border-zinc-800 pt-3">
                  <h3 className="font-semibold text-[#00bbff]">4. Emergency Contact / DPOA-HC (Auto-creates Family/DPOA Contact)</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-zinc-400">Contact Full Name</label>
                      <input
                        value={refForm.emergency_contact_name}
                        onChange={(e) => setRefForm({ ...refForm, emergency_contact_name: e.target.value })}
                        placeholder="e.g. David Kowalczyk"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">Relationship</label>
                      <input
                        value={refForm.emergency_contact_relationship}
                        onChange={(e) => setRefForm({ ...refForm, emergency_contact_relationship: e.target.value })}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">Phone</label>
                      <input
                        value={refForm.emergency_contact_phone}
                        onChange={(e) => setRefForm({ ...refForm, emergency_contact_phone: e.target.value })}
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800 pt-3">
                  <button
                    type="submit"
                    disabled={submittingRef}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#00bbff] px-5 py-2.5 text-xs font-bold text-black hover:bg-[#33c9ff] disabled:opacity-50"
                  >
                    <UserPlus className="h-4 w-4" />
                    {submittingRef ? "Creating Referral & Contacts..." : "Submit Referral & Auto-Create Contacts"}
                  </button>
                </div>
              </form>

              {/* Auto-Created Contacts Confirmation Card */}
              {autoContacts.length > 0 && (
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/20 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-emerald-300">
                      <UserCheck className="h-4 w-4" />
                      <span>
                        Auto-Created &amp; Linked {autoContacts.length} Directory Contacts
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStageTab("intake")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-black hover:bg-emerald-400"
                    >
                      Proceed to Step 2: Intake Clearance
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {autoContacts.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-emerald-500/20 bg-zinc-900/90 p-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-zinc-100">{c.name}</span>
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                            {c.category}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-zinc-400">
                          {c.role} · {c.organization}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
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
            <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <div>
                  <h2 className="text-base font-bold text-zinc-100">
                    Intake Clearance: {activeReferral.name}
                  </h2>
                  <p className="font-mono text-[11px] text-zinc-400">
                    Referral {activeReferral.id} · MID {activeReferral.medicaid_id} · Stage: {activeReferral.stage}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={verifying271}
                  onClick={() => void handleVerify271()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-4 py-2 font-semibold text-black hover:bg-[#33c9ff] disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {verifying271 ? "Running 270/271..." : "Run ForwardHealth 270/271 Eligibility"}
                </button>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                <span className="text-zinc-400">271 Eligibility Status: </span>
                <strong className="text-emerald-300">{activeReferral.insurance_271_status}</strong>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-zinc-400">SE WI Hospital for HIPAA ROI (F-82009)</label>
                  <select
                    value={intakeHospitalId}
                    onChange={(e) => setIntakeHospitalId(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
                  >
                    {hospitals.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.county})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">ACA § 6407 Face-to-Face (F2F) Date</label>
                  <input
                    type="date"
                    value={intakeF2fDate}
                    onChange={(e) => setIntakeF2fDate(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">F2F Verification Status</label>
                  <input
                    value={intakeF2fStatus}
                    onChange={(e) => setIntakeF2fStatus(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={intakeLoading}
                  onClick={() => void handleCompleteIntake()}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 font-bold text-black hover:bg-emerald-400 disabled:opacity-50"
                >
                  <Building2 className="h-4 w-4" />
                  {intakeLoading
                    ? "Clearing Intake & Generating Forms..."
                    : "Clear Intake, Auto-Fill ROI & Rights → Start RN IA"}
                </button>
              </div>

              {intakeForms.length > 0 && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3">
                  <div className="font-semibold text-emerald-300">Auto-Filled Intake Forms:</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {intakeForms.map((f) => (
                      <a
                        key={f.form_id}
                        href={f.pdf_url || `/api/forms/${f.form_id}/pdf`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-3 py-1.5 text-zinc-100 hover:bg-zinc-700"
                      >
                        <FileText className="h-3.5 w-3.5 text-[#00bbff]" />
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
            <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <div>
                  <h2 className="text-base font-bold text-zinc-100">
                    RN Initial Assessment (IA) &amp; PCST Allocation: {activeReferral.name}
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Scores ADLs (0–4), records baseline vitals, activates the Care Plan, and auto-fills CMS-485, PCST (F-11133) &amp; PA/RF (F-11018).
                  </p>
                </div>
                <div className="rounded-xl bg-[#00364b] px-4 py-2 text-right">
                  <div className="text-[10px] uppercase text-[#00bbff]">Computed DHS 107.112 T1019</div>
                  <div className="text-sm font-bold text-zinc-100">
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
                  <div key={adl.key} className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-zinc-300">{adl.label}</span>
                      <span className="font-mono font-bold text-[#00bbff]">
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
                      className="mt-2 w-full accent-[#00bbff]"
                    />
                  </div>
                ))}
              </div>

              {/* Vitals & Clinical Findings */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-zinc-400">Assessor RN</label>
                  <input
                    value={iaForm.assessor_rn}
                    onChange={(e) => setIaForm({ ...iaForm, assessor_rn: e.target.value })}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">MOT Hours / Week</label>
                  <input
                    type="number"
                    step="0.5"
                    value={iaForm.mots_hours}
                    onChange={(e) => setIaForm({ ...iaForm, mots_hours: Number(e.target.value) })}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 font-mono text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">Baseline BP / HR</label>
                  <input
                    value={iaForm.bp}
                    onChange={(e) => setIaForm({ ...iaForm, bp: e.target.value })}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">SpO2 / Weight</label>
                  <input
                    value={`${iaForm.spo2} · ${iaForm.weight}`}
                    onChange={(e) => setIaForm({ ...iaForm, spo2: e.target.value })}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-zinc-400">Primary ICD-10-CM Diagnosis</label>
                  <input
                    value={iaForm.primary_icd10}
                    onChange={(e) => setIaForm({ ...iaForm, primary_icd10: e.target.value })}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-zinc-400">Active Medications (semicolon-separated)</label>
                  <input
                    value={iaForm.medications_summary}
                    onChange={(e) => setIaForm({ ...iaForm, medications_summary: e.target.value })}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-zinc-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-800 pt-3">
                <button
                  type="button"
                  disabled={submittingIa}
                  onClick={() => void handleCompleteIA()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#00bbff] px-5 py-2.5 font-bold text-black hover:bg-[#33c9ff] disabled:opacity-50"
                >
                  <HeartPulse className="h-4 w-4" />
                  {submittingIa
                    ? "Completing IA & Generating PA Forms..."
                    : "Complete Initial Assessment & Auto-Fill CMS-485 + PCST + PA/RF"}
                </button>
              </div>

              {iaResult && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-4">
                  <div className="flex items-center gap-2 font-bold text-emerald-300">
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
                        className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 font-semibold text-zinc-100 hover:bg-zinc-700"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5 text-[#00bbff]" />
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
