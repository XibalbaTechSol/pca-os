import {
  Building2,
  Calculator,
  CheckCircle2,
  Code2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

export default function CareMaximizerView() {
  const { pushToast, dashboard, openClientEhr } = useAgencyStore();
  const [tab, setTab] = useState<"maximizer" | "referrals" | "payers">("maximizer");

  // Care Maximizer
  const [clientId, setClientId] = useState("c-arthur");
  const [transferLevel, setTransferLevel] = useState("EXTENSIVE");
  const [toiletingLevel, setToiletingLevel] = useState("EXTENSIVE");
  const [motsLevel, setMotsLevel] = useState("MODERATE");
  const [f2fStatus, setF2fStatus] = useState("SIGNED");
  const [notes, setNotes] = useState("");
  const [calcResult, setCalcResult] = useState<Record<string, any> | null>(null);

  // Referrals & X12 270/271
  const [referrals, setReferrals] = useState<Array<Record<string, any>>>([]);
  const [x12Preview, setX12Preview] = useState<Record<string, any> | null>(null);
  const [newRef, setNewRef] = useState({
    name: "",
    medicaid_id: "",
    phone: "",
    referral_source: "Froedtert Discharge Planning",
    weekly_hours: 20,
  });

  // Payer Contracts
  const [payers, setPayers] = useState<Array<Record<string, any>>>([]);

  const loadAll = useCallback(async () => {
    try {
      const [refRes, payerRes] = await Promise.all([
        api.listReferrals().catch(() => ({ referrals: [] })),
        api.getPayerContracts().catch(() => ({ contracts: [] }) as Record<string, any>),
      ]);
      setReferrals(refRes.referrals ?? []);
      setPayers(payerRes.contracts ?? payerRes.payers ?? []);
    } catch {
      // handled
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCalculate(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.calculateCareMaximizer({
        client_id: clientId,
        transfer_level: transferLevel,
        toileting_level: toiletingLevel,
        mots_level: motsLevel,
        f2f_roi_status: f2fStatus,
        additional_notes: notes,
      });
      setCalcResult(res);
      pushToast("Calculated optimal WI Medicaid PCST hours & T1019 units.", "success");
    } catch (err) {
      pushToast(`Calculation failed: ${String(err)}`, "error");
    }
  }

  async function handleCreateReferral(e: React.FormEvent) {
    e.preventDefault();
    if (!newRef.name.trim()) return;
    try {
      await api.createReferral(newRef);
      pushToast(`Created referral for ${newRef.name}`, "success");
      setNewRef({ name: "", medicaid_id: "", phone: "", referral_source: "Froedtert Discharge Planning", weekly_hours: 20 });
      await loadAll();
    } catch (err) {
      pushToast(`Create referral failed: ${String(err)}`, "error");
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Revenue & Eligibility Intelligence · ForwardHealth WI
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
            Care Maximizer, Referrals 270/271 & Payer Contracts
          </h1>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-[#101820] p-1 text-xs ring-1 ring-slate-400/15">
          {(
            [
              { id: "maximizer", label: "Care Maximizer" },
              { id: "referrals", label: `Referrals & 270/271 (${referrals.length})` },
              { id: "payers", label: `MCO Payer Contracts (${payers.length})` },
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

      {tab === "maximizer" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <div className="mb-3 flex items-center gap-2">
              <Calculator className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-bold text-slate-100">
                WI Medicaid Personal Care Hours & T1019 Maximizer
              </h2>
            </div>
            <form onSubmit={handleCalculate} className="space-y-3">
              <div>
                <label className="text-[11px] text-slate-400">Client</label>
                <select
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                >
                  {(dashboard?.new_clients ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.medicaid_id})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400">Transfer Assistance</label>
                  <select
                    value={transferLevel}
                    onChange={(e) => setTransferLevel(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                  >
                    <option value="INDEPENDENT">Independent</option>
                    <option value="LIMITED">Limited Assistance</option>
                    <option value="EXTENSIVE">Extensive / 2-Person</option>
                    <option value="TOTAL">Total Dependence</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Toileting Assistance</label>
                  <select
                    value={toiletingLevel}
                    onChange={(e) => setToiletingLevel(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                  >
                    <option value="INDEPENDENT">Independent</option>
                    <option value="LIMITED">Limited Assistance</option>
                    <option value="EXTENSIVE">Extensive Assistance</option>
                    <option value="TOTAL">Total Dependence</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400">MOTS (Medically Oriented Tasks)</label>
                  <select
                    value={motsLevel}
                    onChange={(e) => setMotsLevel(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                  >
                    <option value="NONE">None</option>
                    <option value="LOW">Low</option>
                    <option value="MODERATE">Moderate</option>
                    <option value="HIGH">High Complexity</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">F2F / ROI Status</label>
                  <select
                    value={f2fStatus}
                    onChange={(e) => setF2fStatus(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                  >
                    <option value="SIGNED">Signed & Current</option>
                    <option value="PENDING">Pending MD Signature</option>
                  </select>
                </div>
              </div>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Additional clinical justification notes..."
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Calculate Optimal Authorized Units
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <h2 className="mb-3 text-sm font-bold text-slate-100">Care Maximizer Output</h2>
            {calcResult ? (
              <pre className="max-h-96 overflow-auto rounded-xl bg-[#0b1117] p-4 font-mono text-[11px] text-emerald-300">
                {JSON.stringify(calcResult, null, 2)}
              </pre>
            ) : (
              <p className="rounded-xl bg-[#0b1117] p-8 text-center text-slate-500">
                Configure ADL & MOTS levels on the left and click Calculate to view recommended weekly T1019 units and revenue impact.
              </p>
            )}
          </section>
        </div>
      )}

      {tab === "referrals" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="space-y-3 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-100">
                Referrals Pipeline & X12 270/271 Eligibility ({referrals.length})
              </h2>
              <button
                type="button"
                onClick={() => void loadAll()}
                className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-2">
              {referrals.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0b1117] p-3.5"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => openClientEhr(r.id)}
                      className="font-semibold text-sky-300 hover:underline"
                    >
                      {r.name}
                    </button>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Medicaid: {r.medicaid_id || "Pending"} · Source: {r.referral_source || "Direct"} · Stage:{" "}
                      <strong className="text-slate-200">{r.stage || "INTAKE"}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.verifyReferral271(r.id);
                        setX12Preview(res);
                        pushToast(`270/271 eligibility checked for ${r.name}`, "success");
                        await loadAll();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      Verify 271
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.getReferralX12(r.id);
                        setX12Preview(res);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-slate-700"
                    >
                      <Code2 className="h-3 w-3" />
                      X12
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {x12Preview && (
              <pre className="max-h-56 overflow-auto rounded-xl bg-[#0b1117] p-3 font-mono text-[10px] text-sky-200">
                {JSON.stringify(x12Preview, null, 2)}
              </pre>
            )}
          </section>

          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <h2 className="mb-3 text-sm font-bold text-slate-100">Add New Referral</h2>
            <form onSubmit={handleCreateReferral} className="space-y-2.5">
              <input
                required
                value={newRef.name}
                onChange={(e) => setNewRef((f) => ({ ...f, name: e.target.value }))}
                placeholder="Prospective Client Name *"
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <input
                value={newRef.medicaid_id}
                onChange={(e) => setNewRef((f) => ({ ...f, medicaid_id: e.target.value }))}
                placeholder="WI ForwardHealth Medicaid ID"
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <input
                value={newRef.phone}
                onChange={(e) => setNewRef((f) => ({ ...f, phone: e.target.value }))}
                placeholder="Phone"
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <input
                value={newRef.referral_source}
                onChange={(e) => setNewRef((f) => ({ ...f, referral_source: e.target.value }))}
                placeholder="Referral Source"
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2 font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Referral
              </button>
            </form>
          </section>
        </div>
      )}

      {tab === "payers" && (
        <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
          <div className="mb-3 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold text-slate-100">Wisconsin Medicaid & MCO Payer Contracts</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {payers.map((p, idx) => (
              <div key={p.id || idx} className="rounded-xl bg-[#0b1117] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-100">{p.payer_name || p.name}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    {p.status || "ACTIVE"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Payer ID: <span className="font-mono text-sky-300">{p.payer_id || "WIFFS"}</span> · Rate:{" "}
                  <strong className="text-slate-200">${p.rate_per_unit || p.t1019_rate || "6.42"}/unit</strong>
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
