import {
  AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Code2, Download, Eye, FileCheck2,
  Radio, RefreshCw, Search, Send, X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import PdfViewer from "@/components/shared/PdfViewer";
import PdfThumbnail from "@/components/shared/PdfThumbnail";
import { EraAgingSection } from "@/components/operations/EraIncidentsView";
import { EmptyState, SlideOverDrawer, StatusPill } from "@/components/ui/ClinicalStates";
import { api } from "@/lib/api";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

type Claim = Record<string, any>;

const money = (v: any) =>
  `$${Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const GUIDANCE: Array<[RegExp, string]> = [
  [/EVV.*units|units match/i, "Reconcile billed units against linked EVV shifts in EVV Telemetry; correct units or link the missing shifts, then re-scrub."],
  [/inpatient|DHS 107/i, "Check for a hospital stay overlapping the DOS; personal care is not billable during inpatient days. Verify discharge date before submitting."],
  [/face-to-face|6407|physician/i, "Obtain/document the physician F2F encounter and signed orders (CMS-485) for this cert period, then re-scrub."],
  [/prior auth|PA match/i, "Confirm an approved PA/RF covers this DOS and weekly units in ForwardHealth Forms & PA before submitting."],
];

const SEGMENT_NOTES: Record<string, string> = {
  ISA: "Interchange envelope header", GS: "Functional group header (837P)",
  ST: "Transaction set start", BHT: "Beginning of hierarchical transaction",
  NM1: "Name / identifier (submitter, payer, subscriber, provider)",
  N3: "Address", N4: "City/state/ZIP", REF: "Reference identification",
  PER: "Administrative contact", HL: "Hierarchical level", SBR: "Subscriber information",
  DMG: "Demographics", CLM: "Claim information (amount, place of service)",
  DTP: "Date/time (service date)", SV1: "Professional service line (code, charge, units)",
  HI: "Diagnosis codes", SE: "Transaction set trailer", GE: "Functional group trailer",
  IEA: "Interchange envelope trailer", TA1: "Interchange acknowledgment",
  AK1: "999 functional group ack", AK9: "999 transaction ack",
};

function statusTone(c: Claim) {
  const s = `${c.status ?? ""} ${c.scrub_status ?? ""}`.toUpperCase();
  if (/FAIL|HOLD|DENIED|REJECT/.test(s)) return "border-[#ffb4ab]/50 bg-[#93000a]/30 text-[#ffb4ab]";
  if (/PASS|PAID|ACCEPT|CLEAN/.test(s)) return "border-[#4fdbc8]/40 bg-[#4fdbc8]/10 text-[#4fdbc8]";
  if (/INCOMPLETE|REVIEW|UNSCRUBBED|DRAFT/.test(s)) return "border-amber-300/40 bg-amber-300/10 text-amber-200";
  return "border-[#7bd0ff]/40 bg-[#7bd0ff]/10 text-[#7bd0ff]";
}

export default function BillingWorkspace({ actionHandlers: _ }: { actionHandlers: OpenUIActionHandlers }) {
  const { dashboard, loadDashboard, pushToast } = useAgencyStore();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [ch, setCh] = useState<{ configured: boolean; detail: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshErrors, setRefreshErrors] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [payer, setPayer] = useState("all");
  const [status, setStatus] = useState("all");
  const [dosFrom, setDosFrom] = useState("");
  const [dosTo, setDosTo] = useState("");
  const [selected, setSelected] = useState<Claim | null>(null);
  const [detail, setDetail] = useState<Claim | null>(null);
  const [preview, setPreview] = useState<Claim | null>(null);
  const [rawEdi, setRawEdi] = useState<{ claimId: string; edi: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [era, setEra] = useState<any[]>([]);
  const [codes, setCodes] = useState<any[]>([]);
  const [codeQ, setCodeQ] = useState("");
  const [codePopup, setCodePopup] = useState<any | null>(null);
  const [eraPopup, setEraPopup] = useState<any | null>(null);
  const [ediOpen, setEdiOpen] = useState(false);
  const [ediTab, setEdiTab] = useState<"timeline" | "segments" | "request" | "response">("timeline");
  const [txLog, setTxLog] = useState<Array<{ at: string; event: string; detail: string }>>([]);
  const [tx, setTx] = useState<any | null>(null);
  const [billingKpis, setBillingKpis] = useState<Record<string, any> | null>(null);
  const [billableShifts, setBillableShifts] = useState<Array<Record<string, any>>>([]);
  const [shiftsDrawerOpen, setShiftsDrawerOpen] = useState(false);
  const openCode = (code: string) =>
    setCodePopup(codes.find((c) => c.code === code) ?? { code, description: "Procedure code on this claim", unit: "", wi_medicaid: "Open Coding lookup below for WI Medicaid notes; confirm current ForwardHealth/MCO fee schedule before billing." });

  const refresh = async () => {
    setLoading(true);
    try {
      const [list, statusRes, eraRes, codeRes, kpiRes, shiftsRes] = await Promise.allSettled([
        api.listClaims(),
        api.clearinghouseStatus(),
        api.billingEra(),
        api.codingLookup(),
        api.getBillingKpis(),
        api.listBillableShifts(),
      ]);
      const errors: string[] = [];
      if (kpiRes.status === "fulfilled") setBillingKpis(kpiRes.value);
      if (shiftsRes.status === "fulfilled") setBillableShifts(shiftsRes.value.shifts ?? []);
      if (eraRes.status === "fulfilled") setEra(eraRes.value.remittances ?? []);
      else errors.push(`ERA remittances: ${eraRes.reason instanceof Error ? eraRes.reason.message : String(eraRes.reason)}`);
      if (codeRes.status === "fulfilled") setCodes(codeRes.value.codes ?? []);
      else errors.push(`Coding reference: ${codeRes.reason instanceof Error ? codeRes.reason.message : String(codeRes.reason)}`);
      if (list.status === "fulfilled") setClaims(list.value.claims ?? []);
      else {
        setClaims(dashboard?.claims ?? []);
        errors.push(`Claims: ${list.reason instanceof Error ? list.reason.message : String(list.reason)}`);
      }
      if (statusRes.status === "fulfilled") setCh(statusRes.value);
      else errors.push(`Clearinghouse status: ${statusRes.reason instanceof Error ? statusRes.reason.message : String(statusRes.reason)}`);
      setRefreshErrors(errors);
      void loadDashboard();
    } finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); /* eslint-disable-next-line */ }, []);

  const payers = useMemo(() => [...new Set(claims.map((c) => c.payer_name ?? c.payer_id).filter(Boolean))], [claims]);
  const statuses = useMemo(() => [...new Set(claims.map((c) => c.status).filter(Boolean))], [claims]);
  const filtered = claims.filter((c) => {
    const hay = `${c.claim_number} ${c.client_name} ${c.payer_name} ${c.service_code}`.toLowerCase();
    return (!query || hay.includes(query.toLowerCase()))
      && (payer === "all" || (c.payer_name ?? c.payer_id) === payer)
      && (status === "all" || c.status === status)
      && (!dosFrom || String(c.service_date ?? "") >= dosFrom)
      && (!dosTo || String(c.service_date ?? "") <= dosTo);
  });
  const billed = filtered.reduce((a, c) => a + Number(c.billed_amount ?? 0), 0);
  const paid = filtered.reduce((a, c) => a + Number(c.paid_amount ?? 0), 0);
  const clean = filtered.filter((c) => String(c.scrub_status).toUpperCase() === "PASSED").length;
  const held = filtered.filter((c) => /FAIL|HOLD/.test(`${c.status} ${c.scrub_status}`.toUpperCase())).length;

  const openDetail = async (c: Claim) => {
    setSelected(c); setDetail(null);
    try { setDetail(await api.getClaim(c.id)); } catch { setDetail(c); }
  };
  const act = async (label: string, fn: () => Promise<any>, c: Claim) => {
    setBusy(label + c.id);
    try {
      const res = await fn();
      if (res?.transmission) {
        const t = res.transmission; setTx(t); setEdiOpen(true); setEdiTab("timeline");
        const steps: Array<[string, string]> = [
          ["Scrubbed", `${c.claim_number} passed local scrubber checks`],
          ["837P built", `${t.request?.edi_segment_count ?? 0} X12 segments · ${t.request?.edi_bytes ?? 0} bytes · ${t.request?.service_code} × ${t.request?.units}u · ${money(t.request?.billed_amount)}`],
          ["Envelope sealed", "ISA/GS interchange + functional group headers added"],
          [t.mode === "MOCK" ? "Mock transmit" : t.mode === "LIVE" ? "Transmitted" : "Not sent",
           `${t.method} ${t.endpoint} · route: ${t.payer_route}`],
          ["Acknowledgment", t.mode === "MOCK"
            ? "SIMULATED TA1 + 999 accepted + 277CA accepted (mock — nothing left this system)"
            : JSON.stringify(t.response ?? {})],
        ];
        setTxLog([]);
        steps.forEach(([event, detail], i) =>
          window.setTimeout(() => setTxLog((prev) => [...prev, { at: new Date().toLocaleTimeString(), event, detail }]), 350 * (i + 1)));
      }
      if (res?.status === "DEMO_NOT_TRANSMITTED") pushToast("Mock submit only — nothing was transmitted.", "success");
      else if (res?.status === "NOT_CONFIGURED") pushToast("Clearinghouse not configured — nothing was transmitted.", "error");
      else pushToast(`${label} ${c.claim_number}: ${res?.status ?? res?.scrub_status ?? "done"}`, "success");
      await refresh(); if (selected?.id === c.id) void openDetail(c);
    } catch (e) { pushToast(`${label} failed: ${e instanceof Error ? e.message : String(e)}`, "error"); }
    finally { setBusy(""); }
  };
  const findings: any[] = detail?.scrub_errors ?? selected?.scrub_errors ?? [];

  const inputCls = "rounded-lg border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]/60";
  const btn = "inline-flex items-center gap-1 rounded-md border border-[#3e4850] px-2 py-1 font-mono text-[11px] text-[#bec8d2] transition hover:border-[#7bd0ff]/60 hover:text-[#7bd0ff] disabled:opacity-50";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3e4850] pb-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#7bd0ff]">Title XIX Medicaid Revenue Cycle · X12 837P</div>
          <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-[#e1e2e8]">837P Billing &amp; Claims · 835 ERA &amp; A/R Aging</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShiftsDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: "var(--pca-accent)" }}
          >
            <FileCheck2 className="h-3.5 w-3.5" />
            Ready-to-Bill Shifts ({billableShifts.length})
          </button>
          <span className={`rounded-full border px-2.5 py-1 font-mono text-[11px] ${ch?.configured ? "border-[#4fdbc8]/40 bg-[#4fdbc8]/10 text-[#4fdbc8]" : "border-amber-300/40 bg-amber-300/10 text-amber-200"}`}
            title={ch?.detail}>
            CLEARINGHOUSE: CLAIM.MD · {ch ? (ch.configured ? "CONFIGURED" : "NOT CONFIGURED — SUBMIT DISABLED") : "CHECKING…"}
          </span>
        </div>
      </div>
      {refreshErrors.length > 0 && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-400/30 bg-rose-950/20 px-3.5 py-2.5 text-xs text-rose-200">
          <div>
            <strong>Some billing data could not be loaded.</strong>
            <ul className="mt-1 list-disc pl-4 text-[11px]">
              {refreshErrors.map((e) => <li key={e}>{e}</li>)}
            </ul>
          </div>
          <button type="button" onClick={() => void refresh()} className="shrink-0 rounded border border-rose-400/40 px-2 py-0.5 font-mono text-[10px] hover:bg-rose-500/15">
            Retry
          </button>
        </div>
      )}
      {(claims.some((c) => String(c.status).startsWith("DEMO_")) || (ch && !ch.configured)) && (
        <div className="flex gap-2 rounded-xl border border-amber-300/30 bg-amber-300/5 px-3.5 py-2.5 text-xs text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span><strong>Mock clearinghouse mode:</strong> seeded claims run the full pipeline (draft → scrubbed → hold → submitted → paid/denied/appeal) with mock ERA postings. Nothing was transmitted to Claim.MD or ForwardHealth and no payment was received.{ch && !ch.configured ? ` ${ch.detail}` : ""}</span>
        </div>
      )}
      <section className="flex flex-wrap gap-1.5" aria-label="Claim pipeline">
        {["all", "DEMO_DRAFT", "DEMO_SCRUBBED", "DEMO_HOLD", "DEMO_SUBMITTED", "DEMO_PAID", "DEMO_DENIED", "DEMO_APPEAL"].map((st) => (
          <button key={st} onClick={() => setStatus(st)}
            className={`rounded-full border px-2.5 py-1 font-mono text-[11px] ${status === st ? "border-[#7bd0ff] text-[#7bd0ff]" : "border-[#3e4850] text-[#88929b] hover:text-[#e1e2e8]"}`}>
            {st === "all" ? `All (${claims.length})` : `${st.replace("DEMO_", "")} (${claims.filter((c) => c.status === st).length})`}
          </button>
        ))}
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {[["Billed (filtered)", money(billed)], ["Paid", money(paid)],
          ["Outstanding / adjustment", money(billed - paid)],
          ["Clean scrubbed", billingKpis?.clean_claim_first_pass_pct != null ? `${billingKpis.clean_claim_first_pass_pct}%` : `${clean} / ${filtered.length}`], ["Holds", String(held)]].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-[#3e4850] bg-[#1d2024] p-4">
            <div className="font-mono text-[11px] uppercase tracking-wider text-[#88929b]">{k}</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#e1e2e8]">{v}</div>
          </div>
        ))}
      </section>

      <section className="flex flex-wrap items-center gap-2 rounded-xl border border-[#3e4850] bg-[#1d2024] p-3">
        <label className="relative">
          <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-[#88929b]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search claim, client, code…" className={`${inputCls} pl-7`} />
        </label>
        <select value={payer} onChange={(e) => setPayer(e.target.value)} className={inputCls} aria-label="Payer filter">
          <option value="all">All payers</option>{payers.map((p) => <option key={p}>{p}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls} aria-label="Status filter">
          <option value="all">All statuses</option>{statuses.map((s) => <option key={s}>{s}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-[11px] text-[#88929b]">DOS
          <input type="date" value={dosFrom} onChange={(e) => setDosFrom(e.target.value)} className={inputCls} />
          <span>–</span>
          <input type="date" value={dosTo} onChange={(e) => setDosTo(e.target.value)} className={inputCls} />
        </label>
        {(query || payer !== "all" || status !== "all" || dosFrom || dosTo) && (
          <button className={btn} onClick={() => { setQuery(""); setPayer("all"); setStatus("all"); setDosFrom(""); setDosTo(""); }}>Clear filters</button>
        )}
        <span className="ml-auto text-xs text-[#88929b]">Showing {filtered.length} of {claims.length} claims</span>
        <button className={btn} onClick={() => void refresh()}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </section>

      <section className="overflow-x-auto rounded-xl border border-[#3e4850] bg-[#1d2024]">
        <table className="w-full border-collapse text-left">
          <thead><tr className="border-b border-[#3e4850] bg-[#191c20] font-mono text-[11px] uppercase tracking-wider text-[#88929b]">
            {["Claim", "Client", "Payer", "DOS", "Code / Units", "Billed", "Paid", "Adjustment", "Status", "Actions"].map((h) => (
              <th key={h} className={`px-3.5 py-2.5 font-medium ${["Billed", "Paid", "Adjustment", "Actions"].includes(h) ? "text-right" : ""}`}>{h}</th>
            ))}
          </tr></thead>
          <tbody className="divide-y divide-[#3e4850] text-[13px]">
            {filtered.length === 0 && <tr><td colSpan={10} className="px-3.5 py-10 text-center text-[#88929b]">No claims match these filters.</td></tr>}
            {filtered.map((c) => {
              const adj = Number(c.paid_amount ?? 0) > 0 ? Number(c.billed_amount ?? 0) - Number(c.paid_amount ?? 0) : null;
              return (
                <tr key={c.id} onClick={() => void openDetail(c)} tabIndex={0} title="Click for claim detail drawer"
                  onKeyDown={(e) => { if (e.key === "Enter") void openDetail(c); }}
                  className={`cursor-pointer transition hover:bg-[#272a2f] focus:bg-[#272a2f] focus:outline-none ${selected?.id === c.id ? "bg-[#7bd0ff]/5" : ""}`}>
                  <td className="px-3.5 py-2.5 font-mono text-xs text-[#7bd0ff]">
                    <button className="underline decoration-dotted underline-offset-2 hover:text-white" onClick={(e) => { e.stopPropagation(); void openDetail(c); }}>{String(c.claim_number ?? c.id).replace(/^DEMO-/, "")}</button>
                    </td>
                  <td className="px-3.5 py-2.5 font-medium text-[#e1e2e8]">{c.client_name}</td>
                  <td className="px-3.5 py-2.5 text-[#bec8d2]">{String(c.payer_name ?? c.payer_id ?? "").replace(/^\[DEMO\]\s*/i, "")}</td>
                  <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-[#bec8d2]">{c.service_date ?? "—"}</td>
                  <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-[#e1e2e8]">
                    <button title="Code details" className="rounded border border-[#3e4850] px-1.5 py-0.5 text-[#7bd0ff] hover:border-[#7bd0ff]"
                      onClick={(e) => { e.stopPropagation(); openCode(c.service_code); }}>{c.service_code}</button> · {c.units}u</td>
                  <td className="px-3.5 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">{money(c.billed_amount)}</td>
                  <td className="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums">{money(c.paid_amount)}</td>
                  <td className="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums text-[#88929b]">{adj === null ? "—" : money(adj)}</td>
                  <td className="px-3.5 py-2.5"><span className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${statusTone(c)}`}>{String(c.status).replace(/^DEMO_/, "")} · {c.scrub_status}</span></td>
                  <td className="px-3.5 py-2.5" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-end gap-1.5">
                      <button className={btn} title="Preview CMS-1500" onClick={() => setPreview(c)}><Eye className="h-3.5 w-3.5" /></button>
                      <button className={btn} disabled={!!busy} onClick={() => void act("Scrub", () => api.scrubClaim(c.id), c)}>SCRUB</button>
                      <a className={btn} title="Export 837P file" href={`/api/billing/claims/${encodeURIComponent(c.id)}/export.837`} download><Download className="h-3.5 w-3.5" />837</a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className="overflow-hidden rounded-xl border border-[#3e4850] bg-[#10151b]">
        <button className="flex w-full items-center gap-2 px-4 py-3 text-left" onClick={() => setEdiOpen((v) => !v)} aria-expanded={ediOpen}>
          {ediOpen ? <ChevronDown className="h-4 w-4 text-[#7bd0ff]" /> : <ChevronRight className="h-4 w-4 text-[#7bd0ff]" />}
          <Radio className={`h-4 w-4 ${tx ? "text-[#4fdbc8]" : "text-[#88929b]"}`} />
          <span className="text-sm font-semibold text-[#e1e2e8]">EDI data movement — ForwardHealth 837P transmission</span>
          <span className="ml-auto font-mono text-[11px] text-[#88929b]">
            {tx ? `${tx.mode} · ${tx.request?.claim_number ?? ""} · ${String(tx.at ?? "").replace("T", " ").slice(0, 19)} UTC` : "submit a claim to watch the data move"}
          </span>
        </button>
        {ediOpen && (
          <div className="border-t border-[#3e4850]">
            {!tx ? <p className="px-4 py-4 text-xs text-[#88929b]">No transmission yet this session. Open a claim and choose Mock submit or Submit via Claim.MD — the actual 837P segments, request JSON and acknowledgment will stream here.</p> : (
              <>
                <div className="flex flex-wrap gap-1.5 px-4 pt-3">
                  {(["timeline", "segments", "request", "response"] as const).map((t) => (
                    <button key={t} onClick={() => setEdiTab(t)}
                      className={`rounded-full border px-2.5 py-1 font-mono text-[11px] capitalize ${ediTab === t ? "border-[#7bd0ff] text-[#7bd0ff]" : "border-[#3e4850] text-[#88929b]"}`}>
                      {t === "segments" ? "837P segments" : t}
                    </button>
                  ))}
                  <span className="ml-auto text-[11px] text-amber-200">{tx.mode === "MOCK" ? "MOCK — nothing transmitted" : tx.mode}</span>
                </div>
                {ediTab === "timeline" && (
                  <ol className="space-y-0 px-4 py-3">
                    {txLog.map((e, i) => (
                      <li key={i} className="flex gap-3 border-l border-[#3e4850] py-2 pl-4 text-xs">
                        <span className="font-mono text-[#88929b]">{e.at}</span>
                        <span className="font-semibold text-[#4fdbc8]">{e.event}</span>
                        <span className="text-[#bec8d2]">{e.detail}</span>
                      </li>
                    ))}
                    {txLog.length === 0 && <li className="py-2 text-xs text-[#88929b]">Building transmission…</li>}
                  </ol>
                )}
                {ediTab === "segments" && (
                  <div className="max-h-[50dvh] overflow-auto px-4 py-3 font-mono text-xs leading-relaxed">
                    {(tx.segments ?? []).map((seg: string, i: number) => (
                      <div key={i} className="flex gap-3 py-0.5">
                        <span className="w-10 shrink-0 text-[#7bd0ff]">{seg.split("*")[0]}</span>
                        <span className="break-all text-[#bec8d2]">{seg}~</span>
                        <span className="hidden shrink-0 text-[#88929b] lg:inline">{SEGMENT_NOTES[seg.split("*")[0]] ?? ""}</span>
                      </div>
                    ))}
                  </div>
                )}
                {ediTab === "request" && (
                  <pre className="max-h-[50dvh] overflow-auto px-4 py-3 font-mono text-xs leading-relaxed text-[#bec8d2]">
                    {JSON.stringify({ method: tx.method, endpoint: tx.endpoint, payer_route: tx.payer_route, content_type: tx.content_type, auth: tx.auth, body: tx.request }, null, 2)}
                  </pre>
                )}
                {ediTab === "response" && (
                  <pre className="max-h-[50dvh] overflow-auto px-4 py-3 font-mono text-xs leading-relaxed text-[#bec8d2]">
                    {JSON.stringify(tx.response, null, 2)}
                  </pre>
                )}
              </>
            )}
          </div>
        )}
      </section>

      <section className="grid gap-3 xl:grid-cols-2">
        <div className="rounded-xl border border-[#3e4850] bg-[#1d2024] p-4">
          <h2 className="text-sm font-semibold text-[#e1e2e8]">835 ERA / Remittance</h2>
          {era.length === 0 ? <p className="mt-2 text-xs text-[#88929b]">No remittances posted yet.</p> : (
            <ul className="mt-2 divide-y divide-[#3e4850] text-xs">
              {era.slice(0, 8).map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <button title="Remittance detail" className="font-mono text-[#7bd0ff] underline decoration-dotted underline-offset-2 hover:text-white" onClick={() => setEraPopup(e)}>{e.check_eft_number}</button>
                  <span className="text-[#bec8d2]">{String(e.payer_name ?? "").replace(/^\[DEMO\]\s*/i, "")}</span>
                  <span className="ml-auto font-mono tabular-nums">billed {money(e.billed_amount)} · paid {money(e.paid_amount)} · adj {money(e.adjustment_amount)}</span>
                  <span className="rounded border border-[#3e4850] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2]">{String(e.status).replace(/^DEMO_/, "")}{e.carc_code ? ` · ${e.carc_code}${e.rarc_code ? "/" + e.rarc_code : ""}` : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-xl border border-[#3e4850] bg-[#1d2024] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#e1e2e8]">Coding lookup</h2>
            <input value={codeQ} onChange={(e) => setCodeQ(e.target.value)} placeholder="Search T1019, attendant…" className={inputCls} aria-label="Coding lookup search" />
          </div>
          <ul className="mt-2 divide-y divide-[#3e4850] text-xs">
            {codes.filter((c) => !codeQ || `${c.code} ${c.description}`.toLowerCase().includes(codeQ.toLowerCase())).map((c) => (
              <li key={c.code} className="cursor-pointer py-2 hover:bg-[#272a2f]" onClick={() => setCodePopup(c)} title="Code details">
                <span className="font-mono font-semibold text-[#7bd0ff] underline decoration-dotted underline-offset-2">{c.code}</span>
                <span className="ml-2 text-[#e1e2e8]">{c.description}</span>
                <span className="ml-2 text-[#88929b]">{c.unit}{c.typical_rate ? ` · ~${money(c.typical_rate)}` : ""}</span>
                <p className="mt-0.5 text-[#88929b]">{c.wi_medicaid}</p>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-[#88929b]">Reference only — confirm current ForwardHealth/MCO fee schedule before billing.</p>
        </div>
      </section>

      <EraAgingSection />

      <p className="text-[11px] text-[#88929b]">Adjustment = billed − paid where a payment is posted; “—” means no payment/ERA posting yet, not a $0 adjustment. Click a claim for detail, scrubber findings and submission.</p>

      {selected && (
        <div className="fixed inset-0 z-[80] flex justify-end bg-black/60" onClick={() => setSelected(null)}>
          <aside className="h-full w-full max-w-xl overflow-y-auto border-l border-[#3e4850] bg-[#14181d] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-xs text-[#7bd0ff]">{selected.claim_number}</div>
                <h2 className="text-lg font-semibold text-[#e1e2e8]">{selected.client_name}</h2>
                <span className={`mt-1 inline-block rounded border px-1.5 py-0.5 font-mono text-[11px] ${statusTone(detail ?? selected)}`}>
                  {(detail ?? selected).status} · {(detail ?? selected).scrub_status}
                </span>
              </div>
              <button className={btn} onClick={() => setSelected(null)} aria-label="Close claim detail"><X className="h-4 w-4" /></button>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              {[["Payer", String(selected.payer_name ?? selected.payer_id ?? "").replace(/^\[DEMO\]\s*/i, "")], ["Date of service", selected.service_date],
                ["Procedure", `${selected.service_code} (T1019 = personal care, 15-min units)`],
                ["Units × rate", `${selected.units} × ${money(selected.rate)}`],
                ["Billed", money(selected.billed_amount)], ["Paid", money(selected.paid_amount)],
                ["Check / EFT", selected.check_number ?? "—"],
                ["Adjustment", Number(selected.paid_amount ?? 0) > 0 ? money(Number(selected.billed_amount) - Number(selected.paid_amount)) : "— (no payment posted)"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-[#3e4850] bg-[#1d2024] p-3">
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">{k}</dt>
                  <dd className="mt-0.5 text-[#e1e2e8]">{v ?? "—"}</dd>
                </div>
              ))}
            </dl>

            {detail?.demo_metadata && (
              <>
                <div className="mt-5 flex gap-2 rounded-lg border border-amber-300/30 bg-amber-300/5 px-3 py-2 text-xs text-amber-100">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{detail.demo_metadata.notice} Clearinghouse: {detail.demo_metadata.clearinghouse}.
                </div>
                {detail.demo_metadata.denial && (
                  <div className="mt-3 rounded-lg border border-[#ffb4ab]/40 bg-[#93000a]/20 p-3 text-xs">
                    <div className="font-mono text-[#ffb4ab]">Denial {detail.demo_metadata.denial.carc}{detail.demo_metadata.denial.rarc ? ` / ${detail.demo_metadata.denial.rarc}` : ""}</div>
                    <p className="mt-1 text-[#bec8d2]">{detail.demo_metadata.denial.description}</p>
                    <p className="mt-1 text-[#7bd0ff]">Fix: {detail.demo_metadata.denial.fix}</p>
                  </div>
                )}
                <h3 className="mt-6 text-sm font-semibold text-[#e1e2e8]">Claim timeline</h3>
                <ol className="mt-2 space-y-0 border-l border-[#3e4850] pl-4">
                  {(detail.demo_metadata.timeline ?? []).map((t: any, i: number) => (
                    <li key={i} className="relative py-1.5 text-xs">
                      <span className="absolute -left-[21px] top-2.5 h-2 w-2 rounded-full bg-[#7bd0ff]" />
                      <span className="font-mono uppercase text-[#88929b]">{t.event}</span>
                      <span className="ml-2 text-[#e1e2e8]">{t.label}</span>
                      <span className="ml-2 font-mono text-[10px] text-[#88929b]">{String(t.at ?? "").slice(0, 10)}</span>
                    </li>
                  ))}
                </ol>
              </>
            )}

            <h3 className="mt-6 flex items-center gap-2 text-sm font-semibold text-[#e1e2e8]"><FileCheck2 className="h-4 w-4 text-[#7bd0ff]" /> Scrubber findings</h3>
            {!detail ? <p className="mt-2 text-xs text-[#88929b]">Loading claim detail…</p>
              : findings.length === 0 ? <p className="mt-2 text-xs text-[#88929b]">Not scrubbed yet — run SCRUB to evaluate this claim.</p>
              : <ul className="mt-2 space-y-2">{findings.map((f: any, i: number) => {
                  const guide = GUIDANCE.find(([re]) => re.test(`${f.check} ${f.notes}`))?.[1];
                  const ok = f.status === "PASSED";
                  return (
                    <li key={i} className="rounded-lg border border-[#3e4850] bg-[#1d2024] p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#e1e2e8]">{f.check}</span>
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${ok ? "border-[#4fdbc8]/40 text-[#4fdbc8]" : f.status === "FAILED" ? "border-[#ffb4ab]/50 text-[#ffb4ab]" : "border-amber-300/40 text-amber-200"}`}>{f.status}</span>
                      </div>
                      {f.notes && <p className="mt-1 text-[#bec8d2]">{f.notes}</p>}
                      {guide && !ok && <p className="mt-1.5 text-[#7bd0ff]">Fix: {guide}</p>}
                    </li>
                  );
                })}</ul>}

            <h3 className="mt-6 text-sm font-semibold text-[#e1e2e8]">CMS-1500 — click to expand</h3>
            <PdfThumbnail src={`/api/billing/claims/${encodeURIComponent(selected.id)}/cms1500.pdf`} title={`CMS-1500 preview · ${selected.claim_number}`} subtitle="Facsimile generated from stored 837P data" fileName={`${selected.claim_number}-cms1500-preview.pdf`} onOpen={() => setPreview(selected)} className="mt-2 h-56 w-full max-w-[220px]" />
            <div className="mt-6 flex flex-wrap gap-2">
              <button className={btn} onClick={() => setPreview(selected)}><Eye className="h-3.5 w-3.5" /> CMS-1500 preview</button>
              <button className={btn} disabled={!!busy} onClick={() => void act("Scrub", () => api.scrubClaim(selected.id), selected)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Run scrubber</button>
              <a className={btn} href={`/api/billing/claims/${encodeURIComponent(selected.id)}/export.837`} download>
                <Download className="h-3.5 w-3.5" /> Export 837P</a>
              <button className={btn} onClick={async () => {
                try { const r = await api.rawClaim837P(selected.id);
                  setRawEdi({ claimId: selected.claim_number, edi: String(r.edi_837p ?? "").replace(/~/g, "~\n") });
                } catch (e) { pushToast(`EDI fetch failed: ${e instanceof Error ? e.message : String(e)}`, "error"); }
              }}><Code2 className="h-3.5 w-3.5" /> Raw 837P</button>
              <button className={`${btn} ${ch?.configured ? "border-[#7bd0ff] text-[#7bd0ff]" : ""}`} disabled={!!busy || (!ch?.configured && !String(selected.status).startsWith("DEMO_"))}
                title={String(selected.status).startsWith("DEMO_") ? "Mock submit — nothing transmits" : ch?.configured ? "Transmit to Claim.MD" : "Claim.MD not configured on server"}
                onClick={() => void act("Submit", () => api.submitClaim(selected.id), selected)}>
                <Send className="h-3.5 w-3.5" /> {String(selected.status).startsWith("DEMO_") ? "Mock submit" : "Submit via Claim.MD"}</button>
            </div>
            {!ch?.configured && <p className="mt-2 text-[11px] text-amber-200">Submission disabled until CLAIM_MD_ACCOUNT_KEY is set on Render and ForwardHealth trading-partner approval is confirmed with Claim.MD.</p>}
          </aside>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" onClick={() => setPreview(null)}>
          <div className="w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <PdfViewer src={`/api/billing/claims/${encodeURIComponent(preview.id)}/cms1500.pdf`}
              title={`CMS-1500 preview · ${preview.claim_number}`}
              subtitle="Facsimile generated from stored 837P data — not the official red-ink form"
              fileName={`${preview.claim_number}-cms1500-preview.pdf`} heightClassName="h-[70dvh]" />
            <button className={`${btn} mt-2`} onClick={() => setPreview(null)}>Close preview</button>
          </div>
        </div>
      )}

      {codePopup && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" onClick={() => setCodePopup(null)}>
          <div className="w-full max-w-md rounded-2xl border border-[#3e4850] bg-[#14181d] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div><div className="font-mono text-lg font-semibold text-[#7bd0ff]">{codePopup.code}</div>
              <div className="text-sm text-[#e1e2e8]">{codePopup.description}</div></div>
              <button className={btn} onClick={() => setCodePopup(null)} aria-label="Close code detail"><X className="h-4 w-4" /></button>
            </div>
            <dl className="mt-4 space-y-2 text-xs">
              <div className="rounded-lg border border-[#3e4850] bg-[#1d2024] p-3"><dt className="font-mono uppercase text-[#88929b]">Unit</dt><dd className="mt-0.5 text-[#e1e2e8]">{codePopup.unit || "—"}{codePopup.typical_rate ? ` · typical ~${money(codePopup.typical_rate)}` : ""}</dd></div>
              <div className="rounded-lg border border-[#3e4850] bg-[#1d2024] p-3"><dt className="font-mono uppercase text-[#88929b]">WI Medicaid / ForwardHealth</dt><dd className="mt-0.5 text-[#bec8d2]">{codePopup.wi_medicaid || "Confirm current ForwardHealth/MCO fee schedule and PA requirements before billing."}</dd></div>
              <div className="rounded-lg border border-[#3e4850] bg-[#1d2024] p-3"><dt className="font-mono uppercase text-[#88929b]">On claims</dt>
                <dd className="mt-0.5 text-[#bec8d2]">{claims.filter((c) => c.service_code === codePopup.code).length} claim(s) · {money(claims.filter((c) => c.service_code === codePopup.code).reduce((a, c) => a + Number(c.billed_amount ?? 0), 0))} billed</dd></div>
            </dl>
            <button className={`${btn} mt-4`} onClick={() => { setQuery(codePopup.code); setCodePopup(null); }}>Filter claims to {codePopup.code}</button>
          </div>
        </div>
      )}

      {eraPopup && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" onClick={() => setEraPopup(null)}>
          <div className="w-full max-w-md rounded-2xl border border-[#3e4850] bg-[#14181d] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div><div className="font-mono text-sm text-[#7bd0ff]">835 ERA · {eraPopup.check_eft_number}</div>
              <div className="text-sm text-[#e1e2e8]">{eraPopup.payer_name} · {eraPopup.status}</div></div>
              <button className={btn} onClick={() => setEraPopup(null)} aria-label="Close remittance detail"><X className="h-4 w-4" /></button>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              {[["Billed", money(eraPopup.billed_amount)], ["Paid", money(eraPopup.paid_amount)], ["Adjustment", money(eraPopup.adjustment_amount)]].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-[#3e4850] bg-[#1d2024] p-3">
                  <dt className="font-mono uppercase text-[#88929b]">{k}</dt><dd className="mt-0.5 font-mono text-[#e1e2e8]">{v}</dd></div>
              ))}
            </dl>
            {(eraPopup.carc_code || eraPopup.rarc_code) && (
              <div className="mt-3 rounded-lg border border-[#ffb4ab]/40 bg-[#93000a]/20 p-3 text-xs">
                <div className="font-mono text-[#ffb4ab]">Adjustment / denial {eraPopup.carc_code}{eraPopup.rarc_code ? ` / ${eraPopup.rarc_code}` : ""}</div>
                <p className="mt-1 text-[#bec8d2]">{eraPopup.carc_description ?? "See denial-code guidance in the claim drawer; correct and resubmit or appeal within ForwardHealth timely-filing limits."}</p>
                {eraPopup.fix && <p className="mt-1 text-[#7bd0ff]">Fix: {eraPopup.fix}</p>}
              </div>
            )}
            <p className="mt-3 text-[11px] text-[#88929b]">{`Posted ${eraPopup.posted_at ?? "—"}`}</p>
          </div>
        </div>
      )}

      {rawEdi && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4" onClick={() => setRawEdi(null)}>
          <div className="w-full max-w-2xl rounded-xl border border-[#3e4850] bg-[#1d2024]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#3e4850] px-4 py-3">
              <span className="text-sm font-semibold text-[#e1e2e8]">X12 837P segments · {rawEdi.claimId}</span>
              <button className={btn} onClick={() => setRawEdi(null)}>CLOSE</button>
            </div>
            <pre className="max-h-[60dvh] overflow-auto bg-[#0b0e12] p-4 font-mono text-xs leading-relaxed text-[#bec8d2]">{rawEdi.edi}</pre>
          </div>
        </div>
      )}
      {/* Slide-Out Drawer: Ready-to-Bill Verified EVV Shifts */}
      <SlideOverDrawer
        open={shiftsDrawerOpen}
        onClose={() => setShiftsDrawerOpen(false)}
        eyebrow="EVV → 837P Revenue Feed"
        title="Ready-to-Bill Completed EVV Shifts"
        subtitle="Completed visits not yet attached to an 837P claim."
        size="lg"
        badge={<StatusPill tone="info" dot>{billableShifts.length} shifts</StatusPill>}
      >
        {billableShifts.length === 0 ? (
          <EmptyState
            icon={<FileCheck2 className="h-5 w-5" />}
            title="No unbilled completed EVV shifts"
            description="Completed EVV visits with no claim attached will appear here for 1-click claim generation."
          />
        ) : (
          <div className="space-y-2.5">
            {billableShifts.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-xs"
                style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
              >
                <div className="min-w-0">
                  <p className="font-semibold" style={{ color: "var(--pca-ink)" }}>
                    {s.client_name ?? s.client_id}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px]" style={{ color: "var(--pca-muted)" }}>
                    {String(s.start_time ?? "").slice(0, 16)} · {s.caregiver_name ?? "PCW"} · {s.service_code ?? "T1019"} ({s.units ?? 0}u)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={async () => {
                    setBusy(`gen-${s.id}`);
                    try {
                      await api.createClaim({
                        client_id: s.client_id,
                        payer_id: s.payer_id ?? "FWD-T19",
                        evv_shift_ids: [String(s.id)],
                        service_code: s.service_code ?? "T1019",
                        units: Math.max(1, Number(s.units ?? 16)),
                        service_date: String(s.start_time ?? new Date().toISOString()).slice(0, 10),
                      });
                      pushToast(`Generated 837P draft claim from shift ${s.id}`, "success");
                      await refresh();
                    } catch (e) {
                      pushToast(`Claim generation failed: ${e instanceof Error ? e.message : String(e)}`, "error");
                    } finally {
                      setBusy("");
                    }
                  }}
                  className="rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: "var(--pca-accent)" }}
                >
                  Generate Claim
                </button>
              </div>
            ))}
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
}
