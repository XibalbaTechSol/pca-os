import {
  CheckCircle2,
  FileSignature,
  HeartPulse,
  Send,
  Smartphone,
  Stethoscope,
  WifiOff,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

const PERSONAS = [
  {
    id: "client",
    label: "Client & Family Portal",
    role: "Client / Family Representative",
    meta: "Remote consent · Secure messaging",
    initials: "CF",
    icon: HeartPulse,
  },
  {
    id: "pcw",
    label: "Field PCW Mobile",
    role: "Certified Personal Care Worker",
    meta: "Offline queue · Care plan tasks",
    initials: "PW",
    icon: Smartphone,
  },
  {
    id: "rn",
    label: "Field RN Supervisory",
    role: "Supervising RN Case Manager",
    meta: "60-day visit · Caseload oversight",
    initials: "RN",
    icon: Stethoscope,
  },
] as const;

export default function PortalsWorkspaceView() {
  const { pushToast, dashboard, openClientEhr } = useAgencyStore();
  const [tab, setTab] = useState<"client" | "pcw" | "rn">("client");

  // Client Portal
  const [clientId, setClientId] = useState("c-arthur");
  const [portalData, setPortalData] = useState<Record<string, any> | null>(null);
  const [msgSubject, setMsgSubject] = useState("Schedule Question");
  const [msgBody, setMsgBody] = useState("");
  const [consentSig, setConsentSig] = useState("Arthur Pendelton");

  // Field PCW Companion
  const [pcwShifts, setPcwShifts] = useState<Array<Record<string, any>>>([]);
  const [pcwCarePlan, setPcwCarePlan] = useState<Record<string, any> | null>(null);

  // Field RN Supervisory App
  const [rnClients, setRnClients] = useState<Array<Record<string, any>>>([]);
  const [rnNotes, setRnNotes] = useState("60-day supervisory visit completed. Care plan reviewed, PCW competency verified.");
  const [rnBp, setRnBp] = useState("124/78");

  const loadTab = useCallback(async () => {
    try {
      const [portal, shifts, cp, rnc] = await Promise.all([
        api.getClientPortalView(clientId).catch(() => null),
        api.getFieldPcwShifts().catch(() => ({ shifts: [] }) as Record<string, any>),
        api.getFieldPcwCarePlan(clientId).catch(() => null),
        api.getFieldRnClients().catch(() => ({ clients: [] }) as Record<string, any>),
      ]);
      setPortalData(portal);
      setPcwShifts(shifts.shifts ?? shifts.assigned_shifts ?? []);
      setPcwCarePlan(cp);
      setRnClients(rnc.clients ?? rnc.assigned_clients ?? []);
    } catch {
      // ignore
    }
  }, [clientId]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  async function handleClientMsg(e: React.FormEvent) {
    e.preventDefault();
    if (!msgBody.trim()) return;
    await api.clientMessageCareTeam({
      client_id: clientId,
      sender_name: portalData?.client?.name || "Client / Family",
      subject: msgSubject,
      message_text: msgBody.trim(),
    });
    setMsgBody("");
    pushToast("Client portal message delivered to agency care team.", "success");
  }

  async function handleSignConsent() {
    await api.clientSignConsent({
      client_id: clientId,
      signer_name: consentSig,
      form_id: "F-82009-CONSENT",
      signature_data: consentSig,
    });
    pushToast("Client consent signed & logged from Client Portal.", "success");
  }

  async function handleSubmitRnVisit(e: React.FormEvent) {
    e.preventDefault();
    await api.submitFieldRnSupervisory({
      client_id: clientId,
      rn_name: "Rachel Vance, RN",
      pcw_observed: "Dana Whitfield, PCW",
      pcw_competency_evaluated: true,
      care_plan_reviewed: true,
      clinical_notes: rnNotes,
      vitals_bp: rnBp,
    });
    pushToast("Field RN 60-Day Supervisory Visit submitted.", "success");
  }

  const activePersona = PERSONAS.find((p) => p.id === tab) ?? PERSONAS[0];
  const ActiveIcon = activePersona.icon;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#3e4850] pb-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#7bd0ff]">
            Companion Portals · Offline-Ready Field &amp; Family Experience
          </div>
          <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Client Portal, Field PCW &amp; Field RN Apps
          </h1>
        </div>
        <label className="flex items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">Client</span>
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-xs text-[#e1e2e8] focus:border-[#7bd0ff] focus:outline-none"
          >
            {(dashboard?.new_clients ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Persona selector rail */}
        <aside className="border border-[#3e4850] border-t-2 border-t-[#7bd0ff] bg-[#191c20] lg:col-span-4">
          <div className="border-b border-[#3e4850] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#3e4850] bg-[#1d2024]">
                <span className="font-mono text-xs font-semibold text-[#7bd0ff]">PC</span>
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  Companion Access
                </div>
                <div className="font-mono text-[11px] tabular-nums text-[#88929b]">
                  WI-PCA-44910 · Ed25519 DID
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[#3e4850]/60 pt-3 font-mono text-[11px] tabular-nums text-[#4fdbc8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-1.5 w-1.5 bg-[#4fdbc8]" />
                HIPAA 45 CFR § 164.312(d)
              </span>
              <span className="text-[#3e4850]">|</span>
              <span>mTLS 1.3</span>
            </div>
          </div>

          <div className="space-y-2 p-4">
            {PERSONAS.map((persona) => {
              const Icon = persona.icon;
              const active = tab === persona.id;
              return (
                <button
                  key={persona.id}
                  type="button"
                  onClick={() => setTab(persona.id)}
                  className={`group flex w-full items-center justify-between gap-3 border px-3.5 py-2.5 text-left transition-colors duration-150 ${
                    active
                      ? "border-[#7bd0ff] bg-[#272a2f]"
                      : "border-[#3e4850] bg-[#1d2024] hover:border-[#7bd0ff] hover:bg-[#272a2f]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#3e4850] bg-[#0b0e12]">
                      <Icon className={`h-4 w-4 ${active ? "text-[#7bd0ff]" : "text-[#bec8d2]"}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-[#e1e2e8]">
                        {persona.label}
                      </div>
                      <div className="truncate text-[11px] text-[#bec8d2]">{persona.role}</div>
                      <div className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-[#88929b]">
                        {persona.meta}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[#7bd0ff] transition-transform duration-150 group-hover:translate-x-0.5">
                    →
                  </span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-[#3e4850] bg-[#1d2024] px-4 py-3">
            <p className="text-center font-mono text-[11px] leading-relaxed text-[#88929b]">
              Protected by Ed25519 Keystore &amp; Behavioral Commitment Chain · Lakeshore Health Services LLC
            </p>
          </div>
        </aside>

        {/* Active companion workspace */}
        <section className="min-w-0 space-y-4 lg:col-span-8">
          <div className="flex items-center justify-between border border-[#3e4850] bg-[#1d2024] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <ActiveIcon className="h-4 w-4 text-[#7bd0ff]" />
              <span className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                {activePersona.label}
              </span>
              <span className="border border-[#3e4850] bg-[#191c20] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[#bec8d2]">
                {activePersona.role}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openClientEhr(clientId)}
              className="font-mono text-[11px] text-[#7bd0ff] hover:underline"
            >
              OPEN EHR →
            </button>
          </div>

          {tab === "client" && (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <section className="border border-[#3e4850] bg-[#1d2024] text-xs">
                <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
                  <h2 className="text-xs font-semibold tracking-tight text-[#e1e2e8]">Client Portal Snapshot</h2>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
                    F-82009
                  </span>
                </div>
                <div className="space-y-3 p-4">
                  <pre className="max-h-72 overflow-auto border border-[#3e4850] bg-[#0b0e12] p-3.5 font-mono text-[11px] leading-relaxed text-[#bec8d2]">
                    {portalData ? (Object.keys(portalData).length ? JSON.stringify(portalData, null, 2) : "No client portal data yet.") : "Loading client portal..."}
                  </pre>
                  <div className="space-y-2 border border-[#3e4850] bg-[#0b0e12] p-3.5">
                    <div className="flex items-center gap-1.5 font-semibold text-[#4fdbc8]">
                      <FileSignature className="h-3.5 w-3.5" />
                      Sign Remote Consent Form
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={consentSig}
                        onChange={(e) => setConsentSig(e.target.value)}
                        className="flex-1 border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 font-serif italic text-[#e1e2e8] focus:border-[#7bd0ff] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSignConsent()}
                        className="border border-[#4fdbc8] bg-[#4fdbc8]/10 px-3.5 py-1.5 font-semibold text-[#4fdbc8] transition-colors hover:bg-[#4fdbc8]/20"
                      >
                        Sign Consent
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              <section className="border border-[#3e4850] bg-[#1d2024] text-xs">
                <div className="border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
                  <h2 className="text-xs font-semibold tracking-tight text-[#e1e2e8]">
                    Message Care Team (Client/Family)
                  </h2>
                </div>
                <form onSubmit={handleClientMsg} className="space-y-3 p-4">
                  <input
                    value={msgSubject}
                    onChange={(e) => setMsgSubject(e.target.value)}
                    placeholder="Subject"
                    className="w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[13px] text-[#e1e2e8] placeholder-[#88929b] focus:border-[#7bd0ff] focus:outline-none"
                  />
                  <textarea
                    rows={4}
                    value={msgBody}
                    onChange={(e) => setMsgBody(e.target.value)}
                    placeholder="Write a secure message to the agency RN & scheduling team..."
                    className="w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[13px] text-[#e1e2e8] placeholder-[#88929b] focus:border-[#7bd0ff] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 bg-[#7bd0ff] px-4 py-2 font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send to Care Team
                  </button>
                </form>
              </section>
            </div>
          )}

          {tab === "pcw" && (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <section className="border border-[#3e4850] bg-[#1d2024] text-xs">
                <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
                  <h2 className="text-xs font-semibold tracking-tight text-[#e1e2e8]">
                    Field PCW Assigned Shifts ({pcwShifts.length})
                  </h2>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.syncFieldPcwOffline({
                        caregiver_id: "staff-dana",
                        queued_punches: [{ client_id: clientId, type: "CLOCK_IN", ts: new Date().toISOString() }],
                        enclave_reason_code: "RC02",
                      });
                      pushToast(`Offline PCW queue synced (${res.synced_count ?? 1} punch)`, "success");
                    }}
                    className="inline-flex items-center gap-1 border border-[#3e4850] bg-[#272a2f] px-2.5 py-1.5 text-[#7bd0ff] hover:border-[#7bd0ff]/60"
                  >
                    <WifiOff className="h-3.5 w-3.5" />
                    Sync Offline Queue
                  </button>
                </div>
                <div className="p-4">
                  <pre className="max-h-80 overflow-auto border border-[#3e4850] bg-[#0b0e12] p-3.5 font-mono text-[11px] leading-relaxed text-[#bec8d2]">
                    {JSON.stringify(pcwShifts, null, 2)}
                  </pre>
                </div>
              </section>

              <section className="border border-[#3e4850] bg-[#1d2024] text-xs">
                <div className="border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
                  <h2 className="text-xs font-semibold tracking-tight text-[#e1e2e8]">
                    Field PCW Mobile Care Plan Tasks
                  </h2>
                </div>
                <div className="p-4">
                  <pre className="max-h-80 overflow-auto border border-[#3e4850] bg-[#0b0e12] p-3.5 font-mono text-[11px] leading-relaxed text-[#4fdbc8]">
                    {pcwCarePlan ? JSON.stringify(pcwCarePlan, null, 2) : "Loading care plan..."}
                  </pre>
                </div>
              </section>
            </div>
          )}

          {tab === "rn" && (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <section className="border border-[#3e4850] bg-[#1d2024] text-xs">
                <div className="border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
                  <h2 className="text-xs font-semibold tracking-tight text-[#e1e2e8]">
                    Field RN Assigned Caseload ({rnClients.length})
                  </h2>
                </div>
                <div className="p-4">
                  <pre className="max-h-80 overflow-auto border border-[#3e4850] bg-[#0b0e12] p-3.5 font-mono text-[11px] leading-relaxed text-[#bec8d2]">
                    {JSON.stringify(rnClients, null, 2)}
                  </pre>
                </div>
              </section>

              <section className="border border-[#3e4850] bg-[#1d2024] text-xs">
                <div className="border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
                  <h2 className="text-xs font-semibold tracking-tight text-[#e1e2e8]">
                    Submit Field RN 60-Day Supervisory Visit
                  </h2>
                </div>
                <form onSubmit={handleSubmitRnVisit} className="space-y-3 p-4">
                  <input
                    value={rnBp}
                    onChange={(e) => setRnBp(e.target.value)}
                    placeholder="Blood Pressure (e.g. 124/78)"
                    className="w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 font-mono text-[13px] text-[#e1e2e8] placeholder-[#88929b] focus:border-[#7bd0ff] focus:outline-none"
                  />
                  <textarea
                    rows={4}
                    required
                    value={rnNotes}
                    onChange={(e) => setRnNotes(e.target.value)}
                    className="w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[13px] text-[#e1e2e8] focus:border-[#7bd0ff] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 border border-[#4fdbc8] bg-[#4fdbc8]/10 px-4 py-2 font-semibold text-[#4fdbc8] transition-colors hover:bg-[#4fdbc8]/20"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Submit RN Supervisory Visit
                  </button>
                </form>
              </section>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
