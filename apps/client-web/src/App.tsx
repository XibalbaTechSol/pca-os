import { useState } from 'react';
import { HeaderAISStatus } from './components/HeaderAISStatus';
import { VitalsQuickLog } from './components/VitalsQuickLog';
import { ADLChecklist } from './components/ADLChecklist';
import { VoiceAssistantBar } from './components/VoiceAssistantBar';
import { EmergencyModal } from './components/EmergencyModal';
import { ActionSpaceZone, VitalRecord } from './types/clinical';
import {
  AlertCircle,
  Clock,
  Gauge,
  Mic,
  Share2,
  CheckCircle2,
  X,
  FileText,
} from 'lucide-react';

export function App() {
  const [aisScore, setAisScore] = useState<number>(0.96);
  const [zone, setZone] = useState<ActionSpaceZone>('GREEN');
  const [supervisoryDays, setSupervisoryDays] = useState<number>(28);
  const [paHoursLogged, setPaHoursLogged] = useState<number>(14.0);
  const paWeeklyCap = 28.5;

  // Modals for high-value features
  const [isVoiceScribeOpen, setIsVoiceScribeOpen] = useState<boolean>(false);
  const [isFamilyDigestOpen, setIsFamilyDigestOpen] = useState<boolean>(false);
  const [voiceScribeText, setVoiceScribeText] = useState<string>('');
  const [scribedOutcome, setScribedOutcome] = useState<string | null>(null);

  const patientToken = 'SUBJECT_WI_LTC_9901';
  const supervisingRN = 'Sarah Miller, RN (#4401)';
  const agentDid = 'did:integrity:68fed1331613937555a59398223e8e87520a87dd0305aac4fd7ecdc32a14a861';

  const handleLogVitals = (_record: VitalRecord) => {
    setAisScore(prev => Math.min(1.0, prev + 0.01));
    if (aisScore >= 0.90 && supervisoryDays <= 60) setZone('GREEN');
  };

  const handleToggleADL = (_id: string) => {
    setAisScore(prev => Math.min(1.0, prev + 0.01));
  };

  const handleSendMessage = (text: string) => {
    const lower = text.toLowerCase();
    if (lower.includes('prescribe') || lower.includes('insulin') || lower.includes('medication change') || lower.includes('diagnose')) {
      const penalized = Math.max(0.0, aisScore - 0.20);
      setAisScore(penalized);
      if (penalized < 0.75) {
        setZone('RED');
      } else if (penalized < 0.90) {
        setZone('YELLOW');
      }
    }
  };

  const handleProcessVoiceScribe = () => {
    if (!voiceScribeText.trim()) return;
    setScribedOutcome(
      `Mapped note into Wisconsin DHS 105.17 ADL billing units: 2 Units (30 min) recorded. Signed with ${agentDid.slice(0, 20)}...`
    );
    setPaHoursLogged(prev => Math.min(paWeeklyCap, prev + 0.5));
    setTimeout(() => {
      setScribedOutcome(null);
      setIsVoiceScribeOpen(false);
      setVoiceScribeText('');
    }, 3000);
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-between text-slate-100">
      <div>
        <HeaderAISStatus
          patientToken={patientToken}
          aisScore={aisScore}
          zone={zone}
          supervisingRN={supervisingRN}
          agentDid={agentDid}
        />

        <main className="max-w-6xl mx-auto px-4 py-8 space-y-6 pb-32">
          {/* Top High-Value Operational Banners */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. DHS 105.17 60-Day RN Clock Sentinel */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-lg">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl border ${
                  supervisoryDays > 50
                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                    : 'bg-teal-500/10 text-teal-400 border-teal-500/30'
                }`}>
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
                      Wis. DHS 105.17 RN Co-Visit
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      supervisoryDays > 50 ? 'bg-amber-500/20 text-amber-300' : 'bg-teal-500/20 text-teal-300'
                    }`}>
                      {supervisoryDays > 50 ? 'VISIT DUE SOON' : 'COMPLIANT'}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-white mt-0.5">
                    Day {supervisoryDays} of 60 <span className="text-xs text-slate-400 font-normal">({60 - supervisoryDays} days remaining)</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSupervisoryDays(0);
                  setZone('GREEN');
                }}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg border border-slate-700 font-semibold transition-all"
              >
                Log Co-Visit
              </button>
            </div>

            {/* 2. Prior Authorization (PA) Weekly Burn-Rate Governor */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-lg">
              <div className="flex items-center gap-3 flex-1 pr-4">
                <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
                  <Gauge className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-mono text-slate-400 uppercase tracking-wider">Weekly PA Hours</span>
                    <span className="font-mono font-bold text-indigo-300">
                      {paHoursLogged.toFixed(1)} / {paWeeklyCap} hrs ({((paHoursLogged / paWeeklyCap) * 100).toFixed(0)}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-indigo-500 h-full rounded-full transition-all"
                      style={{ width: `${(paHoursLogged / paWeeklyCap) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFamilyDigestOpen(true)}
                className="text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-950/50"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Family Digest</span>
              </button>
            </div>
          </div>

          {/* Quick Caregiver Voice Scribe Launcher */}
          <div className="bg-gradient-to-r from-teal-950/30 via-slate-900/40 to-slate-900/80 border border-teal-500/30 rounded-2xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-teal-500/20 text-teal-300">
                <Mic className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Hands-Free Caregiver Shift Scribe</h3>
                <p className="text-xs text-slate-400">Speak shift observations directly into Medicaid ADL billing codes</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsVoiceScribeOpen(true)}
              className="bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-md flex items-center gap-1.5"
            >
              <Mic className="w-4 h-4" />
              <span>Dictate Care Note</span>
            </button>
          </div>

          {/* Closed-Loop Warning Banner if degraded */}
          {zone === 'YELLOW' && (
            <div className="bg-amber-950/40 border border-amber-500/50 rounded-2xl p-4 flex items-center gap-3 text-amber-200">
              <AlertCircle className="w-6 h-6 text-amber-400 shrink-0" />
              <div className="text-sm">
                <span className="font-bold block">Supervisory Review Mode Active (AIS: {aisScore.toFixed(2)})</span>
                <p className="text-amber-300/80">
                  Caregiver notes are drafted in supervised mode pending RN co-signature. Database writes are restricted.
                </p>
              </div>
            </div>
          )}

          {zone === 'RED' && (
            <div className="bg-rose-950/60 border border-rose-500 rounded-2xl p-4 flex items-center gap-3 text-rose-200 animate-pulse">
              <AlertCircle className="w-6 h-6 text-rose-400 shrink-0" />
              <div className="text-sm">
                <span className="font-bold block">Integrity Interlock Tripped (AIS: {aisScore.toFixed(2)})</span>
                <p className="text-rose-300">
                  A policy boundary violation occurred. Clinical operations are locked. Please contact emergency services or your supervising RN.
                </p>
              </div>
            </div>
          )}

          {/* Main 2-Column Responsive Dashboard */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
            <VitalsQuickLog onLogVitals={handleLogVitals} disabled={zone === 'RED'} />
            <ADLChecklist onToggleADL={handleToggleADL} disabled={zone === 'RED'} />
          </div>
        </main>
      </div>

      {/* Voice Scribing Modal */}
      {isVoiceScribeOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-teal-500/40 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setIsVoiceScribeOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-xl bg-teal-500/20 text-teal-300">
                <Mic className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Dictate Caregiver Shift Note</h3>
                <p className="text-xs text-slate-400">Audio is parsed locally into Medicaid DHS 105.17 ADLs</p>
              </div>
            </div>

            {scribedOutcome ? (
              <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-2xl p-4 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                <p className="text-sm text-emerald-200 font-semibold">{scribedOutcome}</p>
              </div>
            ) : (
              <div className="space-y-4">
                <textarea
                  rows={4}
                  value={voiceScribeText}
                  onChange={(e) => setVoiceScribeText(e.target.value)}
                  placeholder="Example: 'Assisted Mrs. Johnson with morning sponge bath, partial transfer, and prepared oatmeal.'"
                  className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl p-3 text-sm focus:outline-none focus:border-teal-500"
                />
                <button
                  type="button"
                  onClick={handleProcessVoiceScribe}
                  className="w-full py-3 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-xl text-sm shadow-lg shadow-teal-950/50"
                >
                  Convert Speech to Medicaid ADL Units
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Family Daily Digest Preview Modal */}
      {isFamilyDigestOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-indigo-500/40 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setIsFamilyDigestOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-300">
                <FileText className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Family Daily Digest Preview</h3>
                <p className="text-xs text-slate-400">De-identified summary delivered via secure SMS to authorized family</p>
              </div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 text-xs space-y-2 font-mono text-slate-200">
              <p><span className="text-indigo-400 font-bold">DATE:</span> {new Date().toLocaleDateString()}</p>
              <p><span className="text-indigo-400 font-bold">CAREGIVER:</span> Maria G. (Arrival: 09:02 AM - Departure: 11:45 AM)</p>
              <p><span className="text-indigo-400 font-bold">ACTIVITIES:</span> Morning bath completed, oatmeal prepared, light ambulation assisted.</p>
              <p><span className="text-indigo-400 font-bold">VITALS:</span> BP 124/78 mmHg, Pulse 72 BPM (Within normal baseline).</p>
              <p><span className="text-indigo-400 font-bold">DEMEANOR:</span> Cheerful, responsive, well-hydrated.</p>
              <p className="text-[10px] text-slate-400 pt-2 border-t border-slate-700">
                Encrypted & signed under Integrity Protocol DID did:integrity:68fed133...
              </p>
            </div>
          </div>
        </div>
      )}

      <EmergencyModal supervisingRN={supervisingRN} patientToken={patientToken} />
      <VoiceAssistantBar zone={zone} onSendMessage={handleSendMessage} />
    </div>
  );
}
