import { ArrowRight, CalendarClock, ClipboardCheck, FileText, RefreshCw, ShieldCheck, Sparkles, X } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { useAgencyStore, type AgencyView } from "@/store/agencyStore";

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
  const [filter,setFilter]=useState("pa"); const [err,setErr]=useState("");
  const load=()=>fetchRows("/api/referrals","referrals").then(setRows).catch(e=>setErr(String(e)));
  useEffect(()=>{load();},[]);
  const shown=useMemo(()=>rows.filter(r=>filter==="all"||["pa_compile","pa_approved"].includes(r.stage)),[rows,filter]);
  const counts={compile:rows.filter(r=>r.stage==="pa_compile").length,approved:rows.filter(r=>r.stage==="pa_approved").length,total:rows.length};
  return <Shell eyebrow="Prior Authorization" title="Prior Authorization" sub="ForwardHealth PA compile, submission readiness, and approvals — separate from referral intake and the PA Copilot.">
    {err&&<p className="border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">Could not load referrals: {err}</p>}
    <div className="grid gap-3 sm:grid-cols-3">
      {[["PA compile",counts.compile,"pa"],["PA approved",counts.approved,"pa"],["All referrals",counts.total,"all"]].map(([l,v,f]:any)=>
        <button key={l} className={card} onClick={()=>setFilter(f)}><div className="text-xs text-zinc-400">{l}</div><div className="mt-1 text-3xl font-semibold text-zinc-100">{v}</div><div className="mt-1 text-[11px] text-[#7bd0ff]">Filter queue →</div></button>)}
    </div>
    <div className="flex flex-wrap gap-2"><button className={btn} onClick={load}><RefreshCw className="h-3.5 w-3.5"/>Refresh</button>
      <NavButtons items={[["pa-copilot","Open PA Copilot"],["forms","Forms & PA packet"],["referral-intake","Referral & Intake"],["pcst","PCST scoring"]]}/></div>
    <section className="space-y-2"><h2 className="text-sm font-semibold text-zinc-200">PA queue ({shown.length})</h2>
      {shown.length===0&&<p className="border border-[#3e4850] bg-[#191c20] p-4 text-xs text-zinc-400">No referrals are in PA compile/approved right now. Switch to All referrals or advance a referral from Referral &amp; Intake.</p>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{shown.map(r=>
        <button key={r.id} className={card} onClick={()=>setSel(r)}>
          <div className="flex justify-between gap-2"><span className="font-medium text-zinc-100">{r.name??"Unnamed referral"}</span>
          <span className="bg-orange-500/15 px-2 py-0.5 text-[11px] text-orange-300">{String(r.stage??"unknown").replaceAll("_"," ")}</span></div>
          <p className="mt-2 text-xs text-zinc-400">{r.weekly_hours?`${r.weekly_hours} hrs/wk · ${r.weekly_units??"—"} T1019 units`:"Hours/units not scored yet"} · RN {r.assigned_rn??"unassigned"}</p>
          <p className="mt-1 text-[11px] text-zinc-500">271: {r.insurance_271_status??"unknown"} · F2F: {r.f2f_status??"unknown"} · ROI: {r.roi_status??"unknown"}</p>
          <span className="mt-3 inline-flex items-center gap-1 text-xs text-[#7bd0ff]">Open PA details <ArrowRight className="h-3.5 w-3.5"/></span>
        </button>)}</div></section>
    <section className="grid gap-3 md:grid-cols-3">
      {[["1 · Verify","270/271 eligibility, F2F window, signed ROI."],["2 · Compile","CMS-485, PCST F-11133, PA/RF packet and units grid."],["3 · Submit & track","ForwardHealth submission, approval, admit and schedule."]].map(([t,d])=>
      <div key={t} className={card}><ClipboardCheck className="mb-2 h-5 w-5 text-[#7bd0ff]"/><h3 className="text-sm font-semibold text-zinc-100">{t}</h3><p className="mt-1 text-xs text-zinc-400">{d}</p></div>)}
    </section>
    {sel&&<Drawer title={sel.name??"Prior authorization"} onClose={()=>setSel(null)}><Facts row={sel}/>
      <NavButtons items={[["pa-copilot","Draft with PA Copilot"],["forms","Open Forms & PA"],["pcst","Review PCST"],["referral-intake","Back to intake"]]}/></Drawer>}
  </Shell>;
}

export function SixtyDayView() {
  const [rows,setRows]=useState<Row[]>([]); const [sel,setSel]=useState<Row|null>(null); const [err,setErr]=useState("");
  const load=()=>fetchRows("/api/ehr/clients","clients").then(setRows).catch(e=>setErr(String(e)));
  useEffect(()=>{load();},[]);
  const due=(r:Row)=>r.next_60_day_due??r.sixty_day_due??r.recert_due_date??r.next_supervisory_visit??r.supervisory_due_date??null;
  const sorted=[...rows].sort((a,b)=>String(due(a)??"9999").localeCompare(String(due(b)??"9999")));
  return <Shell eyebrow="DHS 105.17" title="60-Day Recerts & Supervisory Visits" sub="Dedicated 60-day clock: RN supervisory visits, recertification readiness, and overdue follow-up.">
    {err&&<p className="border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">Could not load clients: {err}</p>}
    <div className="flex flex-wrap items-center gap-2"><button className={btn} onClick={load}><RefreshCw className="h-3.5 w-3.5"/>Refresh</button>
      <NavButtons items={[["calendar","Nurse Visits Calendar"],["clinical","Care Plans & e-MAR"],["ehr","Client Roster"],["pcst","PCST"]]}/></div>
    <p className="text-xs text-zinc-400">{rows.length} clients · dates shown only where the client record carries a 60-day/recert due date; otherwise marked unknown, never invented.</p>
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{sorted.map((r,i)=>{
      const d=due(r); const days=d?Math.ceil((Date.parse(d)-Date.now())/86400000):null;
      return <button key={r.id??i} className={card} onClick={()=>setSel(r)}>
        <div className="flex justify-between gap-2"><span className="font-medium text-zinc-100">{r.name??r.full_name??"Unnamed client"}</span>
        <CalendarClock className="h-5 w-5 text-[#7bd0ff]"/></div>
        <p className={`mt-2 text-sm font-medium ${days!==null&&days<0?"text-red-300":days!==null&&days<=14?"text-amber-300":"text-zinc-300"}`}>
          {d?`Due ${String(d).slice(0,10)}${days!==null?` · ${days<0?`${-days}d overdue`:`${days}d left`}`:""}`:"60-day due date unknown"}</p>
        <p className="mt-1 text-xs text-zinc-500">RN {r.assigned_rn??r.rn??"unassigned"} · {r.status??"status unknown"}</p>
        <span className="mt-3 inline-flex items-center gap-1 text-xs text-[#7bd0ff]">Open details <ArrowRight className="h-3.5 w-3.5"/></span></button>;})}</div>
    {rows.length===0&&!err&&<p className="border border-[#3e4850] bg-[#191c20] p-4 text-xs text-zinc-400">No clients returned yet.</p>}
    {sel&&<Drawer title={sel.name??sel.full_name??"60-day detail"} onClose={()=>setSel(null)}><Facts row={sel}/>
      <NavButtons items={[["calendar","Schedule RN visit"],["clinical","Care plan"],["ehr","Client chart"]]}/></Drawer>}
  </Shell>;
}

export function ModuleIntro({ kind }: { kind: "pcst" }) {
  return <div className="mx-auto max-w-[1440px] px-5 pt-5 lg:px-6">
    <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">PCST · Form F-11133</span>
    <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold text-zinc-100"><FileText className="h-6 w-6 text-[#7bd0ff]"/>Personal Care Screening Tool (PCST)</h1>
    <p className="mt-0.5 flex items-center gap-1 text-xs text-zinc-400"><ShieldCheck className="h-3.5 w-3.5"/>ADL scoring → T1019 hours/units → CMS-485, PCST &amp; PA/RF auto-fill. <Sparkles className="h-3.5 w-3.5"/>Use PA Copilot for justification drafting.</p>
  </div>;
}
