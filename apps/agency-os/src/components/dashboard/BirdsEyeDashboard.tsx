import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileSignature,
  FileText,
  FolderPlus,
  Mail,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserPlus,
  Users,
} from "lucide-react";
import React, { useState } from "react";
import { UnitsHoursConverterWidget } from "@/components/ehr/ClientEHRView";
import GenerativeCanvas from "@/components/generative/GenerativeCanvas";
import { api } from "@/lib/api";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

interface BirdsEyeDashboardProps {
  actionHandlers: OpenUIActionHandlers;
}

export default function BirdsEyeDashboard({
  actionHandlers,
}: BirdsEyeDashboardProps) {
  const {
    dashboard,
    dashboardLoading,
    loadDashboard,
    loadPAWalkthrough,
    setActiveView,
    sendChat,
    openPdfSigner,
    pushToast,
  } = useAgencyStore();

  const [genTrigger, setGenTrigger] = useState<{
    intent: string;
    params?: Record<string, any>;
    seq: number;
  } | null>(null);
  const triggerGenerate = (intent: string, params?: Record<string, any>) => {
    setGenTrigger({ intent, params, seq: Date.now() });
  };

  const [quickPrompt, setQuickPrompt] = useState("");
  const [commTab, setCommTab] = useState<"email" | "fax">("email");
  const [clinicalTab, setClinicalTab] = useState<"60day" | "rn">("60day");
  const [intakeTab, setIntakeTab] = useState<"referrals" | "clients">("referrals");
  const [recordsTab, setRecordsTab] = useState<"autofill" | "records">("autofill");

  // Email quick-send state
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [sendingComm, setSendingComm] = useState(false);

  // Fax quick-send state
  const [faxNumber, setFaxNumber] = useState("414-555-0192");
  const [faxRecipient, setFaxRecipient] = useState("Dr. Sarah Chen, MD");
  const [faxSubject, setFaxSubject] = useState("F2F & Personal Care Orders Request");
  const [faxBody, setFaxBody] = useState("");

  // Auto-fill PDF form state
  const [selectedForm, setSelectedForm] = useState("F-11018");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [autofilling, setAutofilling] = useState(false);

  // Medical records request state
  const [medRecProvider, setMedRecProvider] = useState("Froedtert Primary Care Clinic");
  const [medRecFax, setMedRecFax] = useState("414-555-0148");
  const [medRecType, setMedRecType] = useState("F2F Summary, H&P & Medication List");
  const [requestingRec, setRequestingRec] = useState(false);

  const handleQuickPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim()) return;
    const msg = quickPrompt.trim();
    setQuickPrompt("");
    void sendChat(msg);
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailTo.trim() || !emailSubject.trim()) return;
    setSendingComm(true);
    try {
      await api.sendEmail({
        recipient: emailTo.trim(),
        subject: emailSubject.trim(),
        body: emailBody.trim() || emailSubject.trim(),
      });
      pushToast(`Email sent to ${emailTo.trim()}`, "success");
      setEmailTo("");
      setEmailSubject("");
      setEmailBody("");
      void loadDashboard();
    } catch (err) {
      pushToast(`Email failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setSendingComm(false);
    }
  };

  const handleSendFax = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faxNumber.trim() || !faxRecipient.trim()) return;
    setSendingComm(true);
    try {
      await api.sendFax({
        recipient_fax: faxNumber.trim(),
        recipient_name: faxRecipient.trim(),
        subject: faxSubject.trim() || "Clinical HIPAA Fax",
        body: faxBody.trim() || "Attached clinical personal care agency documentation.",
      });
      pushToast(`HIPAA Fax queued to ${faxRecipient.trim()} (${faxNumber.trim()})`, "success");
      setFaxBody("");
      void loadDashboard();
    } catch (err) {
      pushToast(`Fax failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setSendingComm(false);
    }
  };

  const handleAutofillPdf = async () => {
    const client =
      dashboard?.new_clients.find((c) => c.id === selectedClientId) ??
      dashboard?.new_clients[0];
    setAutofilling(true);
    try {
      const res = await api.autofillForm({
        form_number: selectedForm,
        client_id: client?.id,
      });
      const formId = res.id ?? `frm-${Date.now()}`;
      const pdfUrl = res.id
        ? `/api/forms/${res.id}/pdf`
        : `/api/forms/template/${selectedForm}/pdf`;
      pushToast(
        `Auto-filled ${selectedForm} for ${client?.name ?? "Agency"} — opening PDF signer`,
        "success",
      );
      openPdfSigner({
        id: formId,
        source: "form",
        form_number: selectedForm,
        title:
          dashboard?.fillable_forms.find((f) => f.form_number === selectedForm)
            ?.title ?? selectedForm,
        client_id: client?.id,
        client_name: client?.name ?? "Agency Client",
        signer_role: "Supervising RN / Authorized Rep",
        status: "PENDING",
        pdf_url: pdfUrl,
      });
      void loadDashboard();
    } catch (err) {
      pushToast(`Auto-fill failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setAutofilling(false);
    }
  };

  const handleRequestMedicalRecords = async (e: React.FormEvent) => {
    e.preventDefault();
    const client =
      dashboard?.new_clients.find((c) => c.id === selectedClientId) ??
      dashboard?.new_clients[0];
    if (!client) return;
    setRequestingRec(true);
    try {
      await api.requestMedicalRecords({
        client_id: client.id,
        client_name: client.name,
        provider_name: medRecProvider.trim(),
        provider_fax: medRecFax.trim(),
        record_type: medRecType.trim(),
      });
      pushToast(
        `Medical records requested (F-82009 ROI + HIPAA Fax) for ${client.name}`,
        "success",
      );
      void loadDashboard();
    } catch (err) {
      pushToast(`Request failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setRequestingRec(false);
    }
  };

  if (dashboardLoading && !dashboard) {
    return (
      <div className="space-y-4 p-6">
        <div className="h-14 animate-pulse rounded-2xl bg-zinc-800" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-zinc-800" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-64 animate-pulse rounded-2xl bg-zinc-800" />
          <div className="h-64 animate-pulse rounded-2xl bg-zinc-800" />
        </div>
      </div>
    );
  }

  const kpis = dashboard?.kpis;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      {/* Header + Inline GAIA AI Command Bar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#00bbff]" />
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Wisconsin Medicaid Personal Care Agency · Birds-Eye Command
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            Agency Operations Overview
          </h1>
        </div>

        <div className="flex flex-1 items-center gap-2 lg:max-w-xl">
          <form onSubmit={handleQuickPrompt} className="relative flex-1">
            <Sparkles className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#00bbff]" />
            <input
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Ask AI: Walk me through a Prior Auth, open F-82009 PDF to sign, scrub 837P..."
              className="w-full rounded-xl bg-zinc-800 py-2.5 pl-10 pr-24 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:ring-1 focus:ring-[#00bbff]"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-[#00bbff] px-3 py-1.5 text-xs font-semibold text-black transition hover:bg-[#33c9ff]"
            >
              Ask AI
            </button>
          </form>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            title="Refresh live SQLite telemetry"
            className="rounded-xl bg-zinc-800 p-2.5 text-zinc-400 transition hover:bg-zinc-700 hover:text-zinc-100"
          >
            <RefreshCw className={`h-4 w-4 ${dashboardLoading ? "animate-spin text-[#00bbff]" : ""}`} />
          </button>
        </div>
      </div>

      {/* 6-Card Top KPI Strip — clicking any card dynamically generates its OpenUI surface */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => triggerGenerate("referrals")}
          className="rounded-2xl bg-zinc-800 p-4 text-left transition hover:bg-zinc-700/80"
        >
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[11px] font-medium uppercase tracking-wider">New Clients</span>
            <Users className="h-4 w-4 text-[#00bbff]" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-100">
            {kpis?.new_clients_count ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {kpis?.referrals_open_count ?? 0} in referral intake
          </p>
        </button>

        <button
          type="button"
          onClick={() => triggerGenerate("sixty_day_recerts")}
          className="rounded-2xl bg-zinc-800 p-4 text-left transition hover:bg-zinc-700/80"
        >
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[11px] font-medium uppercase tracking-wider">60-Day Recerts</span>
            <CalendarClock className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-100">
            {kpis?.sixty_day_due_soon ?? 0}
            <span className="ml-1 text-xs font-normal text-zinc-500">
              / {kpis?.sixty_day_total ?? 0}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-amber-400">CMS-485 due ≤14d</p>
        </button>

        <button
          type="button"
          onClick={() => triggerGenerate("rn_visits")}
          className="rounded-2xl bg-zinc-800 p-4 text-left transition hover:bg-zinc-700/80"
        >
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[11px] font-medium uppercase tracking-wider">RN Nurse Visits</span>
            <Stethoscope className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-100">
            {kpis?.rn_visits_due_soon ?? 0}
            <span className="ml-1 text-xs font-normal text-zinc-500">
              / {kpis?.rn_visits_total ?? 0}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-400">DHS 105.17 50/60d</p>
        </button>

        <button
          type="button"
          onClick={() => triggerGenerate("prior_auth")}
          className="rounded-2xl bg-zinc-800 p-4 text-left transition hover:bg-zinc-700/80"
        >
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[11px] font-medium uppercase tracking-wider">Prior Auths</span>
            <ClipboardCheck className="h-4 w-4 text-[#00bbff]" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-100">
            {kpis?.prior_auths_pending ?? 0}
            <span className="ml-1 text-xs font-normal text-zinc-500">
              / {kpis?.prior_auths_total ?? 0}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-[#00bbff]">Click to generate PA UI →</p>
        </button>

        <button
          type="button"
          onClick={() => triggerGenerate("billing_rcm")}
          className="rounded-2xl bg-zinc-800 p-4 text-left transition hover:bg-zinc-700/80"
        >
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[11px] font-medium uppercase tracking-wider">837P Billing</span>
            <FileCheck2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-100">
            ${(kpis?.claims_total_billed ?? 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {kpis?.claims_clean_count ?? 0}/{kpis?.claims_total_count ?? 0} clean claims
          </p>
        </button>

        <button
          type="button"
          onClick={() => triggerGenerate("esign_queue")}
          className="rounded-2xl bg-zinc-800 p-4 text-left transition hover:bg-zinc-700/80"
        >
          <div className="flex items-center justify-between text-zinc-400">
            <span className="text-[11px] font-medium uppercase tracking-wider">Audit & e-Sign</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-100">
            {kpis?.dqa_compliance_score ?? 96}%
          </p>
          <p className="mt-0.5 text-[11px] text-amber-400">
            {kpis?.esign_pending_count ?? 0} files need e-sign
          </p>
        </button>
      </div>

      {/* HERO: Interactive Generative OpenUI Stage (click any option/workflow above or below to morph the UI) */}
      <GenerativeCanvas
        actionHandlers={actionHandlers}
        externalTrigger={genTrigger}
      />

      {/* ROW 1: Prior Auth Widget + 60-Day Recerts / RN Nurse Visits Widget */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Prior Auth (PA) Widget */}
        <section className="rounded-2xl bg-zinc-800 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[#00bbff]" />
              <h2 className="text-sm font-semibold text-zinc-100">
                Prior Authorizations (PA) — AI Guided Pipeline
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                void loadPAWalkthrough();
                setActiveView("pa-copilot");
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#00bbff]/15 px-2.5 py-1 text-xs font-medium text-[#00bbff] hover:bg-[#00bbff]/25"
            >
              Open PA Copilot
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="space-y-2.5">
            {(dashboard?.prior_auths ?? []).slice(0, 5).map((pa) => (
              <div
                key={pa.id}
                className="rounded-xl bg-zinc-900 p-3 transition hover:bg-zinc-900/70"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-zinc-100">
                        {pa.client_name}
                      </span>
                      <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                        {pa.pa_number}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      Next: <span className="text-[#00bbff]">{pa.next_step}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void loadPAWalkthrough(pa.client_id);
                      setActiveView("pa-copilot");
                    }}
                    className="shrink-0 rounded-lg bg-[#00bbff] px-2.5 py-1.5 text-xs font-semibold text-black hover:bg-[#33c9ff]"
                  >
                    Walk Through
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-[#00bbff]"
                      style={{ width: `${pa.progress_pct}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {pa.steps_completed}/{pa.steps_total} ({pa.progress_pct}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 60-Day Recerts & RN Nurse Visits Widget */}
        <section className="rounded-2xl bg-zinc-800 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-zinc-100">
                60-Day Recertifications & RN Nurse Visits
              </h2>
            </div>
            <div className="flex rounded-lg bg-zinc-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setClinicalTab("60day")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  clinicalTab === "60day"
                    ? "bg-zinc-800 text-[#00bbff]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                60-Day Recerts
              </button>
              <button
                type="button"
                onClick={() => setClinicalTab("rn")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  clinicalTab === "rn"
                    ? "bg-zinc-800 text-[#00bbff]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                RN Visits
              </button>
            </div>
          </div>

          {clinicalTab === "60day" ? (
            <div className="space-y-2">
              {(dashboard?.sixty_day_recerts ?? []).slice(0, 5).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">
                      {r.client_name}
                    </p>
                    <p className="text-xs text-zinc-400">
                      RN: {r.supervising_rn} · {r.weekly_hours}h/wk · Due {r.due_date}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2 py-1 font-mono text-[11px] font-semibold ${
                      r.urgency === "OVERDUE"
                        ? "bg-red-400/15 text-red-400"
                        : r.urgency === "DUE_SOON"
                          ? "bg-amber-400/15 text-amber-400"
                          : "bg-emerald-400/12 text-emerald-400"
                    }`}
                  >
                    {r.days_remaining}d left
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {(dashboard?.nurse_visits ?? []).slice(0, 5).map((v, idx) => (
                <div
                  key={`${v.client_id}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">
                      {v.client_name}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {v.assigned_rn} · PCW {v.assigned_pcw} · Due {v.due_date}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2 py-1 font-mono text-[11px] font-semibold ${
                      v.urgency === "OVERDUE"
                        ? "bg-red-400/15 text-red-400"
                        : v.urgency === "DUE_SOON"
                          ? "bg-amber-400/15 text-amber-400"
                          : "bg-emerald-400/12 text-emerald-400"
                    }`}
                  >
                    {v.days_remaining < 0 ? `${Math.abs(v.days_remaining)}d overdue` : `${v.days_remaining}d`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ROW 2: e-Signature Queue Widget + Automatic PDF Form Fill & Medical Records Widget */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* e-Signature Queue Widget */}
        <section className="rounded-2xl bg-zinc-800 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileSignature className="h-4 w-4 text-[#00bbff]" />
              <h2 className="text-sm font-semibold text-zinc-100">
                Files Needing e-Signature
              </h2>
              <span className="rounded-md bg-amber-400/15 px-2 py-0.5 text-[11px] font-semibold text-amber-400">
                {kpis?.esign_pending_count ?? 0} pending
              </span>
            </div>
            <button
              type="button"
              onClick={() => void sendChat("Open F-82009 HIPAA ROI PDF for live e-signature")}
              className="text-xs font-medium text-[#00bbff] hover:underline"
            >
              Serve in AI Chat →
            </button>
          </div>

          <div className="space-y-2">
            {(dashboard?.esign_queue ?? []).slice(0, 5).map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#00bbff]">
                      {doc.form_number}
                    </span>
                    <p className="truncate text-sm font-medium text-zinc-100">
                      {doc.title}
                    </p>
                  </div>
                  <p className="text-xs text-zinc-400">
                    {doc.client_name} · {doc.signer_role}
                  </p>
                </div>
                {doc.status === "SIGNED" ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-400/12 px-2.5 py-1 text-xs font-medium text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Signed
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => openPdfSigner(doc)}
                    className="shrink-0 rounded-lg bg-[#00bbff] px-3 py-1.5 text-xs font-semibold text-black hover:bg-[#33c9ff]"
                  >
                    Open PDF & Sign
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Auto-Fill PDF Forms + Medical Record Requests Widget */}
        <section className="rounded-2xl bg-zinc-800 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-zinc-100">
                Auto-Fill DHS PDFs & Medical Record Requests
              </h2>
            </div>
            <div className="flex rounded-lg bg-zinc-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setRecordsTab("autofill")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  recordsTab === "autofill"
                    ? "bg-zinc-800 text-[#00bbff]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Auto-Fill PDF
              </button>
              <button
                type="button"
                onClick={() => setRecordsTab("records")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  recordsTab === "records"
                    ? "bg-zinc-800 text-[#00bbff]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Medical Records ({dashboard?.medical_record_requests.length ?? 0})
              </button>
            </div>
          </div>

          {recordsTab === "autofill" ? (
            <div className="space-y-3">
              <p className="text-xs text-zinc-400">
                Automatically populate official Wisconsin DHS fillable AcroForm PDFs from live client EHR records and open directly in the e-Signature Viewer.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  value={selectedClientId || (dashboard?.new_clients[0]?.id ?? "")}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                >
                  {(dashboard?.new_clients ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.payer_name ?? "Medicaid"})
                    </option>
                  ))}
                </select>
                <select
                  value={selectedForm}
                  onChange={(e) => setSelectedForm(e.target.value)}
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                >
                  {(dashboard?.fillable_forms ?? []).map((f) => (
                    <option key={f.form_number} value={f.form_number}>
                      {f.form_number} — {f.title}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={autofilling}
                onClick={() => void handleAutofillPdf()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#00bbff] px-4 py-2.5 text-xs font-semibold text-black transition hover:bg-[#33c9ff] disabled:opacity-50"
              >
                <FileSignature className="h-4 w-4" />
                {autofilling
                  ? "Populating Official AcroForm PDF..."
                  : `Auto-Fill ${selectedForm} PDF & Open Signature Viewer`}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <form onSubmit={handleRequestMedicalRecords} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={medRecProvider}
                  onChange={(e) => setMedRecProvider(e.target.value)}
                  placeholder="Physician / Hospital Clinic"
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
                <input
                  type="text"
                  value={medRecFax}
                  onChange={(e) => setMedRecFax(e.target.value)}
                  placeholder="Provider Fax #"
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
                <input
                  type="text"
                  value={medRecType}
                  onChange={(e) => setMedRecType(e.target.value)}
                  placeholder="Records requested (F2F, H&P, Med List)"
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff] sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={requestingRec}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00bbff] px-3 py-2 text-xs font-semibold text-black hover:bg-[#33c9ff] sm:col-span-2"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  {requestingRec ? "Sending ROI + Fax..." : "Send Medical Record Request (F-82009 + HIPAA Fax)"}
                </button>
              </form>
              <div className="max-h-36 space-y-1.5 overflow-y-auto">
                {(dashboard?.medical_record_requests ?? []).slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-xl bg-zinc-900 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-200">
                        {m.client_name} · {m.provider}
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">{m.record_type}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#00bbff]/15 px-2 py-0.5 text-[10px] font-semibold text-[#00bbff]">
                      {m.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* ROW 3: Referrals & New Clients Widget + Email & HIPAA Fax Widget */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Referrals & New Clients Widget */}
        <section className="rounded-2xl bg-zinc-800 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[#00bbff]" />
              <h2 className="text-sm font-semibold text-zinc-100">
                Referrals & New Clients
              </h2>
            </div>
            <div className="flex rounded-lg bg-zinc-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setIntakeTab("referrals")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  intakeTab === "referrals"
                    ? "bg-zinc-800 text-[#00bbff]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Referrals ({dashboard?.referrals.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setIntakeTab("clients")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  intakeTab === "clients"
                    ? "bg-zinc-800 text-[#00bbff]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                New Clients ({dashboard?.new_clients.length ?? 0})
              </button>
            </div>
          </div>

          {intakeTab === "referrals" ? (
            <div className="space-y-2">
              {(dashboard?.referrals ?? []).slice(0, 5).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">
                      {r.name}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {r.referral_source ?? "Hospital / MCO"} · Stage:{" "}
                      <span className="text-zinc-200">{r.stage}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.verify271(r.id);
                          pushToast(`271 Eligibility verified for ${r.name}`, "success");
                          void loadDashboard();
                        } catch (err) {
                          pushToast(
                            `271 check failed: ${err instanceof Error ? err.message : String(err)}`,
                            "error",
                          );
                        }
                      }}
                      className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-700"
                    >
                      Verify 271
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void loadPAWalkthrough(r.client_id || r.id);
                        setActiveView("pa-copilot");
                      }}
                      className="rounded-lg bg-[#00bbff]/15 px-2.5 py-1 text-[11px] font-medium text-[#00bbff] hover:bg-[#00bbff]/25"
                    >
                      Start PA
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {(dashboard?.new_clients ?? []).slice(0, 5).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">
                      {c.name}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {c.payer_name ?? "Wisconsin Medicaid"} · RN {c.assigned_rn ?? "Assigned"} · PCW {c.assigned_pcw ?? "Pending"}
                    </p>
                  </div>
                  <span className="rounded-md bg-emerald-400/12 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                    {c.status ?? "Active"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Email & HIPAA Fax Communications Widget */}
        <section className="rounded-2xl bg-zinc-800 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {commTab === "email" ? (
                <Mail className="h-4 w-4 text-[#00bbff]" />
              ) : (
                <Printer className="h-4 w-4 text-emerald-400" />
              )}
              <h2 className="text-sm font-semibold text-zinc-100">
                Agency Email & HIPAA Fax Center
              </h2>
            </div>
            <div className="flex rounded-lg bg-zinc-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setCommTab("email")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  commTab === "email"
                    ? "bg-zinc-800 text-[#00bbff]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Email ({kpis?.emails_count ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setCommTab("fax")}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  commTab === "fax"
                    ? "bg-zinc-800 text-[#00bbff]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                HIPAA Fax ({kpis?.faxes_count ?? 0})
              </button>
            </div>
          </div>

          {commTab === "email" ? (
            <div className="space-y-3">
              <form onSubmit={handleSendEmail} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="email"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  placeholder="Recipient email (MCO / Care Manager)"
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder="Subject"
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
                <div className="flex gap-2 sm:col-span-2">
                  <input
                    type="text"
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    placeholder="Quick encrypted message..."
                    className="flex-1 rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                  />
                  <button
                    type="submit"
                    disabled={sendingComm}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[#33c9ff]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </button>
                </div>
              </form>
              <div className="max-h-32 space-y-1.5 overflow-y-auto">
                {(dashboard?.emails ?? []).slice(0, 3).map((em) => (
                  <div
                    key={em.id}
                    className="flex items-center justify-between rounded-xl bg-zinc-900 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-200">{em.subject}</p>
                      <p className="truncate text-[11px] text-zinc-400">
                        To: {em.recipient}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-emerald-400/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                      {em.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <form onSubmit={handleSendFax} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={faxRecipient}
                  onChange={(e) => setFaxRecipient(e.target.value)}
                  placeholder="Physician / Clinic Name"
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
                <input
                  type="text"
                  value={faxNumber}
                  onChange={(e) => setFaxNumber(e.target.value)}
                  placeholder="HIPAA Fax Number"
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
                <div className="flex gap-2 sm:col-span-2">
                  <input
                    type="text"
                    value={faxSubject}
                    onChange={(e) => setFaxSubject(e.target.value)}
                    placeholder="Fax cover subject (CMS-485 / F2F / PA)"
                    className="flex-1 rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                  />
                  <button
                    type="submit"
                    disabled={sendingComm}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[#33c9ff]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Send Fax
                  </button>
                </div>
              </form>
              <div className="max-h-32 space-y-1.5 overflow-y-auto">
                {(dashboard?.faxes ?? []).slice(0, 3).map((fx) => (
                  <div
                    key={fx.id}
                    className="flex items-center justify-between rounded-xl bg-zinc-900 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-200">{fx.subject}</p>
                      <p className="truncate text-[11px] text-zinc-400">
                        To: {fx.recipient}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-emerald-400/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                      {fx.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* T1019 Units <-> Hours Medicaid Converter Widget */}
      <UnitsHoursConverterWidget />
    </div>
  );
}
