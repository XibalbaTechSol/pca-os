import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  CloudOff,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  getPcwShifts,
  type ApiAuthUser,
  type ApiEvvShift,
} from '../services/clinicalApi';
import { submitEvvClockIn, submitEvvClockOut } from '../services/mutations';

interface PcwEvvCardProps {
  caregiver: ApiAuthUser;
  clientId: string;
  clientName: string;
}

type NoticeTone = 'ok' | 'pending' | 'error';

interface Notice {
  tone: NoticeTone;
  text: string;
}

const NOTICE_STYLES: Record<NoticeTone, string> = {
  ok: 'bg-[#ECFDF3] text-[#027A48] border-[#A6F4C5]',
  pending: 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]',
  error: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
};

function formatShiftTime(value: string | undefined | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

/** Real device location; EVV punches are refused when location is unavailable. */
function currentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('GPS is unavailable on this device. EVV clock-in requires a location fix.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      (error) =>
        reject(
          new Error(
            `Location permission is required for EVV (${error.message || 'permission denied'}).`,
          ),
        ),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

/**
 * PCW EVV punches for the signed-in caregiver. The caregiver id/name come from
 * GET /api/auth/me, never from a hardcoded demo persona, and punches go through
 * the offline queue so an unreachable API shows PENDING instead of a fake success.
 */
export function PcwEvvCard({ caregiver, clientId, clientName }: PcwEvvCardProps) {
  const [shifts, setShifts] = useState<ApiEvvShift[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeShiftId, setActiveShiftId] = useState<string | null>(null);
  const [clockOutQueued, setClockOutQueued] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const response = await getPcwShifts(caregiver.name);
      setShifts(response.shifts ?? []);
    } catch (error) {
      setShifts(null);
      setLoadError(error instanceof Error ? error.message : String(error));
    }
  }, [caregiver.name]);

  useEffect(() => {
    void load();
  }, [load]);

  const openShiftId =
    activeShiftId ?? shifts?.find((shift) => shift.status === 'ACTIVE')?.id ?? null;

  const handleClockIn = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const position = await currentPosition();
      const result = await submitEvvClockIn({
        client_id: clientId,
        caregiver_id: caregiver.id,
        caregiver_name: caregiver.name,
        lat: position.lat,
        lng: position.lng,
        service_code: 'T1019',
        verification_method: 'Mobile GPS',
      });
      if (result.status === 'SENT' && result.value) {
        setActiveShiftId(result.value.id);
        setNotice({
          tone: 'ok',
          text: `Clocked in as ${caregiver.name} · ${result.value.geofence_status ?? 'location recorded'}.`,
        });
        void load();
      } else {
        setNotice({
          tone: 'pending',
          text: 'Clock-in queued offline (PENDING). It is not synced; clock-out stays locked until it is.',
        });
      }
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };

  const handleClockOut = async () => {
    if (!openShiftId || clockOutQueued) return;
    setBusy(true);
    setNotice(null);
    try {
      const position = await currentPosition();
      const result = await submitEvvClockOut({
        shift_id: openShiftId,
        lat: position.lat,
        lng: position.lng,
        adls_completed: ['Bathing', 'Dressing', 'Transfer', 'Medication Prompt'],
        notes: 'Shift completed from caregiver kiosk.',
        client_verified: true,
      });
      if (result.status === 'SENT' && result.value) {
        setActiveShiftId(null);
        setNotice({
          tone: 'ok',
          text: `Clocked out · ${result.value.duration_minutes} min / ${result.value.units_billed} units · EHR note ${result.value.ehr_note_id}.`,
        });
        void load();
      } else {
        setClockOutQueued(true);
        setNotice({
          tone: 'pending',
          text: 'Clock-out queued offline (PENDING). It is not synced yet; check the offline queue.',
        });
      }
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white border border-[#EAECF0] rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#101828]">EVV Shift Punch</h2>
            <p className="text-[11px] text-[#667085] truncate">
              Operating as {caregiver.name} · {caregiver.email} · {clientName} ({clientId})
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border border-[#D1E9FF] bg-[#EFF8FF] text-[#175CD3]">
          <ShieldCheck className="w-3 h-3" /> Session identity
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void handleClockIn()}
          disabled={busy}
          className="h-10 rounded-lg bg-[#1570EF] hover:bg-[#2E90FA] disabled:bg-[#F2F4F7] disabled:text-[#98A2B3] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
          Clock In
        </button>
        <button
          type="button"
          onClick={() => void handleClockOut()}
          disabled={busy || !openShiftId || clockOutQueued}
          className="h-10 rounded-lg bg-white hover:bg-[#F9FAFB] disabled:bg-[#F2F4F7] disabled:text-[#98A2B3] text-[#344054] border border-[#D0D5DD] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          {clockOutQueued ? 'Clock-out pending sync' : 'Clock Out'}
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-lg border px-3 py-2 text-[11px] ${NOTICE_STYLES[notice.tone]}`}
        >
          {notice.text}
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] text-[#475467]">
          <span className="font-semibold uppercase tracking-wider">My field shifts</span>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1 text-[#1570EF] hover:text-[#175CD3] font-medium"
          >
            <RefreshCw className="w-3 h-3" /> Refresh
          </button>
        </div>

        {loadError ? (
          <div className="rounded-lg border border-[#FEDF89] bg-[#FFFAEB] px-3 py-2 text-[11px] text-[#B54708] flex items-start gap-2">
            <CloudOff className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span className="break-words">Shift list unavailable: {loadError}</span>
          </div>
        ) : shifts === null ? (
          <div className="text-[11px] text-[#667085]">Loading shifts…</div>
        ) : shifts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#D0D5DD] px-3 py-3 text-[11px] text-[#667085]">
            No EVV shifts are on file for this caregiver yet.
          </div>
        ) : (
          <ul className="space-y-1.5">
            {shifts.slice(0, 5).map((shift) => (
              <li
                key={shift.id}
                className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-medium text-[#101828] truncate">
                    {shift.client_name} · {shift.shift_id ?? shift.id}
                  </div>
                  <div className="text-[#667085] flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3" /> {formatShiftTime(shift.start_time)}
                    {shift.end_time ? ` → ${formatShiftTime(shift.end_time)}` : ' → open'}
                  </div>
                </div>
                <span
                  className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${
                    shift.status === 'ACTIVE'
                      ? 'bg-[#EFF8FF] text-[#175CD3] border-[#D1E9FF]'
                      : 'bg-[#ECFDF3] text-[#027A48] border-[#A6F4C5]'
                  }`}
                >
                  {shift.status ?? 'UNKNOWN'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!openShiftId && shifts && shifts.length > 0 && (
        <div className="text-[11px] text-[#667085] flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-[#F79009]" />
          Clock Out enables after a successful Clock In (or an active shift appears).
        </div>
      )}
    </section>
  );
}
