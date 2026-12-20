import {
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Save,
  Send,
  X,
} from "lucide-react";
import React, { useEffect, useState } from "react";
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
    pill: "bg-[#7bd0ff]/10 text-[#7bd0ff]",
  },
  {
    key: "60-Day Recertification (CMS-485)",
    label: "60-Day Recerts (CMS-485)",
    dot: "bg-[#e0b252]",
    pill: "bg-[#e0b252]/10 text-[#e0b252]",
  },
  {
    key: "Initial RN Assessment & PCST",
    label: "Initial Assessment & PCST",
    dot: "bg-[#4fdbc8]",
    pill: "bg-[#4fdbc8]/10 text-[#4fdbc8]",
  },
  {
    key: "Change of Condition Evaluation",
    label: "Change of Condition",
    dot: "bg-[#ffb4ab]",
    pill: "bg-[#ffb4ab]/10 text-[#ffb4ab]",
  },
];

function calendarStyleFor(visitType: string, status: string) {
  if (status === "COMPLETED") return "bg-[#4fdbc8]/10 text-[#4fdbc8] line-through opacity-80";
  const match = CALENDARS.find((c) => c.key === visitType);
  return match?.pill ?? "bg-[#7bd0ff]/10 text-[#7bd0ff]";
}

function initialsFor(name: string) {
  return name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function NurseCalendarView() {
  const { dashboard, loadDashboard, pushToast } = useAgencyStore();
  const [viewMode, setViewMode] = useState<"month" | "week" | "agenda">("month");
  const [visibleCalendars, setVisibleCalendars] = useState<Record<string, boolean>>({
    "RN Supervisory (50/60-Day)": true,
    "60-Day Recertification (CMS-485)": true,
    "Initial RN Assessment & PCST": true,
    "Change of Condition Evaluation": true,
  });
  const [createOpen, setCreateOpen] = useState(false);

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

  // New visit form
  const [clientId, setClientId] = useState("");
  const [rnName, setRnName] = useState("Rachel Vance, RN");
  const [visitType, setVisitType] = useState("RN Supervisory (50/60-Day)");
  const [visitDate, setVisitDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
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
  }, []);

  const filteredVisits = visits.filter(
    (v) => visibleCalendars[v.visit_type] !== false,
  );

  const handleScheduleVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    const client =
      dashboard?.new_clients.find((c) => c.id === clientId) ??
      dashboard?.new_clients[0];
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
          : res.detail ?? "No upcoming un-notified RN visits inside lead window",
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

  const toggleLeadDay = (day: number) => {
    setSettings((s) => ({
      ...s,
      lead_days: s.lead_days.includes(day)
        ? s.lead_days.filter((d) => d !== day)
        : [...s.lead_days, day].sort((a, b) => b - a),
    }));
  };

  const toggleChannel = (ch: string) => {
    setSettings((s) => ({
      ...s,
      channels: s.channels.includes(ch)
        ? s.channels.filter((c) => c !== ch)
        : [...s.channels, ch],
    }));
  };

  // Month math
  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();
  const todayIso = new Date().toISOString().slice(0, 10);
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthCells: Array<{ day: number | null; iso: string; outside?: boolean }> = [];
  const prevMonthDays = new Date(year, month, 0).getDate();
  for (let i = firstDow - 1; i >= 0; i--) {
    monthCells.push({ day: prevMonthDays - i, iso: `pad-prev-${i}`, outside: true });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    monthCells.push({ day: d, iso });
  }
  for (let d = 1; monthCells.length % 7 !== 0; d++) {
    monthCells.push({ day: d, iso: `pad-next-${d}`, outside: true });
  }

  // Week math (Sun-Sat containing cursorDate)
  const weekStart = new Date(cursorDate);
  weekStart.setDate(cursorDate.getDate() - cursorDate.getDay());
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return {
      label: d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" }),
      iso: d.toISOString().slice(0, 10),
    };
  });

  const stepCalendar = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (viewMode === "week") {
      next.setDate(next.getDate() + dir * 7);
    } else {
      next.setMonth(next.getMonth() + dir);
    }
    setCursorDate(next);
  };

  const headerTitle = cursorDate.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const nurses = Array.from(new Set(visits.map((v) => v.rn_name))).map((name) => ({
    name,
    count: visits.filter((v) => v.rn_name === name).length,
  }));
  const completedCount = visits.filter((v) => v.status === "COMPLETED").length;
  const pendingCount = visits.filter((v) => v.status === "SCHEDULED" || v.status === "REMINDER_SENT").length;
  const overdueCount = visits.filter((v) => v.status === "OVERDUE").length;

  const focusVisit =
    filteredVisits.find((v) => v.scheduled_date === todayIso && v.status !== "COMPLETED") ??
    filteredVisits.find((v) => v.status !== "COMPLETED") ??
    filteredVisits[0];
  const focusClockPct =
    focusVisit?.status === "COMPLETED" || focusVisit?.status === "OVERDUE"
      ? 100
      : focusVisit?.reminder_sent_at
        ? 75
        : 50;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-7rem)] max-w-[1680px] flex-col p-4 lg:p-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#191c20] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <CalendarIcon className="h-4 w-4 text-[#7bd0ff]" />
          <h1 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
            Agency Clinical Calendar
          </h1>
          <span className="border border-[#3e4850] bg-[#272a2f] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#bec8d2]">
            {filteredVisits.length} visits · DHS 105.17
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border border-[#3e4850] bg-[#0b0e12] p-0.5 font-mono text-[11px] uppercase tracking-wide">
            {(["month", "week", "agenda"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1.5 font-medium capitalize transition ${
                  viewMode === mode
                    ? "bg-[#272a2f] text-[#7bd0ff]"
                    : "text-[#bec8d2] hover:text-[#e1e2e8]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleDispatchReminders()}
            className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-xs font-medium text-[#7bd0ff] hover:border-[#7bd0ff]/60"
          >
            <Send className="h-3.5 w-3.5" />
            Run Reminder Sweep
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 bg-[#7bd0ff] px-3.5 py-1.5 text-xs font-semibold text-[#00354a] transition hover:bg-[#a7e0ff]"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Visit
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden border-x border-b border-[#3e4850]">
        {/* Left Filter Rail */}
        <aside className="hidden w-56 shrink-0 flex-col overflow-y-auto border-r border-[#3e4850] bg-[#191c20] lg:flex">
          <div className="border-b border-[#3e4850] p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <button
                type="button"
                aria-label="Previous Month"
                onClick={() => stepCalendar(-1)}
                className="border border-[#3e4850] bg-[#1d2024] p-1 text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-sm font-semibold tracking-tight text-[#e1e2e8]">{headerTitle}</span>
              <button
                type="button"
                aria-label="Next Month"
                onClick={() => stepCalendar(1)}
                className="border border-[#3e4850] bg-[#1d2024] p-1 text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setCursorDate(new Date())}
              className="w-full border border-[#3e4850] bg-[#1d2024] py-1.5 font-mono text-xs text-[#e1e2e8] transition-colors hover:bg-[#272a2f]"
            >
              Today ({new Date().getDate()})
            </button>
          </div>

          <div className="border-b border-[#3e4850] p-4">
            <div className="mb-2.5 font-mono text-[10px] tracking-widest text-[#88929b]">NURSE / CLINICIAN</div>
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex items-center justify-between text-[#e1e2e8]">
                <span className="flex items-center gap-2">
                  <span className="inline-block h-2 w-2 bg-[#7bd0ff]" />
                  All Nurses
                </span>
                <span className="font-mono tabular-nums text-[#bec8d2]">{visits.length}</span>
              </div>
              {nurses.map((n) => (
                <div key={n.name} className="flex items-center justify-between text-[#bec8d2]">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="inline-block h-2 w-2 shrink-0 border border-[#3e4850]" />
                    <span className="truncate">{n.name}</span>
                  </span>
                  <span className="font-mono tabular-nums">{n.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-b border-[#3e4850] p-4">
            <div className="mb-2.5 font-mono text-[10px] tracking-widest text-[#88929b]">VISIT TYPE</div>
            <div className="flex flex-col gap-2 text-xs">
              {CALENDARS.map((cal) => (
                <label key={cal.key} className="flex cursor-pointer items-center gap-2 text-[#bec8d2] hover:text-[#e1e2e8]">
                  <input
                    type="checkbox"
                    checked={visibleCalendars[cal.key] !== false}
                    onChange={(e) =>
                      setVisibleCalendars((prev) => ({
                        ...prev,
                        [cal.key]: e.target.checked,
                      }))
                    }
                    className="h-3.5 w-3.5 border-[#3e4850] bg-[#1d2024] accent-[#7bd0ff]"
                  />
                  <span className={`inline-block h-2 w-2 ${cal.dot}`} />
                  <span className="truncate">{cal.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="border-b border-[#3e4850] p-4">
            <div className="mb-2.5 font-mono text-[10px] tracking-widest text-[#88929b]">STATUS</div>
            <div className="flex flex-col gap-2 font-mono text-[11px] tabular-nums">
              <div className="flex items-center justify-between text-[#bec8d2]">
                <span className="flex items-center gap-2"><span className="h-2 w-2 bg-[#4fdbc8]" />Completed</span>
                <span className="text-[#4fdbc8]">{completedCount}</span>
              </div>
              <div className="flex items-center justify-between text-[#bec8d2]">
                <span className="flex items-center gap-2"><span className="h-2 w-2 bg-[#7bd0ff]" />Pending</span>
                <span className="text-[#7bd0ff]">{pendingCount}</span>
              </div>
              <div className="flex items-center justify-between text-[#bec8d2]">
                <span className="flex items-center gap-2"><span className="h-2 w-2 bg-[#ffb4ab]" />Late</span>
                <span className="text-[#ffb4ab]">{overdueCount}</span>
              </div>
            </div>
          </div>

          <div className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-[#e0b252]" />
                <h2 className="text-xs font-semibold text-[#e1e2e8]">Automated Reminders</h2>
              </div>
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => setSettings((s) => ({ ...s, enabled: e.target.checked }))}
                className="h-3.5 w-3.5 accent-[#7bd0ff]"
              />
            </div>
            <div className="space-y-3 text-[11px]">
              <div>
                <p className="mb-1.5 text-[#88929b]">Lead days before due</p>
                <div className="flex flex-wrap gap-1">
                  {LEAD_DAY_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleLeadDay(d)}
                      className={`px-2 py-1 font-mono text-[11px] font-medium ${
                        settings.lead_days.includes(d)
                          ? "bg-[#7bd0ff] text-[#00354a]"
                          : "border border-[#3e4850] bg-[#0b0e12] text-[#bec8d2]"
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
                      className={`px-2 py-1 font-mono text-[11px] font-medium ${
                        settings.channels.includes(ch.id)
                          ? "border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 text-[#4fdbc8]"
                          : "border border-[#3e4850] bg-[#0b0e12] text-[#bec8d2]"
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
                className="inline-flex w-full items-center justify-center gap-1.5 border border-[#3e4850] bg-[#0b0e12] py-2 font-semibold text-[#7bd0ff] hover:border-[#7bd0ff]/60"
              >
                <Save className="h-3.5 w-3.5" />
                Save Reminder Configuration
              </button>
            </div>
          </div>
        </aside>

        {/* Center Calendar Canvas */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#0b0e12]">
          {viewMode === "month" && (
            <>
              <div className="grid shrink-0 grid-cols-7 border-b border-[#3e4850] bg-[#191c20]">
                {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => (
                  <div key={d} className="border-r border-[#3e4850] px-2.5 py-2 font-mono text-[11px] text-[#88929b] last:border-r-0">
                    {d}
                  </div>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto">
                <div className="grid grid-cols-7 border-l border-[#3e4850]">
                  {monthCells.map((cell) => {
                    const dayVisits = cell.day && !cell.outside
                      ? filteredVisits.filter((v) => v.scheduled_date === cell.iso)
                      : [];
                    const isToday = cell.iso === todayIso;
                    return (
                      <div
                        key={cell.iso}
                        onClick={() => {
                          if (!cell.day || cell.outside) return;
                          setVisitDate(cell.iso);
                          setCreateOpen(true);
                        }}
                        className={`min-h-[104px] border-b border-r border-[#3e4850] p-1.5 ${
                          cell.outside
                            ? "bg-[#0b0e12]/60"
                            : "cursor-pointer bg-[#0b0e12] hover:bg-[#191c20]"
                        }`}
                      >
                        {cell.day && (
                          <>
                            <div className="mb-1 flex items-center justify-between">
                              <span
                                className={`font-mono text-[11px] tabular-nums ${
                                  cell.outside
                                    ? "text-[#88929b]/50"
                                    : isToday
                                      ? "font-semibold text-[#7bd0ff]"
                                      : "text-[#bec8d2]"
                                }`}
                              >
                                {String(cell.day).padStart(2, "0")}
                              </span>
                              {isToday && !cell.outside && (
                                <span className="border border-[#7bd0ff]/50 px-1 font-mono text-[9px] text-[#7bd0ff]">
                                  TODAY
                                </span>
                              )}
                            </div>
                            {dayVisits.map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                onClick={async (ev) => {
                                  ev.stopPropagation();
                                  if (v.status === "COMPLETED") return;
                                  await api.completeCalendarVisit(v.id);
                                  pushToast(`Completed RN visit for ${v.client_name}`, "success");
                                  void loadCalendar();
                                }}
                                title={`${v.visit_type} · ${v.rn_name} (${v.scheduled_time})`}
                                className={`mb-1 block w-full border-l-2 bg-[#1d2024] p-1.5 text-left transition-colors hover:bg-[#272a2f] ${
                                  v.status === "COMPLETED"
                                    ? "border-l-[#4fdbc8]"
                                    : v.status === "OVERDUE"
                                      ? "border-l-[#ffb4ab]"
                                      : "border-l-[#7bd0ff]"
                                }`}
                              >
                                <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                                  <span className="text-[#e1e2e8]">
                                    {v.scheduled_time} · {initialsFor(v.client_name)}
                                  </span>
                                  <span
                                    className={
                                      v.status === "COMPLETED"
                                        ? "text-[#4fdbc8]"
                                        : v.status === "OVERDUE"
                                          ? "text-[#ffb4ab]"
                                          : "text-[#7bd0ff]"
                                    }
                                  >
                                    {v.status === "REMINDER_SENT" ? "REMINDED" : v.status}
                                  </span>
                                </div>
                                <div className="truncate font-mono text-[10px] text-[#88929b]">
                                  {v.visit_type}
                                </div>
                              </button>
                            ))}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {viewMode === "week" && (
            <div className="grid flex-1 grid-cols-7 overflow-y-auto">
              {weekDays.map((wd) => {
                const dayVisits = filteredVisits.filter((v) => v.scheduled_date === wd.iso);
                return (
                  <div
                    key={wd.iso}
                    onClick={() => {
                      setVisitDate(wd.iso);
                      setCreateOpen(true);
                    }}
                    className="min-h-[420px] cursor-pointer border-r border-[#3e4850] bg-[#0b0e12] p-2 transition-colors last:border-r-0 hover:bg-[#191c20]"
                  >
                    <p
                      className={`mb-2 border-b border-[#3e4850] pb-1.5 text-center font-mono text-[11px] font-semibold tabular-nums ${
                        wd.iso === todayIso ? "text-[#7bd0ff]" : "text-[#bec8d2]"
                      }`}
                    >
                      {wd.label}
                    </p>
                    <div className="space-y-1.5">
                      {dayVisits.map((v) => (
                        <div
                          key={v.id}
                          className={`border-l-2 bg-[#1d2024] p-2 text-[11px] ${calendarStyleFor(v.visit_type, v.status)}`}
                        >
                          <p className="font-mono font-semibold tabular-nums">{v.scheduled_time}</p>
                          <p className="font-semibold text-[#e1e2e8]">{v.client_name}</p>
                          <p className="text-[10px] opacity-80">{v.visit_type}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === "agenda" && (
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {filteredVisits.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-3 border border-[#3e4850] bg-[#1d2024] px-4 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono tabular-nums text-[#7bd0ff]">
                        {v.scheduled_date} {v.scheduled_time}
                      </span>
                      <span className="font-semibold text-[#e1e2e8]">{v.client_name}</span>
                      <span className={`border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${calendarStyleFor(v.visit_type, v.status)}`}>
                        {v.visit_type}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#88929b]">
                      RN: {v.rn_name} · Status: {v.status}
                    </p>
                  </div>
                  {v.status === "COMPLETED" ? (
                    <span className="inline-flex shrink-0 items-center gap-1 border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-2 py-1 font-mono text-[11px] font-semibold text-[#4fdbc8]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Completed
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.completeCalendarVisit(v.id);
                        pushToast(`Completed RN visit for ${v.client_name}`, "success");
                        void loadCalendar();
                      }}
                      className="shrink-0 border border-[#3e4850] bg-[#272a2f] px-3 py-1.5 font-medium text-[#e1e2e8] hover:border-[#7bd0ff]/60 hover:text-[#7bd0ff]"
                    >
                      Mark Complete
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right Detail Panel */}
        <aside className="hidden w-80 shrink-0 flex-col justify-between overflow-y-auto border-l border-[#3e4850] bg-[#191c20] xl:flex">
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
                        <span className="border border-[#3e4850] bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2]">
                          {initialsFor(focusVisit.client_name)}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-xs tabular-nums text-[#bec8d2]">
                        {focusVisit.scheduled_date} · {focusVisit.scheduled_time}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        focusVisit.status === "COMPLETED"
                          ? "border-[#4fdbc8] bg-[#4fdbc8]/10 text-[#4fdbc8]"
                          : focusVisit.status === "OVERDUE"
                            ? "border-[#ffb4ab] bg-[#93000a]/30 text-[#ffb4ab]"
                            : "border-[#7bd0ff] bg-[#7bd0ff]/10 text-[#7bd0ff]"
                      }`}
                    >
                      {focusVisit.status}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-col gap-1 border-t border-[#3e4850] pt-3 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#bec8d2]">Visit Type</span>
                      <span className="truncate text-right font-medium text-[#e1e2e8]">{focusVisit.visit_type}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#bec8d2]">Assigned</span>
                      <span className="truncate text-right font-medium text-[#7bd0ff]">{focusVisit.rn_name}</span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="font-mono text-[11px] text-[#88929b]">No visits in the current filter.</p>
              )}
            </div>

            {focusVisit && (
              <div className="border-b border-[#3e4850] p-4">
                <div className="border border-[#3e4850] bg-[#1d2024] p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-mono text-[10px] tracking-widest text-[#88929b]">
                      SUPERVISORY VISIT CLOCK
                    </span>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-[#7bd0ff]">
                      Cadence {settings.default_cadence_days}d
                    </span>
                  </div>
                  <div className="mb-3 h-1.5 w-full border border-[#3e4850] bg-[#0b0e12]">
                    <div
                      className={`h-full ${focusVisit.status === "OVERDUE" ? "bg-[#ffb4ab]" : focusVisit.status === "COMPLETED" ? "bg-[#4fdbc8]" : "bg-[#7bd0ff]"}`}
                      style={{ width: `${focusClockPct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                    <div>
                      <div className="text-[10px] text-[#88929b]">Scheduled</div>
                      <div className="text-[#e1e2e8]">{focusVisit.scheduled_date}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#88929b]">Status</div>
                      <div className="font-semibold text-[#e1e2e8]">{focusVisit.status}</div>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-start gap-2 border-t border-[#3e4850] pt-2 text-[11px] text-[#bec8d2]">
                    <span className="mt-0.5 inline-block h-1.5 w-1.5 shrink-0 bg-[#7bd0ff]" />
                    <span>DHS 105.17(2)(b): supervisory RN visit required every 60 days.</span>
                  </div>
                </div>
              </div>
            )}

            <div className="border-b border-[#3e4850] p-4">
              <div className="mb-2 font-mono text-[10px] tracking-widest text-[#88929b]">
                DHS 105.17 SUPERVISORY NOTES
              </div>
              <div className="min-h-[72px] border border-[#3e4850] bg-[#1d2024] p-2.5 text-xs leading-relaxed text-[#bec8d2]">
                {focusVisit?.notes || "No supervisory notes recorded for this visit."}
              </div>
              <div className="mt-2 flex items-center justify-between border border-[#3e4850] bg-[#1d2024] p-2.5 text-xs">
                <div>
                  <div className="font-mono text-[10px] text-[#88929b]">REMINDER CHANNELS</div>
                  <div className="mt-0.5 font-medium text-[#e1e2e8]">
                    {settings.channels.join(" · ") || "Disabled"}
                  </div>
                </div>
                <span className="border border-[#4fdbc8] bg-[#4fdbc8]/10 px-2 py-0.5 font-mono text-[10px] text-[#4fdbc8]">
                  {settings.enabled ? "ENABLED" : "OFF"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-[#3e4850] bg-[#191c20] p-4">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDispatchReminders()}
              className="flex w-full items-center justify-center gap-2 bg-[#7bd0ff] py-2 text-xs font-semibold tracking-tight text-[#00354a] transition-colors hover:bg-[#a7e0ff] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              Dispatch Reminder Sweep
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex w-full items-center justify-center gap-2 border border-[#3e4850] bg-[#1d2024] py-2 text-xs font-medium tracking-tight text-[#e1e2e8] transition-colors hover:bg-[#272a2f]"
            >
              <Plus className="h-4 w-4 text-[#4fdbc8]" />
              Schedule Another Visit
            </button>
          </div>
        </aside>
      </div>

      {/* Create Event Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0e12]/80 p-4">
          <div className="w-full max-w-md border border-[#3e4850] bg-[#1d2024] p-5">
            <div className="mb-3 flex items-center justify-between border-b border-[#3e4850] pb-3">
              <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                Schedule Clinical Nurse Visit
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="border border-[#3e4850] bg-[#272a2f] p-1 text-[#bec8d2] hover:text-[#e1e2e8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleScheduleVisit} className="space-y-2.5 text-xs">
              <select
                value={clientId || (dashboard?.new_clients[0]?.id ?? "")}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
              >
                {(dashboard?.new_clients ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={visitType}
                onChange={(e) => setVisitType(e.target.value)}
                className="w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
              >
                {CALENDARS.map((c) => (
                  <option key={c.key} value={c.key}>{c.key}</option>
                ))}
              </select>
              <input
                type="text"
                value={rnName}
                onChange={(e) => setRnName(e.target.value)}
                placeholder="Supervising RN"
                className="w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="border border-[#3e4850] bg-[#0b0e12] px-3 py-2 font-mono tabular-nums text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                />
                <input
                  type="time"
                  value={visitTime}
                  onChange={(e) => setVisitTime(e.target.value)}
                  className="border border-[#3e4850] bg-[#0b0e12] px-3 py-2 font-mono tabular-nums text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="border border-[#3e4850] bg-[#272a2f] px-3.5 py-2 text-[#bec8d2] hover:text-[#e1e2e8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#7bd0ff] px-4 py-2 font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                >
                  Save Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
