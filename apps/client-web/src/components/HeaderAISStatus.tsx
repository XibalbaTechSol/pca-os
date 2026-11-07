import React from 'react';
import { ShieldCheck, AlertTriangle, ShieldAlert, KeyRound } from 'lucide-react';
import { ActionSpaceZone } from '../types/clinical';

interface HeaderAISStatusProps {
  patientToken: string;
  aisScore: number;
  zone: ActionSpaceZone;
  supervisingRN: string;
  agentDid: string;
}

export const HeaderAISStatus: React.FC<HeaderAISStatusProps> = ({
  patientToken,
  aisScore,
  zone,
  supervisingRN,
  agentDid,
}) => {
  const getBadgeStyle = () => {
    switch (zone) {
      case 'GREEN':
        return {
          bg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
          dot: 'bg-emerald-400 shadow-emerald-400/50 shadow-md animate-pulse',
          icon: <ShieldCheck className="w-5 h-5 text-emerald-400" />,
          label: 'NOMINAL AUTONOMY',
        };
      case 'YELLOW':
        return {
          bg: 'bg-amber-500/10 border-amber-500/30 text-amber-400',
          dot: 'bg-amber-400 shadow-amber-400/50 shadow-md',
          icon: <AlertTriangle className="w-5 h-5 text-amber-400" />,
          label: 'SUPERVISED (RN CO-SIGN REQUIRED)',
        };
      case 'RED':
        return {
          bg: 'bg-rose-500/10 border-rose-500/30 text-rose-400',
          dot: 'bg-rose-400 shadow-rose-400/50 shadow-md animate-ping',
          icon: <ShieldAlert className="w-5 h-5 text-rose-400" />,
          label: 'INTERLOCK TRIPPED (EMERGENCY ONLY)',
        };
    }
  };

  const badge = getBadgeStyle();

  return (
    <header className="w-full bg-slate-900/90 border-b border-slate-800 px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-4 backdrop-blur-md">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center font-bold text-white text-xl shadow-lg shadow-teal-900/30">
          NR
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-white">Nurse Rachel</h1>
            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
              v1.0-kiosk
            </span>
          </div>
          <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5 font-mono">
            <KeyRound className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-slate-300 font-semibold">{patientToken}</span> · RN: {supervisingRN}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4 flex-wrap justify-end">
        {/* Integrity Protocol Dynamic AIS Badge */}
        <div className={`flex items-center gap-2.5 px-3.5 py-1.5 rounded-lg border text-sm font-semibold ${badge.bg}`}>
          {badge.icon}
          <div className="flex items-center gap-2">
            <span className="font-mono tracking-tight font-bold">AIS {aisScore.toFixed(2)}</span>
            <span className="text-xs uppercase tracking-wider font-semibold opacity-90 hidden sm:inline">
              · {badge.label}
            </span>
          </div>
          <span className={`w-2.5 h-2.5 rounded-full ${badge.dot}`} />
        </div>

        {/* Cryptographic Boundary DID */}
        <div className="hidden lg:flex items-center gap-1.5 text-xs text-slate-500 font-mono bg-slate-950/60 px-3 py-1.5 rounded border border-slate-800">
          <span>DID:</span>
          <span className="text-slate-400 truncate max-w-[130px]">{agentDid}</span>
        </div>
      </div>
    </header>
  );
};
