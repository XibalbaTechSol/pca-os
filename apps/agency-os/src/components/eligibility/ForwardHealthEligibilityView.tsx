import { ArrowRight, ChevronDown, FileCheck2, FileDown, RefreshCw, Search, ShieldCheck, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api, type ForwardHealthDashboard, type SavedEligibilityPdf } from "@/lib/api";
import PdfThumbnail from "@/components/shared/PdfThumbnail";
import { useAgencyStore, type AgencyView } from "@/store/agencyStore";

type EligRow = ForwardHealthDashboard["client_eligibility"][number];
type PaRow = ForwardHealthDashboard["submitted_prior_auths"][number];
type Transmission = {
  mode: string; simulated: boolean;
  steps: Array<{ label: string; detail: string }>;
  request: Record<string, unknown>; response: Record<string, unknown>;
  segments: Array<{ segment: string; label: string }>;
};
type Selection = { kind: "eligibility"; row: EligRow } | { kind: "pa"; row: PaRow };

const card = "rounded-xl border border-[#3e4850] bg-[#1d2024] p-4 text-left transition hover:border-[#7bd0ff]/60 hover:bg-[#272a2f]";
const btn = "inline-flex items-center gap-1.5 rounded-xl border border-[#3e4850] bg-[#272a2f] px-3 py-1.5 text-xs font-medium text-[#e1e2e8] hover:border-[#7bd0ff]/60";

function Facts({ row }: { row: Record<string, unknown> }) {
  const entries = Object.entries(row).filter(([k, v]) => k !== "saved_eligibility_pdf" && v !== null && v !== undefined && v !== "");
  return (
    <dl className="space-y-2">
      {entries.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 border-b border-[#2b3138] pb-2 text-xs">
          <dt className="capitalize text-zinc-500">{k.replaceAll("_", " ")}</dt>
          <dd className="break-all text-right text-zinc-200">{Array.isArray(v) ? v.join(", ") || "—" : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function ForwardHealthEligibilityView({ mode = "eligibility" }: { mode?: "eligibility" | "submitted-pas" }) {
  const isPas = mode === "submitted-pas";
  const { pushToast, setActiveView, openClientEhr } = useAgencyStore();
  const [data, setData] = useState<ForwardHealthDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "attention">("all");
  const [sel, setSel] = useState<Selection | null>(null);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [ediOpen, setEdiOpen] = useState(false);
  const [ediTab, setEdiTab] = useState<"segments" | "request" | "response">("segments");
  const [transmission, setTransmission] = useState<Transmission | null>(null);
  const [stepsShown, setStepsShown] = useState(0);
  const [autoSavePdf, setAutoSavePdf] = useState(() => {
    try { return window.localStorage.getItem("pca-eligibility-autosave-pdf") !== "off"; }
    catch { return true; }
  });
  const [lastResult, setLastResult] = useState<{
    client_id: string; eligibility_status: string; transport_mode: string;
    verified_at: string; summary: Record<string, unknown>;
    segments: Array<{ segment: string; label: string }>;
  } | null>(null);
  const [savedPdf, setSavedPdf] = useState<SavedEligibilityPdf | null>(null);
  const [savingPdf, setSavingPdf] = useState(false);

  const load = async () => {
    setError(null);
    try { setData(await api.forwardHealthDashboard()); }
    catch (err) { setData(null); setError(err instanceof Error ? err.message : String(err)); }
  };
  useEffect(() => { void load(); }, []);

  useEffect(() => {
    if (!transmission) return;
    setStepsShown(0);
    const t = window.setInterval(() => setStepsShown((n) => {
      if (n >= transmission.steps.length) { window.clearInterval(t); return n; }
      return n + 1;
    }), 450);
    return () => window.clearInterval(t);
  }, [transmission]);

  const verify = async (row: EligRow, forceSave = false) => {
    setVerifying(row.client_id);
    setEdiOpen(true);
    try {
      const res = await api.verifyForwardHealthEligibility(row.client_id, autoSavePdf || forceSave);
      if (res.transmission) setTransmission(res.transmission as Transmission);
      setLastResult({
        client_id: res.client_id, eligibility_status: res.eligibility_status,
        transport_mode: res.transport_mode, verified_at: res.verified_at,
        summary: res.summary ?? {}, segments: res.transmission?.segments ?? [],
      });
      setSavedPdf(res.saved_pdf ?? null);
      pushToast(res.saved_pdf
        ? `270/271 for ${res.client_name} saved to Drive + chart: ${res.saved_pdf.folder_path ?? "Eligibility & Prior Auth"}`
        : `270/271 for ${res.client_name}: ${res.eligibility_status}`, "success");
      await load();
    } catch (err) {
      pushToast(`Eligibility check failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally { setVerifying(null); }
  };

  const savePdf = async (row: EligRow) => {
    if (!lastResult || lastResult.client_id !== row.client_id) {
      await verify(row, true);
      return;
    }
    setSavingPdf(true);
    try {
      const res = await api.saveForwardHealthEligibilityPdf(row.client_id, lastResult);
      setSavedPdf(res.saved_pdf);
      pushToast(`Eligibility PDF saved to Drive + chart: ${res.saved_pdf.folder_path ?? "Eligibility & Prior Auth"}`, "success");
      await load();
    } catch (err) {
      pushToast(`Save PDF failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally { setSavingPdf(false); }
  };

  const toggleAutoSave = (on: boolean) => {
    setAutoSavePdf(on);
    try { window.localStorage.setItem("pca-eligibility-autosave-pdf", on ? "on" : "off"); } catch { /* ignore */ }
  };

  const q = query.trim().toLowerCase();
  const elig = useMemo(() => (data?.client_eligibility ?? []).filter((r) =>
    (filter !== "active" || r.is_active) && (filter !== "attention" || !r.is_active || !r.t1019_covered) &&
    (!q || `${r.client_name} ${r.medicaid_id} ${r.payer_name} ${r.eligibility_status}`.toLowerCase().includes(q)),
  ), [data, filter, q]);
  const pas = useMemo(() => (data?.submitted_prior_auths ?? []).filter((r) =>
    !q || `${r.pa_number} ${r.client_name} ${r.medicaid_id} ${r.status}`.toLowerCase().includes(q),
  ), [data, q]);
  const activeCount = (data?.client_eligibility ?? []).filter((r) => r.is_active).length;
  const attentionCount = (data?.client_eligibility ?? []).filter((r) => !r.is_active || !r.t1019_covered).length;
  const configured = data?.transport.configured;

  const nav = (items: Array<[AgencyView, string]>) => (
    <div className="mt-4 flex flex-wrap gap-2">
      {items.map(([v, l]) => (
        <button key={v} type="button" className={btn} onClick={() => setActiveView(v)}>{l}<ArrowRight className="h-3.5 w-3.5" /></button>
      ))}
    </div>
  );

  return (
    <div className="mx-auto h-full min-h-0 w-full max-w-[1480px] space-y-5 overflow-y-auto p-5 pb-24 lg:p-6 lg:pb-24">
      <div>
        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#7bd0ff]">{isPas ? "ForwardHealth · PA/RF F-11018 · CMS-485" : "ForwardHealth · X12 270/271 · Payer WIMCD"}</span>
        <h1 className="mt-1 flex items-center gap-2 text-lg font-semibold tracking-tight text-[#e1e2e8]">
          <ShieldCheck className="h-6 w-6 text-[#7bd0ff]" />{isPas ? "Submitted Prior Authorizations" : "ForwardHealth Eligibility"}
        </h1>
        <p className="mt-0.5 text-xs text-zinc-400">{isPas ? "Submitted PA/RF, CMS-485 and PCST packets with status and official PDFs — its own module, separate from ForwardHealth Eligibility and Prior Authorization." : "270/271 eligibility verification — its own module, separate from Submitted PAs, Forms, Referral & Intake, and Prior Authorization."}</p>
      </div>

      {!isPas && (<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3e4850] bg-[#191c20] p-4 text-xs">
        <div>
          <strong className="text-[#e1e2e8]">{data?.transport.service ?? "ForwardHealth EDI transport"}</strong>
          <p className="mt-1 font-mono text-[11px] text-[#bec8d2]">
            {data ? `270/271 Endpoint: ${data.transport.eligibility_endpoint} · Payer ID: ${data.transport.payer_id}` : "Transport details unavailable until the dashboard loads."}
          </p>
          {!configured && data && <p className="mt-1 text-[11px] text-[#e3c27e]">Sandbox mode: checks build a real X12 270 and simulate the 271 locally — nothing is transmitted to Claim.MD or ForwardHealth until CLAIM_MD_ACCOUNT_KEY is set.</p>}
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-xl px-3 py-1 font-mono text-[11px] font-semibold ${!data ? "bg-[#272a2f] text-[#bec8d2]" : configured ? "bg-[#4fdbc8]/10 text-[#4fdbc8]" : "bg-[#e3c27e]/10 text-[#e3c27e]"}`}>
            {!data ? "TRANSPORT STATUS UNAVAILABLE" : configured ? "LIVE CLAIM.MD KEY ACTIVE" : "X12 270 SANDBOX FALLBACK (SET CLAIM_MD_ACCOUNT_KEY FOR LIVE)"}
          </span>
          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#bec8d2]">
            <input type="checkbox" checked={autoSavePdf} onChange={(e) => toggleAutoSave(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#7bd0ff]" />
            Auto-save PDF to Drive + chart
          </label>
          <button type="button" className={btn} onClick={() => void load()}><RefreshCw className="h-3.5 w-3.5" />Refresh</button>
        </div>
      </div>)}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-[#e3c27e]/40 bg-[#e3c27e]/5 px-4 py-3 text-xs">
          <p className="text-[#e3c27e]">ForwardHealth dashboard unavailable — <span className="font-mono text-[11px] text-[#bec8d2]">{error}</span></p>
          <button type="button" className={btn} onClick={() => void load()}>Retry</button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(isPas ? ([
          ["Submitted PAs", data?.submitted_prior_auths.length ?? 0, "all", "Show all"],
          ["Approved", (data?.submitted_prior_auths ?? []).filter((r) => r.status === "APPROVED").length, "all", "Approved on record"],
          ["Awaiting decision", (data?.submitted_prior_auths ?? []).filter((r) => r.status !== "APPROVED").length, "all", "Not yet approved"],
          ["Authorized hrs/wk", (data?.submitted_prior_auths ?? []).reduce((n, r) => n + r.weekly_hours, 0).toFixed(1), "all", "T1019 total"],
        ] as const) : ([
          ["Clients tracked", data?.client_eligibility.length ?? 0, "all", "Show all"],
          ["Active eligible", activeCount, "active", "Filter active"],
          ["Needs attention", attentionCount, "attention", "Filter attention"],
          ["Submitted PAs", data?.submitted_prior_auths.length ?? 0, "all", "Open Submitted PAs module"],
        ] as const)).map(([label, value, f, hint]) => (
          <button key={label} type="button" className={card} onClick={() => {
            if (!isPas && label === "Submitted PAs") { setActiveView("submitted-pas"); return; }
            setFilter(f);
          }}>
            <div className="text-xs text-zinc-400">{label}</div>
            <div className="mt-1 text-3xl font-semibold text-zinc-100">{value}</div>
            <div className="mt-1 text-[11px] text-[#7bd0ff]">{hint} →</div>
          </button>
        ))}
      </div>

      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#bec8d2]" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={isPas ? "Search PA number, client, MID, status…" : "Search client, MID, payer, status…"}
          className="w-full rounded-xl border border-[#3e4850] bg-[#0b0e12] py-2 pl-9 pr-3 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]" />
      </div>

      {!isPas && (<>
      <section className="rounded-xl border border-[#3e4850] bg-[#191c20] p-5">
        <h2 className="mb-1 font-headline text-sm font-semibold text-[#e1e2e8]">ForwardHealth Client Eligibility (X12 270 / 271)</h2>
        <p className="mb-3 text-[11px] text-zinc-500">Click any row for details. Verify runs the 270/271 check and streams the EDI data movement below. Showing {elig.length} of {data?.client_eligibility.length ?? 0}.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#3e4850] font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
              <tr><th className="py-2.5 pr-3">Client</th><th className="py-2.5 pr-3">ForwardHealth MID</th><th className="py-2.5 pr-3">Payer / Program</th><th className="py-2.5 pr-3">271 Eligibility Status</th><th className="py-2.5 pr-3">T1019 Billable</th><th className="py-2.5 pr-3">ACA § 6407 F2F</th><th className="py-2.5 pr-3">Saved PDF</th><th className="py-2.5 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-[#3e4850]">
              {elig.length === 0 ? (
                <tr><td colSpan={8} className="py-6 text-center text-[11px] text-[#88929b]">{data ? "No eligibility records match." : "No eligibility data loaded."}</td></tr>
              ) : elig.map((row) => (
                <tr key={row.client_id} tabIndex={0} onClick={() => setSel({ kind: "eligibility", row })}
                  onKeyDown={(e) => { if (e.key === "Enter") setSel({ kind: "eligibility", row }); }}
                  className="cursor-pointer hover:bg-[#272a2f]">
                  <td className="py-2.5 pr-3 font-semibold text-[#7bd0ff] underline decoration-dotted underline-offset-4">{row.client_name}</td>
                  <td className="py-2.5 pr-3 font-mono text-[#7bd0ff]">{row.medicaid_id}</td>
                  <td className="py-2.5 pr-3"><div className="text-[#e1e2e8]">{row.payer_name}</div><div className="text-[11px] text-[#bec8d2]">{row.program}</div></td>
                  <td className="py-2.5 pr-3"><span className={`inline-flex rounded-xl px-2 py-0.5 text-[11px] font-semibold ${row.is_active ? "bg-[#4fdbc8]/10 text-[#4fdbc8]" : "bg-[#e3c27e]/10 text-[#e3c27e]"}`}>{row.eligibility_status}</span></td>
                  <td className="py-2.5 pr-3">{row.t1019_covered ? <span className="font-semibold text-[#4fdbc8]">Yes (T1019)</span> : <span className="text-[#e3c27e]">Pending</span>}</td>
                  <td className="py-2.5 pr-3 text-[#bec8d2]">{row.f2f_status}</td>
                  <td className="py-2.5 pr-3" onClick={(e) => e.stopPropagation()}>
                    {row.saved_eligibility_pdf
                      ? <PdfThumbnail src={row.saved_eligibility_pdf.pdf_url} title={row.saved_eligibility_pdf.title ?? `Eligibility — ${row.client_name}`} className="h-14 w-11" />
                      : <span className="text-[11px] text-[#88929b]">Not saved</span>}
                  </td>
                  <td className="py-2.5 text-right">
                    <button type="button" disabled={verifying === row.client_id}
                      onClick={(e) => { e.stopPropagation(); void verify(row); }}
                      className="rounded-xl bg-[#7bd0ff] px-3 py-1 font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50">
                      {verifying === row.client_id ? "Checking…" : "Verify 270/271"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* EDI data movement, like Billing */}
      <section className="rounded-xl border border-[#3e4850] bg-[#191c20]">
        <button type="button" className="flex w-full items-center justify-between p-4 text-left" onClick={() => setEdiOpen((o) => !o)}>
          <span className="text-sm font-semibold text-[#e1e2e8]">EDI data movement — 270 inquiry / 271 response</span>
          <ChevronDown className={`h-4 w-4 text-zinc-400 transition ${ediOpen ? "rotate-180" : ""}`} />
        </button>
        {ediOpen && (
          <div className="space-y-4 border-t border-[#3e4850] p-4">
            {!transmission ? (
              <p className="text-xs text-zinc-400">Run Verify 270/271 on a client and the actual transmission — steps, annotated X12 segments, request and response — streams here.</p>
            ) : (
              <>
                <p className="text-xs text-zinc-300">Mode: <strong>{transmission.mode}</strong>{transmission.simulated ? " — simulated 271, nothing transmitted" : " — live Claim.MD response"}</p>
                {savedPdf && (
                  <div className="flex items-center gap-3 rounded-xl border border-[#3e4850] bg-[#14181d] p-3">
                    <PdfThumbnail src={savedPdf.pdf_url} title={savedPdf.title ?? "Eligibility verification"} className="h-20 w-16 shrink-0" />
                    <div className="min-w-0 text-xs">
                      <div className="font-semibold text-[#e1e2e8]">Saved to Drive + client chart</div>
                      <div className="truncate text-[#bec8d2]">{savedPdf.title}</div>
                      <div className="truncate font-mono text-[11px] text-[#88929b]">{savedPdf.folder_path}</div>
                      <div className="text-[11px] text-[#88929b]">Click the preview to open the full PDF.</div>
                    </div>
                  </div>
                )}
                <ol className="space-y-1.5">
                  {transmission.steps.slice(0, stepsShown).map((s, i) => (
                    <li key={i} className="text-xs text-zinc-300"><span className="text-[#4fdbc8]">✓</span> <strong>{s.label}</strong> — <span className="text-zinc-400">{s.detail}</span></li>
                  ))}
                </ol>
                <div className="flex gap-1">
                  {(["segments", "request", "response"] as const).map((t) => (
                    <button key={t} type="button" onClick={() => setEdiTab(t)}
                      className={`rounded-lg px-3 py-1 text-[11px] font-semibold uppercase tracking-wider ${ediTab === t ? "bg-[#7bd0ff] text-[#00354a]" : "bg-[#272a2f] text-zinc-300"}`}>
                      {t === "segments" ? "270 segments" : t}
                    </button>
                  ))}
                </div>
                {ediTab === "segments" ? (
                  <div className="max-h-80 space-y-1 overflow-y-auto font-mono text-[11px]">
                    {transmission.segments.map((s, i) => (
                      <div key={i} className="flex gap-3 border-b border-[#2b3138] py-1">
                        <span className="w-40 shrink-0 text-[#7bd0ff]">{s.label}</span>
                        <span className="break-all text-zinc-300">{s.segment}~</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-[#0b0e12] p-3 font-mono text-[11px] text-zinc-300">
                    {JSON.stringify(ediTab === "request" ? transmission.request : transmission.response, null, 2)}
                  </pre>
                )}
              </>
            )}
          </div>
        )}
      </section>

      </>)}

      {isPas && (<section id="submitted-pas" className="rounded-xl border border-[#3e4850] bg-[#191c20] p-5">
        <h2 className="mb-1 font-headline text-sm font-semibold text-[#e1e2e8]">Submitted ForwardHealth Prior Authorizations (PA/RF F-11018 · CMS-485 · PCST)</h2>
        <p className="mb-3 text-[11px] text-zinc-500">Click any row for details; PDF thumbnails expand to the full viewer. Showing {pas.length} of {data?.submitted_prior_auths.length ?? 0}.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#3e4850] font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
              <tr><th className="py-2.5 pr-3">PA Number</th><th className="py-2.5 pr-3">Client / MID</th><th className="py-2.5 pr-3">Payer / Process</th><th className="py-2.5 pr-3">Authorized T1019</th><th className="py-2.5 pr-3">Attached Forms</th><th className="py-2.5 pr-3">Status</th><th className="py-2.5 text-right">Official PDFs</th></tr>
            </thead>
            <tbody className="divide-y divide-[#3e4850]">
              {pas.length === 0 ? (
                <tr><td colSpan={7} className="py-6 text-center text-[11px] text-[#88929b]">{data ? "No submitted PAs match." : "No prior authorization data loaded."}</td></tr>
              ) : pas.map((pa) => (
                <tr key={pa.pa_number} tabIndex={0} onClick={() => setSel({ kind: "pa", row: pa })}
                  onKeyDown={(e) => { if (e.key === "Enter") setSel({ kind: "pa", row: pa }); }}
                  className="cursor-pointer hover:bg-[#272a2f]">
                  <td className="py-2.5 pr-3 font-mono font-bold text-[#7bd0ff] underline decoration-dotted underline-offset-4">{pa.pa_number}</td>
                  <td className="py-2.5 pr-3"><div className="font-semibold text-[#e1e2e8]">{pa.client_name}</div><div className="font-mono text-[11px] text-[#bec8d2]">{pa.medicaid_id}</div></td>
                  <td className="py-2.5 pr-3"><div className="text-[#e1e2e8]">{pa.payer_name}</div><div className="text-[11px] text-[#bec8d2]">Process {pa.process_type}</div></td>
                  <td className="py-2.5 pr-3 font-semibold text-[#4fdbc8]">{pa.weekly_hours.toFixed(1)} hrs/wk ({pa.weekly_units} units)</td>
                  <td className="py-2.5 pr-3"><div className="flex flex-wrap gap-1">{pa.attached_forms.length === 0
                    ? <span className="font-mono text-[10px] text-[#88929b]">None attached</span>
                    : pa.attached_forms.map((fn) => <span key={fn} className="rounded-xl bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2]">{fn}</span>)}</div></td>
                  <td className="py-2.5 pr-3"><span className={`inline-flex items-center gap-1 rounded-xl px-2 py-0.5 text-[11px] font-semibold ${pa.status === "APPROVED" ? "bg-[#4fdbc8]/10 text-[#4fdbc8]" : pa.status === "SUBMITTED" ? "bg-[#7bd0ff]/10 text-[#7bd0ff]" : "bg-[#e3c27e]/10 text-[#e3c27e]"}`}><FileCheck2 className="h-3 w-3" />{pa.status}</span></td>
                  <td className="py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex gap-1.5">
                      <span className="flex flex-col items-center gap-1"><PdfThumbnail src={pa.parf_pdf_url} title={`PA/RF — ${pa.client_name}`} className="h-16 w-[52px]" /><span className="text-[10px] text-[#bec8d2]">PA/RF</span></span>
                      <span className="flex flex-col items-center gap-1"><PdfThumbnail src={pa.cms485_pdf_url} title={`CMS-485 — ${pa.client_name}`} className="h-16 w-[52px]" /><span className="text-[10px] text-[#bec8d2]">485</span></span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>)}

      {sel && (
        <div className="fixed inset-0 z-[80] flex justify-end bg-black/50" onClick={() => setSel(null)}>
          <aside className="h-full w-full max-w-md overflow-y-auto border-l border-[#3e4850] bg-[#14181d] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <h2 className="text-lg font-semibold text-zinc-100">{sel.kind === "pa" ? sel.row.pa_number : sel.row.client_name}</h2>
              <button type="button" aria-label="Close" onClick={() => setSel(null)} className="text-zinc-400 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <p className="mb-3 text-xs text-zinc-400">{sel.kind === "pa"
              ? "Submitted PA detail — coverage ≠ authorized hours; approval status comes from the PA stage on record."
              : "Eligibility detail — a 271 confirms coverage, not authorized hours. Sandbox results are simulated until Claim.MD is configured."}</p>
            <Facts row={sel.row as unknown as Record<string, unknown>} />
            {sel.kind === "eligibility" && (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={verifying === sel.row.client_id}
                    onClick={() => void verify(sel.row)}
                    className="rounded-xl bg-[#7bd0ff] px-3 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50">
                    {verifying === sel.row.client_id ? "Checking…" : "Verify 270/271"}
                  </button>
                  <button type="button" disabled={savingPdf || verifying === sel.row.client_id}
                    onClick={() => void savePdf(sel.row)} className={btn}>
                    <FileDown className="h-3.5 w-3.5" />
                    {savingPdf ? "Saving…" : "Save PDF to Drive + chart"}
                  </button>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#bec8d2]">
                  <input type="checkbox" checked={autoSavePdf} onChange={(e) => toggleAutoSave(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#7bd0ff]" />
                  Auto-save PDF on every verification
                </label>
                {(savedPdf && lastResult?.client_id === sel.row.client_id ? savedPdf : sel.row.saved_eligibility_pdf) && (
                  <div className="flex items-center gap-3">
                    <PdfThumbnail
                      src={(savedPdf && lastResult?.client_id === sel.row.client_id ? savedPdf : sel.row.saved_eligibility_pdf)!.pdf_url}
                      title={`Eligibility verification — ${sel.row.client_name}`} className="h-24 w-[76px] shrink-0" />
                    <div className="min-w-0 text-[11px] text-[#bec8d2]">
                      <div className="font-semibold text-[#e1e2e8]">Latest saved verification</div>
                      <div className="break-all font-mono">{(savedPdf && lastResult?.client_id === sel.row.client_id ? savedPdf : sel.row.saved_eligibility_pdf)!.folder_path}</div>
                    </div>
                  </div>
                )}
              </div>
            )}
            {sel.kind === "pa" && (
              <div className="mt-4 flex gap-3">
                <span className="flex flex-col items-center gap-1"><PdfThumbnail src={sel.row.parf_pdf_url} title={`PA/RF — ${sel.row.client_name}`} className="h-28 w-[92px]" /><span className="text-[10px] text-[#bec8d2]">PA/RF</span></span>
                <span className="flex flex-col items-center gap-1"><PdfThumbnail src={sel.row.cms485_pdf_url} title={`CMS-485 — ${sel.row.client_name}`} className="h-28 w-[92px]" /><span className="text-[10px] text-[#bec8d2]">CMS-485</span></span>
              </div>
            )}
            <div className="mt-4">
              <button type="button" className={btn} onClick={() => openClientEhr(sel.row.client_id)}>Open client chart<ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
            {nav(isPas ? [["forwardhealth-eligibility", "ForwardHealth Eligibility"], ["prior-auth", "Prior Authorization"], ["forms", "Forms & PA packet"], ["billing", "837P Billing"]] : [["submitted-pas", "Submitted PAs"], ["prior-auth", "Prior Authorization"], ["forms", "Forms & PA packet"], ["referral-intake", "Referral & Intake"], ["billing", "837P Billing"]])}
          </aside>
        </div>
      )}
    </div>
  );
}
