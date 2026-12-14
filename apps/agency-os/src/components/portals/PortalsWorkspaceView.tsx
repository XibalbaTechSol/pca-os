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

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Companion Portals · Offline-Ready Field & Family Experience
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
            Client Portal, Field PCW & Field RN Apps
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="rounded-xl border border-slate-400/20 bg-[#101820] px-3 py-1.5 text-xs text-slate-100"
          >
            {(dashboard?.new_clients ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 rounded-xl bg-[#101820] p-1 text-xs ring-1 ring-slate-400/15">
            {(
              [
                { id: "client", label: "Client & Family Portal" },
                { id: "pcw", label: "Field PCW Mobile" },
                { id: "rn", label: "Field RN Supervisory" },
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
        </div>
      </div>

      {tab === "client" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="space-y-4 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HeartPulse className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-bold text-slate-100">Client Portal Snapshot</h2>
              </div>
              <button
                type="button"
                onClick={() => openClientEhr(clientId)}
                className="text-sky-300 hover:underline"
              >
                Open in EHR
              </button>
            </div>
            <pre className="max-h-72 overflow-auto rounded-xl bg-[#0b1117] p-3.5 font-mono text-[11px] text-slate-200">
              {portalData ? JSON.stringify(portalData, null, 2) : "Loading client portal..."}
            </pre>

            <div className="rounded-xl border border-slate-400/15 bg-[#0b1117] p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <FileSignature className="h-3.5 w-3.5" />
                Sign Remote Consent Form
              </div>
              <div className="flex gap-2">
                <input
                  value={consentSig}
                  onChange={(e) => setConsentSig(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-400/20 bg-[#101820] px-3 py-1.5 font-serif italic text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => void handleSignConsent()}
                  className="rounded-lg bg-emerald-500 px-3.5 py-1.5 font-semibold text-slate-950"
                >
                  Sign Consent
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <h2 className="mb-3 text-sm font-bold text-slate-100">Message Care Team (Client/Family)</h2>
            <form onSubmit={handleClientMsg} className="space-y-3">
              <input
                value={msgSubject}
                onChange={(e) => setMsgSubject(e.target.value)}
                placeholder="Subject"
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <textarea
                rows={4}
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Write a secure message to the agency RN & scheduling team..."
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Send className="h-3.5 w-3.5" />
                Send to Care Team
              </button>
            </form>
          </section>
        </div>
      )}

      {tab === "pcw" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="space-y-3 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-bold text-slate-100">Field PCW Assigned Shifts ({pcwShifts.length})</h2>
              </div>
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
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-sky-300 hover:bg-slate-700"
              >
                <WifiOff className="h-3.5 w-3.5" />
                Sync Offline Queue
              </button>
            </div>
            <pre className="max-h-80 overflow-auto rounded-xl bg-[#0b1117] p-3.5 font-mono text-[11px] text-slate-200">
              {JSON.stringify(pcwShifts, null, 2)}
            </pre>
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <h2 className="text-sm font-bold text-slate-100">Field PCW Mobile Care Plan Tasks</h2>
            <pre className="max-h-80 overflow-auto rounded-xl bg-[#0b1117] p-3.5 font-mono text-[11px] text-emerald-300">
              {pcwCarePlan ? JSON.stringify(pcwCarePlan, null, 2) : "Loading care plan..."}
            </pre>
          </section>
        </div>
      )}

      {tab === "rn" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="space-y-3 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <div className="flex items-center gap-2">
              <Stethoscope className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-bold text-slate-100">
                Field RN Assigned Caseload ({rnClients.length})
              </h2>
            </div>
            <pre className="max-h-80 overflow-auto rounded-xl bg-[#0b1117] p-3.5 font-mono text-[11px] text-slate-200">
              {JSON.stringify(rnClients, null, 2)}
            </pre>
          </section>

          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <h2 className="mb-3 text-sm font-bold text-slate-100">Submit Field RN 60-Day Supervisory Visit</h2>
            <form onSubmit={handleSubmitRnVisit} className="space-y-3">
              <input
                value={rnBp}
                onChange={(e) => setRnBp(e.target.value)}
                placeholder="Blood Pressure (e.g. 124/78)"
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <textarea
                rows={4}
                required
                value={rnNotes}
                onChange={(e) => setRnNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Submit RN Supervisory Visit
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
