import {
  Building2,
  Database,
  DownloadCloud,
  Mail,
  PhoneCall,
  Printer,
  RefreshCw,
  Save,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import AddressAutocompleteInput from "@/components/shared/AddressAutocompleteInput";
import { EmptyState, ModalDialog, SlideOverDrawer, StatusPill } from "@/components/ui/ClinicalStates";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

const INPUT_CLS =
  "w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[13px] text-[#e1e2e8] placeholder-[#88929b] focus:border-[#7bd0ff] focus:outline-none";

export default function SystemAdminView() {
  const { pushToast } = useAgencyStore();
  const [tab, setTab] = useState<"settings" | "integrations" | "users" | "audit" | "agents">("integrations");
  const [mongoStatus, setMongoStatus] = useState<Record<string, any> | null>(null);
  const [auditVerify, setAuditVerify] = useState<Record<string, any> | null>(null);
  const [agents, setAgents] = useState<Array<Record<string, any>>>([]);
  const [agentsError, setAgentsError] = useState<string | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const [agentSessions, setAgentSessions] = useState<Array<Record<string, any>>>([]);
  const [agentMemories, setAgentMemories] = useState<Array<Record<string, any>>>([]);
  const [sessionDrawer, setSessionDrawer] = useState<{ sessionId: string; messages: Array<Record<string, any>> } | null>(null);
  const [memoryModalOpen, setMemoryModalOpen] = useState(false);
  const [memForm, setMemForm] = useState({ title: "", content: "", category: "clinical_note", importance: "normal", client_scope: "ALL" });
  const [stats, setStats] = useState<Record<string, any> | null>(null);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, any>>>([]);
  const [users, setUsers] = useState<Array<Record<string, any>>>([]);
  const [readiness, setReadiness] = useState<Array<Record<string, any>>>([]);
  const [smtpResult, setSmtpResult] = useState<Record<string, any> | null>(null);
  const [voipResult, setVoipResult] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [mirror, setMirror] = useState<Record<string, any> | null>(null);
  const [mirrorBusy, setMirrorBusy] = useState(false);

  // Agency Profile
  const [profile, setProfile] = useState<Record<string, any>>({
    legal_name: "",
    dba_name: "",
    npi: "",
    ein_tax_id: "",
    medicaid_provider_id: "",
    taxonomy_code: "253Z00000X",
    phone: "",
    hipaa_fax: "",
    email: "",
    address: "",
    idle_timeout_minutes: 15,
  });

  // Integrations Config (SRFax, SMTP Email, VoIP SIP, Sandata EVV, ForwardHealth Billing)
  const [cfg, setCfg] = useState<Record<string, any>>({
    srfax_access_id: "",
    srfax_access_pwd: "",
    srfax_caller_id: "(414) 555-0199",
    srfax_sender_email: "fax@lakeshorecare.wi.us",
    smtp_host: "smtp.office365.com",
    smtp_port: 587,
    smtp_encryption: "STARTTLS",
    smtp_user: "",
    smtp_pass: "",
    smtp_from_email: "care@lakeshorecare.wi.us",
    voip_provider: "Twilio Elastic SIP",
    voip_sip_domain: "lakeshorecare.pstn.twilio.com",
    voip_sip_port: 5061,
    voip_account_sid: "",
    voip_auth_token: "",
    voip_caller_id: "+14145550100",
    sandata_account: "",
    sandata_username: "",
    sandata_password: "",
    sandata_env: "SANDBOX",
    forwardhealth_trading_partner_id: "",
    forwardhealth_submitter_id: "",
    forwardhealth_receiver_id: "WIMEDICAID",
    forwardhealth_sftp_host: "sftp.forwardhealth.wi.gov",
    forwardhealth_sftp_user: "",
    forwardhealth_billing_npi: "1942008811",
    forwardhealth_taxonomy: "253Z00000X",
    forwardhealth_mode: "TEST",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [st, logs, settings, usr, mStatus] = await Promise.all([
        api.getSystemStats().catch(() => null),
        api.getSystemAuditLogs(100).catch(() => ({ logs: [] }) as Record<string, any>),
        api.getAgencySettings().catch(() => null),
        api.listAuthUsers().catch(() => ({ users: [] })),
        api.getMongoStatus().catch(() => null),
      ]);
      setStats(st);
      setAuditLogs(logs.logs ?? logs.audit_logs ?? []);
      setUsers(usr.users ?? []);
      setMongoStatus(mStatus);
      try {
        const ag = await api.listPersistentAgents();
        setAgents(ag.agents ?? []);
        setAgentsError(null);
        if (ag.agents?.[0]?.id && !selectedAgentId) {
          setSelectedAgentId(String(ag.agents[0].id));
        }
      } catch (err) {
        setAgents([]);
        setAgentsError(err instanceof Error ? err.message : "MongoDB Atlas agents unavailable.");
      }
      if (settings?.profile) setProfile((p) => ({ ...p, ...settings.profile }));
      if (settings?.integrations) setCfg((c) => ({ ...c, ...settings.integrations }));
      if (settings?.vendor_readiness) setReadiness(settings.vendor_readiness);
      try {
        setMirror(await api.getMongoMirror());
      } catch {
        setMirror(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.updateAgencyProfile(profile);
      pushToast("Agency Profile & Branch settings saved to SQLite.", "success");
      await loadAll();
    } catch (err) {
      pushToast(`Could not save agency profile: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }

  async function handleSaveIntegrations(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.updateIntegrationsConfig(cfg);
      pushToast("Saved SRFax, Email SMTP, VoIP SIP, Sandata EVV & ForwardHealth Billing settings.", "success");
      await loadAll();
    } catch (err) {
      pushToast(`Could not save integrations: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }

  async function handleMirrorNow() {
    setMirrorBusy(true);
    try {
      const data = await api.runMongoMirror();
      setMirror(data);
      pushToast(`MongoDB mirror: ${data?.status ?? "unavailable"}`, data?.status === "OK" ? "success" : "error");
    } catch (err) {
      pushToast(`MongoDB mirror failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setMirrorBusy(false);
    }
  }

  async function handleRestoreFromMongo() {
    if (!window.confirm("Replace local working tables with the MongoDB mirror? This is disaster recovery.")) return;
    setMirrorBusy(true);
    try {
      const data = await api.restoreFromMongo();
      pushToast(`Restore from MongoDB: ${data?.status ?? "unavailable"}`, data?.status === "OK" ? "success" : "error");
      await loadAll();
    } catch (err) {
      pushToast(`Restore failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setMirrorBusy(false);
    }
  }

  const loadAgentDetails = useCallback(async (agentId: string) => {
    if (!agentId) return;
    try {
      const [ses, mem] = await Promise.all([
        api.listAgentSessions(agentId),
        api.listAgentContext(agentId),
      ]);
      setAgentSessions(ses.sessions ?? []);
      setAgentMemories(mem.memories ?? []);
    } catch {
      setAgentSessions([]);
      setAgentMemories([]);
    }
  }, []);

  useEffect(() => {
    if (tab === "agents" && selectedAgentId) {
      void loadAgentDetails(selectedAgentId);
    }
  }, [tab, selectedAgentId, loadAgentDetails]);

  const SUBNAV = [
    { id: "integrations", label: "SRFax, Email, VoIP & ForwardHealth" },
    { id: "settings", label: "Agency Profile & NPI" },
    { id: "users", label: `RBAC Users (${users.length})` },
    { id: "audit", label: `HIPAA Audit (${auditLogs.length})` },
    { id: "agents", label: `AI Agents & Memory (${agents.length})` },
  ] as const;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#3e4850] pb-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#7bd0ff]">
            System Administration · Integrations, ForwardHealth Billing &amp; HIPAA Audit
          </div>
          <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Agency Settings, Comms Config, RBAC &amp; Audit Logs
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 border border-[#4fdbc8]/70 bg-[#1d2024] px-2.5 py-1 font-mono text-xs tabular-nums text-[#4fdbc8]">
            <span className="inline-block h-1.5 w-1.5 bg-[#4fdbc8]" />
            Nurse Rachel · HIPAA
          </span>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="border border-[#3e4850] bg-[#1d2024] p-1.5 text-[#bec8d2] transition-colors hover:bg-[#272a2f] hover:text-[#e1e2e8]"
            title="Refresh settings"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#7bd0ff]" : ""}`} />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-5 lg:flex-row">
        {/* Left Vertical Settings Sub-Nav */}
        <aside className="shrink-0 space-y-0.5 border border-[#3e4850] bg-[#191c20] p-3 lg:w-[240px]">
          <div className="px-2.5 pb-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
            Configuration
          </div>
          {SUBNAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`w-full px-2.5 py-2 text-left text-[13px] transition-colors duration-150 ${
                tab === item.id
                  ? "border-l-2 border-[#7bd0ff] bg-[#272a2f] font-medium text-[#e1e2e8]"
                  : "text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="mt-3 border-t border-[#3e4850] px-2.5 pt-3 font-mono text-[10px] leading-relaxed text-[#88929b]">
            WI-PCA-44910
            <br />
            mTLS 1.3 · Ed25519 Session Seal
          </div>
        </aside>

        {/* Right Main Settings Pane */}
        <div className="min-w-0 flex-1 space-y-4">
          {/* TAB 1: SRFax, Email SMTP, VoIP SIP, Sandata EVV & ForwardHealth Billing Settings */}
          {tab === "integrations" && (
            <form onSubmit={handleSaveIntegrations} className="space-y-4 text-xs">
              {/* Vendor Readiness Bar */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {readiness.map((v) => (
                  <div key={v.vendor} className="border border-[#3e4850] bg-[#1d2024] p-3">
                    <div className="truncate font-semibold text-[#e1e2e8]">{v.category}</div>
                    <span
                      className={`mt-1 inline-block border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        v.configured
                          ? "border-[#4fdbc8]/50 bg-[#4fdbc8]/10 text-[#4fdbc8]"
                          : "border-[#e0b252]/50 bg-[#e0b252]/10 text-[#e0b252]"
                      }`}
                    >
                      {v.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* SRFax HIPAA eFax Config */}
                {auditVerify && (
                <div className="pca-surface flex items-center justify-between rounded-2xl p-4 text-xs">
                  <div>
                    <p className="font-semibold" style={{ color: "var(--pca-ink)" }}>Audit Hash-Chain Verification</p>
                    <p className="mt-0.5 font-mono text-[11px]" style={{ color: "var(--pca-muted)" }}>
                      {JSON.stringify(auditVerify).slice(0, 180)}
                    </p>
                  </div>
                  <StatusPill tone={auditVerify.valid === false ? "danger" : "success"} dot>
                    {String(auditVerify.status ?? (auditVerify.valid === false ? "INVALID" : "VERIFIED"))}
                  </StatusPill>
                </div>
              )}

              <section className="border border-[#3e4850] bg-[#1d2024]">
                  <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
                    <div className="flex items-center gap-2 font-semibold text-[#e1e2e8]">
                      <Printer className="h-4 w-4 text-[#4fdbc8]" />
                      SRFax HIPAA eFax Configuration
                    </div>
                    <span className="border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#4fdbc8]">
                      eFax
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 p-4">
                    <input
                      value={cfg.srfax_access_id || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, srfax_access_id: e.target.value }))}
                      placeholder="SRFax Access ID"
                      className={INPUT_CLS}
                    />
                    <input
                      type="password"
                      value={cfg.srfax_access_pwd || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, srfax_access_pwd: e.target.value }))}
                      placeholder="SRFax Access Password"
                      className={INPUT_CLS}
                    />
                    <input
                      value={cfg.srfax_caller_id || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, srfax_caller_id: e.target.value }))}
                      placeholder="Outbound Fax Caller ID"
                      className={INPUT_CLS}
                    />
                    <input
                      value={cfg.srfax_sender_email || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, srfax_sender_email: e.target.value }))}
                      placeholder="SRFax Authorized Sender Email"
                      className={INPUT_CLS}
                    />
                  </div>
                </section>

                {/* HIPAA SMTP Email Config */}
                {auditVerify && (
                <div className="pca-surface flex items-center justify-between rounded-2xl p-4 text-xs">
                  <div>
                    <p className="font-semibold" style={{ color: "var(--pca-ink)" }}>Audit Hash-Chain Verification</p>
                    <p className="mt-0.5 font-mono text-[11px]" style={{ color: "var(--pca-muted)" }}>
                      {JSON.stringify(auditVerify).slice(0, 180)}
                    </p>
                  </div>
                  <StatusPill tone={auditVerify.valid === false ? "danger" : "success"} dot>
                    {String(auditVerify.status ?? (auditVerify.valid === false ? "INVALID" : "VERIFIED"))}
                  </StatusPill>
                </div>
              )}

              <section className="border border-[#3e4850] bg-[#1d2024]">
                  <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
                    <span className="flex items-center gap-2 font-semibold text-[#e1e2e8]">
                      <Mail className="h-4 w-4 text-[#7bd0ff]" />
                      HIPAA Email (SMTP / TLS 1.3) Configuration
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.testSmtpGateway({
                            host: cfg.smtp_host || "smtp.office365.com",
                            port: Number(cfg.smtp_port) || 587,
                          });
                          setSmtpResult(res);
                          const ok = /ok|success|connected|ready/i.test(String(res.status ?? ""));
                          pushToast(`SMTP check: ${res.status}`, ok ? "success" : "error");
                        } catch (err) {
                          pushToast(`SMTP check failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                        }
                      }}
                      className="border border-[#3e4850] bg-[#272a2f] px-2.5 py-1 font-mono text-[11px] text-[#7bd0ff] hover:border-[#7bd0ff]/60"
                    >
                      Test SMTP
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 p-4">
                    <input
                      value={cfg.smtp_host || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, smtp_host: e.target.value }))}
                      placeholder="SMTP Host (e.g. smtp.office365.com)"
                      className={INPUT_CLS}
                    />
                    <input
                      type="number"
                      value={cfg.smtp_port || 587}
                      onChange={(e) => setCfg((c) => ({ ...c, smtp_port: Number(e.target.value) }))}
                      placeholder="Port (587)"
                      className={INPUT_CLS}
                    />
                    <input
                      value={cfg.smtp_user || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, smtp_user: e.target.value }))}
                      placeholder="SMTP Username"
                      className={INPUT_CLS}
                    />
                    <input
                      type="password"
                      value={cfg.smtp_pass || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, smtp_pass: e.target.value }))}
                      placeholder="SMTP App Password"
                      className={INPUT_CLS}
                    />
                  </div>
                  {smtpResult && (
                    <p className="border-t border-[#3e4850] px-4 py-2 font-mono text-[10px] text-[#4fdbc8]">
                      {smtpResult.status} · {smtpResult.cipher} · {smtpResult.latency_ms}ms
                    </p>
                  )}
                </section>

                {/* VoIP / SIP Trunk Config */}
                {auditVerify && (
                <div className="pca-surface flex items-center justify-between rounded-2xl p-4 text-xs">
                  <div>
                    <p className="font-semibold" style={{ color: "var(--pca-ink)" }}>Audit Hash-Chain Verification</p>
                    <p className="mt-0.5 font-mono text-[11px]" style={{ color: "var(--pca-muted)" }}>
                      {JSON.stringify(auditVerify).slice(0, 180)}
                    </p>
                  </div>
                  <StatusPill tone={auditVerify.valid === false ? "danger" : "success"} dot>
                    {String(auditVerify.status ?? (auditVerify.valid === false ? "INVALID" : "VERIFIED"))}
                  </StatusPill>
                </div>
              )}

              <section className="border border-[#3e4850] bg-[#1d2024]">
                  <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
                    <span className="flex items-center gap-2 font-semibold text-[#e1e2e8]">
                      <PhoneCall className="h-4 w-4 text-[#4fdbc8]" />
                      Agency VoIP / SIP Trunk &amp; SMS (Twilio)
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.testVoipGateway({
                            sip_domain: cfg.voip_sip_domain || "lakeshorecare.pstn.twilio.com",
                          });
                          setVoipResult(res);
                          const ok = /ok|success|connected|registered|ready/i.test(String(res.status ?? ""));
                          pushToast(`SIP Trunk check: ${res.status}`, ok ? "success" : "error");
                        } catch (err) {
                          pushToast(`SIP check failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                        }
                      }}
                      className="border border-[#3e4850] bg-[#272a2f] px-2.5 py-1 font-mono text-[11px] text-[#4fdbc8] hover:border-[#4fdbc8]/60"
                    >
                      Test SIP Trunk
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 p-4">
                    <input
                      value={cfg.voip_sip_domain || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, voip_sip_domain: e.target.value }))}
                      placeholder="SIP Domain"
                      className={INPUT_CLS}
                    />
                    <input
                      value={cfg.voip_caller_id || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, voip_caller_id: e.target.value }))}
                      placeholder="Agency Caller ID (+1414...)"
                      className={INPUT_CLS}
                    />
                    <input
                      value={cfg.voip_account_sid || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, voip_account_sid: e.target.value }))}
                      placeholder="Twilio Account SID"
                      className={INPUT_CLS}
                    />
                    <input
                      type="password"
                      value={cfg.voip_auth_token || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, voip_auth_token: e.target.value }))}
                      placeholder="Twilio Auth Token"
                      className={INPUT_CLS}
                    />
                  </div>
                  {voipResult && (
                    <p className="border-t border-[#3e4850] px-4 py-2 font-mono text-[10px] text-[#4fdbc8]">
                      {voipResult.status} · RTT {voipResult.rtt_ms}ms · Loss {voipResult.packet_loss_pct}%
                    </p>
                  )}
                </section>

                {/* Wisconsin ForwardHealth 837P/835 & Sandata EVV Config */}
                {auditVerify && (
                <div className="pca-surface flex items-center justify-between rounded-2xl p-4 text-xs">
                  <div>
                    <p className="font-semibold" style={{ color: "var(--pca-ink)" }}>Audit Hash-Chain Verification</p>
                    <p className="mt-0.5 font-mono text-[11px]" style={{ color: "var(--pca-muted)" }}>
                      {JSON.stringify(auditVerify).slice(0, 180)}
                    </p>
                  </div>
                  <StatusPill tone={auditVerify.valid === false ? "danger" : "success"} dot>
                    {String(auditVerify.status ?? (auditVerify.valid === false ? "INVALID" : "VERIFIED"))}
                  </StatusPill>
                </div>
              )}

              <section className="border border-[#3e4850] bg-[#1d2024]">
                  <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
                    <span className="flex items-center gap-2 font-semibold text-[#e1e2e8]">
                      <Settings className="h-4 w-4 text-[#7bd0ff]" />
                      Wisconsin ForwardHealth Billing (837P / 835 / 270-271) &amp; Sandata EVV
                    </span>
                    <span className="border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#7bd0ff]">
                      {cfg.forwardhealth_mode || "TEST"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 p-4">
                    <input
                      value={cfg.forwardhealth_trading_partner_id || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, forwardhealth_trading_partner_id: e.target.value }))}
                      placeholder="ForwardHealth Trading Partner ID"
                      className={INPUT_CLS}
                    />
                    <input
                      value={cfg.forwardhealth_submitter_id || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, forwardhealth_submitter_id: e.target.value }))}
                      placeholder="837P Submitter ID (ISA06)"
                      className={INPUT_CLS}
                    />
                    <input
                      value={cfg.forwardhealth_billing_npi || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, forwardhealth_billing_npi: e.target.value }))}
                      placeholder="Billing Provider NPI"
                      className={`${INPUT_CLS} font-mono`}
                    />
                    <select
                      value={cfg.forwardhealth_mode || "TEST"}
                      onChange={(e) => setCfg((c) => ({ ...c, forwardhealth_mode: e.target.value }))}
                      className={INPUT_CLS}
                    >
                      <option value="TEST">ForwardHealth ISA15: TEST (T)</option>
                      <option value="PRODUCTION">ForwardHealth ISA15: PRODUCTION (P)</option>
                    </select>
                    <input
                      value={cfg.sandata_account || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, sandata_account: e.target.value }))}
                      placeholder="Sandata Alt-EVV Account ID"
                      className={INPUT_CLS}
                    />
                    <input
                      value={cfg.sandata_username || ""}
                      onChange={(e) => setCfg((c) => ({ ...c, sandata_username: e.target.value }))}
                      placeholder="Sandata API Username"
                      className={INPUT_CLS}
                    />
                  </div>
                </section>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 bg-[#7bd0ff] px-5 py-2.5 font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
                >
                  <Save className="h-4 w-4" />
                  Save All Integration &amp; ForwardHealth Settings
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: Agency Profile & Branches */}
          {tab === "settings" && (
            <form onSubmit={handleSaveProfile} className="border border-[#3e4850] bg-[#1d2024] text-xs">
              <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-5 py-3.5">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-[#e1e2e8]">
                    <Building2 className="h-4 w-4 text-[#7bd0ff]" />
                    Agency Legal Profile &amp; HIPAA Session Controls
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#bec8d2]">
                    Primary Wisconsin DHS 105.17 entity registration and Medicaid billing credentials.
                  </p>
                </div>
                <span className="border border-[#4fdbc8] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#4fdbc8]">
                  VERIFIED ENTITY
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">Legal Name</span>
                  <input value={profile.legal_name || ""} onChange={(e) => setProfile((p) => ({ ...p, legal_name: e.target.value }))} placeholder="Legal Name" className={INPUT_CLS} />
                </label>
                <label className="space-y-1.5">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">DBA Name</span>
                  <input value={profile.dba_name || ""} onChange={(e) => setProfile((p) => ({ ...p, dba_name: e.target.value }))} placeholder="DBA Name" className={INPUT_CLS} />
                </label>
                <label className="space-y-1.5">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">Type 2 Org NPI</span>
                  <input value={profile.npi || ""} onChange={(e) => setProfile((p) => ({ ...p, npi: e.target.value }))} placeholder="Agency NPI (10-digit)" className={`${INPUT_CLS} font-mono tabular-nums`} />
                </label>
                <label className="space-y-1.5">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">Federal EIN / Tax ID</span>
                  <input value={profile.ein_tax_id || ""} onChange={(e) => setProfile((p) => ({ ...p, ein_tax_id: e.target.value }))} placeholder="Federal EIN / Tax ID" className={`${INPUT_CLS} font-mono tabular-nums`} />
                </label>
                <label className="space-y-1.5">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">WI Medicaid Provider #</span>
                  <input value={profile.medicaid_provider_id || ""} onChange={(e) => setProfile((p) => ({ ...p, medicaid_provider_id: e.target.value }))} placeholder="WI Medicaid Provider ID" className={`${INPUT_CLS} font-mono tabular-nums`} />
                </label>
                <label className="space-y-1.5">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">Taxonomy Code</span>
                  <input value={profile.taxonomy_code || ""} onChange={(e) => setProfile((p) => ({ ...p, taxonomy_code: e.target.value }))} placeholder="Taxonomy Code (253Z00000X)" className={`${INPUT_CLS} font-mono`} />
                </label>
                <div className="space-y-1.5 sm:col-span-2">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">Agency Address</span>
                  <AddressAutocompleteInput
                    value={profile.address || ""}
                    onChange={(val) => setProfile((p) => ({ ...p, address: val }))}
                    placeholder="Primary Office Address (Auto-fill)"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-[#3e4850] bg-[#191c20] px-5 py-3">
                <span className="font-mono text-[10px] text-[#88929b]">
                  Idle timeout: {profile.idle_timeout_minutes ?? 15}m · Ed25519 session seal
                </span>
                <button type="submit" className="inline-flex items-center gap-1.5 bg-[#7bd0ff] px-5 py-2 font-semibold text-[#00354a] hover:bg-[#a7e0ff]">
                  <Save className="h-3.5 w-3.5" />
                  Save Agency Profile
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: RBAC Users & Roles */}
          {tab === "users" && (
            <div className="grid grid-cols-1 gap-5 text-xs lg:grid-cols-3">
              <section className="border border-[#3e4850] bg-[#1d2024] lg:col-span-2">
                <div className="flex items-center gap-2 border-b border-[#3e4850] bg-[#191c20] px-4 py-3 text-sm font-semibold text-[#e1e2e8]">
                  <Users className="h-4 w-4 text-[#7bd0ff]" />
                  Agency Users &amp; Role-Based Access Control (RBAC)
                </div>
                <div className="divide-y divide-[#3e4850]">
                  {users.map((u) => (
                    <div key={u.id} className="flex items-center justify-between p-3">
                      <div>
                        <p className="font-semibold text-[#e1e2e8]">{u.name}</p>
                        <p className="text-[11px] text-[#88929b]">{u.email}</p>
                      </div>
                      <span className="border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#7bd0ff]">
                        {u.role}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="border border-[#3e4850] bg-[#1d2024] p-5">
                <p className="text-xs leading-relaxed text-[#bec8d2]">
                  Agency users are provisioned by Auth0 on first sign-in (Google, GitHub, or
                  email) with the role requested at sign-in; they appear in the roster above
                  once they have signed in.
                </p>
              </section>
            </div>
          )}

          {/* TAB 4: HIPAA Audit Logs & Backups */}
          {tab === "audit" && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#1d2024] p-4">
                <div className="flex items-center gap-3">
                  <Database className="h-4 w-4 text-[#7bd0ff]" />
                  <span className="text-[#e1e2e8]">
                    Clients: <strong className="font-mono tabular-nums">{stats?.active_clients ?? 0}</strong> · EVV Shifts: <strong className="font-mono tabular-nums">{stats?.total_evv_shifts ?? 0}</strong> · Vault Docs: <strong className="font-mono tabular-nums">{stats?.vault_documents_sealed ?? 0}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await api.triggerSystemBackup();
                    pushToast(`SQLite backup saved: ${res.backup_path || "OK"}`, "success");
                  }}
                  className="inline-flex items-center gap-1.5 border border-[#4fdbc8] bg-[#4fdbc8]/10 px-3.5 py-2 font-semibold text-[#4fdbc8] hover:bg-[#4fdbc8]/20"
                >
                  <DownloadCloud className="h-3.5 w-3.5" />
                  Trigger SQLite Backup
                </button>
              </div>

              {auditVerify && (
                <div className="pca-surface flex items-center justify-between rounded-2xl p-4 text-xs">
                  <div>
                    <p className="font-semibold" style={{ color: "var(--pca-ink)" }}>Audit Hash-Chain Verification</p>
                    <p className="mt-0.5 font-mono text-[11px]" style={{ color: "var(--pca-muted)" }}>
                      {JSON.stringify(auditVerify).slice(0, 180)}
                    </p>
                  </div>
                  <StatusPill tone={auditVerify.valid === false ? "danger" : "success"} dot>
                    {String(auditVerify.status ?? (auditVerify.valid === false ? "INVALID" : "VERIFIED"))}
                  </StatusPill>
                </div>
              )}

              <section className="border border-[#3e4850] bg-[#1d2024]">
                <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-[#4fdbc8]" />
                    <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                      MongoDB Atlas · Durable System of Record
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1 border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#4fdbc8]">
                    <ShieldCheck className="h-3 w-3" />
                    {mirror?.connected ? "CONNECTED" : "NOT CONFIGURED"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="font-mono text-[11px] text-[#bec8d2]">
                    {mongoStatus?.connected || mirror?.connected
                      ? `${mongoStatus?.total_documents ?? Object.keys(mirror?.tables ?? {}).length} docs/tables · ${mongoStatus?.database ?? "Atlas"} · last sync ${String(mirror?.synced_at ?? "live").slice(0, 19)}`
                      : "Set MONGODB_URI to enable durable persistence."}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.verifyAuditLogChain();
                          setAuditVerify(res);
                          pushToast(`Audit hash chain: ${res.status ?? "VERIFIED"}`, "success");
                        } catch (err) {
                          pushToast(`Verify failed: ${String(err)}`, "error");
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold"
                      style={{ borderColor: "var(--pca-teal)", color: "var(--pca-teal)" }}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verify Audit Chain
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMirrorNow()}
                      disabled={mirrorBusy}
                      className="inline-flex items-center gap-1.5 border border-[#7bd0ff] bg-[#7bd0ff]/10 px-3 py-1.5 font-semibold text-[#7bd0ff] hover:bg-[#7bd0ff]/20 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${mirrorBusy ? "animate-spin" : ""}`} />
                      Run Mirror
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRestoreFromMongo()}
                      disabled={mirrorBusy}
                      className="inline-flex items-center gap-1.5 border border-[#ffb4ab] bg-[#ffb4ab]/10 px-3 py-1.5 font-semibold text-[#ffb4ab] hover:bg-[#ffb4ab]/20 disabled:opacity-50"
                    >
                      <DownloadCloud className="h-3.5 w-3.5" />
                      Restore
                    </button>
                  </div>
                </div>
              </section>

              {auditVerify && (
                <div className="pca-surface flex items-center justify-between rounded-2xl p-4 text-xs">
                  <div>
                    <p className="font-semibold" style={{ color: "var(--pca-ink)" }}>Audit Hash-Chain Verification</p>
                    <p className="mt-0.5 font-mono text-[11px]" style={{ color: "var(--pca-muted)" }}>
                      {JSON.stringify(auditVerify).slice(0, 180)}
                    </p>
                  </div>
                  <StatusPill tone={auditVerify.valid === false ? "danger" : "success"} dot>
                    {String(auditVerify.status ?? (auditVerify.valid === false ? "INVALID" : "VERIFIED"))}
                  </StatusPill>
                </div>
              )}

              <section className="border border-[#3e4850] bg-[#1d2024]">
                <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <ScrollText className="h-4 w-4 text-[#7bd0ff]" />
                    <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                      Immutable HIPAA User-Action &amp; API Audit Ledger ({auditLogs.length})
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1 border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#4fdbc8]">
                    <ShieldCheck className="h-3 w-3" />
                    45 CFR § 164.312(b)
                  </span>
                </div>
                <div className="max-h-96 overflow-auto">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-[#3e4850] bg-[#191c20] font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
                        <th className="px-3 py-2 font-medium">Timestamp</th>
                        <th className="px-3 py-2 font-medium">Actor</th>
                        <th className="px-3 py-2 font-medium">Action</th>
                        <th className="px-3 py-2 font-medium">Resource</th>
                        <th className="px-3 py-2 font-medium">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#3e4850]">
                      {auditLogs.map((log, idx) => (
                        <tr key={log.id || idx} className="transition-colors hover:bg-[#272a2f]">
                          <td className="px-3 py-2 font-mono text-[10px] tabular-nums text-[#88929b]">
                            {String(log.timestamp || "").slice(0, 19)}
                          </td>
                          <td className="px-3 py-2 font-medium text-[#e1e2e8]">{log.actor}</td>
                          <td className="px-3 py-2">
                            <span className="border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#7bd0ff]">
                              {log.action}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-[10px] text-[#bec8d2]">
                            {log.resource_type}: {log.resource_id}
                          </td>
                          <td className="max-w-xs truncate px-3 py-2 font-mono text-[10px] text-[#88929b]">
                            {log.details_json}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {tab === "agents" && (
            <div className="space-y-4 text-xs">
              {agentsError ? (
                <EmptyState
                  icon={<Database className="h-5 w-5" />}
                  title="MongoDB Atlas Persistent Agents Offline"
                  description={`${agentsError} Configure MONGODB_URI to manage persistent agent sessions and memory documents.`}
                />
              ) : (
                <>
                  <div className="pca-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      {agents.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setSelectedAgentId(String(a.id))}
                          className="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
                          style={
                            selectedAgentId === a.id
                              ? { backgroundColor: "var(--pca-accent)", color: "#ffffff" }
                              : { backgroundColor: "var(--pca-inset)", color: "var(--pca-muted)" }
                          }
                        >
                          {a.name ?? a.id} ({a.memories_count ?? 0})
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={!selectedAgentId}
                      onClick={() => setMemoryModalOpen(true)}
                      className="rounded-full px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                      style={{ backgroundColor: "var(--pca-teal)" }}
                    >
                      + Add Context Memory
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <section className="pca-surface rounded-2xl p-5">
                      <h3 className="mb-3 text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
                        Context Memories ({agentMemories.length})
                      </h3>
                      {agentMemories.length === 0 ? (
                        <EmptyState title="No context memories" description="Add a policy, clinical note, or preference memory for this agent." />
                      ) : (
                        <div className="space-y-2.5">
                          {agentMemories.map((m) => (
                            <div key={m.id} className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}>
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-semibold" style={{ color: "var(--pca-ink)" }}>{m.title}</p>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.deleteAgentContext(selectedAgentId, String(m.id));
                                    pushToast("Deleted memory document", "info");
                                    void loadAgentDetails(selectedAgentId);
                                  }}
                                  className="text-[11px] font-medium"
                                  style={{ color: "var(--pca-danger)" }}
                                >
                                  Delete
                                </button>
                              </div>
                              <p className="mt-1" style={{ color: "var(--pca-muted)" }}>{m.content}</p>
                              <div className="mt-2 flex gap-1.5">
                                <StatusPill tone="info">{m.category}</StatusPill>
                                <StatusPill tone="neutral">{m.client_scope}</StatusPill>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="pca-surface rounded-2xl p-5">
                      <h3 className="mb-3 text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
                        Persistent Sessions ({agentSessions.length})
                      </h3>
                      {agentSessions.length === 0 ? (
                        <EmptyState title="No sessions recorded" description="Sessions appear once Nurse Rachel conversations are persisted." />
                      ) : (
                        <div className="space-y-2">
                          {agentSessions.map((s) => (
                            <button
                              key={s.session_id}
                              type="button"
                              onClick={async () => {
                                try {
                                  const detail = await api.getAgentSession(selectedAgentId, String(s.session_id));
                                  setSessionDrawer({ sessionId: String(s.session_id), messages: detail.messages ?? [] });
                                } catch (err) {
                                  pushToast(`Could not load session: ${String(err)}`, "error");
                                }
                              }}
                              className="flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left hover:bg-[var(--pca-hover)]"
                              style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
                            >
                              <span className="truncate font-mono text-[11px] font-medium" style={{ color: "var(--pca-ink)" }}>
                                {s.session_id}
                              </span>
                              <span className="text-[11px] font-semibold" style={{ color: "var(--pca-accent)" }}>Inspect →</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Window Pop-Up: Add Context Memory */}
      <ModalDialog
        open={memoryModalOpen}
        onClose={() => setMemoryModalOpen(false)}
        eyebrow="Persistent Agent Memory"
        title="Add Context Memory"
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setMemoryModalOpen(false)} className="rounded-full border px-4 py-1.5 text-xs font-medium" style={{ borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" }}>
              Cancel
            </button>
            <button
              type="submit"
              form="add-memory-form"
              className="rounded-full px-5 py-1.5 text-xs font-semibold text-white"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              Save Memory
            </button>
          </>
        }
      >
        <form
          id="add-memory-form"
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api.createAgentContext(selectedAgentId, memForm);
              pushToast("Saved persistent context memory", "success");
              setMemoryModalOpen(false);
              setMemForm({ title: "", content: "", category: "clinical_note", importance: "normal", client_scope: "ALL" });
              void loadAgentDetails(selectedAgentId);
            } catch (err) {
              pushToast(`Save failed: ${String(err)}`, "error");
            }
          }}
        >
          <input required className="pca-input" placeholder="Memory title" value={memForm.title} onChange={(e) => setMemForm((f) => ({ ...f, title: e.target.value }))} />
          <textarea required rows={4} className="pca-input" placeholder="Clinical policy, preference, or supervisory note…" value={memForm.content} onChange={(e) => setMemForm((f) => ({ ...f, content: e.target.value }))} />
          <div className="grid grid-cols-2 gap-2">
            <select className="pca-input" value={memForm.category} onChange={(e) => setMemForm((f) => ({ ...f, category: e.target.value }))}>
              <option value="clinical_note">clinical_note</option>
              <option value="policy">policy</option>
              <option value="supervisory_watch">supervisory_watch</option>
              <option value="safety_reminder">safety_reminder</option>
              <option value="preference">preference</option>
            </select>
            <input className="pca-input" placeholder="Client scope (ALL)" value={memForm.client_scope} onChange={(e) => setMemForm((f) => ({ ...f, client_scope: e.target.value }))} />
          </div>
        </form>
      </ModalDialog>

      {/* Slide-Out Drawer: Agent Session Inspector */}
      <SlideOverDrawer
        open={Boolean(sessionDrawer)}
        onClose={() => setSessionDrawer(null)}
        eyebrow="Persistent Agent Session"
        title={sessionDrawer?.sessionId ?? "Session"}
        size="md"
      >
        <div className="space-y-3">
          {(sessionDrawer?.messages ?? []).length === 0 ? (
            <EmptyState title="No messages in session" />
          ) : (
            (sessionDrawer?.messages ?? []).map((m, i) => (
              <div key={i} className="rounded-xl border p-3.5 text-xs" style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}>
                <StatusPill tone={m.role === "assistant" ? "info" : "neutral"}>{m.role ?? "msg"}</StatusPill>
                <p className="mt-2 whitespace-pre-wrap leading-relaxed" style={{ color: "var(--pca-ink)" }}>
                  {m.content ?? JSON.stringify(m)}
                </p>
              </div>
            ))
          )}
        </div>
      </SlideOverDrawer>
    </div>
  );
}
