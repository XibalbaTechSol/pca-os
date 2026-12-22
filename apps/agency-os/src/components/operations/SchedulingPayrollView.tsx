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

const INPUT_CLS =
  "w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[13px] text-[#e1e2e8] placeholder-[#88929b] focus:border-[#7bd0ff] focus:outline-none";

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
    client_id: "",
    staff_id: "",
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

  // Keep the shift form's client selection valid once the roster loads.
  useEffect(() => {
    const roster = dashboard?.new_clients ?? [];
    setNewShift((f) =>
      roster.some((c) => c.id === f.client_id)
        ? f
        : { ...f, client_id: roster[0]?.id ?? "" },
    );
  }, [dashboard]);

  async function handleCreateShift(e: React.FormEvent) {
    e.preventDefault();
    if (!newShift.client_id) {
      pushToast("Select a client before posting the shift.", "error");
      return;
    }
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

  const openShifts = shifts.filter((sh) => sh.status === "OPEN");
  const boardCaregivers = Array.from(
    new Set(shifts.map((sh) => sh.staff_name || "UNASSIGNED")),
  );
  const boardDates = Array.from(new Set(shifts.map((sh) => sh.shift_date))).sort().slice(0, 7);

  return (
    <div className="mx-auto max-w-[1680px] space-y-4 p-5 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#3e4850] pb-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#7bd0ff]">
            Workforce Operations · Recurring Care Shifts &amp; EVV Payroll
          </div>
          <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Master PCW Shift Scheduler &amp; Payroll Export
          </h1>
        </div>
        <div className="flex items-center gap-1 border border-[#3e4850] bg-[#191c20] p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab("schedule")}
            className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wide transition ${
              tab === "schedule"
                ? "border-l-2 border-[#7bd0ff] bg-[#272a2f] text-[#e1e2e8]"
                : "text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
            }`}
          >
            Shift Board
          </button>
          <button
            type="button"
            onClick={() => setTab("payroll")}
            className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-wide transition ${
              tab === "payroll"
                ? "border-l-2 border-[#7bd0ff] bg-[#272a2f] text-[#e1e2e8]"
                : "text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
            }`}
          >
            Payroll Summary
          </button>
        </div>
      </div>

      {/* Operations KPI Strip */}
      <section aria-label="Operations KPI Strip" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-[#3e4850] bg-[#1d2024] p-3.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#bec8d2]">Scheduled Shifts</span>
            <CalendarClock className="h-4 w-4 text-[#7bd0ff]" />
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-[#e1e2e8]">{shifts.length}</div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-[#88929b]">T1019 · WI DHS 105.17</div>
        </div>
        <div className="border border-[#3e4850] bg-[#1d2024] p-3.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#bec8d2]">Open Shifts</span>
            <CalendarClock className="h-4 w-4 text-[#7bd0ff]" />
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-[#7bd0ff]">{openCount} Unassigned</div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-[#88929b]">Coverage board · dispatch queue</div>
        </div>
        <div className="border border-[#3e4850] bg-[#1d2024] p-3.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#bec8d2]">Overtime Warnings</span>
            <DollarSign className="h-4 w-4 text-[#e0b252]" />
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-[#e0b252]">{payroll?.total_overtime_hours ?? 0} hrs</div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-[#e0b252]">&gt;40h · 1.5x rate</div>
        </div>
        <div className="border border-[#3e4850] bg-[#1d2024] p-3.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#bec8d2]">Current Pay Period Gross</span>
            <DollarSign className="h-4 w-4 text-[#4fdbc8]" />
          </div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-[#4fdbc8]">
            ${(payroll?.total_gross_payout ?? 0).toFixed(2)}
          </div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-[#88929b]">
            {payroll?.pay_period ?? "Current period"} · {payroll?.employees?.length ?? 0} PCWs
          </div>
        </div>
      </section>

      {tab === "schedule" ? (
        <section className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
          {/* Week Schedule Board by Caregiver */}
          <div className="border border-[#3e4850] bg-[#1d2024] xl:col-span-9">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">Week Schedule Board by Caregiver</h2>
                <span className="border border-[#3e4850] bg-[#272a2f] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#bec8d2]">
                  {shifts.length} shifts
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(["ALL", "SCHEDULED", "OPEN"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide ${
                      statusFilter === st
                        ? "border-l-2 border-[#7bd0ff] bg-[#272a2f] text-[#e1e2e8]"
                        : "text-[#bec8d2] hover:bg-[#272a2f]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  aria-label="Refresh shifts"
                  title="Refresh shifts"
                  className="border border-[#3e4850] bg-[#272a2f] p-1.5 text-[#bec8d2] hover:border-[#88929b] hover:text-[#e1e2e8]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#3e4850] bg-[#191c20] font-mono text-[11px] uppercase text-[#88929b]">
                    <th className="w-44 border-r border-[#3e4850] px-3 py-2 font-medium">Caregiver (PCW)</th>
                    {boardDates.map((d) => (
                      <th key={d} className="border-r border-[#3e4850] px-2 py-2 font-medium tabular-nums">
                        {String(d).slice(5)}
                      </th>
                    ))}
                    <th className="w-28 px-3 py-2 text-right font-medium">Weekly</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3e4850] text-[12px]">
                  {boardCaregivers.length === 0 && (
                    <tr>
                      <td colSpan={boardDates.length + 2} className="px-3 py-10 text-center text-[#88929b]">
                        No shifts scheduled this week. Use “Schedule New PCW Shift” to add one.
                      </td>
                    </tr>
                  )}
                  {boardCaregivers.map((cg) => {
                    const rowShifts = shifts.filter((sh) => (sh.staff_name || "UNASSIGNED") === cg);
                    return (
                      <tr key={cg} className="transition-colors hover:bg-[#272a2f]/50">
                        <td className="border-r border-[#3e4850] p-2.5 align-top">
                          <div className="font-medium text-[#e1e2e8]">{cg}</div>
                          <div className="font-mono text-[10px] tabular-nums text-[#88929b]">
                            {rowShifts.length} shift{rowShifts.length === 1 ? "" : "s"}
                          </div>
                        </td>
                        {boardDates.map((d) => {
                          const cell = rowShifts.filter((sh) => sh.shift_date === d);
                          return (
                            <td key={d} className="border-r border-[#3e4850] p-1.5 align-top">
                              {cell.length === 0 ? (
                                <div className="py-3 text-center font-mono text-[10px] text-[#88929b]">OFF</div>
                              ) : (
                                cell.map((sh) => (
                                  <button
                                    key={sh.id}
                                    type="button"
                                    onClick={() => openClientEhr(sh.client_id)}
                                    className={`mb-1 block w-full border-l-2 bg-[#272a2f] p-1.5 text-left transition-colors hover:bg-[#32353a] ${
                                      sh.status === "OPEN" ? "border-l-[#e0b252]" : "border-l-[#7bd0ff]"
                                    }`}
                                  >
                                    <div className="truncate font-medium text-[#e1e2e8]">{sh.client_name}</div>
                                    <div className="font-mono text-[10px] tabular-nums text-[#bec8d2]">
                                      {sh.start_time}–{sh.end_time}
                                    </div>
                                  </button>
                                ))
                              )}
                            </td>
                          );
                        })}
                        <td className="px-2.5 py-2 align-top text-right">
                          <div className="font-mono text-xs font-semibold tabular-nums text-[#e1e2e8]">{rowShifts.length}</div>
                          <div className="font-mono text-[10px] text-[#4fdbc8]">T1019</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Open-Shift Queue + New Shift Form */}
          <aside className="flex flex-col gap-4 xl:col-span-3">
            <div className="border border-[#3e4850] bg-[#1d2024]">
              <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
                <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">Open-Shift Queue</h2>
                <span className="border border-[#7bd0ff]/50 bg-[#7bd0ff]/10 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[#7bd0ff]">
                  {openCount} OPEN
                </span>
              </div>
              <div className="divide-y divide-[#3e4850]">
                {openShifts.length === 0 ? (
                  <div className="p-4 font-mono text-[11px] text-[#88929b]">No open shifts in queue.</div>
                ) : (
                  openShifts.map((sh) => (
                    <div key={sh.id} className="p-3 transition-colors hover:bg-[#272a2f]/50">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[13px] font-medium text-[#e1e2e8]">{sh.client_name}</div>
                          <div className="font-mono text-[11px] tabular-nums text-[#bec8d2]">
                            {sh.shift_date} · {sh.start_time}–{sh.end_time}
                          </div>
                        </div>
                        <span className="border border-[#e0b252]/50 px-1.5 py-0.5 font-mono text-[10px] text-[#e0b252]">
                          {sh.service_code}
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between">
                        <span className="font-mono text-[10px] text-[#88929b]">{sh.recurrence}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.broadcastOpenShift(sh.id);
                            pushToast("Broadcasted open shift to #dispatch-evv team chat!", "success");
                          }}
                          className="inline-flex items-center gap-1 border border-[#7bd0ff] bg-[#272a2f] px-2.5 py-1 text-[11px] font-medium text-[#7bd0ff] transition-colors hover:bg-[#7bd0ff]/10"
                        >
                          <Megaphone className="h-3 w-3" />
                          Broadcast
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="border-t border-[#3e4850] p-3">
                <button
                  type="button"
                  onClick={() => setActiveView("evv")}
                  className="w-full border border-[#3e4850] px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wide text-[#bec8d2] transition-colors hover:border-[#7bd0ff]/60 hover:text-[#7bd0ff]"
                >
                  Open EVV Console
                </button>
              </div>
            </div>

            <div className="border border-[#3e4850] bg-[#1d2024] p-4 text-xs">
              <h2 className="mb-3 text-sm font-semibold tracking-tight text-[#e1e2e8]">Schedule New PCW Shift</h2>
              <form onSubmit={handleCreateShift} className="space-y-2.5">
                <select
                  value={newShift.client_id}
                  onChange={(e) => setNewShift((f) => ({ ...f, client_id: e.target.value }))}
                  className={INPUT_CLS}
                >
                  <option value="">-- Select client --</option>
                  {(dashboard?.new_clients ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select
                  value={newShift.staff_id}
                  onChange={(e) => setNewShift((f) => ({ ...f, staff_id: e.target.value }))}
                  className={INPUT_CLS}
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
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    value={newShift.start_time}
                    onChange={(e) => setNewShift((f) => ({ ...f, start_time: e.target.value }))}
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                  />
                  <input
                    type="time"
                    value={newShift.end_time}
                    onChange={(e) => setNewShift((f) => ({ ...f, end_time: e.target.value }))}
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                  />
                </div>
                <select
                  value={newShift.recurrence}
                  onChange={(e) => setNewShift((f) => ({ ...f, recurrence: e.target.value }))}
                  className={INPUT_CLS}
                >
                  <option value="Mon/Wed/Fri">Recurring: Mon/Wed/Fri</option>
                  <option value="Tue/Thu">Recurring: Tue/Thu</option>
                  <option value="Daily">Recurring: Daily</option>
                  <option value="One-Time">One-Time Shift</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 bg-[#7bd0ff] py-2 font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Save Shift
                </button>
              </form>
            </div>
          </aside>
        </section>
      ) : (
        <section aria-label="Payroll Summary Table" className="border border-[#3e4850] bg-[#1d2024]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">Payroll Summary</h2>
              <span className="font-mono text-[11px] tabular-nums text-[#bec8d2]">
                Pay Period: {payroll?.pay_period ?? "Current"} · OT: 1.5x
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[11px] tabular-nums text-[#4fdbc8]">EVV-to-Payroll Sync</span>
              <a
                href="/api/operations/payroll/export.csv"
                download="agency-payroll-adp-gusto.csv"
                className="inline-flex items-center gap-1.5 border border-[#4fdbc8] bg-[#4fdbc8]/10 px-3 py-1.5 text-xs font-semibold text-[#4fdbc8] transition-colors hover:bg-[#4fdbc8]/20"
              >
                <Download className="h-3.5 w-3.5" />
                Export ADP / Gusto CSV
              </a>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#3e4850] bg-[#191c20] font-mono text-[11px] uppercase text-[#88929b]">
                  <th className="px-4 py-2 font-medium">Pay Period</th>
                  <th className="px-4 py-2 font-medium">Caregiver</th>
                  <th className="px-4 py-2 text-right font-medium">Gross Hours</th>
                  <th className="px-4 py-2 text-right font-medium">OT Hours</th>
                  <th className="px-4 py-2 text-right font-medium">Mileage</th>
                  <th className="px-4 py-2 text-right font-medium">Gross Pay</th>
                  <th className="px-4 py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3e4850] text-[13px]">
                {(payroll?.employees ?? []).map((emp) => (
                  <tr key={emp.staff_id} className="transition-colors hover:bg-[#272a2f]/50">
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-[#bec8d2]">
                      {payroll?.pay_period ?? "Current"}
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => openStaffCrm(emp.staff_id)}
                        className="font-medium text-[#e1e2e8] hover:text-[#7bd0ff] hover:underline"
                      >
                        {emp.name}
                      </button>
                      <div className="font-mono text-[10px] text-[#88929b]">
                        {emp.employee_number} · {emp.role}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[#e1e2e8]">
                      {Number(emp.regular_hours).toFixed(2)}h
                    </td>
                    <td className={`px-4 py-2.5 text-right font-mono text-xs tabular-nums ${Number(emp.overtime_hours) > 0 ? "text-[#ffb4ab]" : "text-[#bec8d2]"}`}>
                      {Number(emp.overtime_hours).toFixed(2)}h
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[#bec8d2]">
                      ${Number(emp.mileage_reimbursement).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-[#e1e2e8]">
                      ${Number(emp.total_payout).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {Number(emp.overtime_hours) > 0 ? (
                        <span className="border border-[#ffb4ab]/40 bg-[#93000a]/40 px-2 py-0.5 font-mono text-[10px] uppercase text-[#ffb4ab]">
                          OT Review
                        </span>
                      ) : (
                        <span className="border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-2 py-0.5 font-mono text-[10px] uppercase text-[#4fdbc8]">
                          Verified
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
