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
import DashboardGrid from "@/components/dashboard/DashboardGrid";
import NurseTasksCard from "@/components/dashboard/NurseTasksCard";
import { buildModuleWidgets } from "@/components/dashboard/ModuleWidgets";
import PdfThumbnail from "@/components/shared/PdfThumbnail";
import GenerativeCanvas from "@/components/generative/GenerativeCanvas";
import { SlideOverDrawer } from "@/components/ui/ClinicalStates";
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
    backendHealthy,
    artifacts,
    loadDashboard,
    loadPAWalkthrough,
    setActiveView,
    sendChat,
    openPdfSigner,
    openClientEhr,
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
  const [quickDrawerOpen, setQuickDrawerOpen] = useState(false);
  const [quickDrawerTab, setQuickDrawerTab] = useState<"email" | "fax" | "autofill" | "records">("email");

  // Email quick-send state
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [sendingComm, setSendingComm] = useState(false);

  // Fax quick-send state
  const [faxNumber, setFaxNumber] = useState("");
  const [faxRecipient, setFaxRecipient] = useState("");
  const [faxSubject, setFaxSubject] = useState("F2F & Personal Care Orders Request");
  const [faxBody, setFaxBody] = useState("");

  // Auto-fill PDF form state
  const [selectedForm, setSelectedForm] = useState("F-11018");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [autofilling, setAutofilling] = useState(false);

  // Medical records request state
  const [medRecProvider, setMedRecProvider] = useState("");
  const [medRecFax, setMedRecFax] = useState("");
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
      if (!res.id) {
        pushToast(
          `Auto-fill returned ${selectedForm} without a saved document id; nothing was opened for signing.`,
          "error",
        );
        return;
      }
      const formId = res.id;
      const pdfUrl = `/api/forms/${res.id}/pdf`;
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
        <div className="h-14 animate-pulse border border-[#3e4850] bg-[#1d2024]" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse border border-[#3e4850] bg-[#1d2024]" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-64 animate-pulse border border-[#3e4850] bg-[#1d2024]" />
          <div className="h-64 animate-pulse border border-[#3e4850] bg-[#1d2024]" />
        </div>
      </div>
    );
  }

  const kpis = dashboard?.kpis;
  const referrals = dashboard?.referrals ?? [];
  const evvShifts = dashboard?.evv_shifts ?? [];
  const stageCounts = referrals.reduce<Record<string, number>>((acc, r) => {
    const key = String(r.stage ?? "Referral Intake");
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  const stageEntries = Object.entries(stageCounts);
  const stageMax = Math.max(1, ...stageEntries.map(([, n]) => n));
  const evvExceptions = evvShifts
    .filter(
      (s) =>
        (Array.isArray(s.exceptions) && s.exceptions.length > 0) ||
        s.sandata_visit_status === "EXCEPTION" ||
        String(s.geofence_status ?? "").startsWith("OUT_OF_GEOFENCE"),
    )
    .slice(0, 4);
  const complianceAlerts: Array<{
    severity: "CRITICAL" | "AMBER";
    tag: string;
    title: string;
    meta: string;
  }> = [];
  for (const r of (dashboard?.sixty_day_recerts ?? [])
    .filter((r) => r.urgency !== "ON_TRACK")
    .slice(0, 2)) {
    complianceAlerts.push({
      severity: r.urgency === "OVERDUE" ? "CRITICAL" : "AMBER",
      tag: r.urgency === "OVERDUE" ? "OVERDUE" : `${r.days_remaining}d LEFT`,
      title: `${r.client_name} · 60-Day RN Clock`,
      meta: `Due ${r.due_date} · DHS 105.17`,
    });
  }
  if ((kpis?.esign_pending_count ?? 0) > 0) {
    complianceAlerts.push({
      severity: "AMBER",
      tag: "PENDING",
      title: `${kpis?.esign_pending_count} documents awaiting e-signature`,
      meta: "Ed25519 signature queue",
    });
  }
  if ((kpis?.open_deficiencies ?? 0) > 0) {
    complianceAlerts.push({
      severity: "CRITICAL",
      tag: "DQA",
      title: `${kpis?.open_deficiencies} open compliance deficiencies`,
      meta: `Audit score ${kpis?.dqa_compliance_score ?? 0}%`,
    });
  }
  const nurseTasks = (dashboard?.esign_queue ?? []).filter((d) => d.status !== "SIGNED").slice(0, 8);

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-5">
      {!dashboard && (
        <div className="flex items-center justify-between gap-3 border border-[#3e4850] bg-[#1d2024] px-4 py-3 text-xs">
          <span className={backendHealthy === false ? "text-[#ffb4ab]" : "text-[#bec8d2]"}>
            {dashboardLoading
              ? "Loading live agency dashboard…"
              : backendHealthy === false
                ? "Agency backend is unreachable — figures below are unavailable, not zero."
                : "No dashboard data returned yet."}
          </span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={dashboardLoading}
            className="shrink-0 border border-[#3e4850] px-2.5 py-1 font-mono text-[10px] text-[#7bd0ff] hover:bg-[#272a2f] disabled:opacity-50"
          >
            {dashboardLoading ? "RETRYING…" : "RETRY"}
          </button>
        </div>
      )}
      {/* Header + Inline GAIA AI Command Bar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-block h-1.5 w-1.5 bg-[#7bd0ff]" />
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
              Wisconsin Medicaid Personal Care Agency · Birds-Eye Command
            </span>
          </div>
          <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Agency Operations Overview
          </h1>
        </div>

        <div className="flex flex-1 items-center gap-2 lg:max-w-xl">
          <form onSubmit={handleQuickPrompt} className="relative flex-1">
            <Sparkles className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7bd0ff]" />
            <input
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Ask AI: Walk me through a Prior Auth, open F-82009 PDF to sign, scrub 837P..."
              className="w-full border border-[#3e4850] bg-[#0b0e12] py-2.5 pl-10 pr-24 text-sm text-[#e1e2e8] placeholder-[#88929b] outline-none focus:border-[#7bd0ff]"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-none bg-[#7bd0ff] px-3 py-1.5 text-xs font-semibold text-[#00354a] transition hover:bg-[#a7e0ff]"
            >
              Ask AI
            </button>
          </form>
          <button
            type="button"
            onClick={() => setQuickDrawerOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)]"
            style={{
              backgroundColor: "var(--pca-surface)",
              borderColor: "var(--pca-border-strong)",
              color: "var(--pca-accent)",
            }}
          >
            <Send className="h-3.5 w-3.5" />
            Quick Dispatch
          </button>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            title="Refresh live telemetry"
            className="rounded-full border p-2.5 transition hover:bg-[var(--pca-hover)]"
            style={{
              backgroundColor: "var(--pca-surface)",
              borderColor: "var(--pca-border-strong)",
              color: "var(--pca-muted)",
            }}
          >
            <RefreshCw className={`h-4 w-4 ${dashboardLoading ? "animate-spin text-[#7bd0ff]" : ""}`} />
          </button>
        </div>
      </div>

      <DashboardGrid
        widgets={[
          {
            id: "kpi-new-clients",
            title: "New Clients",
            defaultW: 2,
            minW: 2,
            content: (
              <button
                type="button"
                onClick={() => triggerGenerate("referrals")}
                className="flex h-full w-full flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5 text-left transition hover:border-[#7bd0ff]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#bec8d2]">New Clients</span>
                  <span className="border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#7bd0ff]">
                    +{kpis?.referrals_open_count ?? 0} INTAKE
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between">
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[#e1e2e8]">{kpis?.new_clients_count ?? 0}</span>
                  <Users className="h-4 w-4 text-[#7bd0ff]" />
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-[#88929b]">WI ForwardHealth &amp; MCOs</div>
              </button>

            ),
          },
          {
            id: "kpi-recerts",
            title: "60-Day Recerts Due",
            defaultW: 2,
            minW: 2,
            content: (
              <button
                type="button"
                onClick={() => triggerGenerate("sixty_day_recerts")}
                className="flex h-full w-full flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5 text-left transition hover:border-[#7bd0ff]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#bec8d2]">60-Day Recerts Due</span>
                  <span className="border border-[#e0b252] bg-[#e0b252]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#e0b252]">AMBER</span>
                </div>
                <div className="mt-2 flex items-end justify-between">
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[#e1e2e8]">
                    {kpis?.sixty_day_due_soon ?? 0}
                    <span className="ml-1 text-xs font-normal text-[#88929b]">/ {kpis?.sixty_day_total ?? 0}</span>
                  </span>
                  <CalendarClock className="h-4 w-4 text-[#e0b252]" />
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-[#88929b]">DHS 105.17 · CMS-485</div>
              </button>

            ),
          },
          {
            id: "kpi-rn-visits",
            title: "RN Visits",
            defaultW: 2,
            minW: 2,
            content: (
              <button
                type="button"
                onClick={() => triggerGenerate("rn_visits")}
                className="flex h-full w-full flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5 text-left transition hover:border-[#7bd0ff]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#bec8d2]">RN Visits</span>
                  <span className="border border-[#3e4850] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#bec8d2]">TODAY</span>
                </div>
                <div className="mt-2 flex items-end justify-between">
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[#e1e2e8]">
                    {kpis?.rn_visits_due_soon ?? 0}
                    <span className="ml-1 text-xs font-normal text-[#88929b]">/ {kpis?.rn_visits_total ?? 0}</span>
                  </span>
                  <Stethoscope className="h-4 w-4 text-[#4fdbc8]" />
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-[#88929b] tabular-nums">
                  {Math.max(0, (kpis?.rn_visits_total ?? 0) - (kpis?.rn_visits_due_soon ?? 0))} Completed · {kpis?.rn_visits_due_soon ?? 0} Due
                </div>
              </button>

            ),
          },
          {
            id: "kpi-prior-auths",
            title: "Prior Auths",
            defaultW: 2,
            minW: 2,
            content: (
              <button
                type="button"
                onClick={() => triggerGenerate("prior_auth")}
                className="flex h-full w-full flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5 text-left transition hover:border-[#7bd0ff]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#bec8d2]">Prior Auths</span>
                  <span className="border border-[#3e4850] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#bec8d2]">PA/RF</span>
                </div>
                <div className="mt-2 flex items-end justify-between">
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[#e1e2e8]">
                    {kpis?.prior_auths_pending ?? 0}
                    <span className="ml-1 text-xs font-normal text-[#88929b]">/ {kpis?.prior_auths_total ?? 0}</span>
                  </span>
                  <ClipboardCheck className="h-4 w-4 text-[#7bd0ff]" />
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-[#7bd0ff] tabular-nums">
                  {kpis?.prior_auths_pending ?? 0} Pending PA/RF
                </div>
              </button>

            ),
          },
          {
            id: "kpi-billing",
            title: "837P Billing",
            defaultW: 2,
            minW: 2,
            content: (
              <button
                type="button"
                onClick={() => triggerGenerate("billing_rcm")}
                className="flex h-full w-full flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5 text-left transition hover:border-[#7bd0ff]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#bec8d2]">837P Billing</span>
                  <span className="border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#4fdbc8]">999 ACK</span>
                </div>
                <div className="mt-2 flex items-end justify-between">
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[#e1e2e8]">
                    ${(kpis?.claims_total_billed ?? 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </span>
                  <FileCheck2 className="h-4 w-4 text-[#4fdbc8]" />
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-[#88929b] tabular-nums">
                  {kpis?.claims_clean_count ?? 0} Clean T1019
                </div>
              </button>

            ),
          },
          {
            id: "kpi-audit",
            title: "Audit Readiness",
            defaultW: 2,
            minW: 2,
            content: (
              <button
                type="button"
                onClick={() => triggerGenerate("esign_queue")}
                className="flex h-full w-full flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5 text-left transition hover:border-[#7bd0ff]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#bec8d2]">Audit Readiness</span>
                  <span className={`border px-1.5 py-0.5 font-mono text-[10px] ${
                    kpis?.dqa_compliance_score == null
                      ? "border-[#3e4850] bg-[#272a2f] text-[#88929b]"
                      : kpis.dqa_compliance_score >= 90
                        ? "border-[#4fdbc8] bg-[#4fdbc8]/10 text-[#4fdbc8]"
                        : kpis.dqa_compliance_score >= 75
                          ? "border-amber-300/50 bg-amber-300/10 text-amber-200"
                          : "border-[#ffb4ab]/50 bg-[#ffb4ab]/10 text-[#ffb4ab]"
                  }`}>
                    {kpis?.dqa_compliance_score == null ? "UNKNOWN" : kpis.dqa_compliance_score >= 90 ? "VERIFIED" : kpis.dqa_compliance_score >= 75 ? "REVIEW" : "AT RISK"}
                  </span>
                </div>
                <div className="mt-2 flex items-end justify-between">
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[#4fdbc8]">{kpis?.dqa_compliance_score ?? "—"}{kpis?.dqa_compliance_score != null ? "%" : ""}</span>
                  <ShieldCheck className="h-4 w-4 text-[#4fdbc8]" />
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-[#88929b] tabular-nums">
                  {kpis?.esign_pending_count ?? 0} files need e-sign
                </div>
              </button>
            ),
          },
          {
            id: "pipeline",
            title: "Referral Pipeline",
            defaultW: 8,
            minW: 4,
            content: (
              <section className="h-full border border-[#3e4850] bg-[#1d2024]">
                <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-[#7bd0ff]" />
                    <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">Referral Pipeline Stage Distribution</h2>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#88929b]">WI MEDICAID INTAKE · N={referrals.length}</span>
                </div>
                <div className="space-y-3 p-4">
                  {stageEntries.length === 0 ? (
                    <p className="border border-dashed border-[#3e4850] bg-[#0b0e12] p-6 text-center font-mono text-[11px] text-[#88929b]">
                      No open referrals in the pipeline.
                    </p>
                  ) : (
                    stageEntries.map(([stage, count]) => {
                      const activeStage = /active|approved|launched/i.test(stage);
                      return (
                        <div key={stage} className="grid grid-cols-12 items-center gap-3">
                          <div className={`col-span-5 truncate text-[13px] sm:col-span-4 ${activeStage ? "font-medium text-[#4fdbc8]" : "text-[#e1e2e8]"}`}>
                            {stage}
                          </div>
                          <div className="col-span-5 h-5 border border-[#3e4850] bg-[#0b0e12] sm:col-span-7">
                            <div
                              className={`h-full ${activeStage ? "bg-[#4fdbc8]" : "bg-[#7bd0ff]"}`}
                              style={{ width: `${Math.round((count / stageMax) * 100)}%` }}
                            />
                          </div>
                          <div className={`col-span-2 text-right font-mono text-xs tabular-nums sm:col-span-1 ${activeStage ? "font-semibold text-[#4fdbc8]" : "text-[#e1e2e8]"}`}>
                            {count}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            ),
          },
          {
            id: "alerts",
            title: "Compliance Alerts",
            defaultW: 4,
            minW: 3,
            content: (
              <section className="h-full border border-[#3e4850] bg-[#1d2024]">
                <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#ffb4ab]" />
                    <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">Compliance Alerts</h2>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#ffb4ab]">{complianceAlerts.length} ACTIVE</span>
                </div>
                <div className="divide-y divide-[#3e4850]">
                  {complianceAlerts.length === 0 ? (
                    <div className="p-4 font-mono text-[11px] text-[#88929b]">No active compliance alerts.</div>
                  ) : (
                    complianceAlerts.map((a, i) => (
                      <div key={i} className="p-3.5 transition-colors hover:bg-[#272a2f]">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`border px-1.5 py-0.5 font-mono text-[10px] ${
                              a.severity === "CRITICAL"
                                ? "border-[#ffb4ab] bg-[#93000a]/40 text-[#ffb4ab]"
                                : "border-[#e0b252] bg-[#e0b252]/10 text-[#e0b252]"
                            }`}
                          >
                            {a.severity}
                          </span>
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              a.severity === "CRITICAL" ? "text-[#ffb4ab]" : "text-[#e0b252]"
                            }`}
                          >
                            {a.tag}
                          </span>
                        </div>
                        <div className="mt-1.5 text-[13px] font-medium text-[#e1e2e8]">{a.title}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#88929b]">{a.meta}</div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            ),
          },
          {
            id: "evv",
            title: "EVV Exceptions",
            defaultW: 8,
            minW: 4,
            content: (
              <section className="h-full border border-[#3e4850] bg-[#1d2024]">
                <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Stethoscope className="h-4 w-4 text-[#7bd0ff]" />
                    <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">Recent EVV Exceptions</h2>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#88929b]">SANDATA WI AGGREGATOR · LIVE</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#3e4850] bg-[#191c20]">
                        <th className="px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#88929b]">Shift / Client</th>
                        <th className="px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#88929b]">PCW Caregiver</th>
                        <th className="px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#88929b]">Exception Type</th>
                        <th className="px-4 py-2.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[#88929b]">Sandata Status</th>
                        <th className="px-4 py-2.5 text-right font-mono text-[10px] font-medium uppercase tracking-wider text-[#88929b]">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#3e4850] text-[13px]">
                      {evvExceptions.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-6 text-center font-mono text-[11px] text-[#88929b]">
                            No EVV exceptions in the current feed.
                          </td>
                        </tr>
                      ) : (
                        evvExceptions.map((s, idx) => (
                          <tr key={s.id ?? idx} className="transition-colors hover:bg-[#272a2f]">
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-[#e1e2e8]">{s.client_name ?? "Unknown client"}</div>
                              <div className="font-mono text-[11px] tabular-nums text-[#88929b]">
                                {s.shift_id ?? s.id ?? "EVV"} · {s.units != null ? `${s.units}u` : "units pending"}
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-[#bec8d2]">{s.caregiver_name ?? "Unassigned"}</td>
                            <td className="px-4 py-2.5 font-mono text-xs text-[#ffb4ab]">
                              {s.exceptions?.[0]?.code ?? s.geofence_status ?? "EVV Exception"}
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="border border-[#ffb4ab] bg-[#93000a]/40 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#ffb4ab]">
                                {s.sandata_visit_status ?? "EXCEPTION"}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => setActiveView("evv")}
                                className="border border-[#7bd0ff] px-2.5 py-1 font-mono text-xs text-[#7bd0ff] transition-colors hover:bg-[#7bd0ff]/10"
                              >
                                Resolve
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            ),
          },
          {
            id: "nurse-tasks",
            title: "Nurse Tasks",
            defaultW: 4,
            minW: 3,
            content: (
              <NurseTasksCard
                tasks={nurseTasks}
                onSign={openPdfSigner}
                onOpenClient={openClientEhr}
                className="h-full"
              />
            ),
          },
          {
            id: "generative",
            title: "OpenUI",
            defaultW: 12,
            minW: 6,
            content: (
              <GenerativeCanvas
                actionHandlers={actionHandlers}
                externalTrigger={genTrigger}
              />
            ),
          },
          {
            id: "prior-auth",
            title: "Prior Auth",
            defaultW: 6,
            minW: 4,
            content: (
              <section className="h-full border border-[#3e4850] bg-[#1d2024] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-[#7bd0ff]" />
                    <h2 className="text-sm font-semibold text-[#e1e2e8]">
                      Prior Authorizations (PA) — AI Guided Pipeline
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void loadPAWalkthrough();
                      setActiveView("pa-copilot");
                    }}
                    className="inline-flex items-center gap-1 rounded-none bg-[#7bd0ff]/10 px-2.5 py-1 text-xs font-medium text-[#7bd0ff] hover:bg-[#7bd0ff]/25"
                  >
                    Open PA Copilot
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  {(dashboard?.prior_auths ?? []).slice(0, 5).map((pa) => (
                    <div
                      key={pa.id}
                      className="border border-[#3e4850] bg-[#0b0e12] p-3 transition hover:border-[#7bd0ff]/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-[#e1e2e8]">
                              {pa.client_name}
                            </span>
                            <span className="border border-[#3e4850] bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2]">
                              {pa.pa_number}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#bec8d2]">
                            Next: <span className="text-[#7bd0ff]">{pa.next_step}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void loadPAWalkthrough(pa.client_id);
                            setActiveView("pa-copilot");
                          }}
                          className="shrink-0 rounded-none bg-[#7bd0ff] px-2.5 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                        >
                          Walk Through
                        </button>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-none bg-[#1d2024]">
                          <div
                            className="h-full rounded-none bg-[#7bd0ff]"
                            style={{ width: `${pa.progress_pct}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-[#bec8d2]">
                          {pa.steps_completed}/{pa.steps_total} ({pa.progress_pct}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ),
          },
          {
            id: "recerts",
            title: "60-Day Recerts & RN Visits",
            defaultW: 6,
            minW: 4,
            content: (
              <section className="h-full border border-[#3e4850] bg-[#1d2024] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-[#e0b252]" />
                    <h2 className="text-sm font-semibold text-[#e1e2e8]">
                      60-Day Recertifications & RN Nurse Visits
                    </h2>
                  </div>
                  <div className="flex border border-[#3e4850] bg-[#0b0e12] p-0.5 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => setClinicalTab("60day")}
                      className={`rounded-none px-2.5 py-1 font-medium transition ${
                        clinicalTab === "60day"
                          ? "bg-[#272a2f] text-[#7bd0ff]"
                          : "text-[#bec8d2] hover:text-[#e1e2e8]"
                      }`}
                    >
                      60-Day Recerts
                    </button>
                    <button
                      type="button"
                      onClick={() => setClinicalTab("rn")}
                      className={`rounded-none px-2.5 py-1 font-medium transition ${
                        clinicalTab === "rn"
                          ? "bg-[#272a2f] text-[#7bd0ff]"
                          : "text-[#bec8d2] hover:text-[#e1e2e8]"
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
                        className="flex items-center justify-between gap-3 border border-[#3e4850] bg-[#0b0e12] px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#e1e2e8]">
                            {r.client_name}
                          </p>
                          <p className="text-xs text-[#bec8d2]">
                            RN: {r.supervising_rn} · {r.weekly_hours}h/wk · Due {r.due_date}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-none px-2 py-1 font-mono text-[11px] font-semibold ${
                            r.urgency === "OVERDUE"
                              ? "bg-red-400/15 text-red-400"
                              : r.urgency === "DUE_SOON"
                                ? "bg-[#e0b252]/10 text-[#e0b252]"
                                : "bg-[#4fdbc8]/10 text-[#4fdbc8]"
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
                        className="flex items-center justify-between gap-3 border border-[#3e4850] bg-[#0b0e12] px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#e1e2e8]">
                            {v.client_name}
                          </p>
                          <p className="text-xs text-[#bec8d2]">
                            {v.assigned_rn} · PCW {v.assigned_pcw} · Due {v.due_date}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-none px-2 py-1 font-mono text-[11px] font-semibold ${
                            v.urgency === "OVERDUE"
                              ? "bg-red-400/15 text-red-400"
                              : v.urgency === "DUE_SOON"
                                ? "bg-[#e0b252]/10 text-[#e0b252]"
                                : "bg-[#4fdbc8]/10 text-[#4fdbc8]"
                          }`}
                        >
                          {v.days_remaining < 0 ? `${Math.abs(v.days_remaining)}d overdue` : `${v.days_remaining}d`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ),
          },
          {
            id: "esign",
            title: "e-Sign Queue",
            defaultW: 6,
            minW: 4,
            content: (
              <section className="h-full border border-[#3e4850] bg-[#1d2024] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileSignature className="h-4 w-4 text-[#7bd0ff]" />
                    <h2 className="text-sm font-semibold text-[#e1e2e8]">
                      Files Needing e-Signature
                    </h2>
                    <span className="border border-[#e0b252]/50 bg-[#e0b252]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#e0b252]">
                      {kpis?.esign_pending_count ?? 0} pending
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void sendChat("Open F-82009 HIPAA ROI PDF for live e-signature")}
                    className="text-xs font-medium text-[#7bd0ff] hover:underline"
                  >
                    Serve in AI Chat →
                  </button>
                </div>

                <div className="space-y-2">
                  {(dashboard?.esign_queue ?? []).slice(0, 5).map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-3 border border-[#3e4850] bg-[#0b0e12] px-3 py-2.5"
                    >
                      {(doc as any).pdf_url ? (
                        <PdfThumbnail src={(doc as any).pdf_url} title={`${doc.form_number} — ${doc.title}`} onOpen={() => openPdfSigner(doc)} className="h-16 w-[52px] shrink-0" />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[#7bd0ff]">
                            {doc.form_number}
                          </span>
                          <p className="truncate text-sm font-medium text-[#e1e2e8]">
                            {doc.title}
                          </p>
                        </div>
                        <p className="text-xs text-[#bec8d2]">
                          {doc.client_name} · {doc.signer_role}
                        </p>
                      </div>
                      {doc.status === "SIGNED" ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-none bg-[#4fdbc8]/10 px-2.5 py-1 text-xs font-medium text-[#4fdbc8]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Signed
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openPdfSigner(doc)}
                          className="shrink-0 rounded-none bg-[#7bd0ff] px-3 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                        >
                          Open PDF & Sign
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ),
          },
          {
            id: "autofill",
            title: "Auto-Fill & Records",
            defaultW: 6,
            minW: 4,
            content: (
              <section className="h-full border border-[#3e4850] bg-[#1d2024] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[#4fdbc8]" />
                    <h2 className="text-sm font-semibold text-[#e1e2e8]">
                      Auto-Fill DHS PDFs & Medical Record Requests
                    </h2>
                  </div>
                  <div className="flex border border-[#3e4850] bg-[#0b0e12] p-0.5 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => setRecordsTab("autofill")}
                      className={`rounded-none px-2.5 py-1 font-medium transition ${
                        recordsTab === "autofill"
                          ? "bg-[#272a2f] text-[#7bd0ff]"
                          : "text-[#bec8d2] hover:text-[#e1e2e8]"
                      }`}
                    >
                      Auto-Fill PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecordsTab("records")}
                      className={`rounded-none px-2.5 py-1 font-medium transition ${
                        recordsTab === "records"
                          ? "bg-[#272a2f] text-[#7bd0ff]"
                          : "text-[#bec8d2] hover:text-[#e1e2e8]"
                      }`}
                    >
                      Medical Records ({dashboard?.medical_record_requests.length ?? 0})
                    </button>
                  </div>
                </div>

                {recordsTab === "autofill" ? (
                  <div className="space-y-3">
                    <p className="text-xs text-[#bec8d2]">
                      Automatically populate official Wisconsin DHS fillable AcroForm PDFs from live client EHR records and open directly in the e-Signature Viewer.
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <select
                        value={selectedClientId || (dashboard?.new_clients[0]?.id ?? "")}
                        onChange={(e) => setSelectedClientId(e.target.value)}
                        className="border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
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
                        className="border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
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
                      className="inline-flex w-full items-center justify-center gap-2 rounded-none bg-[#7bd0ff] px-4 py-2.5 text-xs font-semibold text-[#00354a] transition hover:bg-[#a7e0ff] disabled:opacity-50"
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
                        className="border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                      />
                      <input
                        type="text"
                        value={medRecFax}
                        onChange={(e) => setMedRecFax(e.target.value)}
                        placeholder="Provider Fax #"
                        className="border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                      />
                      <input
                        type="text"
                        value={medRecType}
                        onChange={(e) => setMedRecType(e.target.value)}
                        placeholder="Records requested (F2F, H&P, Med List)"
                        className="border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff] sm:col-span-2"
                      />
                      <button
                        type="submit"
                        disabled={requestingRec}
                        className="inline-flex items-center justify-center gap-1.5 rounded-none bg-[#7bd0ff] px-3 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff] sm:col-span-2"
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                        {requestingRec ? "Sending ROI + Fax..." : "Send Medical Record Request (F-82009 + HIPAA Fax)"}
                      </button>
                    </form>
                    <div className="max-h-36 space-y-1.5 overflow-y-auto">
                      {(dashboard?.medical_record_requests ?? []).slice(0, 4).map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#e1e2e8]">
                              {m.client_name} · {m.provider}
                            </p>
                            <p className="truncate text-[11px] text-[#bec8d2]">{m.record_type}</p>
                          </div>
                          <span className="shrink-0 border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7bd0ff]">
                            {m.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            ),
          },
          {
            id: "referrals",
            title: "Referrals",
            defaultW: 6,
            minW: 4,
            content: (
              <section className="h-full border border-[#3e4850] bg-[#1d2024] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-[#7bd0ff]" />
                    <h2 className="text-sm font-semibold text-[#e1e2e8]">
                      Referrals & New Clients
                    </h2>
                  </div>
                  <div className="flex border border-[#3e4850] bg-[#0b0e12] p-0.5 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => setIntakeTab("referrals")}
                      className={`rounded-none px-2.5 py-1 font-medium transition ${
                        intakeTab === "referrals"
                          ? "bg-[#272a2f] text-[#7bd0ff]"
                          : "text-[#bec8d2] hover:text-[#e1e2e8]"
                      }`}
                    >
                      Referrals ({dashboard?.referrals.length ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setIntakeTab("clients")}
                      className={`rounded-none px-2.5 py-1 font-medium transition ${
                        intakeTab === "clients"
                          ? "bg-[#272a2f] text-[#7bd0ff]"
                          : "text-[#bec8d2] hover:text-[#e1e2e8]"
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
                        className="flex items-center justify-between gap-3 border border-[#3e4850] bg-[#0b0e12] px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#e1e2e8]">
                            {r.name}
                          </p>
                          <p className="text-xs text-[#bec8d2]">
                            {r.referral_source ?? "Hospital / MCO"} · Stage:{" "}
                            <span className="text-[#e1e2e8]">{r.stage}</span>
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
                            className="border border-[#3e4850] px-2.5 py-1 font-mono text-[11px] font-medium text-[#bec8d2] hover:border-[#7bd0ff]/60 hover:text-[#7bd0ff]"
                          >
                            Verify 271
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void loadPAWalkthrough(r.client_id || r.id);
                              setActiveView("pa-copilot");
                            }}
                            className="rounded-none bg-[#7bd0ff]/10 px-2.5 py-1 text-[11px] font-medium text-[#7bd0ff] hover:bg-[#7bd0ff]/25"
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
                        className="flex items-center justify-between gap-3 border border-[#3e4850] bg-[#0b0e12] px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#e1e2e8]">
                            {c.name}
                          </p>
                          <p className="text-xs text-[#bec8d2]">
                            {c.payer_name ?? "Wisconsin Medicaid"} · RN {c.assigned_rn ?? "Assigned"} · PCW {c.assigned_pcw ?? "Pending"}
                          </p>
                        </div>
                        <span className="border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#4fdbc8]">
                          {c.status ?? "Active"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ),
          },
          {
            id: "comms",
            title: "Email & Fax",
            defaultW: 6,
            minW: 4,
            content: (
              <section className="h-full border border-[#3e4850] bg-[#1d2024] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {commTab === "email" ? (
                      <Mail className="h-4 w-4 text-[#7bd0ff]" />
                    ) : (
                      <Printer className="h-4 w-4 text-[#4fdbc8]" />
                    )}
                    <h2 className="text-sm font-semibold text-[#e1e2e8]">
                      Agency Email & HIPAA Fax Center
                    </h2>
                  </div>
                  <div className="flex border border-[#3e4850] bg-[#0b0e12] p-0.5 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => setCommTab("email")}
                      className={`rounded-none px-2.5 py-1 font-medium transition ${
                        commTab === "email"
                          ? "bg-[#272a2f] text-[#7bd0ff]"
                          : "text-[#bec8d2] hover:text-[#e1e2e8]"
                      }`}
                    >
                      Email ({kpis?.emails_count ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommTab("fax")}
                      className={`rounded-none px-2.5 py-1 font-medium transition ${
                        commTab === "fax"
                          ? "bg-[#272a2f] text-[#7bd0ff]"
                          : "text-[#bec8d2] hover:text-[#e1e2e8]"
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
                        className="border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                      />
                      <input
                        type="text"
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                        placeholder="Subject"
                        className="border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                      />
                      <div className="flex gap-2 sm:col-span-2">
                        <input
                          type="text"
                          value={emailBody}
                          onChange={(e) => setEmailBody(e.target.value)}
                          placeholder="Quick encrypted message..."
                          className="flex-1 border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                        />
                        <button
                          type="submit"
                          disabled={sendingComm}
                          className="inline-flex items-center gap-1.5 rounded-none bg-[#7bd0ff] px-3.5 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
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
                          className="flex items-center justify-between border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#e1e2e8]">{em.subject}</p>
                            <p className="truncate text-[11px] text-[#bec8d2]">
                              To: {em.recipient}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-none bg-[#4fdbc8]/10 px-2 py-0.5 text-[10px] font-semibold text-[#4fdbc8]">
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
                        className="border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                      />
                      <input
                        type="text"
                        value={faxNumber}
                        onChange={(e) => setFaxNumber(e.target.value)}
                        placeholder="HIPAA Fax Number"
                        className="border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                      />
                      <div className="flex gap-2 sm:col-span-2">
                        <input
                          type="text"
                          value={faxSubject}
                          onChange={(e) => setFaxSubject(e.target.value)}
                          placeholder="Fax cover subject (CMS-485 / F2F / PA)"
                          className="flex-1 border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                        />
                        <button
                          type="submit"
                          disabled={sendingComm}
                          className="inline-flex items-center gap-1.5 rounded-none bg-[#7bd0ff] px-3.5 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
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
                          className="flex items-center justify-between border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#e1e2e8]">{fx.subject}</p>
                            <p className="truncate text-[11px] text-[#bec8d2]">
                              To: {fx.recipient}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-none bg-[#4fdbc8]/10 px-2 py-0.5 text-[10px] font-semibold text-[#4fdbc8]">
                            {fx.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            ),
          },
          {
            id: "converter",
            title: "T1019 Units / Hours Converter",
            defaultW: 6,
            minW: 3,
            content: (
              <UnitsHoursConverterWidget />
            ),
          },
          // One configurable widget per nav module (derived from
          // NAV_MODULES; movable/resizable/show-hide via DashboardGrid,
          // click navigates to the module).
          ...buildModuleWidgets({
            dashboard,
            artifactsCount: artifacts.length,
            onNavigate: setActiveView,
          }),
        ]}
      />

      {/* Quick Clinical Dispatch Slide-Out Drawer */}
      <SlideOverDrawer
        open={quickDrawerOpen}
        onClose={() => setQuickDrawerOpen(false)}
        eyebrow="Agency Quick Actions"
        title="Quick Clinical Dispatch"
        subtitle="Send encrypted mail, HIPAA fax, autofill state PDFs, or request medical records."
        size="md"
      >
        <div className="mb-4 flex flex-wrap gap-1.5">
          {([
            ["email", "Email"],
            ["fax", "HIPAA Fax"],
            ["autofill", "Autofill PDF"],
            ["records", "Medical Records"],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setQuickDrawerTab(id)}
              className="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
              style={
                quickDrawerTab === id
                  ? { backgroundColor: "var(--pca-accent)", color: "#ffffff" }
                  : { backgroundColor: "var(--pca-inset)", color: "var(--pca-muted)" }
              }
            >
              {label}
            </button>
          ))}
        </div>

        {quickDrawerTab === "email" && (
          <form onSubmit={(e) => void handleSendEmail(e)} className="space-y-3">
            <input required type="email" value={emailTo} onChange={(e) => setEmailTo(e.target.value)} placeholder="Recipient email" className="pca-input" />
            <input required value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} placeholder="Subject" className="pca-input" />
            <textarea rows={4} value={emailBody} onChange={(e) => setEmailBody(e.target.value)} placeholder="Encrypted message body…" className="pca-input" />
            <button type="submit" disabled={sendingComm} className="w-full rounded-full py-2.5 text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--pca-accent)" }}>
              {sendingComm ? "Sending…" : "Send HIPAA Email"}
            </button>
          </form>
        )}

        {quickDrawerTab === "fax" && (
          <form onSubmit={(e) => void handleSendFax(e)} className="space-y-3">
            <input required value={faxRecipient} onChange={(e) => setFaxRecipient(e.target.value)} placeholder="Recipient / Clinic Name" className="pca-input" />
            <input required value={faxNumber} onChange={(e) => setFaxNumber(e.target.value)} placeholder="Fax Number" className="pca-input" />
            <input value={faxSubject} onChange={(e) => setFaxSubject(e.target.value)} placeholder="Cover Sheet Subject" className="pca-input" />
            <textarea rows={4} value={faxBody} onChange={(e) => setFaxBody(e.target.value)} placeholder="Cover page notes…" className="pca-input" />
            <button type="submit" disabled={sendingComm} className="w-full rounded-full py-2.5 text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--pca-teal)" }}>
              {sendingComm ? "Queueing…" : "Queue SRFax Transmission"}
            </button>
          </form>
        )}

        {quickDrawerTab === "autofill" && (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: "var(--pca-muted)" }}>Form Template</label>
              <select value={selectedForm} onChange={(e) => setSelectedForm(e.target.value)} className="pca-input">
                {(dashboard?.fillable_forms ?? []).map((f) => (
                  <option key={f.form_number} value={f.form_number}>
                    {f.form_number} — {f.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: "var(--pca-muted)" }}>Client</label>
              <select value={selectedClientId} onChange={(e) => setSelectedClientId(e.target.value)} className="pca-input">
                {(dashboard?.new_clients ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={autofilling}
              onClick={() => void handleAutofillPdf()}
              className="w-full rounded-full py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              {autofilling ? "Populating PDF…" : "Autofill & Open Signer"}
            </button>
          </div>
        )}

        {quickDrawerTab === "records" && (
          <form onSubmit={(e) => void handleRequestMedicalRecords(e)} className="space-y-3">
            <select value={selectedClientId} onChange={(e) => setSelectedClientId(e.target.value)} className="pca-input">
              {(dashboard?.new_clients ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input required value={medRecProvider} onChange={(e) => setMedRecProvider(e.target.value)} placeholder="Hospital / HIM Department" className="pca-input" />
            <input required value={medRecFax} onChange={(e) => setMedRecFax(e.target.value)} placeholder="HIM Fax Number" className="pca-input" />
            <input value={medRecType} onChange={(e) => setMedRecType(e.target.value)} placeholder="Requested Records" className="pca-input" />
            <button type="submit" disabled={requestingRec} className="w-full rounded-full py-2.5 text-xs font-semibold text-white disabled:opacity-50" style={{ backgroundColor: "var(--pca-teal)" }}>
              {requestingRec ? "Submitting…" : "Send F-82009 ROI Request"}
            </button>
          </form>
        )}
      </SlideOverDrawer>
    </div>
  );
}
