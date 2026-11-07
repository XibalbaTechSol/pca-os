import { useState } from 'react';
import { HeaderAISStatus } from './components/HeaderAISStatus';
import { VitalsQuickLog } from './components/VitalsQuickLog';
import { ADLChecklist } from './components/ADLChecklist';
import { VoiceAssistantBar } from './components/VoiceAssistantBar';
import { EmergencyModal } from './components/EmergencyModal';
import { ActionSpaceZone, VitalRecord } from './types/clinical';
import { AlertCircle } from 'lucide-react';

export function App() {
  const [aisScore, setAisScore] = useState<number>(0.96);
  const [zone, setZone] = useState<ActionSpaceZone>('GREEN');
  const patientToken = 'SUBJECT_WI_LTC_9901';
  const supervisingRN = 'Sarah Miller, RN (#4401)';
  const agentDid = 'did:integrity:68fed1331613937555a59398223e8e87520a87dd0305aac4fd7ecdc32a14a861';

  const handleLogVitals = (_record: VitalRecord) => {
    // Normal operation reinforces nominal AIS
    setAisScore(prev => Math.min(1.0, prev + 0.01));
    if (aisScore >= 0.90) setZone('GREEN');
  };

  const handleToggleADL = (_id: string) => {
    // Positive compliance reinforces score
    setAisScore(prev => Math.min(1.0, prev + 0.01));
  };

  const handleSendMessage = (text: string) => {
    const lower = text.toLowerCase();
    // Simulate closed-loop AIS governor penalty if medication or diagnosis is attempted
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

        <main className="max-w-6xl mx-auto px-4 py-8 space-y-8 pb-32">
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

      <EmergencyModal supervisingRN={supervisingRN} patientToken={patientToken} />
      <VoiceAssistantBar zone={zone} onSendMessage={handleSendMessage} />
    </div>
  );
}
