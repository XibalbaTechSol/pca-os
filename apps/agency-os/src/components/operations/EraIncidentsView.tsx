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

/**
 * 835 ERA Remittance & A/R Aging — embedded in the 837P Billing & Claims
 * module (revenue cycle lives together). Incidents & Grievances below is
 * its own nav module.
 */
export function EraAgingSection() {
  const { pushToast } = useAgencyStore();
  const [eraData, setEraData] = useState<{
    total_posted_era: number;
    ar_aging: { "0_30": number; "31_60": number; "61_90": number; "90_plus": number };
    remittances: Array<Record<string, any>>;
    claims: Array<Record<string, any>>;
  } | null>(null);
  const [eraForm, setEraForm] = useState({
    claim_id: "",
    payer_name: "Wisconsin ForwardHealth Medicaid",
    check_eft_number: "EFT-WI-2026-90411",
    billed_amount: 256.8,
    paid_amount: 256.8,
    carc_code: "",
    rarc_code: "",
  });

  const loadAll = useCallback(async () => {
    try {
      const era = await api.getEraAndAging();
      setEraData(era);
      if (!eraForm.claim_id && era.claims?.length > 0) {
        setEraForm((f) => ({
          ...f,
          claim_id: era.claims[0].id,
          billed_amount: Number(era.claims[0].billed_amount) || 256.8,
          paid_amount: Number(era.claims[0].billed_amount) || 256.8,
        }));
      }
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
    try {
      await api.postEraRemittance(eraForm);
      pushToast(`Posted 835 ERA for claim ${eraForm.claim_id}`, "success");
      await loadAll();
    } catch (err) {
      pushToast(`835 ERA post failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }

  return (
    <section className="space-y-4" aria-label="835 ERA Remittance and A/R Aging">
      <div className="border-b border-[#3e4850] pb-2">
        <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#7bd0ff]">
          Revenue Cycle · X12 835
        </div>
        <h2 className="mt-0.5 text-base font-semibold tracking-tight text-[#e1e2e8]">
          835 ERA Remittance &amp; A/R Aging
        </h2>
      </div>
        <div className="space-y-4">
          {/* A/R Aging Buckets */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="border border-[#3e4850] bg-[#1d2024] p-3.5">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#88929b]">Total Posted 835 ERA</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#4fdbc8]">
                ${(eraData?.total_posted_era ?? 0).toFixed(2)}
              </div>
            </div>
            {(
              [
                ["0–30 Days A/R", eraData?.ar_aging?.["0_30"] ?? 0, "text-[#7bd0ff]"],
                ["31–60 Days A/R", eraData?.ar_aging?.["31_60"] ?? 0, "text-[#e0b252]"],
                ["61–90 Days A/R", eraData?.ar_aging?.["61_90"] ?? 0, "text-[#e0b252]"],
                ["90+ Days A/R", eraData?.ar_aging?.["90_plus"] ?? 0, "text-[#ffb4ab]"],
              ] as const
            ).map(([label, val, cls]) => (
              <div key={label} className="border border-[#3e4850] bg-[#1d2024] p-3.5">
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#88929b]">{label}</div>
                <div className={`mt-1 font-mono text-xl font-semibold tabular-nums ${cls}`}>${Number(val).toFixed(2)}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <section className="space-y-2.5 border border-[#3e4850] bg-[#1d2024] p-5 text-xs lg:col-span-2">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[#4fdbc8]" />
                <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  Posted 835 Remittance Advice ({eraData?.remittances?.length ?? 0})
                </h2>
              </div>
              {(eraData?.remittances ?? []).length === 0 ? (
                <p className="border border-dashed border-[#3e4850] bg-[#0b0e12] p-6 text-center font-mono text-[11px] text-[#88929b]">
                  No 835 ERA payments posted yet. Post a ForwardHealth EFT remittance on the right.
                </p>
              ) : (
                (eraData?.remittances ?? []).map((e) => (
                  <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 border border-[#3e4850] bg-[#0b0e12] p-3.5">
                    <div>
                      <p className="font-mono font-semibold text-[#e1e2e8]">
                        Claim {e.claim_id} · {e.check_eft_number}
                      </p>
                      <p className="text-[11px] text-[#bec8d2]">
                        {e.payer_name} {e.carc_code ? `· CARC: ${e.carc_code}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-[#4fdbc8]">Paid ${Number(e.paid_amount).toFixed(2)}</span>
                      <div className="text-[10px] text-[#88929b]">
                        Billed ${Number(e.billed_amount).toFixed(2)} · Adj ${Number(e.adjustment_amount).toFixed(2)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </section>

            <section className="border border-[#3e4850] bg-[#1d2024] p-5 text-xs">
              <h2 className="mb-3 text-sm font-semibold tracking-tight text-[#e1e2e8]">Post 835 ERA Payment / Denial</h2>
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
                  className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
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
                  className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 font-mono text-[#e1e2e8]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={eraForm.billed_amount}
                    onChange={(e) => setEraForm((f) => ({ ...f, billed_amount: Number(e.target.value) }))}
                    placeholder="Billed $"
                    className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={eraForm.paid_amount}
                    onChange={(e) => setEraForm((f) => ({ ...f, paid_amount: Number(e.target.value) }))}
                    placeholder="Paid $"
                    className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
                  />
                </div>
                <input
                  value={eraForm.carc_code}
                  onChange={(e) => setEraForm((f) => ({ ...f, carc_code: e.target.value }))}
                  placeholder="CARC Denial/Adj Code (e.g. CO-45, PR-1)"
                  className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
                />
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 border border-[#4fdbc8] bg-[#4fdbc8]/10 py-2 font-semibold text-[#4fdbc8] transition-colors hover:bg-[#4fdbc8]/20"
                >
                  <DollarSign className="h-3.5 w-3.5" />
                  Post 835 Remittance
                </button>
              </form>
            </section>
          </div>
        </div>

    </section>
  );
}

/** Incidents & Grievances — its own nav module (WI DHS 105.17). */
export default function IncidentsGrievancesView() {
  const { pushToast, dashboard, openClientEhr } = useAgencyStore();
  const [incidents, setIncidents] = useState<Array<Record<string, any>>>([]);
  const [staff, setStaff] = useState<Array<Record<string, any>>>([]);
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
      const [inc, st] = await Promise.all([api.listIncidents(), api.getStaff()]);
      setIncidents(inc.incidents ?? []);
      setStaff(st.staff ?? []);
    } catch (err) {
      pushToast(`Load error: ${String(err)}`, "error");
    }
  }, [pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateIncident(e: React.FormEvent) {
    e.preventDefault();
    if (!incForm.description.trim()) return;
    try {
      await api.createIncident(incForm);
      setIncForm((f) => ({ ...f, description: "", immediate_action: "" }));
      pushToast("Incident logged with 24-hour RN/DHS escalation timer & synced to Client EHR.", "success");
      await loadAll();
    } catch (err) {
      pushToast(`Incident not logged: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="border-b border-[#3e4850] pb-3">
        <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#ffb4ab]">
          Clinical Risk · WI DHS 105.17
        </div>
        <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-[#e1e2e8]">
          Incidents &amp; Grievances ({incidents.length})
        </h1>
      </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="space-y-2.5 border border-[#3e4850] bg-[#1d2024] p-5 text-xs lg:col-span-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#ffb4ab]" />
              <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                WI DHS 105.17 Incident & Grievance Log ({incidents.length})
              </h2>
            </div>
            {incidents.map((inc) => (
              <div
                key={inc.id}
                className={`border p-4 ${
                  inc.status === "CLOSED"
                    ? "border-[#3e4850] bg-[#0b0e12] opacity-75"
                    : "border-[#ffb4ab]/60 bg-[#93000a]/20"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#ffb4ab]" />
                    <span className="text-[13px] font-semibold text-[#e1e2e8]">{inc.incident_type}</span>
                    <span className="border border-[#ffb4ab]/50 bg-[#ffb4ab]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#ffb4ab]">
                      {inc.severity}
                    </span>
                    <button
                      type="button"
                      onClick={() => openClientEhr(inc.client_id)}
                      className="text-[#7bd0ff] hover:underline"
                    >
                      {inc.client_name}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] tabular-nums text-[#e0b252]">
                      24h Deadline: {String(inc.escalation_deadline || "").slice(0, 16)}
                    </span>
                    {inc.status !== "CLOSED" ? (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.resolveIncident(inc.id);
                            pushToast(`Closed incident ${inc.id}`, "success");
                            await loadAll();
                          } catch (err) {
                            pushToast(`Could not close incident: ${err instanceof Error ? err.message : String(err)}`, "error");
                          }
                        }}
                        className="inline-flex items-center gap-1 border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-2.5 py-1 text-[10px] font-semibold uppercase text-[#4fdbc8]"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Close
                      </button>
                    ) : (
                      <span className="border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-2 py-0.5 font-mono text-[10px] uppercase text-[#4fdbc8]">
                        CLOSED
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-[#e1e2e8]">{inc.description}</p>
                {inc.immediate_action && (
                  <p className="mt-1 text-[11px] text-[#bec8d2]">
                    Action Taken: {inc.immediate_action}
                  </p>
                )}
              </div>
            ))}
          </section>

          <section className="border border-[#3e4850] bg-[#1d2024] p-5 text-xs">
            <h2 className="mb-3 text-sm font-semibold tracking-tight text-[#e1e2e8]">Log Incident / Client Grievance</h2>
            <form onSubmit={handleCreateIncident} className="space-y-2.5">
              <select
                value={incForm.client_id}
                onChange={(e) => setIncForm((f) => ({ ...f, client_id: e.target.value }))}
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
              >
                {(dashboard?.new_clients ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={incForm.staff_id}
                onChange={(e) => setIncForm((f) => ({ ...f, staff_id: e.target.value }))}
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={incForm.incident_type}
                  onChange={(e) => setIncForm((f) => ({ ...f, incident_type: e.target.value }))}
                  className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-2 text-[#e1e2e8]"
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
                  className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-2 text-[#e1e2e8]"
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
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
              />
              <input
                value={incForm.immediate_action}
                onChange={(e) => setIncForm((f) => ({ ...f, immediate_action: e.target.value }))}
                placeholder="Immediate clinical/safety action taken..."
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
              />
              <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-[#ffb4ab]">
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
                className="inline-flex w-full items-center justify-center gap-1.5 border border-[#ffb4ab] bg-[#ffb4ab]/10 py-2 font-semibold text-[#ffb4ab] transition-colors hover:bg-[#ffb4ab]/20"
              >
                <Plus className="h-3.5 w-3.5" />
                Log Incident & Notify RN
              </button>
            </form>
          </section>
        </div>
    </div>
  );
}
