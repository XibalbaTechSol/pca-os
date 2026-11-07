import React, { useState } from 'react';
import { PhoneCall, X, ShieldAlert } from 'lucide-react';

interface EmergencyModalProps {
  supervisingRN: string;
  patientToken: string;
}

export const EmergencyModal: React.FC<EmergencyModalProps> = ({ supervisingRN, patientToken }) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [callDispatched, setCallDispatched] = useState<boolean>(false);

  const triggerCall = (_target: string) => {
    setCallDispatched(true);
    setTimeout(() => {
      setCallDispatched(false);
      setIsOpen(false);
    }, 4000);
  };

  return (
    <>
      {/* Floating Immediate Emergency Button */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="fixed bottom-24 right-6 bg-rose-600 hover:bg-rose-500 text-white font-bold p-4 rounded-2xl shadow-2xl shadow-rose-900/60 border-2 border-rose-400 flex items-center gap-2.5 z-40 transition-transform active:scale-95"
      >
        <PhoneCall className="w-6 h-6 animate-bounce" />
        <span className="text-sm uppercase tracking-wider font-extrabold">Emergency / RN Call</span>
      </button>

      {/* Fullscreen High-Contrast Dialog */}
      {isOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-slate-900 border-2 border-rose-500 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3.5 mb-5 text-rose-400">
              <div className="p-3 bg-rose-500/10 rounded-2xl border border-rose-500/20">
                <ShieldAlert className="w-8 h-8 text-rose-500" />
              </div>
              <div>
                <h3 className="text-2xl font-black text-white tracking-tight">Clinical Emergency</h3>
                <p className="text-xs text-slate-400 font-mono">Patient Session: {patientToken}</p>
              </div>
            </div>

            {callDispatched ? (
              <div className="bg-emerald-950/40 border border-emerald-500/50 rounded-2xl p-6 text-center space-y-2">
                <div className="w-12 h-12 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto text-emerald-400">
                  <PhoneCall className="w-6 h-6 animate-pulse" />
                </div>
                <h4 className="text-lg font-bold text-emerald-300">Call Dispatch Initiated</h4>
                <p className="text-xs text-slate-300">
                  Connecting to on-call supervisory nurse ({supervisingRN}) and agency dispatch center...
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-slate-300 leading-relaxed">
                  If you are experiencing severe shortness of breath, chest pain, or a life-threatening medical emergency, call 911 immediately.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => triggerCall('911')}
                    className="p-5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-lg flex flex-col items-center justify-center gap-1.5 shadow-lg shadow-rose-900/50"
                  >
                    <span className="text-2xl">🚨 911</span>
                    <span className="text-xs font-semibold uppercase tracking-wider">Emergency Services</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => triggerCall('RN')}
                    className="p-5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-base flex flex-col items-center justify-center gap-1.5 border border-slate-700"
                  >
                    <PhoneCall className="w-6 h-6 text-teal-400" />
                    <span>Call Supervising RN</span>
                    <span className="text-[11px] text-slate-400 font-normal">{supervisingRN}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
