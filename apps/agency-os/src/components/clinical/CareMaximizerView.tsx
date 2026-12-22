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
  const [clientId, setClientId] = useState("");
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

  const [loadError, setLoadError] = useState<string | null>(null);
  const loadAll = useCallback(async () => {
    setLoadError(null);
    const [refRes, payerRes] = await Promise.allSettled([
      api.listReferrals(),
      api.getPayerContracts(),
    ]);
    const errors: string[] = [];
    if (refRes.status === "fulfilled") setReferrals(refRes.value.referrals ?? []);
    else errors.push(`Referrals: ${refRes.reason instanceof Error ? refRes.reason.message : String(refRes.reason)}`);
    if (payerRes.status === "fulfilled") setPayers(payerRes.value.contracts ?? payerRes.value.payers ?? []);
    else errors.push(`Payer contracts: ${payerRes.reason instanceof Error ? payerRes.reason.message : String(payerRes.reason)}`);
    if (errors.length) setLoadError(errors.join(" · "));
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Keep the client selection valid once the dashboard roster loads.
  useEffect(() => {
    const roster = dashboard?.new_clients ?? [];
    if (roster.length && !roster.some((c) => c.id === clientId)) setClientId(roster[0].id);
  }, [dashboard, clientId]);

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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] pb-3">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#7bd0ff]">
          <Calculator className="h-3.5 w-3.5" />
          <span>Revenue &amp; Eligibility Intelligence · ForwardHealth WI</span>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-[#88929b]">PCST F-11133 · DHS 107.112</span>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-headline text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Care Maximizer, Referrals 270/271 &amp; Payer Contracts
          </h1>
          <p className="mt-0.5 text-xs text-[#bec8d2]">
            Score ADL and MOTS levels to project T1019 authorization, verify 270/271 eligibility and review MCO contracts.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-none border border-[#3e4850] bg-[#191c20] p-1 font-mono text-[11px]">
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
              className={`rounded-none border px-3 py-1.5 font-medium uppercase tracking-wider transition-colors ${
                tab === t.id ? "border-[#7bd0ff] bg-[#272a2f] text-[#7bd0ff]" : "border-transparent text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loadError && (
        <div className="flex items-center justify-between gap-3 border border-rose-400/30 bg-rose-950/20 px-3 py-2 text-xs text-rose-200">
          <span>Some care maximizer data could not be loaded: {loadError}</span>
          <button type="button" onClick={() => void loadAll()} className="border border-rose-400/40 px-2 py-0.5 font-mono text-[10px] hover:bg-rose-500/15">
            Retry
          </button>
        </div>
      )}

      {tab === "maximizer" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4 text-xs">
            <div className="mb-3 flex items-center gap-2">
              <Calculator className="h-4 w-4 text-[#7bd0ff]" />
              <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                WI Medicaid Personal Care Hours &amp; T1019 Maximizer
              </h2>
            </div>
            <form onSubmit={handleCalculate} className="space-y-3">
              <div>
                <label className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Client</label>
                <select
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="mt-1 w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
                >
                  {(dashboard?.new_clients ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.medicaid_id ? ` (${c.medicaid_id})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Transfer Assistance</label>
                  <select
                    value={transferLevel}
                    onChange={(e) => setTransferLevel(e.target.value)}
                    className="mt-1 w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
                  >
                    <option value="INDEPENDENT">Independent</option>
                    <option value="LIMITED">Limited Assistance</option>
                    <option value="EXTENSIVE">Extensive / 2-Person</option>
                    <option value="TOTAL">Total Dependence</option>
                  </select>
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Toileting Assistance</label>
                  <select
                    value={toiletingLevel}
                    onChange={(e) => setToiletingLevel(e.target.value)}
                    className="mt-1 w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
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
                  <label className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">MOTS (Medically Oriented Tasks)</label>
                  <select
                    value={motsLevel}
                    onChange={(e) => setMotsLevel(e.target.value)}
                    className="mt-1 w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
                  >
                    <option value="NONE">None</option>
                    <option value="LOW">Low</option>
                    <option value="MODERATE">Moderate</option>
                    <option value="HIGH">High Complexity</option>
                  </select>
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">F2F / ROI Status</label>
                  <select
                    value={f2fStatus}
                    onChange={(e) => setF2fStatus(e.target.value)}
                    className="mt-1 w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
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
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-none bg-[#7bd0ff] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Calculate Optimal Authorized Units
              </button>
            </form>
          </section>

          <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4 text-xs">
            <h2 className="mb-3 font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">Care Maximizer Output</h2>
            {calcResult ? (
              <pre className="max-h-96 overflow-auto rounded-none border border-[#3e4850] bg-[#0b0e12] p-4 font-mono text-[11px] tabular-nums text-[#4fdbc8]">
                {JSON.stringify(calcResult, null, 2)}
              </pre>
            ) : (
              <p className="rounded-none border border-dashed border-[#3e4850] bg-[#0b0e12] p-8 text-center text-[#88929b]">
                Configure ADL & MOTS levels on the left and click Calculate to view recommended weekly T1019 units and revenue impact.
              </p>
            )}
          </section>
        </div>
      )}

      {tab === "referrals" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="space-y-3 rounded-none border border-[#3e4850] bg-[#1d2024] p-4 text-xs lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                Referrals Pipeline &amp; X12 270/271 Eligibility ({referrals.length})
              </h2>
              <button
                type="button"
                onClick={() => void loadAll()}
                className="rounded-none bg-[#1d2024] p-1.5 text-[#bec8d2] hover:bg-[#272a2f]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-2">
              {referrals.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-none border border-[#3e4850] bg-[#0b0e12] p-3.5"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => openClientEhr(r.id)}
                      className="font-semibold text-[#7bd0ff] hover:underline"
                    >
                      {r.name}
                    </button>
                    <p className="mt-0.5 text-[11px] text-[#bec8d2]">
                      Medicaid: {r.medicaid_id || "Pending"} · Source: {r.referral_source || "Direct"} · Stage:{" "}
                      <strong className="text-[#e1e2e8]">{r.stage || "INTAKE"}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.verifyReferral271(r.id);
                          setX12Preview(res);
                          pushToast(`270/271 eligibility checked for ${r.name}`, "success");
                          await loadAll();
                        } catch (err) {
                          setX12Preview(null);
                          pushToast(`271 verification failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-none bg-[#4fdbc8]/10 px-2.5 py-1 text-[11px] font-semibold text-[#4fdbc8] hover:bg-[#4fdbc8]/10"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      Verify 271
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await api.getReferralX12(r.id);
                          setX12Preview(res);
                        } catch (err) {
                          setX12Preview(null);
                          pushToast(`X12 preview failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-none bg-[#1d2024] px-2.5 py-1 text-[11px] text-[#7bd0ff] hover:bg-[#272a2f]"
                    >
                      <Code2 className="h-3 w-3" />
                      X12
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {x12Preview && (
              <pre className="max-h-56 overflow-auto rounded-none border border-[#3e4850] bg-[#0b0e12] p-3 font-mono text-[10px] tabular-nums text-[#7bd0ff]">
                {JSON.stringify(x12Preview, null, 2)}
              </pre>
            )}
          </section>

          <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4 text-xs">
            <h2 className="mb-3 font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">Add New Referral</h2>
            <form onSubmit={handleCreateReferral} className="space-y-2.5">
              <input
                required
                value={newRef.name}
                onChange={(e) => setNewRef((f) => ({ ...f, name: e.target.value }))}
                placeholder="Prospective Client Name *"
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
              />
              <input
                value={newRef.medicaid_id}
                onChange={(e) => setNewRef((f) => ({ ...f, medicaid_id: e.target.value }))}
                placeholder="WI ForwardHealth Medicaid ID"
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
              />
              <input
                value={newRef.phone}
                onChange={(e) => setNewRef((f) => ({ ...f, phone: e.target.value }))}
                placeholder="Phone"
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
              />
              <input
                value={newRef.referral_source}
                onChange={(e) => setNewRef((f) => ({ ...f, referral_source: e.target.value }))}
                placeholder="Referral Source"
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8]"
              />
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-none bg-[#7bd0ff] py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Referral
              </button>
            </form>
          </section>
        </div>
      )}

      {tab === "payers" && (
        <section className="rounded-none border border-[#3e4850] bg-[#1d2024] p-4 text-xs">
          <div className="mb-3 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#7bd0ff]" />
            <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">Wisconsin Medicaid &amp; MCO Payer Contracts</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {payers.map((p, idx) => (
              <div key={p.id || idx} className="rounded-none border border-[#3e4850] bg-[#0b0e12] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#e1e2e8]">{p.payer_name || p.name}</span>
                  <span className="inline-flex items-center gap-1 rounded-none border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-2 py-0.5 font-mono text-[10px] text-[#4fdbc8]">
                    <CheckCircle2 className="h-3 w-3" />
                    {p.status || "ACTIVE"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#bec8d2]">
                  Payer ID: <span className="font-mono text-[#7bd0ff]">{p.payer_id || "WIFFS"}</span> · Rate:{" "}
                  <strong className="text-[#e1e2e8]">${p.rate_per_unit || p.t1019_rate || "6.42"}/unit</strong>
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
