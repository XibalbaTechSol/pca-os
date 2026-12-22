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
import EvvMap from "./EvvMap";
import { api } from "@/lib/api";
import { getDeviceLocation } from "@/lib/geo";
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
  const [ciClientId, setCiClientId] = useState("");
  const [ciStaffId, setCiStaffId] = useState("");
  const [ciService, setCiService] = useState("T1019");
  const [ciMethod, setCiMethod] = useState<"Mobile GPS" | "Telephony IVR" | "Fixed Visit (FVV)">("Mobile GPS");
  const [ciAddress, setCiAddress] = useState("");
  const [ciLat, setCiLat] = useState("");
  const [ciLng, setCiLng] = useState("");

  // Clock-Out Modal
  const [clockOutVisit, setClockOutVisit] = useState<Record<string, any> | null>(null);
  const [coAdls, setCoAdls] = useState<string[]>(["Bathing", "Dressing", "Medication Prompt"]);
  const [coNotes, setCoNotes] = useState("All scheduled ADLs completed safely per Plan of Care.");
  const [coClientVerified, setCoClientVerified] = useState(true);
  const [coGeo, setCoGeo] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [coGeoState, setCoGeoState] = useState<"idle" | "locating" | "ready" | "unavailable">("idle");
  const [coUseClockInLocation, setCoUseClockInLocation] = useState(false);

  // Sandata Batch Aggregator Sync
  const [syncing, setSyncing] = useState(false);
  const [sandataConfigured, setSandataConfigured] = useState<boolean | null>(null);
  const [sandataEnv, setSandataEnv] = useState("uat");
  const [ciAccuracy, setCiAccuracy] = useState<number | null>(null);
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
      setSandataConfigured(Boolean(evvRes.sandata_configured));
      setSandataEnv(evvRes.sandata_env ?? "uat");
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

  const captureClockOutGeo = useCallback(async () => {
    setCoGeoState("locating");
    const loc = await getDeviceLocation();
    if (loc) {
      setCoGeo(loc);
      setCoGeoState("ready");
    } else {
      setCoGeo(null);
      setCoGeoState("unavailable");
    }
  }, []);

  // Never reuse the clock-in fix silently: try for a fresh clock-out fix and
  // let the user explicitly opt into the clock-in location if GPS is unavailable.
  useEffect(() => {
    if (!clockInOpen && !clockOutVisit) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setClockInOpen(false);
        setClockOutVisit(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [clockInOpen, clockOutVisit]);

  useEffect(() => {
    if (!clockOutVisit) return;
    setCoGeo(null);
    setCoUseClockInLocation(false);
    void captureClockOutGeo();
  }, [clockOutVisit, captureClockOutGeo]);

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

  const exceptionVisit = shifts.find((x) => x.sandata_visit_status === "EXCEPTION");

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
    const lat = Number(ciLat);
    const lng = Number(ciLng);
    if (!ciClientId || !ciStaffId) {
      pushToast("Select a client and a caregiver before clocking in.", "error");
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      pushToast("Capture device GPS or enter coordinates before clocking in.", "error");
      return;
    }
    try {
      const res = await api.clockInEvv({
        client_id: ciClientId,
        caregiver_id: ciStaffId,
        caregiver_name: chosenStaff?.name || "",
        lat,
        lng,
        service_code: ciService,
        verification_method: ciMethod,
        gps_accuracy_m: ciAccuracy ?? undefined,
        device_id: navigator.userAgent.slice(0, 80),
        device_platform: navigator.platform,
        captured_at: new Date().toISOString(),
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
    const fallbackLat = Number(clockOutVisit.clock_in_lat);
    const fallbackLng = Number(clockOutVisit.clock_in_lng);
    const loc =
      coGeo ??
      (coUseClockInLocation && Number.isFinite(fallbackLat) && Number.isFinite(fallbackLng)
        ? { lat: fallbackLat, lng: fallbackLng }
        : null);
    if (!loc) {
      pushToast("Capture your clock-out location (or confirm the clock-in location) first.", "error");
      return;
    }
    try {
      const res = await api.clockOutEvv({
        shift_id: clockOutVisit.shift_id || clockOutVisit.id,
        lat: loc.lat,
        lng: loc.lng,
        gps_accuracy_m: loc.accuracy,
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
        return "border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 text-[#4fdbc8]";
      case "SUBMITTED":
        return "border border-[#7bd0ff]/50 bg-[#7bd0ff]/10 text-[#7bd0ff]";
      case "EXCEPTION":
        return "border border-[#ffb4ab]/60 bg-[#ffb4ab]/10 text-[#ffb4ab]";
      case "INCOMPLETE":
        return "border border-[#e0b252]/50 bg-[#e0b252]/10 text-[#e0b252]";
      case "OMITTED":
        return "border border-[#3e4850] bg-[#191c20] text-[#88929b]";
      default:
        return "border border-[#3e4850] bg-[#272a2f] text-[#bec8d2]";
    }
  }

  return (
    <div className="mx-auto max-w-[1480px] space-y-5 p-5 lg:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#3e4850] pb-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#7bd0ff]">
            Sandata Alt-EVV (WI DHS v2.6 spec) · Visit Maintenance &amp; Caregiver Call Capture
          </div>
          <h1 className="mt-0.5 text-lg font-semibold tracking-tight text-[#e1e2e8]">
            EVV Visit Maintenance &amp; Aggregator Console
          </h1>
          <p className="mt-0.5 max-w-3xl text-xs text-[#bec8d2]">
            21st Century Cures Act 6-point verification, Haversine GPS geofencing, CMS Reason Code reconciliation, and WI DHS ForwardHealth Sandata batch transmission.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={`flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[11px] tabular-nums ${sandataConfigured ? "border-[#4fdbc8]/50 bg-[#4fdbc8]/10 text-[#4fdbc8]" : "border-[#e0b252]/50 bg-[#e0b252]/10 text-[#e0b252]"}`} title="Sandata Alt-EVV uses HTTPS Basic auth + Account header per WI DHS v2.6 spec — not mTLS. First-pass = verified+submitted / all visits on record.">
            <span className="inline-block h-1.5 w-1.5 bg-current" />
            {sandataConfigured ? `Sandata ${sandataEnv.toUpperCase()} configured` : "Sandata not configured — transmit disabled"} · First-pass {counts.all ? Math.round(((counts.verified + counts.submitted) / counts.all) * 100) : 0}%
          </div>
          <button
            type="button"
            onClick={() => {
              setCiClientId((prev) => prev || clients[0]?.id || "");
              setCiStaffId((prev) => prev || staff[0]?.id || "");
              setClockInOpen(true);
            }}
            className="inline-flex items-center gap-1.5 bg-[#7bd0ff] px-3.5 py-2 text-xs font-semibold text-[#00354a] transition hover:bg-[#a7e0ff]"
          >
            <Play className="h-3.5 w-3.5" />
            New Visit / Clock-In
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSandataBatchSync()}
            className="inline-flex items-center gap-1.5 border border-[#7bd0ff] bg-[#7bd0ff]/10 px-3.5 py-2 text-xs font-semibold text-[#7bd0ff] transition hover:bg-[#7bd0ff]/20 disabled:opacity-50"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            {syncing ? "Transmitting..." : "Transmit to Sandata"}
          </button>
          <button
            type="button"
            onClick={exportSandataBatchJson}
            className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-3 py-2 text-xs font-medium text-[#e1e2e8] hover:bg-[#272a2f]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Alt-EVV JSON
          </button>
          <button
            type="button"
            onClick={() => setActiveView("billing")}
            className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-3 py-2 text-xs font-medium text-[#4fdbc8] hover:bg-[#272a2f]"
          >
            <DollarSign className="h-3.5 w-3.5" />
            837P Claims
          </button>
        </div>
      </div>

      {/* Sandata Status KPI Ribbon */}
      <div className="grid grid-cols-2 border border-[#3e4850] bg-[#191c20] sm:grid-cols-3 lg:grid-cols-6">
        {(
          [
            { key: "ALL", label: "All Visits", val: counts.all, accent: "text-[#e1e2e8]" },
            { key: "INCOMPLETE", label: "In Progress", val: counts.incomplete, accent: "text-[#e0b252]" },
            { key: "EXCEPTION", label: "Exceptions", val: counts.exception, accent: "text-[#ffb4ab]" },
            { key: "VERIFIED", label: "Verified (Ready)", val: counts.verified, accent: "text-[#4fdbc8]" },
            { key: "SUBMITTED", label: "Submitted", val: counts.submitted, accent: "text-[#7bd0ff]" },
            { key: "OMITTED", label: "Omitted", val: counts.omitted, accent: "text-[#bec8d2]" },
          ] as Array<{ key: VisitFilter; label: string; val: number; accent: string }>
        ).map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setStatusFilter(card.key)}
            className={`border-b border-r border-[#3e4850] p-3 text-left transition last:border-r-0 ${
              statusFilter === card.key
                ? "border-l-2 border-l-[#7bd0ff] bg-[#272a2f]"
                : "hover:bg-[#272a2f]"
            }`}
          >
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">{card.label}</div>
            <div className={`mt-0.5 font-mono text-xl font-semibold tabular-nums ${card.accent}`}>{card.val}</div>
          </button>
        ))}
      </div>

      {/* Sandata Aggregator Banner if sync attempted */}
      {lastSyncResult && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-[#7bd0ff]/40 bg-[#7bd0ff]/5 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#7bd0ff]" />
            <div>
              <span className="font-semibold text-[#7bd0ff]">
                Sandata Aggregator Response: {lastSyncResult.status}
              </span>
              <p className="text-[11px] text-[#bec8d2]">
                {lastSyncResult.detail || lastSyncResult.note || `${lastSyncResult.shifts_pending ?? 0} visits queued for WI DHS Alt-EVV v2.6 submission.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastSyncResult(null)}
            className="text-[#bec8d2] hover:text-[#e1e2e8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#1d2024] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#88929b]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Visit ID, Client, PCW, Medicaid ID..."
              className="h-8 w-72 border border-[#3e4850] bg-[#0b0e12] py-1.5 pl-8 pr-3 text-xs text-[#e1e2e8] placeholder-[#88929b] outline-none focus:border-[#7bd0ff]"
            />
          </div>
          <select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="h-8 border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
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
          className="inline-flex h-8 items-center gap-1.5 border border-[#3e4850] bg-[#272a2f] px-3 text-xs text-[#bec8d2] transition-colors hover:border-[#88929b] hover:text-[#e1e2e8]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Visits
        </button>
      </div>

      {/* Sandata Visit Maintenance Table (full width) + alert/safeguards below */}
      <div className="flex flex-col gap-5">
      <div className="w-full overflow-x-auto border border-[#3e4850] bg-[#1d2024]">
        <table className="w-full min-w-[1020px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#3e4850] bg-[#191c20] font-mono text-[11px] font-medium uppercase tracking-wider text-[#88929b]">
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
          <tbody className="divide-y divide-[#3e4850]">
            {loading ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-[#88929b]">
                  Loading Sandata Visit Maintenance records...
                </td>
              </tr>
            ) : filteredShifts.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-[#88929b]">
                  No EVV visits match the current filter.
                </td>
              </tr>
            ) : (
              filteredShifts.map((s) => (
                <tr
                  key={s.id}
                  className={`transition ${
                    s.sandata_visit_status === "EXCEPTION"
                      ? "bg-[#93000a]/15 hover:bg-[#93000a]/25"
                      : "hover:bg-[#272a2f]"
                  }`}
                >
                  <td className="px-4 py-3">
                    <div className="font-mono font-semibold text-[#e1e2e8]">
                      {s.shift_id}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-[#bec8d2]">
                      {s.verification_method === "Telephony IVR" ? (
                        <PhoneCall className="h-3 w-3 text-[#e0b252]" />
                      ) : (
                        <Smartphone className="h-3 w-3 text-[#7bd0ff]" />
                      )}
                      {s.verification_method || "Mobile GPS"}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openClientEhr(s.client_id)}
                      className="font-semibold text-[#7bd0ff] hover:underline"
                    >
                      {s.client_name}
                    </button>
                    <div className="text-[10px] text-[#88929b]">
                      ID: {s.client_medicaid_id || s.client_id}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openStaffCrm(s.caregiver_id)}
                      className="font-medium text-[#e1e2e8] hover:text-[#7bd0ff] hover:underline"
                    >
                      {s.caregiver_name}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <span className="border border-[#3e4850] bg-[#272a2f] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#e1e2e8]">
                      {s.service_code || "T1019"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-[#e1e2e8]">
                      In: {fmtTime(s.adjusted_start_time || s.start_time)}
                    </div>
                    <div className="text-[11px] text-[#bec8d2]">
                      Out: {fmtTime(s.adjusted_end_time || s.end_time)}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[10px] font-medium ${
                        String(s.geofence_status).startsWith("IN_GEOFENCE")
                          ? "border-[#4fdbc8]/40 bg-[#4fdbc8]/10 text-[#4fdbc8]"
                          : String(s.geofence_status).startsWith("OUT_OF_GEOFENCE")
                            ? "border-[#ffb4ab]/50 bg-[#ffb4ab]/10 text-[#ffb4ab]"
                            : "border-[#e0b252]/50 bg-[#e0b252]/10 text-[#e0b252]"
                      }`}
                    >
                      <MapPin className="h-3 w-3" />
                      {s.distance_ft != null
                        ? `${Math.round(Number(s.distance_ft))} ft`
                        : "GPS Check"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#e1e2e8]">
                      {s.units != null ? `${s.units} u` : "—"}
                    </div>
                    <div className="text-[10px] text-[#88929b]">
                      {s.duration_minutes != null ? `${s.duration_minutes}m` : "Active"}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {s.exceptions && s.exceptions.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {s.exceptions.map((ex: any) => (
                          <span
                            key={ex.code}
                            className="inline-flex items-center gap-1 border border-[#ffb4ab]/50 bg-[#ffb4ab]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#ffb4ab]"
                          >
                            <AlertTriangle className="h-2.5 w-2.5" />
                            {ex.code}
                          </span>
                        ))}
                      </div>
                    ) : s.reason_code ? (
                      <span className="inline-flex items-center gap-1 border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#4fdbc8]">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        Resolved ({s.reason_code})
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#4fdbc8]">Clean</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${statusBadge(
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
                          className="inline-flex items-center gap-1 border border-[#e0b252]/50 bg-[#e0b252]/10 px-2.5 py-1 text-[11px] font-semibold text-[#e0b252] hover:bg-[#e0b252]/20"
                        >
                          <Square className="h-3 w-3" />
                          Clock Out
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void openMaintenanceDrawer(s)}
                        className="border border-[#3e4850] px-2.5 py-1 font-mono text-[11px] font-medium text-[#bec8d2] transition-colors hover:border-[#7bd0ff]/60 hover:text-[#7bd0ff]"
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
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        {/* Geofence Deviation Alert Card */}
        <div className="border border-[#ffb4ab]/60 bg-[#1d2024]">
          <div className="flex items-center justify-between border-b border-[#ffb4ab]/40 bg-[#93000a]/25 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-[#ffb4ab]" />
              <span className="text-xs font-semibold tracking-tight text-[#ffb4ab]">
                Geofence Deviation Alert
              </span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#ffb4ab]">
              {exceptionVisit?.distance_ft != null ? `${Math.round(Number(exceptionVisit.distance_ft))} ft` : "GPS"}
            </span>
          </div>
          <div className="flex flex-col gap-3 p-4">
            {exceptionVisit ? (
              <>
                <div>
                  <div className="text-xs text-[#bec8d2]">Client</div>
                  <div className="text-sm font-semibold text-[#e1e2e8]">{exceptionVisit.client_name}</div>
                </div>
                <div className="flex items-center justify-between border border-[#3e4850] bg-[#0b0e12] p-2.5">
                  <span className="text-xs text-[#bec8d2]">Visit ID:</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#e1e2e8]">{exceptionVisit.shift_id}</span>
                </div>
                <div className="flex items-center justify-between border border-[#3e4850] bg-[#0b0e12] p-2.5">
                  <span className="text-xs text-[#bec8d2]">Reason Code:</span>
                  <span className="font-mono text-[11px] text-[#4fdbc8]">{exceptionVisit.reason_code || "UNRESOLVED"}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void openMaintenanceDrawer(exceptionVisit)}
                  className="w-full border border-[#7bd0ff] bg-[#7bd0ff]/10 px-3 py-2 text-xs font-medium text-[#7bd0ff] transition-colors hover:bg-[#7bd0ff]/20"
                >
                  Open Resolver
                </button>
              </>
            ) : (
              <div className="font-mono text-[11px] text-[#88929b]">No open geofence exceptions.</div>
            )}
          </div>
        </div>

        {/* Sandata Safeguards Checklist */}
        <div className="border border-[#3e4850] bg-[#1d2024]">
          <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
            <h3 className="text-xs font-semibold tracking-tight text-[#e1e2e8]">
              Safeguards — verification status
            </h3>
            <span className="font-mono text-[11px] tabular-nums text-[#e0b252]">UNVERIFIED</span>
          </div>
          <ul className="divide-y divide-[#3e4850] text-xs">
            {[
              "Multi-Modal GPS/BLE Fusion",
              "SQLCipher Offline Queue",
              "8-Min Auto-Midnight Splitter",
              "Unified PCW Portal",
              "Ed25519 Kiosk Backup",
            ].map((item) => (
              <li key={item} className="flex items-center justify-between gap-2 px-4 py-2.5">
                <span className="text-[#e1e2e8]">{item}</span>
                <span className="border border-[#e0b252]/40 bg-[#e0b252]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#e0b252]">
                  NOT VERIFIED
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      </div>

      {/* Sandata Visit Maintenance Slide-Over Drawer */}
      {selectedVisit && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#0b0e12]/80 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-2xl flex-col border-l border-[#3e4850] bg-[#1d2024]">
            <div className="border-b border-[#3e4850] bg-[#191c20]">
              <div className="flex items-center justify-between px-5 py-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-[#e1e2e8]">
                    {selectedVisit.shift_id}
                  </span>
                  <span
                    className={`inline-flex px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${statusBadge(
                      selectedVisit.sandata_visit_status,
                    )}`}
                  >
                    {selectedVisit.sandata_visit_status}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedVisit(null)}
                  className="border border-[#3e4850] bg-[#272a2f] p-1.5 text-[#bec8d2] hover:text-[#e1e2e8]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#3e4850] px-5 py-2 font-mono text-[11px] tabular-nums text-[#bec8d2]">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[#88929b]">PCW:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVisit(null);
                      openStaffCrm(selectedVisit.caregiver_id);
                    }}
                    className="text-[#e1e2e8] hover:text-[#7bd0ff] hover:underline"
                  >
                    {selectedVisit.caregiver_name}
                  </button>
                  <span className="text-[#3e4850]">·</span>
                  <span className="text-[#88929b]">Client:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVisit(null);
                      openClientEhr(selectedVisit.client_id);
                    }}
                    className="text-[#7bd0ff] hover:underline"
                  >
                    {selectedVisit.client_name}
                  </button>
                </span>
                <span className="flex items-center gap-2">
                  <span className="border border-[#3e4850] bg-[#272a2f] px-2 py-0.5 text-[#bec8d2]">
                    {selectedVisit.verification_method || "Mobile GPS"}
                  </span>
                  <span
                    className={`border px-2 py-0.5 ${
                      String(selectedVisit.geofence_status).startsWith("IN_GEOFENCE")
                        ? "border-[#4fdbc8]/50 bg-[#4fdbc8]/10 text-[#4fdbc8]"
                        : String(selectedVisit.geofence_status).startsWith("OUT_OF_GEOFENCE")
                          ? "border-[#ffb4ab]/60 bg-[#ffb4ab]/10 text-[#ffb4ab]"
                          : "border-[#e0b252]/50 bg-[#e0b252]/10 text-[#e0b252]"
                    }`}
                  >
                    {selectedVisit.geofence_status ?? "GEOFENCE PENDING"}
                  </span>
                </span>
              </div>
            </div>

            {/* Drawer Tabs */}
            <div className="flex border-b border-[#3e4850] px-5 pt-2">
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
                    className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 font-mono text-[11px] uppercase tracking-wide transition ${
                      drawerTab === tab.id
                        ? "border-[#7bd0ff] text-[#7bd0ff]"
                        : "border-transparent text-[#bec8d2] hover:text-[#e1e2e8]"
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
                    <div className="border border-[#ffb4ab]/60 bg-[#93000a]/20 p-3.5">
                      <div className="flex items-center gap-2 font-semibold text-[#ffb4ab]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Active Sandata Exceptions Requiring Reason Code
                      </div>
                      <ul className="mt-1.5 space-y-1 text-[11px] text-[#ffb4ab]">
                        {selectedVisit.exceptions.map((ex: any) => (
                          <li key={ex.code}>
                            • <strong>{ex.code}</strong>: {ex.label}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 1. Call Verification Summary */}
                  <div className="border border-[#3e4850] bg-[#1d2024]">
                    <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
                      <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                        1. Call Capture &amp; Geofence Summary
                      </h2>
                      <span className="font-mono text-[11px] text-[#7bd0ff]">SANDATA v3.4</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 font-mono text-[11px] tabular-nums">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#88929b]">Original Call In</div>
                        <div className="mt-0.5 text-[#e1e2e8]">{fmtTime(selectedVisit.start_time)}</div>
                        <div className="text-[10px] text-[#88929b]">
                          GPS: {selectedVisit.clock_in_lat ?? "—"}, {selectedVisit.clock_in_lng ?? "—"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#88929b]">Original Call Out</div>
                        <div className="mt-0.5 text-[#e1e2e8]">{fmtTime(selectedVisit.end_time)}</div>
                        <div className="text-[10px] text-[#88929b]">
                          Geofence: {selectedVisit.geofence_status ?? "PENDING"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#88929b]">Billable T1019 Units</div>
                        <div className="mt-0.5 font-semibold text-[#7bd0ff]">
                          {selectedVisit.units != null ? `${selectedVisit.units} units` : "Pending clock-out"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#88929b]">Shift Duration</div>
                        <div className="mt-0.5 text-[#e1e2e8]">
                          {selectedVisit.duration_minutes != null ? `${selectedVisit.duration_minutes} min` : "Active visit"}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="border border-[#3e4850] bg-[#1d2024]">
                    <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
                      <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">GPS Map &amp; Device Data</h2>
                      <span className="font-mono text-[10px] text-[#88929b]">{selectedVisit.gps_source === "device" ? "DEVICE-REPORTED" : "LEGACY RECORD — ACCURACY ESTIMATED"}</span>
                    </div>
                    <div className="space-y-3 p-4">
                      <EvvMap visit={selectedVisit} />
                      <div className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-[11px] tabular-nums sm:grid-cols-3">
                        {[
                          ["Clock-in lat/lng", selectedVisit.clock_in_lat != null ? `${Number(selectedVisit.clock_in_lat).toFixed(6)}, ${Number(selectedVisit.clock_in_lng).toFixed(6)}` : "—"],
                          ["Clock-in accuracy", selectedVisit.clock_in_accuracy_m != null ? `±${Math.round(Number(selectedVisit.clock_in_accuracy_m))} m` : "Not reported (±30 m estimate)"],
                          ["Clock-in time", fmtTime(selectedVisit.start_time)],
                          ["Clock-out lat/lng", selectedVisit.clock_out_lat != null ? `${Number(selectedVisit.clock_out_lat).toFixed(6)}, ${Number(selectedVisit.clock_out_lng).toFixed(6)}` : "—"],
                          ["Clock-out accuracy", selectedVisit.clock_out_accuracy_m != null ? `±${Math.round(Number(selectedVisit.clock_out_accuracy_m))} m` : "Not reported"],
                          ["Clock-out time", fmtTime(selectedVisit.end_time)],
                          ["Method", selectedVisit.verification_method || "Mobile GPS"],
                          ["Device", selectedVisit.device_id || "Not recorded (legacy visit)"],
                          ["Distance / geofence", selectedVisit.distance_ft != null ? `${Math.round(Number(selectedVisit.distance_ft))} ft / ${selectedVisit.geofence_threshold_ft ?? 100} ft` : "Unverifiable"],
                        ].map(([k, v]) => (
                          <div key={k}><div className="text-[10px] uppercase tracking-wider text-[#88929b]">{k}</div><div className="mt-0.5 break-words text-[#e1e2e8]">{v}</div></div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 2. Manual Adjustment & CMS Reason Code Form */}
                  <div className="space-y-3 border border-[#3e4850] bg-[#1d2024]">
                    <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5">
                      <h2 className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                        2. CMS Reason Code &amp; Visit Adjustment
                      </h2>
                      <span className="font-mono text-[11px] text-[#4fdbc8]">DHS 105.17</span>
                    </div>
                    <div className="space-y-3 p-4">

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-[11px] text-[#bec8d2]">Adjusted In (ISO / Timestamp)</label>
                        <input
                          type="text"
                          value={adjStart}
                          onChange={(e) => setAdjStart(e.target.value)}
                          className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-[11px] text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-[#bec8d2]">Adjusted Out (ISO / Timestamp)</label>
                        <input
                          type="text"
                          value={adjEnd}
                          onChange={(e) => setAdjEnd(e.target.value)}
                          className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-[11px] text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-[11px] text-[#bec8d2]">WI DHS / CMS Reason Code</label>
                        <select
                          value={reasonCode}
                          onChange={(e) => setReasonCode(e.target.value)}
                          className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                        >
                          {Object.entries(reasonCodes).map(([code, desc]) => (
                            <option key={code} value={code}>
                              {code} — {desc}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-[#bec8d2]">Resolution Code</label>
                        <select
                          value={resolutionCode}
                          onChange={(e) => setResolutionCode(e.target.value)}
                          className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                        >
                          {RESOLUTION_CODES.map((rc) => (
                            <option key={rc} value={rc}>
                              {rc}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#bec8d2]">
                      <input
                        type="checkbox"
                        checked={clientVerified}
                        onChange={(e) => setClientVerified(e.target.checked)}
                        className="accent-[#4fdbc8]"
                      />
                      Client Voice / Signature Verification Captured (21st Century Cures Act)
                    </label>

                    <div>
                      <label className="text-[11px] text-[#bec8d2]">
                        Mandatory Audit Reason Note (retained for OIG/DHS audit)
                      </label>
                      <textarea
                        rows={3}
                        value={justification}
                        onChange={(e) => setJustification(e.target.value)}
                        placeholder="Document why this visit was manually adjusted or why the exception is resolved..."
                        className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleToggleOmit(!selectedVisit.is_omitted)}
                        className="inline-flex items-center gap-1.5 rounded-none border border-[#ffb4ab]/60 bg-[#ffb4ab]/10 px-3 py-1.5 text-xs font-medium text-[#ffb4ab] hover:bg-[#ffb4ab]/10"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {selectedVisit.is_omitted ? "Restore Visit" : "Omit (Do Not Bill)"}
                      </button>

                      <button
                        type="button"
                        disabled={savingMaint}
                        onClick={() => void handleReconcile()}
                        className="inline-flex items-center gap-1.5 border border-[#4fdbc8] bg-[#4fdbc8]/10 px-4 py-1.5 text-xs font-semibold text-[#4fdbc8] transition-colors hover:bg-[#4fdbc8]/20 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {savingMaint ? "Saving..." : "Verify & Resolve Exception"}
                      </button>
                    </div>
                    </div>
                  </div>
                </>
              )}

              {drawerTab === "payload" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#7bd0ff]">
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
                      className="inline-flex items-center gap-1 border border-[#3e4850] bg-[#272a2f] px-2.5 py-1 font-mono text-[11px] text-[#e1e2e8] hover:border-[#7bd0ff]/60"
                    >
                      <Copy className="h-3 w-3" />
                      Copy JSON
                    </button>
                  </div>
                  <pre className="max-h-[65vh] overflow-auto border border-[#3e4850] bg-[#0b0e12] p-4 font-mono text-[11px] leading-relaxed text-[#7bd0ff]">
                    {sandataPayload
                      ? JSON.stringify(sandataPayload, null, 2)
                      : "Loading Sandata payload..."}
                  </pre>
                </div>
              )}

              {drawerTab === "audit" && (
                <div className="space-y-2.5">
                  {auditEvents.length === 0 ? (
                    <div className="border border-dashed border-[#3e4850] p-6 text-center font-mono text-[11px] text-[#88929b]">
                      No manual edits or reconciliations logged for this visit yet.
                    </div>
                  ) : (
                    auditEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="border border-[#3e4850] bg-[#0b0e12] p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#7bd0ff]">{ev.event_type}</span>
                          <span className="text-[10px] text-[#88929b]">
                            {fmtTime(ev.timestamp)}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-[#bec8d2]">
                          Actor: {ev.actor}
                        </div>
                        <pre className="mt-1.5 overflow-x-auto rounded bg-[#1d2024] p-2 font-mono text-[10px] text-[#bec8d2]">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0e12]/80 p-4 backdrop-blur-xs">
          <div role="dialog" aria-modal="true" aria-labelledby="evv-clock-in-title" className="w-full max-w-lg border border-[#3e4850] bg-[#1d2024] p-5">
            <div className="flex items-center justify-between border-b border-[#3e4850] pb-3">
              <div>
                <h3 id="evv-clock-in-title" className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  Capture EVV Call-In (SMC Mobile GPS / Telephony IVR)
                </h3>
                <p className="text-[11px] text-[#bec8d2]">
                  Computes real Haversine geofence distance against the client&apos;s address.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClockInOpen(false)}
                className="border border-[#3e4850] bg-[#272a2f] p-1.5 text-[#bec8d2] hover:text-[#e1e2e8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-[#bec8d2]">Client</label>
                  <select
                    value={ciClientId}
                    onChange={(e) => {
                      setCiClientId(e.target.value);
                      const c = clients.find((x) => x.id === e.target.value);
                      if (c?.address) setCiAddress(c.address);
                    }}
                    className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] focus:border-[#7bd0ff] focus:outline-none"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-[#bec8d2]">Caregiver / PCW</label>
                  <select
                    value={ciStaffId}
                    onChange={(e) => setCiStaffId(e.target.value)}
                    className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] focus:border-[#7bd0ff] focus:outline-none"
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
                  <label className="text-[11px] text-[#bec8d2]">Service Code</label>
                  <select
                    value={ciService}
                    onChange={(e) => setCiService(e.target.value)}
                    className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] focus:border-[#7bd0ff] focus:outline-none"
                  >
                    <option value="T1019">T1019 — Personal Care</option>
                    <option value="S5125">S5125 — Attendant Care</option>
                    <option value="G0156">G0156 — Home Health Aide</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-[#bec8d2]">Verification Method</label>
                  <select
                    value={ciMethod}
                    onChange={(e) => setCiMethod(e.target.value as any)}
                    className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] focus:border-[#7bd0ff] focus:outline-none"
                  >
                    <option value="Mobile GPS">Mobile GPS (SMC App)</option>
                    <option value="Telephony IVR">Telephony IVR (TVV)</option>
                    <option value="Fixed Visit (FVV)">Fixed Visit Device (FVV)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] text-[#bec8d2]">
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
                  <label className="text-[11px] text-[#bec8d2]">Latitude</label>
                  <input
                    type="text"
                    value={ciLat}
                    onChange={(e) => setCiLat(e.target.value)}
                    className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#e1e2e8] focus:border-[#7bd0ff] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#bec8d2]">Longitude</label>
                  <input
                    type="text"
                    value={ciLng}
                    onChange={(e) => setCiLng(e.target.value)}
                    className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#e1e2e8] focus:border-[#7bd0ff] focus:outline-none"
                  />
                </div>
              </div>

              <button type="button" className="w-full border border-[#7bd0ff]/60 bg-[#7bd0ff]/10 px-3 py-2 text-xs font-medium text-[#7bd0ff] hover:bg-[#7bd0ff]/20"
                onClick={() => {
                  if (!navigator.geolocation) { pushToast("Geolocation unavailable on this device.", "error"); return; }
                  navigator.geolocation.getCurrentPosition(
                    (pos) => { setCiLat(String(pos.coords.latitude)); setCiLng(String(pos.coords.longitude)); setCiAccuracy(pos.coords.accuracy); pushToast(`Device GPS captured (±${Math.round(pos.coords.accuracy)} m).`, "success"); },
                    (err) => pushToast(`GPS failed: ${err.message}`, "error"),
                    { enableHighAccuracy: true, timeout: 15000 },
                  );
                }}>
                Use this device&apos;s GPS{ciAccuracy != null ? ` (±${Math.round(ciAccuracy)} m)` : ""}
              </button>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClockInOpen(false)}
                  className="border border-[#3e4850] bg-[#272a2f] px-3.5 py-2 text-xs text-[#bec8d2] hover:text-[#e1e2e8]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleClockIn()}
                  className="inline-flex items-center gap-1.5 bg-[#7bd0ff] px-4 py-2 text-xs font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0e12]/80 p-4 backdrop-blur-xs">
          <div role="dialog" aria-modal="true" aria-labelledby="evv-clock-out-title" className="w-full max-w-lg border border-[#3e4850] bg-[#1d2024] p-5">
            <div className="flex items-center justify-between border-b border-[#3e4850] pb-3">
              <div>
                <h3 id="evv-clock-out-title" className="text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  Clock Out Visit {clockOutVisit.shift_id}
                </h3>
                <p className="text-[11px] text-[#bec8d2]">
                  {clockOutVisit.client_name} · {clockOutVisit.caregiver_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClockOutVisit(null)}
                className="border border-[#3e4850] bg-[#272a2f] p-1.5 text-[#bec8d2] hover:text-[#e1e2e8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="text-[11px] font-medium text-[#bec8d2]">
                  ADLs Completed (Plan of Care Task Verification)
                </label>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {ADL_OPTIONS.map((adl) => {
                    const checked = coAdls.includes(adl);
                    return (
                      <label
                        key={adl}
                        className={`flex cursor-pointer items-center gap-2 rounded-none border px-2.5 py-1.5 text-[11px] ${
                          checked
                            ? "border-[#7bd0ff]/40 bg-[#7bd0ff]/10 text-[#7bd0ff]"
                            : "border-[#3e4850] bg-[#0b0e12] text-[#bec8d2]"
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
                          className="accent-[#7bd0ff]"
                        />
                        {adl}
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#e1e2e8]">
                <input
                  type="checkbox"
                  checked={coClientVerified}
                  onChange={(e) => setCoClientVerified(e.target.checked)}
                  className="accent-[#4fdbc8]"
                />
                Client Voice / Signature Verified at Clock-Out
              </label>

              <div>
                <label className="text-[11px] text-[#bec8d2]">
                  Visit Notes (auto-logged to Client EHR)
                </label>
                <textarea
                  rows={3}
                  value={coNotes}
                  onChange={(e) => setCoNotes(e.target.value)}
                  className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                />
              </div>

              <div className="border border-[#3e4850] bg-[#0b0e12] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#bec8d2]">
                    <MapPin className="h-3.5 w-3.5 text-[#7bd0ff]" />
                    Clock-Out Location (EVV attestation)
                  </span>
                  <button
                    type="button"
                    onClick={() => void captureClockOutGeo()}
                    disabled={coGeoState === "locating"}
                    className="border border-[#3e4850] px-2 py-0.5 text-[10px] text-[#7bd0ff] hover:bg-[#272a2f] disabled:opacity-50"
                  >
                    {coGeoState === "locating" ? "Locating…" : "Retry GPS"}
                  </button>
                </div>
                {coGeoState === "ready" && coGeo && (
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-[#4fdbc8]">
                    {coGeo.lat.toFixed(5)}, {coGeo.lng.toFixed(5)}
                    {coGeo.accuracy != null ? ` · ±${Math.round(coGeo.accuracy)} m` : ""}
                  </p>
                )}
                {coGeoState === "locating" && (
                  <p className="mt-1 text-[11px] text-[#88929b]">Acquiring this device&apos;s GPS fix…</p>
                )}
                {coGeoState === "unavailable" && (
                  <div className="mt-1 space-y-1.5">
                    <p className="text-[11px] text-[#ffb4ab]">
                      Device location unavailable. Enable location access and retry, or explicitly
                      confirm the clock-in location below.
                    </p>
                    <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#e1e2e8]">
                      <input
                        type="checkbox"
                        checked={coUseClockInLocation}
                        onChange={(e) => setCoUseClockInLocation(e.target.checked)}
                        className="accent-[#e0b252]"
                      />
                      Use recorded clock-in location
                      {Number.isFinite(Number(clockOutVisit.clock_in_lat)) &&
                      Number.isFinite(Number(clockOutVisit.clock_in_lng))
                        ? ` (${Number(clockOutVisit.clock_in_lat).toFixed(5)}, ${Number(clockOutVisit.clock_in_lng).toFixed(5)})`
                        : " (not recorded)"}
                    </label>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClockOutVisit(null)}
                  className="border border-[#3e4850] bg-[#272a2f] px-3.5 py-2 text-xs text-[#bec8d2] hover:text-[#e1e2e8]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleClockOut()}
                  className="inline-flex items-center gap-1.5 border border-[#e0b252] bg-[#e0b252]/10 px-4 py-2 text-xs font-semibold text-[#e0b252] transition-colors hover:bg-[#e0b252]/20"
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
