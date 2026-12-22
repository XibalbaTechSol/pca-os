import {
  CalendarDays, Check, CheckCircle2, ChevronRight, ClipboardList, Clock,
  FileSignature, HeartPulse, Home, MapPin, MessageCircle, Send, Smartphone,
  Stethoscope, WifiOff,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

const PERSONAS = [
  { id: "client", label: "Client & Family Portal", role: "Client / Family Representative", meta: "Remote consent · Secure messaging", icon: HeartPulse, greeting: "Good morning", user: "Arthur & family" },
  { id: "pcw", label: "Field PCW Mobile", role: "Certified Personal Care Worker", meta: "Offline queue · Care plan tasks", icon: Smartphone, greeting: "Hi Dana", user: "Dana Whitfield, PCW" },
  { id: "rn", label: "Field RN Supervisory", role: "Supervising RN Case Manager", meta: "60-day visit · Caseload oversight", icon: Stethoscope, greeting: "Hi Rachel", user: "Rachel Vance, RN" },
] as const;
type PersonaId = (typeof PERSONAS)[number]["id"];
type Screen = "home" | "schedule" | "tasks" | "messages" | "more";
const NAV: { id: Screen; label: string; icon: any }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "schedule", label: "Schedule", icon: CalendarDays },
  { id: "tasks", label: "Tasks", icon: ClipboardList },
  { id: "messages", label: "Messages", icon: MessageCircle },
  { id: "more", label: "More", icon: FileSignature },
];
const str = (v: any, d = "—") => (v == null || v === "" ? d : String(v));

export default function PortalsWorkspaceView() {
  const { pushToast, dashboard, openClientEhr } = useAgencyStore();
  const [tab, setTab] = useState<PersonaId>("client");
  const [screen, setScreen] = useState<Screen>("home");
  const [clientId, setClientId] = useState("c-arthur");
  const [portalData, setPortalData] = useState<Record<string, any> | null>(null);
  const [msgBody, setMsgBody] = useState("");
  const [thread, setThread] = useState<{ from: string; text: string }[]>([
    { from: "Agency", text: "Your RN supervisory visit is scheduled this week. Reply here with any questions." },
  ]);
  const [consentSig, setConsentSig] = useState("");
  const [signed, setSigned] = useState(false);
  const [pcwShifts, setPcwShifts] = useState<Array<Record<string, any>>>([]);
  const [pcwCarePlan, setPcwCarePlan] = useState<Record<string, any> | null>(null);
  const [rnClients, setRnClients] = useState<Array<Record<string, any>>>([]);
  const [rnNotes, setRnNotes] = useState("60-day supervisory visit completed. Care plan reviewed, PCW competency verified.");
  const [rnBp, setRnBp] = useState("124/78");
  const [doneTasks, setDoneTasks] = useState<Set<number>>(new Set());
  const [clockedIn, setClockedIn] = useState<Date | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const loadTab = useCallback(async () => {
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
  }, [clientId]);
  useEffect(() => { void loadTab(); }, [loadTab]);
  // Keep the selected client valid: if the roster loads and the current id is
  // not in it, the <select> would display a different client than the state.
  useEffect(() => {
    const roster = dashboard?.new_clients ?? [];
    if (roster.length && !roster.some((c: any) => c.id === clientId)) {
      setClientId(roster[0].id);
    }
  }, [dashboard, clientId]);
  useEffect(() => {
    if (!clockedIn) return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - clockedIn.getTime()) / 1000)), 1000);
    return () => clearInterval(t);
  }, [clockedIn]);

  const client = portalData?.client ?? portalData ?? {};
  const clientName = str(client.name, (dashboard?.new_clients ?? []).find((c: any) => c.id === clientId)?.name ?? "Client");
  const tasks: string[] = useMemo(() => {
    const raw = pcwCarePlan?.tasks ?? pcwCarePlan?.care_plan_tasks ?? pcwCarePlan?.plan?.tasks;
    if (Array.isArray(raw) && raw.length) return raw.map((t: any) => str(t?.title ?? t?.name ?? t));
    return [];
  }, [pcwCarePlan]);
  const persona = PERSONAS.find((p) => p.id === tab) ?? PERSONAS[0];
  const fmtElapsed = `${String(Math.floor(elapsed / 3600)).padStart(2, "0")}:${String(Math.floor(elapsed / 60) % 60).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;

  async function sendMsg() {
    if (!msgBody.trim()) return;
    const text = msgBody.trim();
    try {
      await api.clientMessageCareTeam({ client_id: clientId, sender_name: clientName, subject: "Portal message", message_text: text });
      setThread((t) => [...t, { from: "You", text }]);
      setMsgBody("");
      pushToast("Message delivered to agency care team.", "success");
    } catch (err) {
      pushToast(`Message not sent: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }
  async function signConsent() {
    if (!consentSig.trim()) { pushToast("Type your name to sign.", "error"); return; }
    try {
      await api.clientSignConsent({ client_id: clientId, signer_name: consentSig, form_id: "F-82009-CONSENT", signature_data: consentSig });
      setSigned(true);
      pushToast("Consent signed & logged from Client Portal.", "success");
    } catch (err) {
      pushToast(`Consent not signed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }
  async function toggleClock() {
    if (!clockedIn) { setClockedIn(new Date()); setElapsed(0); pushToast("EVV clock-in started locally.", "success"); return; }
    try {
      await api.syncFieldPcwOffline({ caregiver_id: "staff-dana", queued_punches: [{ client_id: clientId, type: "CLOCK_OUT", ts: new Date().toISOString() }], enclave_reason_code: "RC02" });
      setClockedIn(null);
      pushToast(`EVV clock-out synced · visit ${fmtElapsed}`, "success");
    } catch (err) {
      pushToast(`Clock-out not synced: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }
  async function submitRn() {
    try {
      await api.submitFieldRnSupervisory({ client_id: clientId, rn_name: "Rachel Vance, RN", pcw_observed: "Dana Whitfield, PCW", pcw_competency_evaluated: true, care_plan_reviewed: true, clinical_notes: rnNotes, vitals_bp: rnBp });
      pushToast("Field RN 60-Day Supervisory Visit submitted.", "success");
    } catch (err) {
      pushToast(`Supervisory visit not submitted: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }

  const card = "rounded-2xl border border-white/10 bg-white/[0.04] p-3.5";
  const scheduleRows = pcwShifts.slice(0, 5).map((s: any) => ({
    title: str(s.client_name ?? s.client ?? clientName), when: str(s.start ?? s.scheduled_start ?? s.date, "Scheduled"),
    detail: str(s.service ?? s.visit_type, "Personal care · T1019"),
  }));

  function PhoneScreen() {
    if (screen === "schedule") return (<div className="space-y-2.5">
      <h3 className="text-base font-semibold text-white">Schedule</h3>
      {scheduleRows.length === 0 && <p className="text-xs text-slate-400">No scheduled shifts returned for this client.</p>}
      {scheduleRows.map((r, i) => (<div key={i} className={card}><div className="flex justify-between gap-2"><span className="font-medium text-white">{r.title}</span><ChevronRight className="h-4 w-4 text-slate-400" /></div><div className="mt-1 flex items-center gap-1.5 text-xs text-teal-300"><Clock className="h-3.5 w-3.5" />{r.when}</div><div className="mt-0.5 text-xs text-slate-400">{r.detail}</div></div>))}
    </div>);
    if (screen === "tasks") return (<div className="space-y-2.5">
      <h3 className="text-base font-semibold text-white">{tab === "rn" ? "Caseload" : "Care plan tasks"}</h3>
      {tab === "rn" ? (rnClients.length ? rnClients : []).slice(0, 6).map((c: any, i: number) => (
        <button key={i} onClick={() => openClientEhr(str(c.id, clientId))} className={`${card} flex w-full items-center justify-between text-left`}><span className="text-white">{str(c.name)}</span><span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] text-amber-300">{str(c.status, "Active")}</span></button>
      )) : tasks.length ? tasks.map((t, i) => (
        <button key={i} onClick={() => setDoneTasks((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })} className={`${card} flex w-full items-center gap-3 text-left`}>
          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${doneTasks.has(i) ? "border-teal-400 bg-teal-400 text-slate-900" : "border-slate-500"}`}>{doneTasks.has(i) && <Check className="h-4 w-4" />}</span>
          <span className={doneTasks.has(i) ? "text-slate-400 line-through" : "text-white"}>{t}</span>
        </button>)) : <p className="text-xs text-slate-400">No care-plan tasks returned for this client.</p>}
      {tab === "rn" && rnClients.length === 0 && <p className="text-xs text-slate-400">No assigned clients returned.</p>}
      {tab !== "rn" && tasks.length > 0 && <p className="text-xs text-slate-400">{doneTasks.size}/{tasks.length} complete · syncs with EVV visit</p>}
    </div>);
    if (screen === "messages") return (<div className="flex h-full flex-col">
      <h3 className="mb-2.5 text-base font-semibold text-white">Messages</h3>
      <div className="flex-1 space-y-2 overflow-y-auto">{thread.map((m, i) => (
        <div key={i} className={`max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-snug ${m.from === "You" ? "ml-auto bg-teal-500 text-white" : "bg-white/10 text-slate-100"}`}>{m.text}</div>))}
      </div>
      <div className="mt-2.5 flex gap-2">
        <input value={msgBody} onChange={(e) => setMsgBody(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void sendMsg()} placeholder="Message care team…" className="min-w-0 flex-1 rounded-full border border-white/10 bg-white/[0.06] px-3.5 py-2 text-[13px] text-white placeholder-slate-400 focus:outline-none" />
        <button onClick={() => void sendMsg()} aria-label="Send" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-500 text-white"><Send className="h-4 w-4" /></button>
      </div>
    </div>);
    if (screen === "more") return (<div className="space-y-2.5">
      <h3 className="text-base font-semibold text-white">{tab === "rn" ? "Supervisory visit" : "Consent & forms"}</h3>
      {tab === "rn" ? (<div className={`${card} space-y-2.5`}>
        <label className="block text-xs text-slate-400">Blood pressure<input value={rnBp} onChange={(e) => setRnBp(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-white focus:outline-none" /></label>
        <label className="block text-xs text-slate-400">Clinical notes<textarea rows={4} value={rnNotes} onChange={(e) => setRnNotes(e.target.value)} className="mt-1 w-full rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-white focus:outline-none" /></label>
        <button onClick={() => void submitRn()} className="flex w-full items-center justify-center gap-1.5 rounded-full bg-teal-500 py-2.5 font-semibold text-white"><CheckCircle2 className="h-4 w-4" />Submit visit</button>
      </div>) : (<div className={`${card} space-y-2.5`}>
        <div className="flex items-center gap-2 font-medium text-white"><FileSignature className="h-4 w-4 text-teal-300" />F-82009 Release of Information</div>
        <p className="text-xs leading-relaxed text-slate-400">Authorize the agency to share care information with your care team and payer.</p>
        {signed ? <div className="flex items-center gap-1.5 text-sm text-teal-300"><CheckCircle2 className="h-4 w-4" />Signed by {consentSig}</div> : (<>
          <input value={consentSig} onChange={(e) => setConsentSig(e.target.value)} placeholder="Type full name to sign" className="w-full rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 font-serif italic text-white placeholder-slate-400 focus:outline-none" />
          <button onClick={() => void signConsent()} className="w-full rounded-full bg-teal-500 py-2.5 font-semibold text-white">Sign consent</button></>)}
      </div>)}
      <details className={card}><summary className="cursor-pointer text-xs text-slate-400">Technical details (raw data)</summary>
        <pre className="mt-2 max-h-48 overflow-auto font-mono text-[10px] leading-relaxed text-slate-400">{JSON.stringify(tab === "client" ? portalData : tab === "pcw" ? { shifts: pcwShifts, carePlan: pcwCarePlan } : rnClients, null, 2)}</pre>
      </details>
    </div>);
    // home
    return (<div className="space-y-2.5">
      <div><div className="text-xs text-teal-300">{persona.greeting}</div><h3 className="text-lg font-semibold text-white">{persona.user}</h3></div>
      <div className={`${card} !bg-gradient-to-br !from-teal-500/25 !to-cyan-500/10`}>
        <div className="text-xs text-teal-200">Next visit</div>
        <div className="mt-0.5 font-medium text-white">{scheduleRows[0]?.title ?? "No upcoming visit"}</div>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-300"><Clock className="h-3.5 w-3.5" />{scheduleRows[0]?.when ?? "Nothing scheduled"}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400"><MapPin className="h-3.5 w-3.5" />{str(client.address, "Client home")}</div>
      </div>
      {tab === "pcw" && (<button onClick={() => void toggleClock()} className={`w-full rounded-full py-3 font-semibold text-white ${clockedIn ? "bg-rose-500" : "bg-teal-500"}`}>
        {clockedIn ? `Clock out · ${fmtElapsed}` : "EVV Clock In"}</button>)}
      {tab === "pcw" && <div className="flex items-center gap-1.5 text-xs text-slate-400"><WifiOff className="h-3.5 w-3.5" />Offline queue ready · punches sync automatically</div>}
      <div className={card}>
        <div className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">{tab === "client" ? "Care team" : "Today"}</div>
        <div className="space-y-1 text-[13px] text-slate-200">
          <div>Assigned PCW · {str(client.assigned_pcw, "Dana Whitfield, PCW")}</div>
          <div>Supervising RN · {str(client.assigned_rn, "Patricia Nolan, RN")}</div>
          <div>Payer · {str(client.payer_name, "ForwardHealth Title XIX")}</div>
        </div>
      </div>
      <button onClick={() => setScreen(tab === "client" ? "messages" : "tasks")} className={`${card} flex w-full items-center justify-between text-left`}>
        <span className="text-white">{tab === "client" ? "Message your care team" : tab === "rn" ? "Review caseload" : "Open care plan tasks"}</span><ChevronRight className="h-4 w-4 text-teal-300" />
      </button>
    </div>);
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#3e4850] pb-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#7bd0ff]">Companion Portals · Live Mobile Preview</div>
          <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-[#e1e2e8]">Client Portal, Field PCW &amp; Field RN Apps</h1>
          <p className="mt-1 text-xs text-[#88929b]">Tap through the phone — schedule, tasks, messages, EVV clock and consent are interactive.</p>
        </div>
        <label className="flex items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">Client</span>
          <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="rounded-lg border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-xs text-[#e1e2e8] focus:outline-none">
            {(dashboard?.new_clients ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <aside className="space-y-2 lg:col-span-4">
          {PERSONAS.map((p) => { const Icon = p.icon; const active = tab === p.id; return (
            <button key={p.id} onClick={() => { setTab(p.id); setScreen("home"); }} className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${active ? "border-teal-400/60 bg-teal-400/10" : "border-[#3e4850] bg-[#1d2024] hover:border-[#7bd0ff]/50"}`}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0b0e12]"><Icon className={`h-5 w-5 ${active ? "text-teal-300" : "text-[#bec8d2]"}`} /></span>
              <span className="min-w-0"><span className="block truncate text-sm font-semibold text-[#e1e2e8]">{p.label}</span>
              <span className="block truncate text-xs text-[#bec8d2]">{p.role}</span>
              <span className="block truncate text-[11px] text-[#88929b]">{p.meta}</span></span>
            </button>); })}
          <button onClick={() => openClientEhr(clientId)} className="px-1 text-xs text-[#7bd0ff] hover:underline">Open client EHR →</button>
        </aside>

        <section className="flex justify-center lg:col-span-8">
          {/* Phone frame */}
          <div className="w-[375px] max-w-full rounded-[3rem] border border-slate-600 bg-black p-2.5 shadow-2xl shadow-teal-500/10">
            <div className="relative flex h-[720px] max-h-[82vh] flex-col overflow-hidden rounded-[2.6rem] bg-[#0d1420]">
              <div className="absolute left-1/2 top-2 z-10 h-6 w-28 -translate-x-1/2 rounded-full bg-black" />
              <div className="flex items-center justify-between px-6 pb-1 pt-3 text-[11px] text-slate-300">
                <span>{new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
                <span className="font-medium text-teal-300">PCA OS</span><span>5G ▰▰▰</span>
              </div>
              <div className="border-b border-white/10 px-5 py-2.5">
                <div className="text-sm font-semibold text-white">{persona.label}</div>
                <div className="text-[11px] text-slate-400">{persona.role} · WI-PCA-44910</div>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-3.5 text-sm">{PhoneScreen()}</div>
              <nav className="grid grid-cols-5 border-t border-white/10 bg-[#0a101b] px-1 pb-4 pt-2">
                {NAV.map((n) => { const Icon = n.icon; const active = screen === n.id; return (
                  <button key={n.id} onClick={() => setScreen(n.id)} className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] ${active ? "text-teal-300" : "text-slate-400"}`}>
                    <Icon className="h-5 w-5" />{n.label}
                  </button>); })}
              </nav>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
