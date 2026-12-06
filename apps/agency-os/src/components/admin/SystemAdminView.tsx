import {
  Building2,
  Database,
  DownloadCloud,
  KeyRound,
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
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

export default function SystemAdminView() {
  const { pushToast } = useAgencyStore();
  const [tab, setTab] = useState<"settings" | "integrations" | "users" | "audit">("integrations");
  const [stats, setStats] = useState<Record<string, any> | null>(null);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, any>>>([]);
  const [users, setUsers] = useState<Array<Record<string, any>>>([]);
  const [readiness, setReadiness] = useState<Array<Record<string, any>>>([]);
  const [smtpResult, setSmtpResult] = useState<Record<string, any> | null>(null);
  const [voipResult, setVoipResult] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);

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

  // New RBAC user
  const [newUser, setNewUser] = useState({
    name: "",
    email: "",
    role: "RN_SUPERVISOR",
    password: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [st, logs, settings, usr] = await Promise.all([
        api.getSystemStats().catch(() => null),
        api.getSystemAuditLogs(100).catch(() => ({ logs: [] }) as Record<string, any>),
        api.getAgencySettings().catch(() => null),
        api.listAuthUsers().catch(() => ({ users: [] })),
      ]);
      setStats(st);
      setAuditLogs(logs.logs ?? logs.audit_logs ?? []);
      setUsers(usr.users ?? []);
      if (settings?.profile) setProfile((p) => ({ ...p, ...settings.profile }));
      if (settings?.integrations) setCfg((c) => ({ ...c, ...settings.integrations }));
      if (settings?.vendor_readiness) setReadiness(settings.vendor_readiness);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    await api.updateAgencyProfile(profile);
    pushToast("Agency Profile & Branch settings saved to SQLite.", "success");
    await loadAll();
  }

  async function handleSaveIntegrations(e: React.FormEvent) {
    e.preventDefault();
    await api.updateIntegrationsConfig(cfg);
    pushToast("Saved SRFax, Email SMTP, VoIP SIP, Sandata EVV & ForwardHealth Billing settings.", "success");
    await loadAll();
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (!newUser.email.trim() || !newUser.password.trim()) return;
    await api.createAuthUser(newUser);
    setNewUser({ name: "", email: "", role: "RN_SUPERVISOR", password: "" });
    pushToast("Created RBAC agency user account.", "success");
    await loadAll();
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            System Administration · Integrations, ForwardHealth Billing & HIPAA Audit
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
            Agency Settings, Comms Config, RBAC & Audit Logs
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1 rounded-xl bg-[#101820] p-1 ring-1 ring-slate-400/15">
            {(
              [
                { id: "integrations", label: "SRFax, Email, VoIP & ForwardHealth" },
                { id: "settings", label: "Agency Profile" },
                { id: "users", label: `RBAC Users (${users.length})` },
                { id: "audit", label: `HIPAA Audit (${auditLogs.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  tab === t.id ? "bg-sky-500 text-slate-950" : "text-slate-400 hover:text-slate-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="rounded-xl bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-sky-400" : ""}`} />
          </button>
        </div>
      </div>

      {/* TAB 1: SRFax, Email SMTP, VoIP SIP, Sandata EVV & ForwardHealth Billing Settings */}
      {tab === "integrations" && (
        <form onSubmit={handleSaveIntegrations} className="space-y-4 text-xs">
          {/* Vendor Readiness Bar */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {readiness.map((v) => (
              <div key={v.vendor} className="rounded-xl border border-slate-400/15 bg-[#101820] p-3">
                <div className="truncate font-semibold text-slate-200">{v.category}</div>
                <span
                  className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    v.configured
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {v.status}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* SRFax HIPAA eFax Config */}
            <section className="space-y-2.5 rounded-2xl border border-slate-400/15 bg-[#101820] p-4">
              <div className="flex items-center gap-2 font-bold text-slate-100">
                <Printer className="h-4 w-4 text-emerald-400" />
                SRFax HIPAA eFax Configuration
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={cfg.srfax_access_id || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, srfax_access_id: e.target.value }))}
                  placeholder="SRFax Access ID"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  type="password"
                  value={cfg.srfax_access_pwd || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, srfax_access_pwd: e.target.value }))}
                  placeholder="SRFax Access Password"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  value={cfg.srfax_caller_id || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, srfax_caller_id: e.target.value }))}
                  placeholder="Outbound Fax Caller ID"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  value={cfg.srfax_sender_email || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, srfax_sender_email: e.target.value }))}
                  placeholder="SRFax Authorized Sender Email"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
              </div>
            </section>

            {/* HIPAA SMTP Email Config */}
            <section className="space-y-2.5 rounded-2xl border border-slate-400/15 bg-[#101820] p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-bold text-slate-100">
                  <Mail className="h-4 w-4 text-sky-400" />
                  HIPAA Email (SMTP / TLS 1.3) Configuration
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await api.testSmtpGateway({
                      host: cfg.smtp_host || "smtp.office365.com",
                      port: Number(cfg.smtp_port) || 587,
                    });
                    setSmtpResult(res);
                    pushToast(`SMTP check: ${res.status}`, "success");
                  }}
                  className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-slate-700"
                >
                  Test SMTP
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={cfg.smtp_host || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, smtp_host: e.target.value }))}
                  placeholder="SMTP Host (e.g. smtp.office365.com)"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  type="number"
                  value={cfg.smtp_port || 587}
                  onChange={(e) => setCfg((c) => ({ ...c, smtp_port: Number(e.target.value) }))}
                  placeholder="Port (587)"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  value={cfg.smtp_user || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, smtp_user: e.target.value }))}
                  placeholder="SMTP Username"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  type="password"
                  value={cfg.smtp_pass || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, smtp_pass: e.target.value }))}
                  placeholder="SMTP App Password"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
              </div>
              {smtpResult && (
                <p className="font-mono text-[10px] text-emerald-300">
                  {smtpResult.status} · {smtpResult.cipher} · {smtpResult.latency_ms}ms
                </p>
              )}
            </section>

            {/* VoIP / SIP Trunk Config */}
            <section className="space-y-2.5 rounded-2xl border border-slate-400/15 bg-[#101820] p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-bold text-slate-100">
                  <PhoneCall className="h-4 w-4 text-emerald-400" />
                  Agency VoIP / SIP Trunk & SMS (Twilio)
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await api.testVoipGateway({
                      sip_domain: cfg.voip_sip_domain || "lakeshorecare.pstn.twilio.com",
                    });
                    setVoipResult(res);
                    pushToast(`SIP Trunk check: ${res.status}`, "success");
                  }}
                  className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-slate-700"
                >
                  Test SIP Trunk
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={cfg.voip_sip_domain || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, voip_sip_domain: e.target.value }))}
                  placeholder="SIP Domain"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  value={cfg.voip_caller_id || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, voip_caller_id: e.target.value }))}
                  placeholder="Agency Caller ID (+1414...)"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  value={cfg.voip_account_sid || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, voip_account_sid: e.target.value }))}
                  placeholder="Twilio Account SID"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  type="password"
                  value={cfg.voip_auth_token || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, voip_auth_token: e.target.value }))}
                  placeholder="Twilio Auth Token"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
              </div>
              {voipResult && (
                <p className="font-mono text-[10px] text-emerald-300">
                  {voipResult.status} · RTT {voipResult.rtt_ms}ms · Loss {voipResult.packet_loss_pct}%
                </p>
              )}
            </section>

            {/* Wisconsin ForwardHealth 837P/835 & Sandata EVV Config */}
            <section className="space-y-2.5 rounded-2xl border border-sky-500/25 bg-[#101820] p-4">
              <div className="flex items-center gap-2 font-bold text-sky-300">
                <Settings className="h-4 w-4" />
                Wisconsin ForwardHealth Billing (837P / 835 / 270-271) & Sandata EVV
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={cfg.forwardhealth_trading_partner_id || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, forwardhealth_trading_partner_id: e.target.value }))}
                  placeholder="ForwardHealth Trading Partner ID"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  value={cfg.forwardhealth_submitter_id || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, forwardhealth_submitter_id: e.target.value }))}
                  placeholder="837P Submitter ID (ISA06)"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  value={cfg.forwardhealth_billing_npi || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, forwardhealth_billing_npi: e.target.value }))}
                  placeholder="Billing Provider NPI"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 font-mono text-slate-100"
                />
                <select
                  value={cfg.forwardhealth_mode || "TEST"}
                  onChange={(e) => setCfg((c) => ({ ...c, forwardhealth_mode: e.target.value }))}
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                >
                  <option value="TEST">ForwardHealth ISA15: TEST (T)</option>
                  <option value="PRODUCTION">ForwardHealth ISA15: PRODUCTION (P)</option>
                </select>
                <input
                  value={cfg.sandata_account || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, sandata_account: e.target.value }))}
                  placeholder="Sandata Alt-EVV Account ID"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  value={cfg.sandata_username || ""}
                  onChange={(e) => setCfg((c) => ({ ...c, sandata_username: e.target.value }))}
                  placeholder="Sandata API Username"
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
              </div>
            </section>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-5 py-2.5 font-semibold text-slate-950 hover:bg-sky-400"
            >
              <Save className="h-4 w-4" />
              Save All Integration & ForwardHealth Settings
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: Agency Profile & Branches */}
      {tab === "settings" && (
        <form
          onSubmit={handleSaveProfile}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs sm:grid-cols-2"
        >
          <div className="sm:col-span-2 flex items-center gap-2 text-sm font-bold text-slate-100">
            <Building2 className="h-4 w-4 text-sky-400" />
            Agency Legal Profile & HIPAA Session Controls
          </div>
          <input value={profile.legal_name || ""} onChange={(e) => setProfile((p) => ({ ...p, legal_name: e.target.value }))} placeholder="Legal Name" className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100" />
          <input value={profile.dba_name || ""} onChange={(e) => setProfile((p) => ({ ...p, dba_name: e.target.value }))} placeholder="DBA Name" className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100" />
          <input value={profile.npi || ""} onChange={(e) => setProfile((p) => ({ ...p, npi: e.target.value }))} placeholder="Agency NPI (10-digit)" className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 font-mono text-slate-100" />
          <input value={profile.ein_tax_id || ""} onChange={(e) => setProfile((p) => ({ ...p, ein_tax_id: e.target.value }))} placeholder="Federal EIN / Tax ID" className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 font-mono text-slate-100" />
          <input value={profile.medicaid_provider_id || ""} onChange={(e) => setProfile((p) => ({ ...p, medicaid_provider_id: e.target.value }))} placeholder="WI Medicaid Provider ID" className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 font-mono text-slate-100" />
          <input value={profile.taxonomy_code || ""} onChange={(e) => setProfile((p) => ({ ...p, taxonomy_code: e.target.value }))} placeholder="Taxonomy Code (253Z00000X)" className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 font-mono text-slate-100" />
          <div className="sm:col-span-2">
            <AddressAutocompleteInput
              value={profile.address || ""}
              onChange={(val) => setProfile((p) => ({ ...p, address: val }))}
              placeholder="Primary Office Address (Auto-fill)"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-5 py-2 font-semibold text-slate-950">
              <Save className="h-3.5 w-3.5" />
              Save Agency Profile
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: RBAC Users & Roles */}
      {tab === "users" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 text-xs">
          <section className="space-y-2 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 lg:col-span-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <Users className="h-4 w-4 text-sky-400" />
              Agency Users & Role-Based Access Control (RBAC)
            </div>
            {users.map((u) => (
              <div key={u.id} className="flex items-center justify-between rounded-xl bg-[#0b1117] p-3">
                <div>
                  <p className="font-semibold text-slate-100">{u.name}</p>
                  <p className="text-[11px] text-slate-400">{u.email}</p>
                </div>
                <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                  {u.role}
                </span>
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-100">
              <KeyRound className="h-4 w-4 text-emerald-400" />
              Create RBAC User
            </div>
            <form onSubmit={handleCreateUser} className="space-y-2.5">
              <input required value={newUser.name} onChange={(e) => setNewUser((u) => ({ ...u, name: e.target.value }))} placeholder="Full Name *" className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100" />
              <input required type="email" value={newUser.email} onChange={(e) => setNewUser((u) => ({ ...u, email: e.target.value }))} placeholder="Work Email *" className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100" />
              <select value={newUser.role} onChange={(e) => setNewUser((u) => ({ ...u, role: e.target.value }))} className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100">
                <option value="ADMIN">ADMIN (Full Access)</option>
                <option value="RN_SUPERVISOR">RN_SUPERVISOR</option>
                <option value="BILLING">BILLING</option>
                <option value="PCW">PCW (Field / EVV)</option>
              </select>
              <input required type="password" value={newUser.password} onChange={(e) => setNewUser((u) => ({ ...u, password: e.target.value }))} placeholder="Initial Password (min 6 chars) *" className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100" />
              <button type="submit" className="w-full rounded-xl bg-emerald-500 py-2 font-semibold text-slate-950">
                Provision User Account
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 4: HIPAA Audit Logs & Backups */}
      {tab === "audit" && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-400/15 bg-[#101820] p-4">
            <div className="flex items-center gap-3">
              <Database className="h-4 w-4 text-sky-400" />
              <span className="text-slate-200">
                Clients: <strong>{stats?.active_clients ?? 0}</strong> · EVV Shifts: <strong>{stats?.total_evv_shifts ?? 0}</strong> · Vault Docs: <strong>{stats?.vault_documents_sealed ?? 0}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                const res = await api.triggerSystemBackup();
                pushToast(`SQLite backup saved: ${res.backup_path || "OK"}`, "success");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 font-semibold text-slate-950"
            >
              <DownloadCloud className="h-3.5 w-3.5" />
              Trigger SQLite Backup
            </button>
          </div>

          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ScrollText className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-bold text-slate-100">
                  Immutable HIPAA User-Action & API Audit Ledger ({auditLogs.length})
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                45 CFR § 164.312(b)
              </span>
            </div>
            <div className="max-h-96 overflow-auto rounded-xl border border-slate-400/10 bg-[#0b1117]">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-400/15 bg-[#15202b] text-[10px] uppercase text-slate-400">
                    <th className="px-3 py-2">Timestamp</th>
                    <th className="px-3 py-2">Actor</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Resource</th>
                    <th className="px-3 py-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-400/10">
                  {auditLogs.map((log, idx) => (
                    <tr key={log.id || idx} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-mono text-[10px] text-slate-400">
                        {String(log.timestamp || "").slice(0, 19)}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-200">{log.actor}</td>
                      <td className="px-3 py-2">
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[10px] text-slate-300">
                        {log.resource_type}: {log.resource_id}
                      </td>
                      <td className="max-w-xs truncate px-3 py-2 font-mono text-[10px] text-slate-400">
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
    </div>
  );
}
