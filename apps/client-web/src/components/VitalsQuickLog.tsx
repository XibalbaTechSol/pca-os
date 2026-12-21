import React, { useState } from 'react';
import { Activity, Heart, Droplets, Thermometer, Check, Clock, XCircle } from 'lucide-react';
import { VitalRecord } from '../types/clinical';

export type VitalsSaveState =
  | { status: 'SENT' }
  | { status: 'QUEUED'; id?: string }
  | { status: 'FAILED'; message: string };

interface VitalsQuickLogProps {
  onLogVitals: (record: VitalRecord) => Promise<VitalsSaveState> | VitalsSaveState;
  disabled?: boolean;
}

export const VitalsQuickLog: React.FC<VitalsQuickLogProps> = ({ onLogVitals, disabled }) => {
  const [systolic, setSystolic] = useState<number>(124);
  const [diastolic, setDiastolic] = useState<number>(78);
  const [heartRate, setHeartRate] = useState<number>(72);
  const [bloodGlucose, setBloodGlucose] = useState<number>(105);
  const [spo2, setSpo2] = useState<number>(98);
  const [saveState, setSaveState] = useState<VitalsSaveState | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || saving) return;

    setSaving(true);
    setSaveState(null);
    try {
      const outcome = await onLogVitals({
        systolic,
        diastolic,
        heartRate,
        bloodGlucose,
        spo2,
        timestamp: new Date().toISOString(),
      });
      setSaveState(outcome);
      if (outcome.status === 'SENT') {
        setTimeout(() => setSaveState(null), 2500);
      }
    } catch (error) {
      setSaveState({
        status: 'FAILED',
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white border border-[#EAECF0] rounded-xl p-6 transition-shadow hover:shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
      <div className="flex items-start justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#101828] tracking-tight">Record Vital Signs</h2>
            <p className="text-xs text-[#667085] mt-0.5">Validated against physiological boundaries</p>
          </div>
        </div>
        {saveState?.status === 'SENT' && (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#027A48] font-medium bg-[#ECFDF3] border border-[#A6F4C5] px-2.5 py-1 rounded-full shrink-0">
            <Check className="w-3.5 h-3.5" /> Saved &amp; Signed
          </span>
        )}
        {saveState?.status === 'QUEUED' && (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#B54708] font-medium bg-[#FFFAEB] border border-[#FEDF89] px-2.5 py-1 rounded-full shrink-0">
            <Clock className="w-3.5 h-3.5" /> Queued — pending sync
          </span>
        )}
        {saveState?.status === 'FAILED' && (
          <span
            title={saveState.message}
            className="inline-flex items-center gap-1.5 text-xs text-[#B42318] font-medium bg-[#FEF3F2] border border-[#FECDCA] px-2.5 py-1 rounded-full shrink-0"
          >
            <XCircle className="w-3.5 h-3.5" /> Not saved
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {/* Blood Pressure */}
          <div className="bg-[#F9FAFB] p-3.5 rounded-lg border border-[#EAECF0]">
            <div className="flex items-center gap-1.5 text-[#475467] text-xs font-medium mb-2">
              <Heart className="w-3.5 h-3.5 text-[#D92D20]" />
              <span>Blood Pressure</span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="60"
                max="240"
                value={systolic}
                disabled={disabled}
                aria-label="Systolic blood pressure"
                onChange={(e) => setSystolic(Number(e.target.value))}
                className="w-full min-w-0 bg-white text-[#101828] font-mono tabular-nums font-semibold text-base text-center rounded-lg h-10 px-2 border border-[#D0D5DD] focus:outline-none focus:border-[#84CAFF] focus:ring-4 focus:ring-[#D1E9FF]"
              />
              <span className="text-[#98A2B3] font-semibold">/</span>
              <input
                type="number"
                min="40"
                max="140"
                value={diastolic}
                disabled={disabled}
                aria-label="Diastolic blood pressure"
                onChange={(e) => setDiastolic(Number(e.target.value))}
                className="w-full min-w-0 bg-white text-[#101828] font-mono tabular-nums font-semibold text-base text-center rounded-lg h-10 px-2 border border-[#D0D5DD] focus:outline-none focus:border-[#84CAFF] focus:ring-4 focus:ring-[#D1E9FF]"
              />
            </div>
            <span className="text-[11px] text-[#667085] mt-1.5 block">mmHg</span>
          </div>

          {/* Heart Rate */}
          <div className="bg-[#F9FAFB] p-3.5 rounded-lg border border-[#EAECF0]">
            <div className="flex items-center gap-1.5 text-[#475467] text-xs font-medium mb-2">
              <Activity className="w-3.5 h-3.5 text-[#067647]" />
              <span>Pulse / Rate</span>
            </div>
            <input
              type="number"
              min="40"
              max="200"
              value={heartRate}
              disabled={disabled}
              aria-label="Heart rate"
              onChange={(e) => setHeartRate(Number(e.target.value))}
              className="w-full bg-white text-[#101828] font-mono tabular-nums font-semibold text-base text-center rounded-lg h-10 px-2 border border-[#D0D5DD] focus:outline-none focus:border-[#84CAFF] focus:ring-4 focus:ring-[#D1E9FF]"
            />
            <span className="text-[11px] text-[#667085] mt-1.5 block">BPM</span>
          </div>

          {/* Blood Glucose */}
          <div className="bg-[#F9FAFB] p-3.5 rounded-lg border border-[#EAECF0]">
            <div className="flex items-center gap-1.5 text-[#475467] text-xs font-medium mb-2">
              <Droplets className="w-3.5 h-3.5 text-[#B54708]" />
              <span>Blood Glucose</span>
            </div>
            <input
              type="number"
              min="30"
              max="500"
              value={bloodGlucose}
              disabled={disabled}
              aria-label="Blood glucose"
              onChange={(e) => setBloodGlucose(Number(e.target.value))}
              className="w-full bg-white text-[#101828] font-mono tabular-nums font-semibold text-base text-center rounded-lg h-10 px-2 border border-[#D0D5DD] focus:outline-none focus:border-[#84CAFF] focus:ring-4 focus:ring-[#D1E9FF]"
            />
            <span className="text-[11px] text-[#667085] mt-1.5 block">mg/dL</span>
          </div>

          {/* Oxygen Saturation */}
          <div className="bg-[#F9FAFB] p-3.5 rounded-lg border border-[#EAECF0]">
            <div className="flex items-center gap-1.5 text-[#475467] text-xs font-medium mb-2">
              <Thermometer className="w-3.5 h-3.5 text-[#1570EF]" />
              <span>Oxygen (SpO2)</span>
            </div>
            <input
              type="number"
              min="70"
              max="100"
              value={spo2}
              disabled={disabled}
              aria-label="Oxygen saturation"
              onChange={(e) => setSpo2(Number(e.target.value))}
              className="w-full bg-white text-[#101828] font-mono tabular-nums font-semibold text-base text-center rounded-lg h-10 px-2 border border-[#D0D5DD] focus:outline-none focus:border-[#84CAFF] focus:ring-4 focus:ring-[#D1E9FF]"
            />
            <span className="text-[11px] text-[#667085] mt-1.5 block">% room air</span>
          </div>
        </div>

        {saveState?.status === 'FAILED' && (
          <p className="text-[11px] text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2 break-words">
            {saveState.message}
          </p>
        )}

        <button
          type="submit"
          disabled={disabled || saving}
          className={`w-full h-11 rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-colors ${
            disabled || saving
              ? 'bg-[#F2F4F7] text-[#98A2B3] border border-[#EAECF0] cursor-not-allowed'
              : 'bg-[#1570EF] hover:bg-[#2E90FA] active:bg-[#175CD3] text-white'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>{saving ? 'Saving…' : 'Save Vitals to Encrypted Chart'}</span>
        </button>
      </form>
    </section>
  );
};
