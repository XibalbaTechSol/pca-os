import { ArrowRight, CalendarClock, CheckCircle2, Circle, ClipboardCheck, FileText, LayoutGrid, List, Milestone, RefreshCw, Search, ShieldCheck, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAgencyStore, type AgencyView } from "@/store/agencyStore";
import { buildClientTimeline as buildTimeline, daysTo, fmtD, parseD, refForClient } from "@/lib/clientTimeline";

type Row = Record<string, any>;
const card = "border border-[#3e4850] bg-[#1d2024] p-4 text-left transition hover:border-[#7bd0ff]/60 hover:bg-[#272a2f]";
const btn = "inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#272a2f] px-3 py-2 text-xs font-medium text-[#e1e2e8] hover:border-[#7bd0ff]/60";

function Shell({ eyebrow, title, sub, children }: any) {
  return <div className="mx-auto max-w-[1440px] space-y-4 p-5 lg:p-6">
    <div><span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">{eyebrow}</span>
    <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">{title}</h1>
    <p className="mt-0.5 text-xs text-zinc-400">{sub}</p></div>{children}</div>;
}
function Drawer({ title, onClose, children }: any) {
  return <div className="fixed inset-0 z-[80] flex justify-end bg-black/50" onClick={onClose}>
    <aside className="h-full w-full max-w-md overflow-y-auto border-l border-[#3e4850] bg-[#14181d] p-5" onClick={(e)=>e.stopPropagation()}>
      <div className="mb-4 flex items-start justify-between gap-3"><h2 className="text-lg font-semibold text-zinc-100">{title}</h2>
      <button aria-label="Close" onClick={onClose} className="text-zinc-400 hover:text-white"><X className="h-5 w-5"/></button></div>{children}</aside></div>;
}
function Facts({ row }: { row: Row }) {
  const entries = Object.entries(row).filter(([,v])=>v!==null&&v!==undefined&&v!==""&&typeof v!=="object").slice(0,24);
  return <dl className="space-y-2">{entries.map(([k,v])=><div key={k} className="flex justify-between gap-4 border-b border-[#2b3138] pb-2 text-xs">
    <dt className="capitalize text-zinc-500">{k.replaceAll("_"," ")}</dt><dd className="text-right text-zinc-200">{String(v)}</dd></div>)}</dl>;
}
function NavButtons({ items }: { items: Array<[AgencyView,string]> }) {
  const setActiveView = useAgencyStore(s=>s.setActiveView);
  return <div className="mt-4 flex flex-wrap gap-2">{items.map(([v,l])=><button key={v} className={btn} onClick={()=>setActiveView(v)}>{l}<ArrowRight className="h-3.5 w-3.5"/></button>)}</div>;
}
async function fetchRows(url: string, key: string): Promise<Row[]> {
  const r = await fetch(url); if(!r.ok) throw new Error(`${url} ${r.status}`);
  const d = await r.json(); return Array.isArray(d) ? d : (d[key] ?? d.items ?? []);
}

export function PriorAuthorizationView() {
  const [rows,setRows]=useState<Row[]>([]); const [sel,setSel]=useState<Row|null>(null);
  const [filter,setFilter]=useState("pa"); const [q,setQ]=useState(""); const [err,setErr]=useState("");
  const load=()=>fetchRows("/api/referrals","referrals").then(setRows).catch(e=>setErr(String(e)));
  useEffect(()=>{load();},[]);
  const blockers=(r:Row)=>[["Eligibility verified",/VERIFIED.*Active/i.test(r.insurance_271_status??"")],["F2F verified",/verified/i.test(r.f2f_status??"")&&!/not verified/i.test(r.f2f_status??"")],["ROI signed",/signed|complete|received/i.test(r.roi_status??"")],["Hours scored",Number(r.weekly_hours)>0],["RN assigned",!!r.assigned_rn]].filter(([,ok])=>!ok).map(([l])=>l as string);
  const shown=useMemo(()=>rows.filter(r=>(filter==="all"||(filter==="pa"?["pa_compile","pa_approved"].includes(r.stage):r.stage===filter))&&(!q||JSON.stringify(r).toLowerCase().includes(q.toLowerCase())))
    .sort((a,b)=>String(a.created_at??"").localeCompare(String(b.created_at??""))),[rows,filter,q]);
  const counts={compile:rows.filter(r=>r.stage==="pa_compile").length,approved:rows.filter(r=>r.stage==="pa_approved").length,total:rows.length};
  return <Shell eyebrow="Prior Authorization" title="Prior Authorization" sub="ForwardHealth PA compile, submission readiness, and approvals — separate from referral intake and the PA Copilot.">
    {err&&<p className="border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">Could not load referrals: {err}</p>}
    <div className="grid gap-3 sm:grid-cols-3">
      {[["PA compile",counts.compile,"pa_compile"],["PA approved",counts.approved,"pa_approved"],["All referrals",counts.total,"all"]].map(([l,v,f]:any)=>
        <button key={l} className={card} onClick={()=>setFilter(f)}><div className="text-xs text-zinc-400">{l}</div><div className="mt-1 text-3xl font-semibold text-zinc-100">{v}</div><div className="mt-1 text-[11px] text-[#7bd0ff]">Filter queue →</div></button>)}
    </div>
    <div className="flex flex-wrap gap-2"><button className={btn} onClick={load}><RefreshCw className="h-3.5 w-3.5"/>Refresh</button>
      <NavButtons items={[["pa-copilot","Open PA Copilot"],["forms","Forms & PA packet"],["referral-intake","Referral & Intake"],["pcst","PCST scoring"]]}/></div>
    <label className="flex items-center gap-2 border border-[#3e4850] bg-[#0b0e12] px-3 py-2"><Search className="h-4 w-4 text-zinc-500"/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search name, Medicaid ID, RN…" className="w-full bg-transparent text-xs text-zinc-100 outline-none"/></label>
    <section className="space-y-2"><h2 className="text-sm font-semibold text-zinc-200">PA queue ({shown.length})</h2>
      {shown.length===0&&<p className="border border-[#3e4850] bg-[#191c20] p-4 text-xs text-zinc-400">No referrals are in PA compile/approved right now. Switch to All referrals or advance a referral from Referral &amp; Intake.</p>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{shown.map(r=>
        <button key={r.id} className={card} onClick={()=>setSel(r)}>
          <div className="flex justify-between gap-2"><span className="font-medium text-zinc-100">{r.name??"Unnamed referral"}</span>
          <span className="bg-orange-500/15 px-2 py-0.5 text-[11px] text-orange-300">{String(r.stage??"unknown").replaceAll("_"," ")}</span></div>
          <p className="mt-2 text-xs text-zinc-400">{r.weekly_hours?`${r.weekly_hours} hrs/wk · ${r.weekly_units??"—"} T1019 units`:"Hours/units not scored yet"} · RN {r.assigned_rn??"unassigned"}</p>
          <p className="mt-1 text-[11px] text-zinc-500">271: {r.insurance_271_status??"unknown"} · F2F: {r.f2f_status??"unknown"} · ROI: {r.roi_status??"unknown"}</p>
          {blockers(r).length? <p className="mt-2 text-[11px] font-medium text-amber-300">Blocked: {blockers(r).join(" · ")}</p> : <p className="mt-2 text-[11px] font-medium text-emerald-300">Ready to submit — packet checks pass</p>}
          <span className="mt-3 inline-flex items-center gap-1 text-xs text-[#7bd0ff]">Open PA details <ArrowRight className="h-3.5 w-3.5"/></span>
        </button>)}</div></section>
    <section className="grid gap-3 md:grid-cols-3">
      {[["1 · Verify","270/271 eligibility, F2F window, signed ROI."],["2 · Compile","CMS-485, PCST F-11133, PA/RF packet and units grid."],["3 · Submit & track","ForwardHealth submission, approval, admit and schedule."]].map(([t,d])=>
      <div key={t} className={card}><ClipboardCheck className="mb-2 h-5 w-5 text-[#7bd0ff]"/><h3 className="text-sm font-semibold text-zinc-100">{t}</h3><p className="mt-1 text-xs text-zinc-400">{d}</p></div>)}
    </section>
    {sel&&<Drawer title={sel.name??"Prior authorization"} onClose={()=>setSel(null)}>
      <div className="mb-4 border border-[#3e4850] bg-[#191c20] p-3"><div className="text-xs font-semibold text-zinc-200">Submission readiness</div>
      {blockers(sel).length? <ul className="mt-2 space-y-1 text-xs text-amber-200">{blockers(sel).map(b=><li key={b}>☐ {b}</li>)}</ul>
      : <p className="mt-2 text-xs text-emerald-300">✓ Eligibility, F2F, ROI, scored hours, and RN assignment on record. Still confirm CMS-485/PCST signatures in Forms before submitting.</p>}</div>
      <Facts row={sel}/>
      <NavButtons items={[["pa-copilot","Draft with PA Copilot"],["forms","Open Forms & PA"],["pcst","Review PCST"],["referral-intake","Back to intake"]]}/></Drawer>}
  </Shell>;
}

// 60-day timeline model lives in @/lib/clientTimeline (single source of
// dates shared with the client chart timeline and calendar layer).
export function SixtyDayView() {
  const [clients, setClients] = useState<Row[]>([]); const [refs, setRefs] = useState<Row[]>([]);
  const [sel, setSel] = useState<Row | null>(null); const [err, setErr] = useState("");
  const [view, setView] = useState<"cards"|"list"|"timeline">(() => (localStorage.getItem("pca-60day-view") as any) || "cards");
  const [q, setQ] = useState(""); const [filter, setFilter] = useState("all");
  const load = () => { setErr("");
    fetchRows("/api/ehr/clients", "clients").then(setClients).catch(e => setErr(String(e)));
    fetchRows("/api/referrals", "referrals").then(setRefs).catch(() => {}); };
  useEffect(() => { load(); }, []);
  useEffect(() => { localStorage.setItem("pca-60day-view", view); }, [view]);
  const refFor = (c: Row) => refForClient(refs, c);
  const enriched = useMemo(() => clients.map(c => ({ c, ref: refFor(c), t: buildTimeline(c, refFor(c)) }))
    .sort((a, b) => (a.t.nextCycle.date?.getTime() ?? 0) - (b.t.nextCycle.date?.getTime() ?? 0)), [clients, refs]);
  const bucket = (e: typeof enriched[number]) => { const d = daysTo(e.t.nextCycle.date);
    return d !== null && d < 0 ? "overdue" : d !== null && d <= 14 ? "due14" : "upcoming"; };
  const paSoon = (e: typeof enriched[number]) => { const d = daysTo(e.t.paExpiry); return d !== null && d <= 45; };
  const counts = { all: enriched.length, overdue: enriched.filter(e => bucket(e) === "overdue").length,
    due14: enriched.filter(e => bucket(e) === "due14").length, pa: enriched.filter(paSoon).length };
  const shown = enriched.filter(e => (filter === "all" || (filter === "pa" ? paSoon(e) : bucket(e) === filter))
    && (!q || JSON.stringify(e.c).toLowerCase().includes(q.toLowerCase())));
  const tone = (d: number | null) => d === null ? "text-zinc-300" : d < 0 ? "text-red-300" : d <= 14 ? "text-amber-300" : "text-emerald-300";
  const dueLabel = (e: typeof enriched[number]) => { const d = daysTo(e.t.nextCycle.date);
    return `${e.t.nextCycle.label.split(" recert")[0]} due ${fmtD(e.t.nextCycle.date)}${d === null ? "" : d < 0 ? ` · ${-d}d overdue` : ` · ${d}d left`}`; };
  const seg = (v: typeof view, label: string, Icon: any) =>
    <button key={v} onClick={() => setView(v)} aria-pressed={view === v}
      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium ${view === v ? "bg-[#00bbff]/15 text-[#7bd0ff]" : "text-zinc-400 hover:text-zinc-100"}`}>
      <Icon className="h-3.5 w-3.5" />{label}</button>;
  return <Shell eyebrow="DHS 105.17" title="60-Day Recerts & Supervisory Visits"
    sub="Every client's clock in one place: intake → IA → CMS-485 → PA → 60-day cycles → PA expiry. Click a client for the full timeline.">
    {err && <p className="border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">Could not load clients: {err}</p>}
    <div className="grid gap-3 sm:grid-cols-4">
      {[["All clients", counts.all, "all"], ["Overdue", counts.overdue, "overdue"], ["Due ≤14 days", counts.due14, "due14"], ["PA expiring ≤45d", counts.pa, "pa"]].map(([l, v, f]: any) =>
        <button key={l} className={`${card} ${filter === f ? "border-[#7bd0ff]/70" : ""}`} onClick={() => setFilter(f)}>
          <div className="text-xs text-zinc-400">{l}</div><div className="mt-1 text-3xl font-semibold text-zinc-100">{v}</div>
          <div className="mt-1 text-[11px] text-[#7bd0ff]">Filter →</div></button>)}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex border border-[#3e4850] bg-[#191c20]">{seg("cards", "Cards", LayoutGrid)}{seg("list", "List", List)}{seg("timeline", "Timeline", Milestone)}</div>
      <label className="inline-flex items-center gap-2 border border-[#3e4850] bg-[#191c20] px-3 py-2 text-xs text-zinc-400">
        <Search className="h-3.5 w-3.5" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search client / RN / payer"
          className="w-44 bg-transparent text-zinc-100 outline-none placeholder:text-zinc-500" /></label>
      <button className={btn} onClick={load}><RefreshCw className="h-3.5 w-3.5" />Refresh</button>
      <NavButtons items={[["calendar", "RN Calendar"], ["clinical", "Care Plans"], ["ehr", "Clients"], ["submitted-pas", "Submitted PAs"]]} />
    </div>
    <p className="text-xs text-zinc-500">{shown.length} of {enriched.length} clients · <span className="text-amber-300/90">seeded</span> dates are derived from the recorded F2F date where the chart has no milestone date yet — recorded dates always win.</p>

    {view === "cards" && <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{shown.map(e => {
      const d = daysTo(e.t.nextCycle.date), pd = daysTo(e.t.paExpiry);
      return <button key={e.c.id} className={card} onClick={() => setSel(e.c)}>
        <div className="flex justify-between gap-2"><span className="font-medium text-zinc-100">{e.c.name ?? e.c.full_name}</span>
          <CalendarClock className="h-5 w-5 shrink-0 text-[#7bd0ff]" /></div>
        <p className={`mt-2 text-sm font-medium ${tone(d)}`}>{dueLabel(e)}{e.t.nextCycle.seeded && <span className="ml-1 text-[10px] uppercase text-amber-300/80">seeded</span>}</p>
        <div className="mt-2 h-1.5 bg-[#2b3138]"><div className={`h-full ${d !== null && d < 0 ? "bg-red-400" : d !== null && d <= 14 ? "bg-amber-400" : "bg-emerald-400"}`}
          style={{ width: `${Math.min(100, Math.max(4, 100 - ((d ?? 60) / 60) * 100))}%` }} /></div>
        <p className="mt-2 text-xs text-zinc-400">PA expires {fmtD(e.t.paExpiry)}{pd !== null ? ` · ${pd < 0 ? `${-pd}d ago` : `${pd}d left`}` : ""}</p>
        <p className="mt-1 truncate text-xs text-zinc-500">RN {e.c.assigned_rn ?? "unassigned"} · {e.c.payer_name ?? e.c.program ?? ""} · {e.c.status ?? ""}</p>
        <span className="mt-3 inline-flex items-center gap-1 text-xs text-[#7bd0ff]">Client timeline <ArrowRight className="h-3.5 w-3.5" /></span></button>; })}</div>}

    {view === "list" && <div className="overflow-x-auto border border-[#3e4850]"><table className="w-full min-w-[820px] text-left text-xs">
      <thead className="bg-[#191c20] text-zinc-400"><tr>{["Client", "Next 60-day", "Days", "PA expires", "PA days", "RN", "Payer", ""].map(h =>
        <th key={h} className="px-3 py-2.5 font-medium">{h}</th>)}</tr></thead>
      <tbody>{shown.map(e => { const d = daysTo(e.t.nextCycle.date), pd = daysTo(e.t.paExpiry);
        return <tr key={e.c.id} tabIndex={0} onClick={() => setSel(e.c)} onKeyDown={ev => ev.key === "Enter" && setSel(e.c)}
          className="cursor-pointer border-t border-[#2b3138] bg-[#1d2024] hover:bg-[#272a2f]">
          <td className="px-3 py-2.5 font-medium text-zinc-100">{e.c.name ?? e.c.full_name}</td>
          <td className="px-3 py-2.5 text-zinc-300">{fmtD(e.t.nextCycle.date)}{e.t.nextCycle.seeded && <span className="ml-1 text-[10px] uppercase text-amber-300/80">seeded</span>}</td>
          <td className={`px-3 py-2.5 font-medium ${tone(d)}`}>{d === null ? "—" : d < 0 ? `${-d} overdue` : d}</td>
          <td className="px-3 py-2.5 text-zinc-300">{fmtD(e.t.paExpiry)}</td>
          <td className={`px-3 py-2.5 ${tone(pd)}`}>{pd === null ? "—" : pd < 0 ? `${-pd} ago` : pd}</td>
          <td className="px-3 py-2.5 text-zinc-400">{e.c.assigned_rn ?? "—"}</td>
          <td className="max-w-[180px] truncate px-3 py-2.5 text-zinc-400">{e.c.payer_name ?? "—"}</td>
          <td className="px-3 py-2.5 text-[#7bd0ff]">Timeline →</td></tr>; })}</tbody></table></div>}

    {view === "timeline" && <div className="space-y-3">{shown.map(e => {
      const start = e.t.miles[0]?.date?.getTime() ?? Date.now(), end = e.t.paExpiry.getTime();
      const pos = (d: Date | null) => d ? Math.min(100, Math.max(0, ((d.getTime() - start) / Math.max(1, end - start)) * 100)) : 0;
      return <button key={e.c.id} className={`${card} w-full`} onClick={() => setSel(e.c)}>
        <div className="flex flex-wrap justify-between gap-2"><span className="font-medium text-zinc-100">{e.c.name ?? e.c.full_name}</span>
          <span className={`text-xs font-medium ${tone(daysTo(e.t.nextCycle.date))}`}>{dueLabel(e)} · PA expires {fmtD(e.t.paExpiry)}</span></div>
        <div className="relative mx-2 mb-1 mt-6 h-1 bg-[#2b3138]">
          <div className="absolute -top-1 h-3 w-0.5 bg-white" style={{ left: `${pos(new Date())}%` }} title="Today" />
          {e.t.miles.map((m, i) => <span key={i} title={`${m.label} · ${fmtD(m.date)}${m.seeded ? " (seeded)" : ""}`}
            className={`absolute -top-[5px] h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-[#14181d] ${m.kind === "expiry" ? "bg-red-400" : m.kind === "cycle" ? "bg-amber-400" : m.date && m.date.getTime() < Date.now() ? "bg-emerald-400" : "bg-zinc-500"}`}
            style={{ left: `${pos(m.date)}%` }} />)}
        </div>
        <div className="flex justify-between text-[10px] text-zinc-500"><span>Intake {fmtD(e.t.miles[0]?.date ?? null)}</span><span>Today</span><span>PA expiry {fmtD(e.t.paExpiry)}</span></div>
      </button>; })}</div>}
    {shown.length === 0 && !err && <p className="border border-[#3e4850] bg-[#191c20] p-4 text-xs text-zinc-400">No clients match this filter/search.</p>}

    {sel && (() => { const e = enriched.find(x => x.c.id === sel.id); if (!e) return null;
      return <Drawer title={`${sel.name ?? sel.full_name ?? "Client"} — timeline`} onClose={() => setSel(null)}>
        <div className="mb-4 grid grid-cols-2 gap-2 text-xs">
          <div className="border border-[#2b3138] bg-[#191c20] p-3"><div className="text-zinc-500">Next 60-day</div>
            <div className={`mt-1 font-semibold ${tone(daysTo(e.t.nextCycle.date))}`}>{fmtD(e.t.nextCycle.date)}</div></div>
          <div className="border border-[#2b3138] bg-[#191c20] p-3"><div className="text-zinc-500">PA expires</div>
            <div className={`mt-1 font-semibold ${tone(daysTo(e.t.paExpiry))}`}>{fmtD(e.t.paExpiry)}</div></div>
        </div>
        <ol className="relative space-y-4 border-l border-[#3e4850] pl-5">
          {e.t.miles.map((m, i) => { const past = m.date && m.date.getTime() < Date.now();
            return <li key={i} className="relative">
              <span className="absolute -left-[27px] top-0.5">{past
                ? <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                : <Circle className={`h-4 w-4 ${m.kind === "expiry" ? "text-red-400" : "text-amber-400"}`} />}</span>
              <div className="text-sm font-medium text-zinc-100">{m.label}
                {m.seeded && <span className="ml-2 bg-amber-500/15 px-1.5 py-0.5 text-[10px] uppercase text-amber-300">seeded</span>}</div>
              <div className="text-xs text-zinc-400">{fmtD(m.date)}{m.detail ? ` · ${m.detail}` : ""}</div></li>; })}
        </ol>
        <p className="mt-4 text-[11px] leading-relaxed text-zinc-500">Seeded milestones are derived from the recorded F2F date ({fmtD(parseD(sel.f2f_date))}) until the chart records actual intake/IA/485/PA dates. PA expiry seeds at approval +182 days when no expiry is on record.</p>
        <NavButtons items={[["calendar", "Schedule RN visit"], ["clinical", "Care plan"], ["ehr", "Client chart"], ["submitted-pas", "Submitted PAs"], ["pcst", "PCST"]]} />
      </Drawer>; })()}
  </Shell>;
}


export function ModuleIntro() {
  return <div className="mx-auto max-w-[1440px] px-5 pt-5 lg:px-6">
    <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">PCST · Form F-11133</span>
    <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-zinc-100"><FileText className="h-6 w-6 text-[#7bd0ff]"/>Personal Care Screening Tool (PCST)</h1>
    <p className="mt-0.5 flex items-center gap-1 text-xs text-zinc-400"><ShieldCheck className="h-3.5 w-3.5"/>ADL scoring → T1019 hours/units → CMS-485, PCST &amp; PA/RF auto-fill. <Sparkles className="h-3.5 w-3.5"/>Use PA Copilot for justification drafting.</p>
  </div>;
}
