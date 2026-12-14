import {
  CalendarClock,
  DollarSign,
  Download,
  Megaphone,
  Plus,
  RefreshCw,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

export default function SchedulingPayrollView() {
  const { pushToast, dashboard, openClientEhr, openStaffCrm, setActiveView } = useAgencyStore();
  const [tab, setTab] = useState<"schedule" | "payroll">("schedule");
  const [shifts, setShifts] = useState<Array<Record<string, any>>>([]);
  const [openCount, setOpenCount] = useState(0);
  const [staff, setStaff] = useState<Array<Record<string, any>>>([]);
  const [payroll, setPayroll] = useState<{
    pay_period: string;
    total_regular_hours: number;
    total_overtime_hours: number;
    total_gross_payout: number;
    employees: Array<Record<string, any>>;
  } | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [newShift, setNewShift] = useState({
    client_id: "c-arthur",
    staff_id: "staff-dana",
    shift_date: new Date().toISOString().slice(0, 10),
    start_time: "08:00",
    end_time: "12:00",
    service_code: "T1019",
    recurrence: "Mon/Wed/Fri",
    notes: "",
  });

  const loadAll = useCallback(async () => {
    try {
      const [schRes, payRes, staffRes] = await Promise.all([
        api.listSchedule(statusFilter),
        api.getPayrollSummary(),
        api.getStaff(),
      ]);
      setShifts(schRes.shifts ?? []);
      setOpenCount(schRes.open_shifts ?? 0);
      setPayroll(payRes);
      setStaff(staffRes.staff ?? []);
    } catch (err) {
      pushToast(`Operations load error: ${String(err)}`, "error");
    }
  }, [statusFilter, pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreateShift(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.createScheduledShift({
        ...newShift,
        staff_id: newShift.staff_id || null,
      });
      pushToast(
        newShift.staff_id ? "Scheduled PCW shift added." : "Open shift posted to coverage board.",
        "success",
      );
      await loadAll();
    } catch (err) {
      pushToast(`Schedule failed: ${String(err)}`, "error");
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Workforce Operations · Recurring Care Shifts & EVV Payroll
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
            Master PCW Shift Scheduler & Payroll Export
          </h1>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-[#101820] p-1 text-xs ring-1 ring-slate-400/15">
          <button
            type="button"
            onClick={() => setTab("schedule")}
            className={`rounded-lg px-3 py-1.5 font-medium transition ${
              tab === "schedule" ? "bg-sky-500 text-slate-950" : "text-slate-400 hover:text-slate-100"
            }`}
          >
            Master Shift Schedule ({shifts.length} · {openCount} Open)
          </button>
          <button
            type="button"
            onClick={() => setTab("payroll")}
            className={`rounded-lg px-3 py-1.5 font-medium transition ${
              tab === "payroll" ? "bg-sky-500 text-slate-950" : "text-slate-400 hover:text-slate-100"
            }`}
          >
            EVV Payroll & ADP/Gusto Export
          </button>
        </div>
      </div>

      {tab === "schedule" ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="space-y-3 rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-bold text-slate-100">Recurring & Open PCW Shifts</h2>
              </div>
              <div className="flex items-center gap-2">
                {(["ALL", "SCHEDULED", "OPEN"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                      statusFilter === st ? "bg-sky-500/20 text-sky-300" : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {st}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="rounded-lg bg-slate-800 p-1.5 text-slate-300"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {shifts.map((sh) => (
                <div
                  key={sh.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl p-3.5 ${
                    sh.status === "OPEN"
                      ? "border border-amber-500/35 bg-amber-950/20"
                      : "bg-[#0b1117]"
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openClientEhr(sh.client_id)}
                        className="font-semibold text-sky-300 hover:underline"
                      >
                        {sh.client_name}
                      </button>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                        {sh.service_code}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                        {sh.recurrence}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {sh.shift_date} · {sh.start_time}–{sh.end_time} ·{" "}
                      {sh.staff_id ? (
                        <button
                          type="button"
                          onClick={() => openStaffCrm(sh.staff_id)}
                          className="text-emerald-300 hover:underline"
                        >
                          {sh.staff_name}
                        </button>
                      ) : (
                        <strong className="text-amber-300">UNASSIGNED / OPEN SHIFT</strong>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {sh.status === "OPEN" && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.broadcastOpenShift(sh.id);
                          pushToast("Broadcasted open shift to #dispatch-evv team chat!", "success");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-300"
                      >
                        <Megaphone className="h-3 w-3" />
                        Broadcast Shift
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveView("evv")}
                      className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-slate-700"
                    >
                      EVV Console
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-400/15 bg-[#101820] p-5 text-xs">
            <h2 className="mb-3 text-sm font-bold text-slate-100">Schedule New PCW Shift</h2>
            <form onSubmit={handleCreateShift} className="space-y-2.5">
              <select
                value={newShift.client_id}
                onChange={(e) => setNewShift((f) => ({ ...f, client_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              >
                {(dashboard?.new_clients ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={newShift.staff_id}
                onChange={(e) => setNewShift((f) => ({ ...f, staff_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              >
                <option value="">-- Post as OPEN SHIFT --</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                ))}
              </select>
              <input
                type="date"
                value={newShift.shift_date}
                onChange={(e) => setNewShift((f) => ({ ...f, shift_date: e.target.value }))}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  value={newShift.start_time}
                  onChange={(e) => setNewShift((f) => ({ ...f, start_time: e.target.value }))}
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
                <input
                  type="time"
                  value={newShift.end_time}
                  onChange={(e) => setNewShift((f) => ({ ...f, end_time: e.target.value }))}
                  className="rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
                />
              </div>
              <select
                value={newShift.recurrence}
                onChange={(e) => setNewShift((f) => ({ ...f, recurrence: e.target.value }))}
                className="w-full rounded-xl border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-slate-100"
              >
                <option value="Mon/Wed/Fri">Recurring: Mon/Wed/Fri</option>
                <option value="Tue/Thu">Recurring: Tue/Thu</option>
                <option value="Daily">Recurring: Daily</option>
                <option value="One-Time">One-Time Shift</option>
              </select>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2 font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Shift
              </button>
            </form>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-400/15 bg-[#101820] p-4">
              <div className="text-[11px] text-slate-400">Verified Regular Hours</div>
              <div className="mt-1 text-2xl font-bold text-slate-100">
                {payroll?.total_regular_hours ?? 0} hrs
              </div>
            </div>
            <div className="rounded-xl border border-slate-400/15 bg-[#101820] p-4">
              <div className="text-[11px] text-slate-400">Overtime Hours (1.5x &gt;40h)</div>
              <div className="mt-1 text-2xl font-bold text-amber-300">
                {payroll?.total_overtime_hours ?? 0} hrs
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-400/15 bg-[#101820] p-4">
              <div>
                <div className="text-[11px] text-slate-400">Estimated Gross + Mileage</div>
                <div className="mt-1 text-2xl font-bold text-emerald-300">
                  ${(payroll?.total_gross_payout ?? 0).toFixed(2)}
                </div>
              </div>
              <a
                href="/api/operations/payroll/export.csv"
                download="agency-payroll-adp-gusto.csv"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Download className="h-3.5 w-3.5" />
                Export ADP / Gusto CSV
              </a>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-400/15 bg-[#101820]">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-400/15 bg-[#15202b] text-[10px] uppercase text-slate-400">
                  <th className="px-4 py-3">Emp ID</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Verified Shifts</th>
                  <th className="px-4 py-3">Reg Hrs</th>
                  <th className="px-4 py-3">OT Hrs</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">Mileage</th>
                  <th className="px-4 py-3 text-right">Total Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400/10">
                {(payroll?.employees ?? []).map((emp) => (
                  <tr key={emp.staff_id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-sky-300">
                      {emp.employee_number}
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => openStaffCrm(emp.staff_id)}
                        className="font-semibold text-slate-100 hover:text-sky-300 hover:underline"
                      >
                        {emp.name}
                      </button>
                      <div className="text-[10px] text-slate-500">{emp.role}</div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">{emp.verified_shifts}</td>
                    <td className="px-4 py-2.5 text-slate-200">{emp.regular_hours}</td>
                    <td className="px-4 py-2.5 text-amber-300">{emp.overtime_hours}</td>
                    <td className="px-4 py-2.5 text-slate-300">${emp.hourly_rate}/hr</td>
                    <td className="px-4 py-2.5 text-slate-300">${emp.mileage_reimbursement.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-emerald-300">
                      <DollarSign className="inline h-3 w-3" />
                      {emp.total_payout.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
