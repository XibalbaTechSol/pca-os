import {
  Bell,
  Calendar as CalendarIcon,
  CalendarClock,
  Circle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Save,
  Send,
  User,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import {
  api,
  type NurseVisitSchedule,
  type ReminderSettings,
} from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

const LEAD_DAY_OPTIONS = [14, 7, 3, 1, 0];
const CHANNEL_OPTIONS = [
  { id: "email", label: "Email" },
  { id: "sms", label: "SMS" },
  { id: "in_app", label: "In-App" },
  { id: "fax", label: "HIPAA Fax" },
];

const CALENDARS = [
  {
    key: "RN Supervisory (50/60-Day)",
    label: "RN Supervisory (50/60d)",
    dot: "bg-[#7bd0ff]",
    chip: "bg-[#7bd0ff]/20 text-[#bfe9ff] hover:bg-[#7bd0ff]/30",
    bar: "border-l-[#7bd0ff]",
  },
  {
    key: "60-Day Recertification (CMS-485)",
    label: "60-Day Recerts (CMS-485)",
    dot: "bg-[#e0b252]",
    chip: "bg-[#e0b252]/20 text-[#f5d9a0] hover:bg-[#e0b252]/30",
    bar: "border-l-[#e0b252]",
  },
  {
    key: "Initial RN Assessment & PCST",
    label: "Initial Assessment & PCST",
    dot: "bg-[#4fdbc8]",
    chip: "bg-[#4fdbc8]/20 text-[#a7f0e4] hover:bg-[#4fdbc8]/30",
    bar: "border-l-[#4fdbc8]",
  },
  {
    key: "Change of Condition Evaluation",
    label: "Change of Condition",
    dot: "bg-[#ffb4ab]",
    chip: "bg-[#ffb4ab]/20 text-[#ffd2cc] hover:bg-[#ffb4ab]/30",
    bar: "border-l-[#ffb4ab]",
  },
];

function calendarFor(visitType: string) {
  return CALENDARS.find((c) => c.key === visitType) ?? CALENDARS[0];
}

function chipClass(v: NurseVisitSchedule) {
  if (v.status === "COMPLETED")
    return "bg-[#4fdbc8]/15 text-[#4fdbc8] line-through opacity-75 hover:bg-[#4fdbc8]/25";
  if (v.status === "OVERDUE")
    return "bg-[#ffb4ab]/25 text-[#ffd2cc] hover:bg-[#ffb4ab]/35";
  return calendarFor(v.visit_type).chip;
}

function initialsFor(name: string) {
  return name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Local-date ISO (yyyy-mm-dd). Avoids UTC off-by-one from toISOString(). */
function toIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function parseIso(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/**
 * Canonical clinician identity: "Patricia Nolan, RN, BSN" and
 * "Patricia Nolan, RN" are the same person. Strip credential suffixes
 * so the sidebar/filter never lists a clinician twice.
 */
function clinicianKey(name: string) {
  return name
    .toLowerCase()
    .replace(/,?\s*\b(rn|bsn|msn|lpn|np|dnp|phd|md|do)\b\.?/g, "")
    .replace(/[,\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function clinicianLabel(name: string) {
  const base = name.replace(/,?\s*\b(bsn|msn|dnp|phd)\b\.?/gi, "").replace(/[,\s]+$/g, "");
  return /\brn\b/i.test(base) ? base : `${base}, RN`;
}

function statusLabel(status: string) {
  return status === "REMINDER_SENT" ? "Reminded" : status.charAt(0) + status.slice(1).toLowerCase();
}


// ---- 60-day recert layer (mirrors 60-Day module timeline model) ----
// Real fields win; missing dates seeded from F2F anchor and labeled seeded.
type Row = Record<string, any>;
type Mile = { label: string; date: Date | null; seeded?: boolean; detail?: string; kind: string };
const DAY_MS = 86400000;
const parseD = (v: any): Date | null => { if (!v) return null; const t = Date.parse(String(v)); return Number.isNaN(t) ? null : new Date(t); };
const addD = (d: Date, n: number) => new Date(d.getTime() + n * DAY_MS);
const ordinal = (n: number) => n + (["th","st","nd","rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] ?? "th");
function buildRecertTimeline(c: Row, ref: Row | undefined) {
  const f2f = parseD(c.f2f_date);
  const anchor = f2f ?? parseD(c.created_at) ?? new Date();
  const paApp = addD(anchor, 17);
  const paExpiry = parseD(c.pa_expiry_date ?? c.pa_expires_at ?? ref?.pa_expiry_date) ?? addD(paApp, 182);
  const explicitDue = parseD(c.next_60_day_due ?? c.sixty_day_due ?? c.recert_due_date ?? c.next_supervisory_visit ?? c.supervisory_due_date);
  const cycles: Mile[] = [];
  let n = 1, d = addD(paApp, 60);
  while (d.getTime() < Date.now() - 400 * DAY_MS && n < 20) { d = addD(d, 60); n++; }
  for (let i = 0; i < 4; i++) {
    const cd = addD(d, i * 60);
    cycles.push({ label: `${ordinal(n + i)} 60-day recert / RN supervisory`, date: i === 0 && explicitDue ? explicitDue : cd,
      seeded: !(i === 0 && explicitDue), kind: "cycle",
      detail: cd.getTime() < Date.now() ? "Window passed — confirm visit documented" : "RN supervisory visit + recert readiness" });
  }
  const nextCycle = cycles.find(m => m.date && m.date.getTime() >= Date.now() - DAY_MS) ?? cycles[cycles.length - 1];
  const miles: Mile[] = ([
    { label: "Referral / intake", date: addD(anchor, -21), seeded: true, kind: "intake" },
    { label: "Initial assessment (IA / PCST)", date: addD(anchor, -14), seeded: true, kind: "ia" },
    { label: "Face-to-face encounter", date: f2f, seeded: !f2f, kind: "f2f", detail: c.f2f_status ? String(c.f2f_status) : undefined },
    { label: "CMS-485 signed", date: addD(anchor, 7), seeded: true, kind: "cms485", detail: "Plan of care certification" },
    { label: "PA submitted", date: addD(anchor, 10), seeded: true, kind: "pa", detail: ref?.pa_number ? String(ref.pa_number) : undefined },
    { label: String(ref?.stage ?? "") === "pa_approved" ? "PA approved" : "PA approval (projected)", date: paApp, seeded: true, kind: "pa",
      detail: ref?.pa_number ? String(ref.pa_number) : "No PA number on referral yet" },
    ...cycles,
    { label: "PA expires — renewal packet due before", date: paExpiry, seeded: !parseD(c.pa_expiry_date ?? ref?.pa_expiry_date), kind: "expiry", detail: "Start renewal ~30 days ahead" },
  ] as Mile[]).sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0));
  return { miles, cycles, nextCycle, paExpiry };
}
type RecertEvent = { id: string; client: Row; name: string; iso: string; label: string; seeded: boolean;
  miles: Mile[]; nextCycle: Mile; paExpiry: Date | null };
async function fetchRows(url: string, key: string): Promise<Row[]> {
  // Use the typed client for known endpoints so auth/CSRF headers are applied.
  if (url === "/api/ehr/clients") return (await api.getEhrClients()).clients ?? [];
  if (url === "/api/referrals") return (await api.listReferrals()).referrals ?? [];
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  const d = await r.json();
  return Array.isArray(d) ? d : (d[key] ?? d.items ?? []);
}

const inputCls =
  "w-full rounded-xl border border-[#3e4850] bg-[#0b0e12] px-3 py-2.5 text-sm text-[#e1e2e8] outline-none transition focus:border-[#7bd0ff] focus:ring-2 focus:ring-[#7bd0ff]/25";
const labelCls = "mb-1.5 block text-xs font-medium text-[#bec8d2]";

export default function NurseCalendarView() {
  const { dashboard, loadDashboard, pushToast, setActiveView } = useAgencyStore();
  const [viewMode, setViewMode] = useState<"month" | "week" | "agenda">("month");
  const [visibleCalendars, setVisibleCalendars] = useState<Record<string, boolean>>(
    Object.fromEntries(CALENDARS.map((c) => [c.key, true])),
  );
  const [hiddenClinicians, setHiddenClinicians] = useState<Record<string, boolean>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedVisit, setSelectedVisit] = useState<NurseVisitSchedule | null>(null);
  const [show60, setShow60] = useState<boolean>(() => {
    try { return localStorage.getItem("pca-cal-60day-layer") !== "off"; } catch { return true; }
  });
  const [recertClients, setRecertClients] = useState<Row[]>([]);
  const [recertRefs, setRecertRefs] = useState<Row[]>([]);
  const [selectedRecert, setSelectedRecert] = useState<RecertEvent | null>(null);
  useEffect(() => { try { localStorage.setItem("pca-cal-60day-layer", show60 ? "on" : "off"); } catch { /* storage blocked */ } }, [show60]);
  useEffect(() => {
    fetchRows("/api/ehr/clients", "clients").then(setRecertClients).catch((e) => pushToast(`60-day layer clients failed: ${String(e)}`, "error"));
    fetchRows("/api/referrals", "referrals").then(setRecertRefs).catch((e) => pushToast(`60-day layer referrals failed: ${String(e)}`, "error"));
  }, [pushToast]);
  const recertEvents = useMemo<RecertEvent[]>(() => recertClients.flatMap((c) => {
    const ref = recertRefs.find(r => r.client_id === c.id) ?? recertRefs.find(r => (r.name ?? "") === (c.name ?? c.full_name));
    const t = buildRecertTimeline(c, ref);
    const name = String(c.name ?? c.full_name ?? "Client");
    return t.cycles.filter(m => m.date).map((m, i) => ({
      id: `${c.id ?? name}-60-${i}`, client: c, name, iso: toIso(m.date as Date), label: m.label,
      seeded: !!m.seeded, miles: t.miles, nextCycle: t.nextCycle, paExpiry: t.paExpiry,
    }));
  }), [recertClients, recertRefs]);
  const recertsOn = (iso: string) => (show60 ? recertEvents.filter(e => e.iso === iso) : []);

  const [visits, setVisits] = useState<NurseVisitSchedule[]>([]);
  const [settings, setSettings] = useState<ReminderSettings>({
    enabled: true,
    lead_days: [14, 7, 3, 1],
    channels: ["email", "sms", "in_app"],
    default_cadence_days: 50,
    quiet_hours_start: "20:00",
    quiet_hours_end: "07:00",
    auto_escalate_overdue: true,
    rn_email: "rachel.vance@agencyos.local",
  });
  const [cursorDate, setCursorDate] = useState(() => new Date());

  const [clientId, setClientId] = useState("");
  const [rnName, setRnName] = useState("Rachel Vance, RN");
  const [visitType, setVisitType] = useState("RN Supervisory (50/60-Day)");
  const [visitDate, setVisitDate] = useState(() => toIso(new Date()));
  const [visitTime, setVisitTime] = useState("10:00");
  const [saving, setSaving] = useState(false);

  const loadCalendar = async () => {
    try {
      const res = await api.getCalendarVisits();
      setVisits(res.visits);
      setSettings(res.reminder_settings);
    } catch (err) {
      pushToast(
        `Calendar load failed: ${err instanceof Error ? err.message : String(err)}`,
        "error",
      );
    }
  };

  useEffect(() => {
    void loadCalendar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nurses = useMemo(() => {
    const byKey = new Map<string, { key: string; name: string; count: number }>();
    for (const v of visits) {
      const key = clinicianKey(v.rn_name);
      const existing = byKey.get(key);
      if (existing) existing.count += 1;
      else byKey.set(key, { key, name: clinicianLabel(v.rn_name), count: 1 });
    }
    return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [visits]);

  const filteredVisits = useMemo(
    () =>
      visits
        .filter((v) => visibleCalendars[v.visit_type] !== false)
        .filter((v) => !hiddenClinicians[clinicianKey(v.rn_name)])
        .sort((a, b) =>
          `${a.scheduled_date}T${a.scheduled_time}`.localeCompare(
            `${b.scheduled_date}T${b.scheduled_time}`,
          ),
        ),
    [visits, visibleCalendars, hiddenClinicians],
  );

  const visitsOn = (iso: string) => filteredVisits.filter((v) => v.scheduled_date === iso);

  const openCreate = (iso?: string) => {
    if (iso) setVisitDate(iso);
    setCreateOpen(true);
  };

  const completeVisit = async (v: NurseVisitSchedule) => {
    try {
      await api.completeCalendarVisit(v.id);
      pushToast(`Completed RN visit for ${v.client_name}`, "success");
      setSelectedVisit(null);
      void loadCalendar();
      void loadDashboard();
    } catch (err) {
      pushToast(`Could not complete visit: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleScheduleVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    const client =
      dashboard?.new_clients.find((c) => c.id === clientId) ?? dashboard?.new_clients[0];
    if (!client) return;
    setSaving(true);
    try {
      await api.createCalendarVisit({
        client_id: client.id,
        client_name: client.name,
        rn_name: rnName.trim() || "Rachel Vance, RN",
        visit_type: visitType,
        scheduled_date: visitDate,
        scheduled_time: visitTime,
      });
      pushToast(`Scheduled ${visitType} for ${client.name} on ${visitDate}`, "success");
      setCreateOpen(false);
      setCursorDate(parseIso(visitDate));
      await loadCalendar();
      void loadDashboard();
    } catch (err) {
      pushToast(`Schedule failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const updated = await api.updateReminderSettings(settings);
      setSettings(updated);
      pushToast("Automated nurse visit reminder rules saved", "success");
    } catch (err) {
      pushToast(`Save failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDispatchReminders = async () => {
    setSaving(true);
    try {
      const res = await api.dispatchReminders();
      pushToast(
        res.dispatched > 0
          ? `Dispatched ${res.dispatched} automated RN visit reminder(s) via ${(res.channels ?? []).join(", ")}`
          : (res.detail ?? "No upcoming un-notified RN visits inside lead window"),
        "success",
      );
      await loadCalendar();
      void loadDashboard();
    } catch (err) {
      pushToast(`Dispatch failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const toggleLeadDay = (day: number) =>
    setSettings((s) => ({
      ...s,
      lead_days: s.lead_days.includes(day)
        ? s.lead_days.filter((d) => d !== day)
        : [...s.lead_days, day].sort((a, b) => b - a),
    }));

  const toggleChannel = (ch: string) =>
    setSettings((s) => ({
      ...s,
      channels: s.channels.includes(ch)
        ? s.channels.filter((c) => c !== ch)
        : [...s.channels, ch],
    }));

  const todayIso = toIso(new Date());
  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();

  // Month grid: 6 rows max, real dates for adjacent-month cells.
  const monthCells = useMemo(() => {
    const first = new Date(year, month, 1);
    const start = new Date(year, month, 1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return { date: d, iso: toIso(d), outside: d.getMonth() !== month };
    }).filter((cell, i, all) => i < 35 || cell.date.getMonth() === month || all[i - 7]?.date.getMonth() === month);
  }, [year, month]);

  const weekDays = useMemo(() => {
    const start = new Date(cursorDate);
    start.setDate(cursorDate.getDate() - cursorDate.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return {
        date: d,
        iso: toIso(d),
        weekday: d.toLocaleDateString(undefined, { weekday: "short" }),
        day: d.getDate(),
      };
    });
  }, [cursorDate]);

  const stepCalendar = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (viewMode === "week") next.setDate(next.getDate() + dir * 7);
    else if (viewMode === "agenda") next.setDate(next.getDate() + dir * 7);
    else next.setMonth(next.getMonth() + dir);
    setCursorDate(next);
  };

  const agendaStart = useMemo(() => {
    const d = new Date(cursorDate);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [cursorDate]);
  const agendaEnd = useMemo(() => {
    const d = new Date(agendaStart);
    d.setDate(d.getDate() + 6);
    return d;
  }, [agendaStart]);

  const headerTitle =
    viewMode === "week"
      ? `${weekDays[0].date.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${weekDays[6].date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
      : viewMode === "agenda"
        ? `${agendaStart.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${agendaEnd.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
        : cursorDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const completedCount = visits.filter((v) => v.status === "COMPLETED").length;
  const pendingCount = visits.filter(
    (v) => v.status === "SCHEDULED" || v.status === "REMINDER_SENT",
  ).length;
  const overdueCount = visits.filter((v) => v.status === "OVERDUE").length;

  const focusVisit =
    selectedVisit ??
    filteredVisits.find((v) => v.scheduled_date === todayIso && v.status !== "COMPLETED") ??
    filteredVisits.find((v) => v.scheduled_date >= todayIso && v.status !== "COMPLETED") ??
    filteredVisits[0];
  const focusClockPct =
    focusVisit?.status === "COMPLETED" || focusVisit?.status === "OVERDUE"
      ? 100
      : focusVisit?.reminder_sent_at
        ? 75
        : 50;

  const agendaGroups = useMemo(() => {
    const groups = new Map<string, { visits: NurseVisitSchedule[]; recerts: RecertEvent[] }>();
    const ensure = (iso: string) => groups.get(iso) ?? groups.set(iso, { visits: [], recerts: [] }).get(iso)!;
    for (const v of filteredVisits) ensure(v.scheduled_date).visits.push(v);
    if (show60) for (const e of recertEvents) ensure(e.iso).recerts.push(e);
    const start = toIso(agendaStart);
    const end = toIso(agendaEnd);
    return [...groups.entries()]
      .filter(([iso]) => iso >= start && iso <= end)
      .sort(([a], [b]) => a.localeCompare(b));
  }, [filteredVisits, recertEvents, show60, agendaStart, agendaEnd]);

  const eventChip = (v: NurseVisitSchedule, compact = false) => (
    <button
      key={v.id}
      type="button"
      onClick={(ev) => {
        ev.stopPropagation();
        setSelectedVisit(v);
      }}
      title={`${v.scheduled_time} · ${v.client_name} — ${v.visit_type} · ${clinicianLabel(v.rn_name)} (${statusLabel(v.status)})`}
      className={`mb-1 flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px] font-medium leading-tight transition ${chipClass(v)}`}
    >
      <span className="shrink-0 font-mono tabular-nums opacity-90">{v.scheduled_time}</span>
      <span className="truncate">
        {compact ? v.client_name : `${v.client_name} · ${calendarFor(v.visit_type).label}`}
      </span>
    </button>
  );

  const recertChip = (e: RecertEvent) => (
    <button key={e.id} type="button" onClick={(ev) => { ev.stopPropagation(); setSelectedRecert(e); }}
      title={`${e.label} due — ${e.name}${e.seeded ? " (seeded date)" : ""} · click for client timeline`}
      className="mb-1 flex w-full items-center gap-1.5 rounded-md border border-dashed border-[#c792ea]/60 bg-[#c792ea]/20 px-1.5 py-1 text-left text-[11px] font-medium leading-tight text-[#ecd9fb] transition hover:bg-[#c792ea]/35">
      <CalendarClock className="h-3 w-3 shrink-0" />
      <span className="truncate">60d · {e.name}</span>
    </button>
  );
  const recertToggle = (cls = "") => (
    <button type="button" aria-pressed={show60} onClick={() => setShow60(v => !v)}
      title="Toggle 60-day recert due dates on the calendar"
      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition ${show60
        ? "border-[#c792ea]/70 bg-[#c792ea]/20 text-[#ecd9fb]"
        : "border-[#3e4850] text-[#bec8d2] hover:bg-[#272a2f]"} ${cls}`}>
      <CalendarClock className="h-3.5 w-3.5" /> 60-Day {show60 ? "On" : "Off"}
    </button>
  );

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-[1680px] flex-1 flex-col gap-3 p-3 sm:p-4 lg:p-5">
      {/* Toolbar — Google Calendar style: Today, prev/next, title, view switcher, Create */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#3e4850] bg-[#191c20] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-[#7bd0ff]" />
            <h1 className="hidden text-base font-semibold tracking-tight text-[#e1e2e8] md:block">
              Agency Clinical Calendar
            </h1>
          </span>
          <button
            type="button"
            onClick={() => setCursorDate(new Date())}
            className="rounded-full border border-[#3e4850] px-3.5 py-1.5 text-xs font-medium text-[#e1e2e8] transition hover:bg-[#272a2f]"
          >
            Today
          </button>
          <span className="flex items-center">
            <button
              type="button"
              aria-label="Previous"
              onClick={() => stepCalendar(-1)}
              className="rounded-full p-1.5 text-[#bec8d2] transition hover:bg-[#272a2f] hover:text-[#e1e2e8]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next"
              onClick={() => stepCalendar(1)}
              className="rounded-full p-1.5 text-[#bec8d2] transition hover:bg-[#272a2f] hover:text-[#e1e2e8]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </span>
          <span className="text-base font-medium tracking-tight text-[#e1e2e8] sm:text-lg">
            {headerTitle}
          </span>
          <span className="rounded-full bg-[#272a2f] px-2.5 py-0.5 text-[11px] tabular-nums text-[#bec8d2]">
            {filteredVisits.length} visits · DHS 105.17
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Calendar view"
            className="flex rounded-full border border-[#3e4850] bg-[#0b0e12] p-0.5 text-xs"
          >
            {(["month", "week", "agenda"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={viewMode === mode}
                onClick={() => setViewMode(mode)}
                className={`rounded-full px-3.5 py-1.5 font-medium capitalize transition ${
                  viewMode === mode
                    ? "bg-[#7bd0ff] text-[#00354a]"
                    : "text-[#bec8d2] hover:text-[#e1e2e8]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
          {recertToggle()}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleDispatchReminders()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#3e4850] px-3.5 py-2 text-xs font-medium text-[#7bd0ff] transition hover:bg-[#272a2f] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Run Reminder Sweep</span>
            <span className="sm:hidden">Reminders</span>
          </button>
          <button
            type="button"
            onClick={() => openCreate(todayIso)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#7bd0ff] px-4 py-2 text-xs font-semibold text-[#00354a] shadow-sm transition hover:bg-[#a7e0ff]"
          >
            <Plus className="h-4 w-4" />
            Create Visit
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden rounded-2xl border border-[#3e4850] bg-[#191c20]">
        {/* Left filter rail */}
        <aside className="hidden w-60 shrink-0 flex-col overflow-y-auto border-r border-[#3e4850] lg:flex">
          {/* Mini month */}
          <div className="border-b border-[#3e4850] p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-[#e1e2e8]">
                {cursorDate.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
              </span>
              <span className="flex">
                <button type="button" aria-label="Previous month" onClick={() => stepCalendar(-1)} className="rounded-full p-1 text-[#bec8d2] hover:bg-[#272a2f]">
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button type="button" aria-label="Next month" onClick={() => stepCalendar(1)} className="rounded-full p-1 text-[#bec8d2] hover:bg-[#272a2f]">
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </span>
            </div>
            <div className="grid grid-cols-7 text-center text-[10px] font-medium text-[#88929b]">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <span key={i} className="py-1">{d}</span>
              ))}
              {monthCells.map((cell) => (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setCursorDate(cell.date)}
                  className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] tabular-nums transition ${
                    cell.iso === todayIso
                      ? "bg-[#7bd0ff] font-semibold text-[#00354a]"
                      : cell.iso === toIso(cursorDate)
                        ? "bg-[#7bd0ff]/20 text-[#7bd0ff]"
                        : cell.outside
                          ? "text-[#88929b]/50 hover:bg-[#272a2f]"
                          : "text-[#bec8d2] hover:bg-[#272a2f]"
                  }`}
                >
                  {cell.date.getDate()}
                </button>
              ))}
            </div>
          </div>

          <div className="border-b border-[#3e4850] p-4">
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-widest text-[#88929b]">
              Nurse / Clinician
            </div>
            <div className="flex flex-col gap-1 text-[13px]">
              <button
                type="button"
                onClick={() => setHiddenClinicians({})}
                className="flex items-center justify-between rounded-lg px-2 py-1.5 text-left text-[#e1e2e8] transition hover:bg-[#272a2f]"
              >
                <span className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#7bd0ff]" />
                  All Nurses
                </span>
                <span className="tabular-nums text-[#88929b]">{visits.length}</span>
              </button>
              {nurses.map((n) => (
                <label
                  key={n.key}
                  className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-[#bec8d2] transition hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={!hiddenClinicians[n.key]}
                      onChange={(e) =>
                        setHiddenClinicians((prev) => ({ ...prev, [n.key]: !e.target.checked }))
                      }
                      className="h-4 w-4 shrink-0 rounded accent-[#7bd0ff]"
                    />
                    <span className="truncate">{n.name}</span>
                  </span>
                  <span className="tabular-nums text-[#88929b]">{n.count}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="border-b border-[#3e4850] p-4">
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-widest text-[#88929b]">Layers</div>
            <label className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-[13px] text-[#bec8d2] transition hover:bg-[#272a2f] hover:text-[#e1e2e8]">
              <span className="flex items-center gap-2.5">
                <input type="checkbox" checked={show60} onChange={(e) => setShow60(e.target.checked)}
                  className="h-4 w-4 shrink-0 rounded accent-[#c792ea]" />
                <CalendarClock className="h-3.5 w-3.5 text-[#c792ea]" />
                <span className="truncate">60-Day Recerts</span>
              </span>
              <span className="tabular-nums text-[#88929b]">{recertEvents.length}</span>
            </label>
            <p className="px-2 pt-1 text-[11px] leading-relaxed text-[#88929b]">
              Dashed violet = recert due date. Click one for the client timeline.
            </p>
          </div>

          <div className="border-b border-[#3e4850] p-4">
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-widest text-[#88929b]">
              Visit Type
            </div>
            <div className="flex flex-col gap-1 text-[13px]">
              {CALENDARS.map((cal) => (
                <label
                  key={cal.key}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[#bec8d2] transition hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                >
                  <input
                    type="checkbox"
                    checked={visibleCalendars[cal.key] !== false}
                    onChange={(e) =>
                      setVisibleCalendars((prev) => ({ ...prev, [cal.key]: e.target.checked }))
                    }
                    className="h-4 w-4 shrink-0 rounded accent-[#7bd0ff]"
                  />
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${cal.dot}`} />
                  <span className="truncate">{cal.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="border-b border-[#3e4850] p-4">
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-widest text-[#88929b]">
              Status
            </div>
            <div className="flex flex-col gap-1.5 px-2 text-[13px] tabular-nums">
              <div className="flex items-center justify-between text-[#bec8d2]">
                <span className="flex items-center gap-2.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#4fdbc8]" />Completed</span>
                <span className="text-[#4fdbc8]">{completedCount}</span>
              </div>
              <div className="flex items-center justify-between text-[#bec8d2]">
                <span className="flex items-center gap-2.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#7bd0ff]" />Pending</span>
                <span className="text-[#7bd0ff]">{pendingCount}</span>
              </div>
              <div className="flex items-center justify-between text-[#bec8d2]">
                <span className="flex items-center gap-2.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#ffb4ab]" />Late</span>
                <span className="text-[#ffb4ab]">{overdueCount}</span>
              </div>
            </div>
          </div>

          <div className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-[#e0b252]" />
                <h2 className="text-[13px] font-semibold text-[#e1e2e8]">Automated Reminders</h2>
              </div>
              <input
                type="checkbox"
                aria-label="Enable automated reminders"
                checked={settings.enabled}
                onChange={(e) => setSettings((s) => ({ ...s, enabled: e.target.checked }))}
                className="h-4 w-4 rounded accent-[#7bd0ff]"
              />
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <p className="mb-1.5 text-[#88929b]">Lead days before due</p>
                <div className="flex flex-wrap gap-1">
                  {LEAD_DAY_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleLeadDay(d)}
                      className={`rounded-full px-2.5 py-1 font-medium transition ${
                        settings.lead_days.includes(d)
                          ? "bg-[#7bd0ff] text-[#00354a]"
                          : "border border-[#3e4850] text-[#bec8d2] hover:bg-[#272a2f]"
                      }`}
                    >
                      {d === 0 ? "Day of" : `${d}d`}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[#88929b]">Channels</p>
                <div className="flex flex-wrap gap-1">
                  {CHANNEL_OPTIONS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => toggleChannel(ch.id)}
                      className={`rounded-full px-2.5 py-1 font-medium transition ${
                        settings.channels.includes(ch.id)
                          ? "border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 text-[#4fdbc8]"
                          : "border border-[#3e4850] text-[#bec8d2] hover:bg-[#272a2f]"
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveSettings()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#3e4850] py-2 font-semibold text-[#7bd0ff] transition hover:bg-[#272a2f] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                Save Reminder Configuration
              </button>
            </div>
          </div>
        </aside>

        {/* Calendar canvas */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#0b0e12]">
          {viewMode === "month" && (
            <>
              <div className="grid shrink-0 grid-cols-7 border-b border-[#3e4850]">
                {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => (
                  <div key={d} className="px-2 py-2 text-center text-[11px] font-medium tracking-widest text-[#88929b]">
                    {d}
                  </div>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto">
                <div className="grid auto-rows-fr grid-cols-7">
                  {monthCells.map((cell) => {
                    const dayVisits = visitsOn(cell.iso);
                    const dayRecerts = recertsOn(cell.iso);
                    const dayTotal = dayVisits.length + dayRecerts.length;
                    const isToday = cell.iso === todayIso;
                    return (
                      <div
                        key={cell.iso}
                        className={`min-h-[92px] border-b border-r border-[#3e4850]/70 p-1.5 transition sm:min-h-[112px] ${
                          cell.outside ? "bg-[#0b0e12]" : "bg-[#101318] hover:bg-[#191c20]"
                        } ${isToday ? "bg-[#7bd0ff]/[0.06]" : ""}`}
                      >
                        <div className="mb-1 flex justify-center sm:justify-start sm:pl-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setCursorDate(cell.date);
                              openCreate(cell.iso);
                            }}
                            aria-label={`Schedule visit on ${cell.iso}`}
                            className={`flex h-6 w-6 items-center justify-center rounded-full text-xs tabular-nums ${
                              isToday
                                ? "bg-[#7bd0ff] font-semibold text-[#00354a]"
                                : cell.outside
                                  ? "text-[#88929b]/50"
                                  : "text-[#bec8d2]"
                            } hover:ring-1 hover:ring-[#7bd0ff]/60`}
                          >
                            {cell.date.getDate()}
                          </button>
                        </div>
                        <div className={cell.outside ? "opacity-50" : ""}>
                          {dayRecerts.slice(0, 3).map(recertChip)}
                          {dayVisits.slice(0, Math.max(0, 3 - dayRecerts.length)).map((v) => eventChip(v, true))}
                          {dayTotal > 3 && (
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                setCursorDate(cell.date);
                                setViewMode("agenda");
                              }}
                              className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                            >
                              +{dayTotal - 3} more
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {viewMode === "week" && (
            <div className="flex-1 overflow-auto">
              <div className="grid min-w-[720px] grid-cols-7">
                {weekDays.map((wd) => {
                  const dayVisits = visitsOn(wd.iso);
                  const dayRecerts = recertsOn(wd.iso);
                  const isToday = wd.iso === todayIso;
                  return (
                    <div
                      key={wd.iso}
                      onClick={() => openCreate(wd.iso)}
                      className={`min-h-[480px] cursor-pointer border-r border-[#3e4850]/70 p-2 transition last:border-r-0 hover:bg-[#191c20] ${
                        isToday ? "bg-[#7bd0ff]/[0.05]" : ""
                      }`}
                    >
                      <div className="mb-3 flex flex-col items-center gap-0.5 border-b border-[#3e4850]/70 pb-2">
                        <span className={`text-[11px] font-medium uppercase tracking-widest ${isToday ? "text-[#7bd0ff]" : "text-[#88929b]"}`}>
                          {wd.weekday}
                        </span>
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-full text-base tabular-nums ${
                            isToday ? "bg-[#7bd0ff] font-semibold text-[#00354a]" : "text-[#e1e2e8]"
                          }`}
                        >
                          {wd.day}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {dayRecerts.map((e) => (
                          <button key={e.id} type="button"
                            onClick={(ev) => { ev.stopPropagation(); setSelectedRecert(e); }}
                            className="block w-full rounded-lg border border-dashed border-[#c792ea]/60 border-l-4 border-l-[#c792ea] bg-[#c792ea]/10 p-2.5 text-left transition hover:bg-[#c792ea]/20">
                            <p className="flex items-center gap-1 text-[11px] font-medium text-[#ecd9fb]">
                              <CalendarClock className="h-3 w-3" /> 60-Day Due{e.seeded ? " · seeded" : ""}
                            </p>
                            <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[#e1e2e8]">{e.name}</p>
                            <p className="text-[11px] leading-snug text-[#bec8d2]">{e.label}</p>
                          </button>
                        ))}
                        {dayVisits.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setSelectedVisit(v);
                            }}
                            className={`block w-full rounded-lg border-l-4 bg-[#1d2024] p-2.5 text-left transition hover:bg-[#272a2f] ${calendarFor(v.visit_type).bar}`}
                          >
                            <p className="flex items-center gap-1 text-[11px] tabular-nums text-[#bec8d2]">
                              <Clock className="h-3 w-3" /> {v.scheduled_time}
                            </p>
                            <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[#e1e2e8]">
                              {v.client_name}
                            </p>
                            <p className="text-[11px] leading-snug text-[#88929b]">{v.visit_type}</p>
                            <p className="mt-1 text-[11px] text-[#bec8d2]">{clinicianLabel(v.rn_name)}</p>
                          </button>
                        ))}
                        {dayVisits.length === 0 && dayRecerts.length === 0 && (
                          <p className="pt-2 text-center text-[11px] text-[#88929b]/60">No visits</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === "agenda" && (
            <div className="flex-1 overflow-y-auto p-3 sm:p-4">
              {agendaGroups.length === 0 && (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                  <CalendarIcon className="h-8 w-8 text-[#88929b]" />
                  <p className="text-sm text-[#bec8d2]">No visits{show60 ? " or 60-day recerts" : ""} match the current filters.</p>
                  <button
                    type="button"
                    onClick={() => openCreate(todayIso)}
                    className="rounded-full bg-[#7bd0ff] px-4 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                  >
                    Schedule a visit
                  </button>
                </div>
              )}
              {agendaGroups.map(([iso, { visits: dayVisits, recerts: dayRecerts }]) => {
                const d = parseIso(iso);
                const isToday = iso === todayIso;
                return (
                  <div key={iso} className="mb-5">
                    <div className="mb-2 flex items-baseline gap-2.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 translate-y-1 items-center justify-center rounded-full text-sm tabular-nums ${
                          isToday ? "bg-[#7bd0ff] font-semibold text-[#00354a]" : "bg-[#272a2f] text-[#e1e2e8]"
                        }`}
                      >
                        {d.getDate()}
                      </span>
                      <h3 className="text-sm font-medium text-[#e1e2e8]">
                        {d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
                        {isToday && <span className="ml-2 text-xs font-semibold text-[#7bd0ff]">Today</span>}
                      </h3>
                    </div>
                    <div className="space-y-1.5 pl-0 sm:pl-11">
                      {dayRecerts.map((e) => (
                        <button key={e.id} type="button" onClick={() => setSelectedRecert(e)}
                          className="flex w-full items-center gap-3 rounded-xl border border-dashed border-[#c792ea]/60 bg-[#c792ea]/10 px-3.5 py-3 text-left transition hover:bg-[#c792ea]/20">
                          <CalendarClock className="h-5 w-5 shrink-0 text-[#c792ea]" />
                          <span className="w-14 shrink-0 text-[13px] font-medium text-[#ecd9fb]">60-Day</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-[#e1e2e8]">{e.name}</span>
                            <span className="block truncate text-xs text-[#bec8d2]">{e.label}{e.seeded ? " · seeded date" : ""}</span>
                          </span>
                          <span className="shrink-0 rounded-full bg-[#c792ea]/25 px-2.5 py-0.5 text-[11px] font-medium text-[#ecd9fb]">Recert due</span>
                        </button>
                      ))}
                      {dayVisits.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVisit(v)}
                          className="flex w-full items-center gap-3 rounded-xl border border-[#3e4850]/70 bg-[#14181d] px-3.5 py-3 text-left transition hover:border-[#7bd0ff]/50 hover:bg-[#1d2024]"
                        >
                          <span className={`h-10 w-1 shrink-0 rounded-full ${calendarFor(v.visit_type).dot}`} />
                          <span className="w-14 shrink-0 text-[13px] tabular-nums text-[#bec8d2]">
                            {v.scheduled_time}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-[#e1e2e8]">
                              {v.client_name}
                            </span>
                            <span className="block truncate text-xs text-[#88929b]">
                              {v.visit_type} · {clinicianLabel(v.rn_name)}
                            </span>
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${chipClass(v)}`}
                          >
                            {statusLabel(v.status)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right detail panel */}
        <aside className="hidden w-80 shrink-0 flex-col justify-between overflow-y-auto border-l border-[#3e4850] xl:flex">
          <div>
            <div className="border-b border-[#3e4850] p-4">
              {focusVisit ? (
                <>
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate text-base font-semibold tracking-tight text-[#e1e2e8]">
                          {focusVisit.client_name}
                        </h2>
                        <span className="rounded-md bg-[#272a2f] px-1.5 py-0.5 text-[10px] text-[#bec8d2]">
                          {initialsFor(focusVisit.client_name)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs tabular-nums text-[#bec8d2]">
                        {parseIso(focusVisit.scheduled_date).toLocaleDateString(undefined, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}{" "}
                        · {focusVisit.scheduled_time}
                      </div>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${chipClass(focusVisit)}`}>
                      {statusLabel(focusVisit.status)}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-col gap-1.5 border-t border-[#3e4850] pt-3 text-[13px]">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#88929b]">Visit Type</span>
                      <span className="truncate text-right font-medium text-[#e1e2e8]">{focusVisit.visit_type}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#88929b]">Assigned</span>
                      <span className="truncate text-right font-medium text-[#7bd0ff]">
                        {clinicianLabel(focusVisit.rn_name)}
                      </span>
                    </div>
                  </div>
                  {focusVisit.status !== "COMPLETED" && (
                    <button
                      type="button"
                      onClick={() => void completeVisit(focusVisit)}
                      className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 py-2 text-xs font-semibold text-[#4fdbc8] transition hover:bg-[#4fdbc8]/20"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Visit Complete
                    </button>
                  )}
                </>
              ) : (
                <p className="text-xs text-[#88929b]">No visits in the current filter.</p>
              )}
            </div>

            {focusVisit && (
              <div className="border-b border-[#3e4850] p-4">
                <div className="rounded-xl border border-[#3e4850] bg-[#1d2024] p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-[#88929b]">
                      Supervisory Visit Clock
                    </span>
                    <span className="text-[11px] font-semibold tabular-nums text-[#7bd0ff]">
                      Cadence {settings.default_cadence_days}d
                    </span>
                  </div>
                  <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[#0b0e12]">
                    <div
                      className={`h-full rounded-full ${focusVisit.status === "OVERDUE" ? "bg-[#ffb4ab]" : focusVisit.status === "COMPLETED" ? "bg-[#4fdbc8]" : "bg-[#7bd0ff]"}`}
                      style={{ width: `${focusClockPct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div>
                      <div className="text-[10px] text-[#88929b]">Scheduled</div>
                      <div className="text-[#e1e2e8]">{focusVisit.scheduled_date}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#88929b]">Status</div>
                      <div className="font-semibold text-[#e1e2e8]">{statusLabel(focusVisit.status)}</div>
                    </div>
                  </div>
                  <p className="mt-2.5 border-t border-[#3e4850] pt-2 text-[11px] leading-relaxed text-[#bec8d2]">
                    DHS 105.17(2)(b): supervisory RN visit required every 60 days.
                  </p>
                </div>
              </div>
            )}

            <div className="border-b border-[#3e4850] p-4">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-[#88929b]">
                DHS 105.17 Supervisory Notes
              </div>
              <div className="min-h-[72px] rounded-xl border border-[#3e4850] bg-[#1d2024] p-3 text-[13px] leading-relaxed text-[#bec8d2]">
                {focusVisit?.notes || "No supervisory notes recorded for this visit."}
              </div>
              <div className="mt-2 flex items-center justify-between rounded-xl border border-[#3e4850] bg-[#1d2024] p-3 text-[13px]">
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-[#88929b]">Reminder Channels</div>
                  <div className="mt-0.5 font-medium capitalize text-[#e1e2e8]">
                    {settings.channels.join(" · ") || "Disabled"}
                  </div>
                </div>
                <span className="rounded-full border border-[#4fdbc8] bg-[#4fdbc8]/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#4fdbc8]">
                  {settings.enabled ? "ENABLED" : "OFF"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-[#3e4850] p-4">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDispatchReminders()}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#7bd0ff] py-2.5 text-xs font-semibold text-[#00354a] transition hover:bg-[#a7e0ff] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Dispatch Reminder Sweep
            </button>
            <button
              type="button"
              onClick={() => openCreate(todayIso)}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[#3e4850] py-2.5 text-xs font-medium text-[#e1e2e8] transition hover:bg-[#272a2f]"
            >
              <Plus className="h-4 w-4 text-[#4fdbc8]" />
              Schedule Another Visit
            </button>
          </div>
        </aside>
      </div>

      {/* Event detail popover */}
      {selectedVisit && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center sm:p-4"
          onClick={() => setSelectedVisit(null)}
        >
          <div
            role="dialog"
            aria-label="Visit details"
            className="w-full max-w-md rounded-3xl border border-[#3e4850] bg-[#1d2024] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className={`mt-1.5 h-3.5 w-3.5 shrink-0 rounded ${calendarFor(selectedVisit.visit_type).dot}`} />
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold leading-snug tracking-tight text-[#e1e2e8]">
                    {selectedVisit.client_name}
                  </h2>
                  <p className="text-sm text-[#bec8d2]">{selectedVisit.visit_type}</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close details"
                onClick={() => setSelectedVisit(null)}
                className="rounded-full p-1.5 text-[#bec8d2] transition hover:bg-[#272a2f] hover:text-[#e1e2e8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-sm text-[#bec8d2]">
              <p className="flex items-center gap-3">
                <Clock className="h-4 w-4 shrink-0 text-[#88929b]" />
                {parseIso(selectedVisit.scheduled_date).toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}{" "}
                · {selectedVisit.scheduled_time}
              </p>
              <p className="flex items-center gap-3">
                <User className="h-4 w-4 shrink-0 text-[#88929b]" />
                {clinicianLabel(selectedVisit.rn_name)}
              </p>
              <p className="flex items-center gap-3">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#88929b]" />
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${chipClass(selectedVisit)}`}>
                  {statusLabel(selectedVisit.status)}
                </span>
              </p>
              {selectedVisit.notes && (
                <p className="rounded-xl bg-[#14181d] p-3 text-[13px] leading-relaxed">
                  {selectedVisit.notes}
                </p>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const iso = selectedVisit.scheduled_date;
                  setSelectedVisit(null);
                  openCreate(iso);
                }}
                className="rounded-full border border-[#3e4850] px-4 py-2 text-xs font-medium text-[#e1e2e8] transition hover:bg-[#272a2f]"
              >
                Schedule Another
              </button>
              {selectedVisit.status !== "COMPLETED" && (
                <button
                  type="button"
                  onClick={() => void completeVisit(selectedVisit)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#4fdbc8] px-4 py-2 text-xs font-semibold text-[#00382f] transition hover:bg-[#7deadb]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mark Complete
                </button>
              )}
            </div>
          </div>
        </div>
      )}


      {/* 60-day client timeline drawer */}
      {selectedRecert && (
        <div className="fixed inset-0 z-[80] flex justify-end bg-black/50" onClick={() => setSelectedRecert(null)}>
          <aside className="h-full w-full max-w-md overflow-y-auto border-l border-[#3e4850] bg-[#14181d] p-5"
            onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`${selectedRecert.name} timeline`}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-semibold text-[#e1e2e8]">
                <CalendarClock className="h-5 w-5 text-[#c792ea]" />{selectedRecert.name} — timeline
              </h2>
              <button aria-label="Close" onClick={() => setSelectedRecert(null)} className="text-[#bec8d2] hover:text-white">
                <X className="h-5 w-5" /></button>
            </div>
            <div className="mb-4 grid grid-cols-2 gap-2 text-xs">
              <div className="border border-[#2b3138] bg-[#191c20] p-3"><div className="text-[#88929b]">Next 60-day</div>
                <div className="mt-1 font-semibold text-[#ecd9fb]">{selectedRecert.nextCycle.date ? toIso(selectedRecert.nextCycle.date) : "—"}</div></div>
              <div className="border border-[#2b3138] bg-[#191c20] p-3"><div className="text-[#88929b]">PA expires</div>
                <div className="mt-1 font-semibold text-[#e1e2e8]">{selectedRecert.paExpiry ? toIso(selectedRecert.paExpiry) : "—"}</div></div>
            </div>
            <ol className="relative space-y-4 border-l border-[#3e4850] pl-5">
              {selectedRecert.miles.map((m, i) => { const past = m.date && m.date.getTime() < Date.now();
                return <li key={i} className="relative">
                  <span className="absolute -left-[27px] top-0.5">{past
                    ? <CheckCircle2 className="h-4 w-4 text-[#4fdbc8]" />
                    : <Circle className={`h-4 w-4 ${m.kind === "expiry" ? "text-[#ffb4ab]" : "text-[#c792ea]"}`} />}</span>
                  <div className="text-sm font-medium text-[#e1e2e8]">{m.label}
                    {m.seeded && <span className="ml-2 bg-amber-500/15 px-1.5 py-0.5 text-[10px] uppercase text-amber-300">seeded</span>}</div>
                  <div className="text-xs text-[#bec8d2]">{m.date ? toIso(m.date) : "—"}{m.detail ? ` · ${m.detail}` : ""}</div></li>; })}
            </ol>
            <p className="mt-4 text-[11px] leading-relaxed text-[#88929b]">
              Seeded milestones are derived from the recorded F2F date until the chart records actual dates.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => { const iso = selectedRecert.iso; setSelectedRecert(null); openCreate(iso); }}
                className="rounded-full bg-[#c792ea] px-4 py-2 text-xs font-semibold text-[#2a0a3d] hover:bg-[#d8b4f5]">Schedule RN Visit</button>
              <button type="button" onClick={() => setActiveView("sixty-day" as any)}
                className="rounded-full border border-[#3e4850] px-4 py-2 text-xs font-medium text-[#e1e2e8] hover:bg-[#272a2f]">Open 60-Day Module</button>
            </div>
          </aside>
        </div>
      )}

      {/* Create visit modal — labeled fields */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center sm:p-4">
          <div
            role="dialog"
            aria-label="Schedule clinical nurse visit"
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#3e4850] bg-[#1d2024] p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-[#e1e2e8]">
                  Schedule Clinical Nurse Visit
                </h2>
                <p className="mt-0.5 text-xs text-[#88929b]">
                  DHS 105.17 supervisory visit · reminders follow your saved rules
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setCreateOpen(false)}
                className="rounded-full p-1.5 text-[#bec8d2] transition hover:bg-[#272a2f] hover:text-[#e1e2e8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleScheduleVisit} className="space-y-4">
              <div>
                <label htmlFor="cal-client" className={labelCls}>Client</label>
                <select
                  id="cal-client"
                  value={clientId || (dashboard?.new_clients[0]?.id ?? "")}
                  onChange={(e) => setClientId(e.target.value)}
                  className={inputCls}
                >
                  {(dashboard?.new_clients ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cal-type" className={labelCls}>Visit type</label>
                <div className="relative">
                  <span className={`pointer-events-none absolute left-3 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-sm ${calendarFor(visitType).dot}`} />
                  <select
                    id="cal-type"
                    value={visitType}
                    onChange={(e) => setVisitType(e.target.value)}
                    className={`${inputCls} pl-8`}
                  >
                    {CALENDARS.map((c) => (
                      <option key={c.key} value={c.key}>{c.key}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="cal-rn" className={labelCls}>Supervising RN / clinician</label>
                <input
                  id="cal-rn"
                  type="text"
                  list="cal-rn-options"
                  value={rnName}
                  onChange={(e) => setRnName(e.target.value)}
                  placeholder="e.g. Rachel Vance, RN"
                  className={inputCls}
                />
                <datalist id="cal-rn-options">
                  {nurses.map((n) => (
                    <option key={n.key} value={n.name} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cal-date" className={labelCls}>Date</label>
                  <input
                    id="cal-date"
                    type="date"
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className={`${inputCls} tabular-nums [color-scheme:dark]`}
                  />
                </div>
                <div>
                  <label htmlFor="cal-time" className={labelCls}>Time</label>
                  <input
                    id="cal-time"
                    type="time"
                    required
                    value={visitTime}
                    onChange={(e) => setVisitTime(e.target.value)}
                    className={`${inputCls} tabular-nums [color-scheme:dark]`}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-full px-4 py-2 text-xs font-medium text-[#bec8d2] transition hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full bg-[#7bd0ff] px-5 py-2 text-xs font-semibold text-[#00354a] transition hover:bg-[#a7e0ff] disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Save Visit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
