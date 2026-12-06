import {
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  Plus,
  Receipt,
  ShieldAlert,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

export default function EraIncidentsView() {
  const { pushToast, dashboard, openClientEhr } = useAgencyStore();
  const [tab, setTab] = useState<"era" | "incidents">("era");

  const [eraData, setEraData] = useState<{
    total_posted_era: number;
    ar_aging: { "0_30": number; "31_60": number; "61_90": number; "90_plus": number };
    remittances: Array<Record<string, any>>;
    claims: Array<Record<string, any>>;
  } | null>(null);
  const [incidents, setIncidents] = useState<Array<Record<string, any>>>([]);
  const [staff, setStaff] = useState<Array<Record<string, any>>>([]);

  const [eraForm, setEraForm] = useState({
    claim_id: "",
    payer_name: "Wisconsin ForwardHealth Medicaid",
    check_eft_number: "EFT-WI-2026-90411",
    billed_amount: 256.8,
    paid_amount: 256.8,
    carc_code: "",
    rarc_code: "",
  });

  const [incForm, setIncForm] = useState({
    client_id: "c-arthur",
    staff_id: "staff-dana",
    incident_type: "Fall (No Injury)",
    severity: "MODERATE" as "LOW" | "MODERATE" | "HIGH" | "CRITICAL",
    description: "",
    immediate_action: "",
    dhs_reportable: false,
  });

  const loadAll = useCallback(async () => {
    try {
      const [era, inc, st] = await Promise.all([
        api.getEraAndAging(),
        api.listIncidents(),
        api.getStaff(),
      ]);
      setEraData(era);
      if (!eraForm.claim_id && era.claims?.length > 0) {
        setEraForm((f) => ({
          ...f,
          claim_id: era.claims[0].id,
          billed_amount: Number(era.claims[0].billed_amount) || 256.8,
          paid_amount: Number(era.claims[0].billed_amount) || 256.8,
        }));
      }
      setIncidents(inc.incidents ?? []);
      setStaff(st.staff ?? []);
    } catch (err) {
      pushToast(`Load error: ${String(err)}`, "error");
    }
  }, [pushToast, eraForm.claim_id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handlePostEra(e: React.FormEvent) {
    e.preventDefault();
    if (!eraForm.claim_id) return;
    await api.postEraRemittance(eraForm);
    pushToast(`Posted 835 ERA for claim ${eraForm.claim_id}`, "success");
    await loadAll();
  }

  async function handleCreateIncident(e: React.FormEvent) {
    e.preventDefault();
    if (!incForm.description.trim()) return;
    await api.createIncident(incForm);
    setIncForm((f) => ({ ...f, description: "", immediate_action: "" }));
    pushToast("Incident logged with 24-hour RN/DHS escalation timer & synced to Client EHR.", "success");
    await loadAll();
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Revenue Cycle & Clinical Risk · WI DHS 105.17
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
            835 ERA Remittance, A/R Aging & Incident Reporting
          </h1>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-[#101820] p-1 text-xs ring-1 ring-slate-400/15">
          <button
            type="button"
            onClick={() => setTab("era")}
            className={`rounded-lg px-3 py-1.5 font-medium transition ${
              tab === "era" ? "bg-sky-500 text-slate-950" : "text-slate-400 hover:text-slate-100"
            }`}
          >
            835 ERA & A/R Aging
          </button>
          <button
            type="button"
            onClick={() => setTab("incidents")}
            className={`rounded-lg px-3 py-1.5 font-medium transition ${
              tab === "incidents" ? "bg-sky-500 text-slate-950" : "text-slate-400 hover:text-slate-100"
            }`}
          >
            Incidents & Grievances ({incidents.length})
          </button>
        </div>
      </div>

      {tab === "era" ? (
        <div className="space-y-4">
          {/* A/R Aging Buckets */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-xl border border-slate-400/15 bg-[#101820] p-3.5">
              <div className="text-[11px] text-slate-400">Total Posted 835 ERA</div>
              <div className="mt-1 text-xl font-bold text-emerald-300">
                ${(eraData?.total_posted_era ?? 0).toFixed(2)}
              </div>
            </div>
            {(
              [
                ["0–30 Days A/R", eraData?.ar_aging["0_30"] ?? 0, "text-sky-300"],
                ["31–60 Days A/R", eraData?.ar_aging["31_60"] ?? 0, "text-amber-300"],
                ["61–90 Days A/R", eraData?.ar_aging["61_90"] ?? 0, "text-orange-400"],
                ["90+ Days A/R", eraData?.ar_aging["90_plus"] ?? 0, "text-rose-400"],
              ] as const
            ).map(([label, val, cls]) => (
              <div key={label} className="rounded-xl border border-slate-400/15 bg-[#101820] p-3.5">
                <div className="text-[11px] text-slate-400">{label}</div>
                <div className={`mt-1 text-xl font-bold ${cls}`}>${Number(val).toFixed(2)}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <section className="space-y-2.5 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs lg:col-span-2">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-bold text-slate-100">
                  Posted 835 Remittance Advice ({eraData?.remittances.length ?? 0})
                </h2>
              </div>
              {(eraData?.remittances ?? []).length === 0 ? (
                <p className="rounded-xl bg-[#0b1117] p-6 text-center text-slate-500">
                  No 835 ERA payments posted yet. Post a ForwardHealth EFT remittance on the right.
                </p>
              ) : (
                (eraData?.remittances ?? []).map((e) => (
                  <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0b1117] p-3.5">
                    <div>
                      <p className="font-mono font-semibold text-slate-100">
                        Claim {e.claim_id} · {e.check_eft_number}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {e.payer_name} {e.carc_code ? `· CARC: ${e.carc_code}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-emerald-300">Paid ${Number(e.paid_amount).toFixed(2)}</span>
                      <div className="text-[10px] text-slate-500">
                        Billed ${Number(e.billed_amount).toFixed(2)} · Adj ${Number(e.adjustment_amount).toFixed(2)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </section>

            <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
              <h2 className="mb-3 text-sm font-bold text-slate-100">Post 835 ERA Payment / Denial</h2>
              <form onSubmit={handlePostEra} className="space-y-2.5">
                <select
                  value={eraForm.claim_id}
                  onChange={(e) => {
                    const cl = eraData?.claims.find((c) => c.id === e.target.value);
                    setEraForm((f) => ({
                      ...f,
                      claim_id: e.target.value,
                      billed_amount: Number(cl?.billed_amount) || f.billed_amount,
                      paid_amount: Number(cl?.billed_amount) || f.paid_amount,
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                >
                  {(eraData?.claims ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} — {c.client_name} (${c.billed_amount}) [{c.status}]
                    </option>
                  ))}
                </select>
                <input
                  value={eraForm.check_eft_number}
                  onChange={(e) => setEraForm((f) => ({ ...f, check_eft_number: e.target.value }))}
                  placeholder="EFT / Check #"
                  className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 font-mono text-slate-100"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={eraForm.billed_amount}
                    onChange={(e) => setEraForm((f) => ({ ...f, billed_amount: Number(e.target.value) }))}
                    placeholder="Billed $"
                    className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={eraForm.paid_amount}
                    onChange={(e) => setEraForm((f) => ({ ...f, paid_amount: Number(e.target.value) }))}
                    placeholder="Paid $"
                    className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                  />
                </div>
                <input
                  value={eraForm.carc_code}
                  onChange={(e) => setEraForm((f) => ({ ...f, carc_code: e.target.value }))}
                  placeholder="CARC Denial/Adj Code (e.g. CO-45, PR-1)"
                  className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <DollarSign className="h-3.5 w-3.5" />
                  Post 835 Remittance
                </button>
              </form>
            </section>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="space-y-2.5 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs lg:col-span-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-400" />
              <h2 className="text-sm font-bold text-slate-100">
                WI DHS 105.17 Incident & Grievance Log ({incidents.length})
              </h2>
            </div>
            {incidents.map((inc) => (
              <div
                key={inc.id}
                className={`rounded-xl border p-4 ${
                  inc.status === "CLOSED"
                    ? "border-slate-400/10 bg-[#0b1117] opacity-75"
                    : "border-rose-500/30 bg-rose-950/15"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                    <span className="font-bold text-slate-100">{inc.incident_type}</span>
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                      {inc.severity}
                    </span>
                    <button
                      type="button"
                      onClick={() => openClientEhr(inc.client_id)}
                      className="text-sky-300 hover:underline"
                    >
                      {inc.client_name}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-amber-300">
                      24h Deadline: {String(inc.escalation_deadline || "").slice(0, 16)}
                    </span>
                    {inc.status !== "CLOSED" ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.resolveIncident(inc.id);
                          pushToast(`Closed incident ${inc.id}`, "success");
                          await loadAll();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10px] font-semibold text-emerald-300"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Close
                      </button>
                    ) : (
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                        CLOSED
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-slate-200">{inc.description}</p>
                {inc.immediate_action && (
                  <p className="mt-1 text-[11px] text-slate-400">
                    Action Taken: {inc.immediate_action}
                  </p>
                )}
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <h2 className="mb-3 text-sm font-bold text-slate-100">Log Incident / Client Grievance</h2>
            <form onSubmit={handleCreateIncident} className="space-y-2.5">
              <select
                value={incForm.client_id}
                onChange={(e) => setIncForm((f) => ({ ...f, client_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              >
                {(dashboard?.new_clients ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={incForm.staff_id}
                onChange={(e) => setIncForm((f) => ({ ...f, staff_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={incForm.incident_type}
                  onChange={(e) => setIncForm((f) => ({ ...f, incident_type: e.target.value }))}
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-2.5 py-2 text-slate-100"
                >
                  <option value="Fall (No Injury)">Fall (No Injury)</option>
                  <option value="Fall (Injury / ER)">Fall (Injury / ER)</option>
                  <option value="Medication Variance">Medication Variance</option>
                  <option value="Abuse / Neglect (DHS Reportable)">Abuse / Neglect</option>
                  <option value="Client Grievance">Client Grievance</option>
                </select>
                <select
                  value={incForm.severity}
                  onChange={(e) => setIncForm((f) => ({ ...f, severity: e.target.value as any }))}
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-2.5 py-2 text-slate-100"
                >
                  <option value="LOW">LOW</option>
                  <option value="MODERATE">MODERATE</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
              <textarea
                required
                rows={3}
                value={incForm.description}
                onChange={(e) => setIncForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Describe incident details (auto-logged to Client EHR)..."
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <input
                value={incForm.immediate_action}
                onChange={(e) => setIncForm((f) => ({ ...f, immediate_action: e.target.value }))}
                placeholder="Immediate clinical/safety action taken..."
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-rose-300">
                <input
                  type="checkbox"
                  checked={incForm.dhs_reportable}
                  onChange={(e) => setIncForm((f) => ({ ...f, dhs_reportable: e.target.checked }))}
                  className="accent-rose-400"
                />
                Mandatory WI DHS / DQA 24-Hr Reportable Event
              </label>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-500 py-2 font-semibold text-white hover:bg-rose-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Log Incident & Notify RN
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
