import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  DollarSign,
  Download,
  History,
  MapPin,
  PhoneCall,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Square,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import AddressAutocompleteInput from "@/components/shared/AddressAutocompleteInput";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

const ADL_OPTIONS = [
  "Bathing",
  "Dressing",
  "Grooming",
  "Toileting",
  "Mobility / Transfer",
  "Meal Preparation",
  "Medication Prompt",
  "Vital Signs Check",
];

const RESOLUTION_CODES = [
  "Written Documentation Maintained",
  "Supervisor Telephonically Verified",
  "Client / Representative Confirmed",
  "GPS Drift Verified via Home Address",
];

type VisitFilter = "ALL" | "INCOMPLETE" | "EXCEPTION" | "VERIFIED" | "SUBMITTED" | "OMITTED";

export default function SandataEvvView() {
  const { pushToast, openClientEhr, openStaffCrm, setActiveView } = useAgencyStore();

  const [shifts, setShifts] = useState<Array<Record<string, any>>>([]);
  const [counts, setCounts] = useState({
    all: 0,
    incomplete: 0,
    exception: 0,
    verified: 0,
    submitted: 0,
    omitted: 0,
  });
  const [reasonCodes, setReasonCodes] = useState<Record<string, string>>({});
  const [clients, setClients] = useState<Array<Record<string, any>>>([]);
  const [staff, setStaff] = useState<Array<Record<string, any>>>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<VisitFilter>("ALL");
  const [search, setSearch] = useState("");
  const [serviceFilter, setServiceFilter] = useState("ALL");

  // Visit Maintenance Drawer
  const [selectedVisit, setSelectedVisit] = useState<Record<string, any> | null>(null);
  const [drawerTab, setDrawerTab] = useState<"maintenance" | "payload" | "audit">("maintenance");
  const [sandataPayload, setSandataPayload] = useState<Record<string, any> | null>(null);
  const [auditEvents, setAuditEvents] = useState<Array<Record<string, any>>>([]);

  // Maintenance form state
  const [adjStart, setAdjStart] = useState("");
  const [adjEnd, setAdjEnd] = useState("");
  const [reasonCode, setReasonCode] = useState("RC01");
  const [resolutionCode, setResolutionCode] = useState(RESOLUTION_CODES[0]);
  const [justification, setJustification] = useState("");
  const [clientVerified, setClientVerified] = useState(true);
  const [savingMaint, setSavingMaint] = useState(false);

  // Clock-In Modal (Mobile GPS / Telephony IVR / FVV)
  const [clockInOpen, setClockInOpen] = useState(false);
  const [ciClientId, setCiClientId] = useState("c-arthur");
  const [ciStaffId, setCiStaffId] = useState("staff-dana");
  const [ciService, setCiService] = useState("T1019");
  const [ciMethod, setCiMethod] = useState<"Mobile GPS" | "Telephony IVR" | "Fixed Visit (FVV)">("Mobile GPS");
  const [ciAddress, setCiAddress] = useState("1420 N Prospect Ave, Milwaukee, WI 53202");
  const [ciLat, setCiLat] = useState("43.0528");
  const [ciLng, setCiLng] = useState("-87.8920");

  // Clock-Out Modal
  const [clockOutVisit, setClockOutVisit] = useState<Record<string, any> | null>(null);
  const [coAdls, setCoAdls] = useState<string[]>(["Bathing", "Dressing", "Medication Prompt"]);
  const [coNotes, setCoNotes] = useState("All scheduled ADLs completed safely per Plan of Care.");
  const [coClientVerified, setCoClientVerified] = useState(true);

  // Sandata Batch Aggregator Sync
  const [syncing, setSyncing] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState<Record<string, any> | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [evvRes, clientRes, staffRes] = await Promise.all([
        api.getEvvShifts(),
        api.getEhrClients(),
        api.getStaff(),
      ]);
      setShifts(evvRes.shifts ?? []);
      setCounts(
        evvRes.counts ?? {
          all: 0,
          incomplete: 0,
          exception: 0,
          verified: 0,
          submitted: 0,
          omitted: 0,
        },
      );
      setReasonCodes(evvRes.reason_codes ?? {});
      setClients(clientRes.clients ?? []);
      setStaff(staffRes.staff ?? []);
    } catch (err) {
      pushToast(`Failed to load Sandata EVV console: ${String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredShifts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shifts.filter((s) => {
      if (statusFilter !== "ALL" && s.sandata_visit_status !== statusFilter) return false;
      if (serviceFilter !== "ALL" && (s.service_code || "T1019") !== serviceFilter) return false;
      if (q) {
        const hay = `${s.shift_id || ""} ${s.client_name || ""} ${s.caregiver_name || ""} ${s.client_medicaid_id || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [shifts, statusFilter, serviceFilter, search]);

  async function openMaintenanceDrawer(visit: Record<string, any>) {
    setSelectedVisit(visit);
    setDrawerTab("maintenance");
    setAdjStart(visit.adjusted_start_time || visit.start_time || "");
    setAdjEnd(visit.adjusted_end_time || visit.end_time || "");
    setReasonCode(visit.reason_code || "RC01");
    setJustification(visit.reconciliation_note || "");
    setClientVerified(Boolean(visit.client_verified ?? true));
    setSandataPayload(null);
    setAuditEvents([]);
    try {
      const [payloadRes, auditRes] = await Promise.all([
        api.getSandataPayload(visit.shift_id || visit.id),
        api.getEvvAudit(visit.shift_id || visit.id),
      ]);
      setSandataPayload(payloadRes.payload ?? null);
      setAuditEvents(auditRes.events ?? []);
    } catch {
      // Non-fatal
    }
  }

  async function handleClockIn() {
    const chosenStaff = staff.find((s) => s.id === ciStaffId);
    try {
      const res = await api.clockInEvv({
        client_id: ciClientId,
        caregiver_id: ciStaffId,
        caregiver_name: chosenStaff?.name || "Dana Whitfield, PCW",
        lat: Number(ciLat) || 43.0528,
        lng: Number(ciLng) || -87.892,
        service_code: ciService,
        verification_method: ciMethod,
      });
      pushToast(
        `Clocked in ${res.shift_id} (${res.geofence_status}) via ${ciMethod}.`,
        res.geofence_status === "IN_GEOFENCE" ? "success" : "info",
      );
      setClockInOpen(false);
      await loadData();
    } catch (err) {
      pushToast(`Clock-in failed: ${String(err)}`, "error");
    }
  }

  async function handleClockOut() {
    if (!clockOutVisit) return;
    try {
      const res = await api.clockOutEvv({
        shift_id: clockOutVisit.shift_id || clockOutVisit.id,
        lat: Number(clockOutVisit.clock_in_lat) || 43.0529,
        lng: Number(clockOutVisit.clock_in_lng) || -87.8921,
        adls_completed: coAdls,
        notes: coNotes,
        client_verified: coClientVerified,
      });
      pushToast(
        `Visit ${res.shift_id} clocked out (${res.units_billed} T1019 units) & auto-logged to Client EHR.`,
        "success",
      );
      setClockOutVisit(null);
      await loadData();
    } catch (err) {
      pushToast(`Clock-out failed: ${String(err)}`, "error");
    }
  }

  async function handleReconcile() {
    if (!selectedVisit || !justification.trim()) {
      pushToast("Enter a CMS audit justification note before resolving.", "error");
      return;
    }
    setSavingMaint(true);
    try {
      const res = await api.reconcileEvvVisit({
        shift_id: selectedVisit.shift_id || selectedVisit.id,
        reason_code: reasonCode,
        justification: `[${resolutionCode}] ${justification.trim()}`,
        adjusted_start_time: adjStart || undefined,
        adjusted_end_time: adjEnd || undefined,
        client_verified: clientVerified,
      });
      pushToast(`Visit ${selectedVisit.shift_id} verified with reason ${reasonCode}.`, "success");
      setSelectedVisit(res.visit);
      await loadData();
      const [payloadRes, auditRes] = await Promise.all([
        api.getSandataPayload(selectedVisit.shift_id || selectedVisit.id),
        api.getEvvAudit(selectedVisit.shift_id || selectedVisit.id),
      ]);
      setSandataPayload(payloadRes.payload ?? null);
      setAuditEvents(auditRes.events ?? []);
    } catch (err) {
      pushToast(`Reconciliation failed: ${String(err)}`, "error");
    } finally {
      setSavingMaint(false);
    }
  }

  async function handleToggleOmit(omit: boolean) {
    if (!selectedVisit) return;
    try {
      await api.omitEvvVisit(selectedVisit.shift_id || selectedVisit.id, {
        reason_code: reasonCode || "RC05",
        justification: justification.trim() || (omit ? "Omitted via Sandata Visit Maintenance" : "Restored to billable queue"),
        omit,
      });
      pushToast(
        omit ? `Visit ${selectedVisit.shift_id} omitted (Do Not Bill).` : `Visit ${selectedVisit.shift_id} restored.`,
        "info",
      );
      setSelectedVisit(null);
      await loadData();
    } catch (err) {
      pushToast(`Omit action failed: ${String(err)}`, "error");
    }
  }

  async function handleSandataBatchSync() {
    setSyncing(true);
    try {
      const res = await api.syncSandata();
      setLastSyncResult(res);
      if (res.status === "NOT_CONFIGURED") {
        pushToast(
          `Sandata Aggregator credentials not configured (${res.shifts_pending ?? 0} visits queued). Export Alt-EVV v2.6 JSON below.`,
          "info",
        );
      } else if (res.status === "NOTHING_TO_SYNC") {
        pushToast("No pending verified visits to transmit.", "info");
      } else {
        pushToast(`Sandata Aggregator batch status: ${res.status}`, "success");
      }
      await loadData();
    } catch (err) {
      pushToast(`Sandata sync failed: ${String(err)}`, "error");
    } finally {
      setSyncing(false);
    }
  }

  function exportSandataBatchJson() {
    const blob = new Blob(
      [JSON.stringify({ spec: "WI DHS ForwardHealth Alt-EVV v2.6", exported_at: new Date().toISOString(), visits: filteredShifts }, null, 2)],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sandata-alt-evv-batch-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("Exported WI DHS Alt-EVV v2.6 JSON batch.", "success");
  }

  function fmtTime(iso?: string | null) {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  }

  function statusBadge(st: string) {
    switch (st) {
      case "VERIFIED":
        return "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30";
      case "SUBMITTED":
        return "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30";
      case "EXCEPTION":
        return "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30";
      case "INCOMPLETE":
        return "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30";
      case "OMITTED":
        return "bg-slate-700/60 text-slate-400 ring-1 ring-slate-600";
      default:
        return "bg-slate-800 text-slate-300";
    }
  }

  return (
    <div className="mx-auto max-w-[1480px] space-y-5 p-5 lg:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Sandata Alt-EVV v2.6 · Visit Maintenance & Caregiver Call Capture
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
            EVV Visit Maintenance & Aggregator Console
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            21st Century Cures Act 6-point verification, Haversine GPS geofencing, CMS Reason Code reconciliation, and WI DHS ForwardHealth Sandata batch transmission.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setClockInOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            <Play className="h-3.5 w-3.5" />
            New Visit / Clock-In
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSandataBatchSync()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            {syncing ? "Transmitting..." : "Transmit to Sandata"}
          </button>
          <button
            type="button"
            onClick={exportSandataBatchJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#101820] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export Alt-EVV JSON
          </button>
          <button
            type="button"
            onClick={() => setActiveView("billing")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-[#101820] px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-slate-800"
          >
            <DollarSign className="h-3.5 w-3.5" />
            837P Claims
          </button>
        </div>
      </div>

      {/* Sandata Status KPI Ribbon */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {(
          [
            { key: "ALL", label: "All Visits", val: counts.all, accent: "text-slate-100" },
            { key: "INCOMPLETE", label: "In Progress", val: counts.incomplete, accent: "text-amber-300" },
            { key: "EXCEPTION", label: "Exceptions", val: counts.exception, accent: "text-rose-400" },
            { key: "VERIFIED", label: "Verified (Ready)", val: counts.verified, accent: "text-emerald-300" },
            { key: "SUBMITTED", label: "Sandata Synced", val: counts.submitted, accent: "text-sky-300" },
            { key: "OMITTED", label: "Omitted", val: counts.omitted, accent: "text-slate-400" },
          ] as Array<{ key: VisitFilter; label: string; val: number; accent: string }>
        ).map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setStatusFilter(card.key)}
            className={`rounded-xl border p-3.5 text-left transition ${
              statusFilter === card.key
                ? "border-sky-500/50 bg-sky-500/10 ring-1 ring-sky-500/30"
                : "border-slate-400/15 bg-[#101820] hover:border-slate-400/30"
            }`}
          >
            <div className="text-[11px] font-medium text-slate-400">{card.label}</div>
            <div className={`mt-1 text-2xl font-bold ${card.accent}`}>{card.val}</div>
          </button>
        ))}
      </div>

      {/* Sandata Aggregator Banner if sync attempted */}
      {lastSyncResult && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/25 bg-sky-950/20 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-sky-400" />
            <div>
              <span className="font-semibold text-sky-200">
                Sandata Aggregator Response: {lastSyncResult.status}
              </span>
              <p className="text-[11px] text-slate-400">
                {lastSyncResult.detail || lastSyncResult.note || `${lastSyncResult.shifts_pending ?? 0} visits queued for WI DHS Alt-EVV v2.6 submission.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastSyncResult(null)}
            className="text-slate-400 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-400/15 bg-[#101820] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Visit ID, Client, PCW, Medicaid ID..."
              className="w-72 rounded-lg border border-slate-400/20 bg-[#0b1117] py-1.5 pl-8 pr-3 text-xs text-slate-100 outline-none focus:border-sky-500"
            />
          </div>
          <select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="rounded-lg border border-slate-400/20 bg-[#0b1117] px-2.5 py-1.5 text-xs text-slate-200 outline-none"
          >
            <option value="ALL">All Service Codes</option>
            <option value="T1019">T1019 — Personal Care (15 min)</option>
            <option value="S5125">S5125 — Attendant Care</option>
            <option value="G0156">G0156 — Home Health Aide</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Visits
        </button>
      </div>

      {/* Sandata Visit Maintenance Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-400/15 bg-[#101820]">
        <table className="w-full min-w-[1020px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-400/15 bg-[#15202b] text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">Visit ID / Method</th>
              <th className="px-4 py-3">Client (EHR)</th>
              <th className="px-4 py-3">Employee / PCW (CRM)</th>
              <th className="px-4 py-3">Service</th>
              <th className="px-4 py-3">Call In / Out</th>
              <th className="px-4 py-3">Geofence</th>
              <th className="px-4 py-3">Units</th>
              <th className="px-4 py-3">Exceptions</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-400/10">
            {loading ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                  Loading Sandata Visit Maintenance records...
                </td>
              </tr>
            ) : filteredShifts.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                  No EVV visits match the current filter.
                </td>
              </tr>
            ) : (
              filteredShifts.map((s) => (
                <tr
                  key={s.id}
                  className="transition hover:bg-slate-800/40"
                >
                  <td className="px-4 py-3">
                    <div className="font-mono font-semibold text-slate-100">
                      {s.shift_id}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-400">
                      {s.verification_method === "Telephony IVR" ? (
                        <PhoneCall className="h-3 w-3 text-amber-400" />
                      ) : (
                        <Smartphone className="h-3 w-3 text-sky-400" />
                      )}
                      {s.verification_method || "Mobile GPS"}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openClientEhr(s.client_id)}
                      className="font-semibold text-sky-300 hover:underline"
                    >
                      {s.client_name}
                    </button>
                    <div className="text-[10px] text-slate-500">
                      ID: {s.client_medicaid_id || s.client_id}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openStaffCrm(s.caregiver_id)}
                      className="font-medium text-slate-200 hover:text-sky-300 hover:underline"
                    >
                      {s.caregiver_name}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-200">
                      {s.service_code || "T1019"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-slate-200">
                      In: {fmtTime(s.adjusted_start_time || s.start_time)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Out: {fmtTime(s.adjusted_end_time || s.end_time)}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        String(s.geofence_status).startsWith("IN_GEOFENCE")
                          ? "bg-emerald-500/15 text-emerald-300"
                          : String(s.geofence_status).startsWith("OUT_OF_GEOFENCE")
                            ? "bg-rose-500/15 text-rose-300"
                            : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      <MapPin className="h-3 w-3" />
                      {s.distance_ft != null
                        ? `${Math.round(Number(s.distance_ft))} ft`
                        : "GPS Check"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-100">
                      {s.units != null ? `${s.units} u` : "—"}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {s.duration_minutes != null ? `${s.duration_minutes}m` : "Active"}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {s.exceptions && s.exceptions.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {s.exceptions.map((ex: any) => (
                          <span
                            key={ex.code}
                            className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300"
                          >
                            <AlertTriangle className="h-2.5 w-2.5" />
                            {ex.code}
                          </span>
                        ))}
                      </div>
                    ) : s.reason_code ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-300">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        Resolved ({s.reason_code})
                      </span>
                    ) : (
                      <span className="text-[10px] text-emerald-400">Clean</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusBadge(
                        s.sandata_visit_status,
                      )}`}
                    >
                      {s.sandata_visit_status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {s.status === "ACTIVE" && (
                        <button
                          type="button"
                          onClick={() => setClockOutVisit(s)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30"
                        >
                          <Square className="h-3 w-3" />
                          Clock Out
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void openMaintenanceDrawer(s)}
                        className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:bg-slate-700"
                      >
                        Maintain
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Sandata Visit Maintenance Slide-Over Drawer */}
      {selectedVisit && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-2xl flex-col border-l border-slate-400/20 bg-[#101820] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-400/15 bg-[#15202b] px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-slate-100">
                    {selectedVisit.shift_id}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusBadge(
                      selectedVisit.sandata_visit_status,
                    )}`}
                  >
                    {selectedVisit.sandata_visit_status}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVisit(null);
                      openClientEhr(selectedVisit.client_id);
                    }}
                    className="text-sky-300 hover:underline"
                  >
                    {selectedVisit.client_name}
                  </button>{" "}
                  ·{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVisit(null);
                      openStaffCrm(selectedVisit.caregiver_id);
                    }}
                    className="text-slate-200 hover:text-sky-300 hover:underline"
                  >
                    {selectedVisit.caregiver_name}
                  </button>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVisit(null)}
                className="rounded-lg bg-slate-800 p-1.5 text-slate-400 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Tabs */}
            <div className="flex border-b border-slate-400/15 px-5 pt-2">
              {(
                [
                  { id: "maintenance", label: "Visit Maintenance", icon: ShieldAlert },
                  { id: "payload", label: "Sandata v2.6 JSON", icon: Code2 },
                  { id: "audit", label: `Audit Trail (${auditEvents.length})`, icon: History },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDrawerTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition ${
                      drawerTab === tab.id
                        ? "border-sky-400 text-sky-300"
                        : "border-transparent text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {drawerTab === "maintenance" && (
                <>
                  {/* Exception Alerts */}
                  {selectedVisit.exceptions?.length > 0 && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-950/25 p-3.5">
                      <div className="font-semibold text-rose-300">
                        Active Sandata Exceptions Requiring Reason Code
                      </div>
                      <ul className="mt-1.5 space-y-1 text-[11px] text-rose-200/90">
                        {selectedVisit.exceptions.map((ex: any) => (
                          <li key={ex.code}>
                            • <strong>{ex.code}</strong>: {ex.label}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Call Log Summary */}
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-400/15 bg-[#0b1117] p-3.5">
                    <div>
                      <div className="text-[10px] uppercase text-slate-500">Original Call In</div>
                      <div className="mt-0.5 font-mono text-slate-200">
                        {fmtTime(selectedVisit.start_time)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        GPS: {selectedVisit.clock_in_lat ?? "—"}, {selectedVisit.clock_in_lng ?? "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-slate-500">Original Call Out</div>
                      <div className="mt-0.5 font-mono text-slate-200">
                        {fmtTime(selectedVisit.end_time)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Geofence: {selectedVisit.geofence_status}
                      </div>
                    </div>
                  </div>

                  {/* Manual Adjustment & CMS Reason Code Form */}
                  <div className="space-y-3 rounded-xl border border-slate-400/15 bg-[#0b1117] p-4">
                    <div className="font-semibold text-slate-100">
                      Adjust Visit & Clear Exceptions (CMS / WI DHS Audit)
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-[11px] text-slate-400">Adjusted In (ISO / Timestamp)</label>
                        <input
                          type="text"
                          value={adjStart}
                          onChange={(e) => setAdjStart(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#101820] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400">Adjusted Out (ISO / Timestamp)</label>
                        <input
                          type="text"
                          value={adjEnd}
                          onChange={(e) => setAdjEnd(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#101820] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-[11px] text-slate-400">WI DHS / CMS Reason Code</label>
                        <select
                          value={reasonCode}
                          onChange={(e) => setReasonCode(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#101820] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500"
                        >
                          {Object.entries(reasonCodes).map(([code, desc]) => (
                            <option key={code} value={code}>
                              {code} — {desc}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400">Resolution Code</label>
                        <select
                          value={resolutionCode}
                          onChange={(e) => setResolutionCode(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#101820] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500"
                        >
                          {RESOLUTION_CODES.map((rc) => (
                            <option key={rc} value={rc}>
                              {rc}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={clientVerified}
                        onChange={(e) => setClientVerified(e.target.checked)}
                        className="accent-emerald-400"
                      />
                      Client Voice / Signature Verification Captured (21st Century Cures Act)
                    </label>

                    <div>
                      <label className="text-[11px] text-slate-400">
                        Mandatory Audit Reason Note (retained for OIG/DHS audit)
                      </label>
                      <textarea
                        rows={3}
                        value={justification}
                        onChange={(e) => setJustification(e.target.value)}
                        placeholder="Document why this visit was manually adjusted or why the exception is resolved..."
                        className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#101820] px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-500"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleToggleOmit(!selectedVisit.is_omitted)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {selectedVisit.is_omitted ? "Restore Visit" : "Omit (Do Not Bill)"}
                      </button>

                      <button
                        type="button"
                        disabled={savingMaint}
                        onClick={() => void handleReconcile()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {savingMaint ? "Saving..." : "Verify & Resolve Exception"}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {drawerTab === "payload" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-sky-300">
                      WI DHS ForwardHealth Alt-EVV v2.6 Visit Segment
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (sandataPayload) {
                          void navigator.clipboard.writeText(JSON.stringify(sandataPayload, null, 2));
                          pushToast("Copied Sandata v2.6 JSON to clipboard.", "success");
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                    >
                      <Copy className="h-3 w-3" />
                      Copy JSON
                    </button>
                  </div>
                  <pre className="max-h-[65vh] overflow-auto rounded-xl border border-slate-400/15 bg-[#0b1117] p-4 font-mono text-[11px] text-sky-200">
                    {sandataPayload
                      ? JSON.stringify(sandataPayload, null, 2)
                      : "Loading Sandata payload..."}
                  </pre>
                </div>
              )}

              {drawerTab === "audit" && (
                <div className="space-y-2.5">
                  {auditEvents.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-400/20 p-6 text-center text-slate-500">
                      No manual edits or reconciliations logged for this visit yet.
                    </div>
                  ) : (
                    auditEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-xl border border-slate-400/15 bg-[#0b1117] p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sky-300">{ev.event_type}</span>
                          <span className="text-[10px] text-slate-500">
                            {fmtTime(ev.timestamp)}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-400">
                          Actor: {ev.actor}
                        </div>
                        <pre className="mt-1.5 overflow-x-auto rounded bg-[#101820] p-2 font-mono text-[10px] text-slate-300">
                          {ev.details}
                        </pre>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Visit / Caregiver Clock-In Modal */}
      {clockInOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-400/20 bg-[#101820] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-400/15 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-100">
                  Capture EVV Call-In (SMC Mobile GPS / Telephony IVR)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Computes real Haversine geofence distance against the client&apos;s address.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClockInOpen(false)}
                className="rounded-lg bg-slate-800 p-1.5 text-slate-400 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400">Client</label>
                  <select
                    value={ciClientId}
                    onChange={(e) => {
                      setCiClientId(e.target.value);
                      const c = clients.find((x) => x.id === e.target.value);
                      if (c?.address) setCiAddress(c.address);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Caregiver / PCW</label>
                  <select
                    value={ciStaffId}
                    onChange={(e) => setCiStaffId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400">Service Code</label>
                  <select
                    value={ciService}
                    onChange={(e) => setCiService(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="T1019">T1019 — Personal Care</option>
                    <option value="S5125">S5125 — Attendant Care</option>
                    <option value="G0156">G0156 — Home Health Aide</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Verification Method</label>
                  <select
                    value={ciMethod}
                    onChange={(e) => setCiMethod(e.target.value as any)}
                    className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="Mobile GPS">Mobile GPS (SMC App)</option>
                    <option value="Telephony IVR">Telephony IVR (TVV)</option>
                    <option value="Fixed Visit (FVV)">Fixed Visit Device (FVV)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-400">
                  Visit Location (Address Auto-Fill updates GPS coordinates)
                </label>
                <div className="mt-1">
                  <AddressAutocompleteInput
                    value={ciAddress}
                    onChange={setCiAddress}
                    onSelectSuggestion={(s) => {
                      if (s.lat != null && s.lng != null) {
                        setCiLat(String(s.lat));
                        setCiLng(String(s.lng));
                      }
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400">Latitude</label>
                  <input
                    type="text"
                    value={ciLat}
                    onChange={(e) => setCiLat(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Longitude</label>
                  <input
                    type="text"
                    value={ciLng}
                    onChange={(e) => setCiLng(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClockInOpen(false)}
                  className="rounded-lg bg-slate-800 px-3.5 py-2 text-xs text-slate-300 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleClockIn()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Start EVV Visit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Visit Clock-Out & ADL Verification Modal */}
      {clockOutVisit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-400/20 bg-[#101820] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-400/15 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-100">
                  Clock Out Visit {clockOutVisit.shift_id}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {clockOutVisit.client_name} · {clockOutVisit.caregiver_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClockOutVisit(null)}
                className="rounded-lg bg-slate-800 p-1.5 text-slate-400 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="text-[11px] font-medium text-slate-300">
                  ADLs Completed (Plan of Care Task Verification)
                </label>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {ADL_OPTIONS.map((adl) => {
                    const checked = coAdls.includes(adl);
                    return (
                      <label
                        key={adl}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                          checked
                            ? "border-sky-500/40 bg-sky-500/10 text-sky-200"
                            : "border-slate-400/15 bg-[#0b1117] text-slate-400"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCoAdls((prev) =>
                              prev.includes(adl)
                                ? prev.filter((x) => x !== adl)
                                : [...prev, adl],
                            )
                          }
                          className="accent-sky-400"
                        />
                        {adl}
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={coClientVerified}
                  onChange={(e) => setCoClientVerified(e.target.checked)}
                  className="accent-emerald-400"
                />
                Client Voice / Signature Verified at Clock-Out
              </label>

              <div>
                <label className="text-[11px] text-slate-400">
                  Visit Notes (auto-logged to Client EHR)
                </label>
                <textarea
                  rows={3}
                  value={coNotes}
                  onChange={(e) => setCoNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClockOutVisit(null)}
                  className="rounded-lg bg-slate-800 px-3.5 py-2 text-xs text-slate-300 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleClockOut()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Complete Visit & Compute Units
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
