import React, { useState } from 'react';
import { Activity, Heart, Droplets, Thermometer, Check } from 'lucide-react';
import { VitalRecord } from '../types/clinical';

interface VitalsQuickLogProps {
  onLogVitals: (record: VitalRecord) => void;
  disabled?: boolean;
}

export const VitalsQuickLog: React.FC<VitalsQuickLogProps> = ({ onLogVitals, disabled }) => {
  const [systolic, setSystolic] = useState<number>(124);
  const [diastolic, setDiastolic] = useState<number>(78);
  const [heartRate, setHeartRate] = useState<number>(72);
  const [bloodGlucose, setBloodGlucose] = useState<number>(105);
  const [spo2, setSpo2] = useState<number>(98);
  const [loggedNotification, setLoggedNotification] = useState<boolean>(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled) return;

    onLogVitals({
      systolic,
      diastolic,
      heartRate,
      bloodGlucose,
      spo2,
      timestamp: new Date().toISOString(),
    });

    setLoggedNotification(true);
    setTimeout(() => setLoggedNotification(false), 2500);
  };

  return (
    <section className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-6 backdrop-blur-sm shadow-xl">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-400 border border-teal-500/20">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">Record Vital Signs</h2>
            <p className="text-xs text-slate-400">Validated against physiological boundaries</p>
          </div>
        </div>
        {loggedNotification && (
          <span className="flex items-center gap-1.5 text-xs text-emerald-400 font-semibold bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded-full animate-fade-in">
            <Check className="w-3.5 h-3.5" /> Logged & Signed
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {/* Blood Pressure */}
          <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-700/50">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold mb-2">
              <Heart className="w-4 h-4 text-rose-400" />
              <span>Blood Pressure</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="60"
                max="240"
                value={systolic}
                disabled={disabled}
                onChange={(e) => setSystolic(Number(e.target.value))}
                className="w-16 bg-slate-800 text-white font-mono font-bold text-lg text-center rounded-lg p-2 border border-slate-600 focus:outline-none focus:border-teal-500"
              />
              <span className="text-slate-500 font-bold">/</span>
              <input
                type="number"
                min="40"
                max="140"
                value={diastolic}
                disabled={disabled}
                onChange={(e) => setDiastolic(Number(e.target.value))}
                className="w-16 bg-slate-800 text-white font-mono font-bold text-lg text-center rounded-lg p-2 border border-slate-600 focus:outline-none focus:border-teal-500"
              />
            </div>
            <span className="text-[11px] text-slate-500 mt-1 block">mmHg</span>
          </div>

          {/* Heart Rate */}
          <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-700/50">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold mb-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <span>Pulse / Rate</span>
            </div>
            <input
              type="number"
              min="40"
              max="200"
              value={heartRate}
              disabled={disabled}
              onChange={(e) => setHeartRate(Number(e.target.value))}
              className="w-20 bg-slate-800 text-white font-mono font-bold text-lg text-center rounded-lg p-2 border border-slate-600 focus:outline-none focus:border-teal-500"
            />
            <span className="text-[11px] text-slate-500 mt-1 block">BPM</span>
          </div>

          {/* Blood Glucose */}
          <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-700/50">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold mb-2">
              <Droplets className="w-4 h-4 text-amber-400" />
              <span>Blood Glucose</span>
            </div>
            <input
              type="number"
              min="30"
              max="500"
              value={bloodGlucose}
              disabled={disabled}
              onChange={(e) => setBloodGlucose(Number(e.target.value))}
              className="w-20 bg-slate-800 text-white font-mono font-bold text-lg text-center rounded-lg p-2 border border-slate-600 focus:outline-none focus:border-teal-500"
            />
            <span className="text-[11px] text-slate-500 mt-1 block">mg/dL</span>
          </div>

          {/* Oxygen Saturation */}
          <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-700/50">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold mb-2">
              <Thermometer className="w-4 h-4 text-cyan-400" />
              <span>Oxygen (SpO2)</span>
            </div>
            <input
              type="number"
              min="70"
              max="100"
              value={spo2}
              disabled={disabled}
              onChange={(e) => setSpo2(Number(e.target.value))}
              className="w-20 bg-slate-800 text-white font-mono font-bold text-lg text-center rounded-lg p-2 border border-slate-600 focus:outline-none focus:border-teal-500"
            />
            <span className="text-[11px] text-slate-500 mt-1 block">%</span>
          </div>
        </div>

        <button
          type="submit"
          disabled={disabled}
          className={`w-full py-4 rounded-xl font-bold text-base tracking-wide flex items-center justify-center gap-2 shadow-lg transition-all ${
            disabled
              ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
              : 'bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white shadow-teal-900/30'
          }`}
        >
          <Activity className="w-5 h-5" />
          <span>Save Vitals to Encrypted Chart</span>
        </button>
      </form>
    </section>
  );
};
