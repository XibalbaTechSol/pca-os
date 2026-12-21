/**
 * Loads the client roster from clinical-core, enriches the active client from
 * the EHR / care-plan / EVV / portal endpoints, and keeps a labelled
 * cached/offline fallback.
 *
 * Data source is always explicit:
 *   live    -> roster came from the API this session
 *   cached  -> last successful API snapshot from localStorage
 *   offline -> bundled fallback roster (UI must show OFFLINE)
 */

import { useCallback, useEffect, useState } from 'react';
import {
  ApiCarePlan,
  ApiClientChart,
  ApiClientPortalView,
  ApiClientSummary,
  ApiEvvShift,
  ApiRnAssignedClient,
  getClientChart,
  getClientPortalView,
  getPcwCarePlan,
  getRnAssignedClients,
  listClients,
  listEvvShifts,
} from '../services/clinicalApi';
import {
  CLIENT_FAMILY_LOCKED_ID,
  ClientRecord,
  OFFLINE_FALLBACK_CLIENTS,
} from '../data/clients';

export type ClinicalDataSource = 'live' | 'cached' | 'offline';

const CACHE_KEY = 'pca_client_web_clinical_cache_v1';

interface CachedRoster {
  savedAt: string;
  clients: ClientRecord[];
}

function readCache(): CachedRoster | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedRoster;
    if (!parsed || !Array.isArray(parsed.clients) || parsed.clients.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(clients: ClientRecord[], savedAt: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt, clients }));
  } catch {
    // Storage full or disabled: cached fallback simply stays unavailable.
  }
}

function parseNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return undefined;
  const match = value.match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : undefined;
}

function toSubjectCode(id: string): string {
  return `SUBJECT_${id.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`;
}

function firstWord(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

function deriveSupervisoryStatus(days: number): ClientRecord['supervisoryStatus'] {
  if (days > 60) return 'OVERDUE_AUDIT_RISK';
  if (days > 50) return 'DUE_SOON';
  return 'COMPLIANT';
}

function mapVitals(
  source: ApiClientChart['vitals'] | undefined,
  fallback: ClientRecord['vitals'],
): ClientRecord['vitals'] {
  if (!source) return fallback;
  const bpRaw = typeof source.bp === 'string' ? source.bp : '';
  const bp = bpRaw.replace(/\s*mmhg.*$/i, '').trim() || fallback.bp;
  const hr = parseNumber(source.hr) ?? fallback.hr;
  const spo2 = parseNumber(source.spo2) ?? fallback.spo2;
  const glucose =
    parseNumber(source.glucose) ??
    parseNumber((source as Record<string, unknown>).blood_glucose) ??
    fallback.glucose;
  return { bp, hr, spo2, ...(glucose !== undefined ? { glucose } : {}) };
}

function formatShiftWindow(shift: ApiEvvShift): string {
  const start = new Date(shift.start_time);
  if (Number.isNaN(start.getTime())) return '';
  const end = shift.end_time ? new Date(shift.end_time) : null;
  const today = new Date();
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const dateLabel = isSameDay(start, today)
    ? 'Today'
    : isSameDay(start, tomorrow)
      ? 'Tomorrow'
      : start.toLocaleDateString();
  const time = (d: Date) =>
    d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const window = end && !Number.isNaN(end.getTime())
    ? `${time(start)} – ${time(end)}`
    : time(start);
  return `${dateLabel} · ${window} (${shift.caregiver_name})`;
}

function pickNextVisit(shifts: ApiEvvShift[]): string | undefined {
  if (shifts.length === 0) return undefined;
  const now = Date.now();
  const upcoming = shifts
    .filter((shift) => {
      const t = new Date(shift.start_time).getTime();
      return Number.isFinite(t) && t >= now;
    })
    .sort(
      (a, b) =>
        new Date(a.start_time).getTime() - new Date(b.start_time).getTime(),
    );
  return formatShiftWindow(upcoming[0] ?? shifts[0]) || undefined;
}

function hoursThisWeek(shifts: ApiEvvShift[]): number {
  const now = new Date();
  const startOfWeek = new Date(now);
  const day = (now.getDay() + 6) % 7; // Monday = 0
  startOfWeek.setDate(now.getDate() - day);
  startOfWeek.setHours(0, 0, 0, 0);
  return (
    shifts.reduce((total, shift) => {
      const t = new Date(shift.start_time).getTime();
      if (!Number.isFinite(t) || t < startOfWeek.getTime()) return total;
      return total + (shift.duration_minutes ?? 0) / 60;
    }, 0) || 0
  );
}

function summaryToClientRecord(
  summary: ApiClientSummary,
  rn?: ApiRnAssignedClient,
  previous?: ClientRecord,
): ClientRecord {
  const name = summary.name || previous?.name || 'Unknown client';
  const supervisoryDays =
    rn?.days_until_60day_supervisory ?? previous?.supervisoryDays ?? 0;
  return {
    id: summary.id,
    subjectCode: toSubjectCode(summary.id),
    name,
    shortName: firstWord(name),
    dob: summary.dob ?? previous?.dob ?? '',
    medicaidId: summary.medicaid_id ?? previous?.medicaidId ?? '',
    payer: previous?.payer ?? '',
    paWeeklyCap: previous?.paWeeklyCap ?? 0,
    paHoursLogged: previous?.paHoursLogged ?? 0,
    supervisoryDays,
    supervisoryStatus: deriveSupervisoryStatus(supervisoryDays),
    primaryIcd10: previous?.primaryIcd10 ?? '',
    conditions: previous?.conditions ?? [],
    inquiry:
      previous?.inquiry ??
      `How is ${firstWord(name)} doing today? Note any change in mobility, appetite, comfort, or skin condition since the last visit.`,
    supervisingRN: summary.assigned_rn ?? previous?.supervisingRN ?? '',
    assignedPCW: summary.assigned_pcw ?? previous?.assignedPCW ?? '',
    dnrStatus: previous?.dnrStatus ?? false,
    activeAlerts: previous?.activeAlerts ?? [],
    vitals: previous?.vitals ?? { bp: '—', hr: 0, spo2: 0 },
    nextVisit: previous?.nextVisit ?? 'No scheduled EVV visit on file',
  };
}

function enrichClient(
  base: ClientRecord,
  chart: ApiClientChart,
  carePlan: ApiCarePlan | null,
  shifts: ApiEvvShift[],
  portal: ApiClientPortalView | null,
): ClientRecord {
  const diagnoses = chart.diagnoses ?? portal?.diagnoses ?? [];
  const conditions = diagnoses.map((d) =>
    d.code ? `${d.desc} (${d.code})` : d.desc,
  );
  const medications = chart.medications ?? portal?.medications ?? [];
  const alerts = medications
    .filter((med) => Boolean(med.alert))
    .map((med) => `${med.name}: ${med.alert}`);
  if (base.supervisoryDays > 60) {
    alerts.push(
      `OVERDUE: Wis. DHS 105.17 60-Day RN Supervisory Visit at Day ${base.supervisoryDays} (audit risk)`,
    );
  }

  const visits = shifts.length > 0 ? shifts : portal?.recent_visits ?? [];
  const weeklyHours = hoursThisWeek(visits);
  const paWeeklyCap = carePlan?.weekly_hours ?? base.paWeeklyCap;
  const primary = diagnoses[0];

  return {
    ...base,
    name: chart.name || base.name,
    shortName: firstWord(chart.name || base.name),
    dob: chart.dob ?? base.dob,
    medicaidId: chart.medicaid_id ?? base.medicaidId,
    payer: chart.payer_name ?? portal?.payer_name ?? base.payer,
    paWeeklyCap,
    paHoursLogged: weeklyHours > 0 ? weeklyHours : base.paHoursLogged,
    primaryIcd10: primary
      ? `${primary.code} (${primary.desc})`
      : base.primaryIcd10,
    conditions: conditions.length > 0 ? conditions : base.conditions,
    supervisingRN:
      chart.assigned_rn ?? carePlan?.supervising_rn ?? base.supervisingRN,
    assignedPCW: chart.assigned_pcw ?? base.assignedPCW,
    activeAlerts: alerts.length > 0 ? alerts : base.activeAlerts,
    vitals: mapVitals(chart.vitals ?? portal?.vitals, base.vitals),
    nextVisit: pickNextVisit(visits) ?? base.nextVisit,
  };
}

export interface ClinicalClientsState {
  clients: ClientRecord[];
  source: ClinicalDataSource;
  lastSyncedAt: string | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useClinicalClients(
  activeClientId: string,
  clientFamily: boolean,
): ClinicalClientsState {
  const [state, setState] = useState<{
    clients: ClientRecord[];
    source: ClinicalDataSource;
    lastSyncedAt: string | null;
  }>(() => {
    const cached = readCache();
    if (cached) {
      return { clients: cached.clients, source: 'cached', lastSyncedAt: cached.savedAt };
    }
    return {
      clients: OFFLINE_FALLBACK_CLIENTS,
      source: 'offline',
      lastSyncedAt: null,
    };
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const roster = await listClients();
      const rnRoster = await getRnAssignedClients().catch(() => null);
      const rnById = new Map<string, ApiRnAssignedClient>(
        (rnRoster?.assigned_clients ?? []).map((client) => [client.id, client]),
      );
      const summaries = roster.clients ?? [];
      if (summaries.length === 0) {
        throw new Error('The clinical API returned an empty client roster.');
      }
      setState((prev) => {
        const previousById = new Map(prev.clients.map((client) => [client.id, client]));
        const clients = summaries.map((summary) =>
          summaryToClientRecord(summary, rnById.get(summary.id), previousById.get(summary.id)),
        );
        const savedAt = new Date().toISOString();
        writeCache(clients, savedAt);
        return { clients, source: 'live', lastSyncedAt: savedAt };
      });
    } catch (err) {
      // Keep cached/offline roster; the header badge tells the user which.
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Pull the active client's real chart, care plan, EVV visits and (for the
  // client/family role) portal view, then merge them into the roster entry.
  useEffect(() => {
    if (!activeClientId) return;
    let cancelled = false;
    (async () => {
      const [chart, carePlan, shifts, portal] = await Promise.all([
        getClientChart(activeClientId).catch(() => null),
        getPcwCarePlan(activeClientId).catch(() => null),
        listEvvShifts({ clientId: activeClientId }).catch(() => null),
        clientFamily
          ? getClientPortalView(activeClientId).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (cancelled || (!chart && !carePlan && !shifts && !portal)) return;
      setState((prev) => {
        const clients = prev.clients.map((client) =>
          client.id === activeClientId
            ? enrichClient(
                client,
                chart ?? { id: client.id, name: client.name },
                carePlan,
                shifts?.shifts ?? [],
                portal,
              )
            : client,
        );
        if (prev.source === 'live') {
          writeCache(clients, prev.lastSyncedAt ?? new Date().toISOString());
        }
        return { ...prev, clients };
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [activeClientId, clientFamily]);

  return {
    clients: state.clients,
    source: state.source,
    lastSyncedAt: state.lastSyncedAt,
    loading,
    error,
    refresh,
  };
}

/** Client scope the client/family role is locked to for the current roster. */
export function getFamilyLockedClientId(clients: ClientRecord[]): string {
  if (clients.some((client) => client.id === CLIENT_FAMILY_LOCKED_ID)) {
    return CLIENT_FAMILY_LOCKED_ID;
  }
  return clients[0]?.id ?? CLIENT_FAMILY_LOCKED_ID;
}