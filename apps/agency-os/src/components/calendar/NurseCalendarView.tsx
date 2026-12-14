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
    dot: "bg-[#00bbff]",
    pill: "bg-[#00bbff]/15 text-[#00bbff]",
  },
  {
    key: "60-Day Recertification (CMS-485)",
    label: "60-Day Recerts (CMS-485)",
    dot: "bg-amber-400",
    pill: "bg-amber-400/15 text-amber-400",
  },
  {
    key: "Initial RN Assessment & PCST",
    label: "Initial Assessment & PCST",
    dot: "bg-emerald-400",
    pill: "bg-emerald-400/15 text-emerald-400",
  },
  {
    key: "Change of Condition Evaluation",
    label: "Change of Condition",
    dot: "bg-rose-400",
    pill: "bg-rose-400/15 text-rose-400",
  },
];

function calendarStyleFor(visitType: string, status: string) {
  if (status === "COMPLETED") return "bg-emerald-400/15 text-emerald-400 line-through opacity-80";
  const match = CALENDARS.find((c) => c.key === visitType);
  return match?.pill ?? "bg-[#00bbff]/15 text-[#00bbff]";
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
  const monthCells: Array<{ day: number | null; iso: string }> = [];
  for (let i = 0; i < firstDow; i++) monthCells.push({ day: null, iso: `pad-${i}` });
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    monthCells.push({ day: d, iso });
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

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 p-5 lg:p-6">
      {/* Google Calendar Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-zinc-800 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-[#00bbff]" />
            <h1 className="text-base font-bold text-zinc-100">
              Agency Clinical Calendar
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setCursorDate(new Date())}
            className="rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          >
            Today
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepCalendar(-1)}
              className="rounded-lg bg-zinc-900 p-1.5 text-zinc-400 hover:text-zinc-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => stepCalendar(1)}
              className="rounded-lg bg-zinc-900 p-1.5 text-zinc-400 hover:text-zinc-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <span className="text-sm font-semibold text-zinc-100">{headerTitle}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-zinc-900 p-0.5 text-xs">
            {(["month", "week", "agenda"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded-lg px-3 py-1.5 font-medium capitalize transition ${
                  viewMode === mode
                    ? "bg-[#00bbff] text-black"
                    : "text-zinc-400 hover:text-zinc-100"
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-medium text-[#00bbff] hover:bg-zinc-700"
          >
            <Send className="h-3.5 w-3.5" />
            Run Automated Reminder Sweep Now
          </button>
        </div>
      </div>

      {/* Google Calendar 2-Column Layout: Left Sidebar (Create + My Calendars + Reminders) + Main Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-3">
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2.5 rounded-2xl bg-[#c2e7ff] px-5 py-3 text-xs font-semibold text-[#001d35] shadow-md transition hover:bg-[#d3eeff]"
          >
            <Plus className="h-4 w-4" />
            Create
          </button>

          {/* Google Calendar Interactive Mini Month Picker */}
          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-3.5 text-xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-slate-200">{headerTitle}</span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => stepCalendar(-1)}
                  className="rounded-full p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepCalendar(1)}
                  className="rounded-full p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-slate-500">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <div key={i} className="py-0.5">{d}</div>
              ))}
              {monthCells.map((cell) => {
                if (!cell.day) return <div key={cell.iso} />;
                const isToday = cell.iso === todayIso;
                const hasVisit = filteredVisits.some((v) => v.scheduled_date === cell.iso);
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      setVisitDate(cell.iso);
                      setCreateOpen(true);
                    }}
                    className={`relative mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] transition ${
                      isToday
                        ? "bg-[#1a73e8] font-bold text-white"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {cell.day}
                    {hasVisit && !isToday && (
                      <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-sky-400" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* My Calendars Color Filter */}
          <section className="rounded-2xl bg-zinc-800 p-4 text-xs">
            <h2 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              My Clinical Calendars
            </h2>
            <div className="space-y-2">
              {CALENDARS.map((cal) => (
                <label
                  key={cal.key}
                  className="flex cursor-pointer items-center gap-2.5 text-zinc-200"
                >
                  <input
                    type="checkbox"
                    checked={visibleCalendars[cal.key] !== false}
                    onChange={(e) =>
                      setVisibleCalendars((prev) => ({
                        ...prev,
                        [cal.key]: e.target.checked,
                      }))
                    }
                    className="accent-[#00bbff]"
                  />
                  <span className={`h-2.5 w-2.5 rounded-full ${cal.dot}`} />
                  <span className="truncate">{cal.label}</span>
                </label>
              ))}
            </div>
          </section>

          {/* Automated Reminder Rules */}
          <section className="rounded-2xl bg-zinc-800 p-4 text-xs">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-amber-400" />
                <h2 className="font-semibold text-zinc-100">Automated Reminders</h2>
              </div>
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, enabled: e.target.checked }))
                }
                className="accent-[#00bbff]"
              />
            </div>

            <div className="space-y-3">
              <div>
                <p className="mb-1.5 text-[11px] text-zinc-400">Lead days before due</p>
                <div className="flex flex-wrap gap-1">
                  {LEAD_DAY_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleLeadDay(d)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                        settings.lead_days.includes(d)
                          ? "bg-[#00bbff] text-black"
                          : "bg-zinc-900 text-zinc-400"
                      }`}
                    >
                      {d === 0 ? "Day of" : `${d}d`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] text-zinc-400">Channels</p>
                <div className="flex flex-wrap gap-1">
                  {CHANNEL_OPTIONS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => toggleChannel(ch.id)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                        settings.channels.includes(ch.id)
                          ? "bg-emerald-400/20 text-emerald-300"
                          : "bg-zinc-900 text-zinc-400"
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
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-900 py-2 font-semibold text-[#00bbff] hover:bg-zinc-700"
              >
                <Save className="h-3.5 w-3.5" />
                Save Reminder Configuration
              </button>
            </div>
          </section>
        </aside>

        {/* Main Google Calendar Canvas */}
        <section className="rounded-2xl bg-zinc-800 p-4 lg:col-span-9">
          {viewMode === "month" && (
            <>
              <div className="grid grid-cols-7 gap-1.5 pb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {monthCells.map((cell) => {
                  const dayVisits = cell.day
                    ? filteredVisits.filter((v) => v.scheduled_date === cell.iso)
                    : [];
                  const isToday = cell.iso === todayIso;
                  return (
                    <div
                      key={cell.iso}
                      onClick={() => {
                        if (!cell.day) return;
                        setVisitDate(cell.iso);
                        setCreateOpen(true);
                      }}
                      title={cell.day ? `Click to schedule a nurse visit or task on ${cell.iso}` : undefined}
                      className={`min-h-[96px] rounded-xl p-1.5 transition ${
                        cell.day
                          ? "cursor-pointer bg-zinc-900 hover:ring-1 hover:ring-[#0ea5e9]/50"
                          : "bg-transparent"
                      }`}
                    >
                      {cell.day && (
                        <>
                          <div className="flex items-center justify-between">
                            <span
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${
                                isToday
                                  ? "bg-[#00bbff] text-black"
                                  : "text-zinc-400"
                              }`}
                            >
                              {cell.day}
                            </span>
                            <span className="text-[9px] text-zinc-600">+</span>
                          </div>
                          <div className="mt-1 space-y-1">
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
                                className={`block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[10px] font-medium ${calendarStyleFor(v.visit_type, v.status)}`}
                              >
                                {v.scheduled_time} {v.client_name.split(" ")[0]}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {viewMode === "week" && (
            <div className="grid grid-cols-7 gap-2">
              {weekDays.map((wd) => {
                const dayVisits = filteredVisits.filter((v) => v.scheduled_date === wd.iso);
                return (
                  <div
                    key={wd.iso}
                    onClick={() => {
                      setVisitDate(wd.iso);
                      setCreateOpen(true);
                    }}
                    title={`Click to schedule on ${wd.iso}`}
                    className="min-h-[420px] cursor-pointer rounded-xl bg-zinc-900 p-2 transition hover:ring-1 hover:ring-[#0ea5e9]/50"
                  >
                    <p
                      className={`mb-2 text-center text-xs font-semibold ${
                        wd.iso === todayIso ? "text-[#00bbff]" : "text-zinc-300"
                      }`}
                    >
                      {wd.label}
                    </p>
                    <div className="space-y-1.5">
                      {dayVisits.map((v) => (
                        <div
                          key={v.id}
                          className={`rounded-lg p-2 text-[11px] ${calendarStyleFor(v.visit_type, v.status)}`}
                        >
                          <p className="font-mono font-semibold">{v.scheduled_time}</p>
                          <p className="font-semibold">{v.client_name}</p>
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
            <div className="space-y-2">
              {filteredVisits.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 px-4 py-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[#00bbff]">
                        {v.scheduled_date} {v.scheduled_time}
                      </span>
                      <span className="font-semibold text-zinc-100">
                        {v.client_name}
                      </span>
                      <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${calendarStyleFor(v.visit_type, v.status)}`}>
                        {v.visit_type}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      RN: {v.rn_name} · Status: {v.status}
                    </p>
                  </div>
                  {v.status === "COMPLETED" ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-400/12 px-2 py-1 text-[11px] font-semibold text-emerald-400">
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
                      className="rounded-lg bg-zinc-800 px-3 py-1.5 font-medium text-zinc-200 hover:bg-zinc-700"
                    >
                      Mark Complete
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Create Event Modal (Google Calendar style) */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl bg-zinc-900 p-5 ring-1 ring-zinc-700">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">
                Schedule Clinical Nurse Visit
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-zinc-400 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleScheduleVisit} className="space-y-2.5 text-xs">
              <select
                value={clientId || (dashboard?.new_clients[0]?.id ?? "")}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
              >
                {(dashboard?.new_clients ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={visitType}
                onChange={(e) => setVisitType(e.target.value)}
                className="w-full rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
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
                className="w-full rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
                <input
                  type="time"
                  value={visitTime}
                  onChange={(e) => setVisitTime(e.target.value)}
                  className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl bg-zinc-800 px-3.5 py-2 text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#00bbff] px-4 py-2 font-semibold text-black hover:bg-[#33c9ff]"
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
