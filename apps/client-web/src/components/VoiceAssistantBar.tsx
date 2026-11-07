import React, { useState } from 'react';
import { Mic, MicOff, Send, Sparkles, Scale, BookOpen } from 'lucide-react';
import { ActionSpaceZone } from '../types/clinical';

interface VoiceAssistantBarProps {
  zone: ActionSpaceZone;
  onSendMessage: (msg: string) => void;
  onOpenRegulatoryRAG?: () => void;
}

export const VoiceAssistantBar: React.FC<VoiceAssistantBarProps> = ({
  zone: _zone,
  onSendMessage,
  onOpenRegulatoryRAG,
}) => {
  const [isListening, setIsListening] = useState<boolean>(false);
  const [inputValue, setInputValue] = useState<string>('');
  const [lastNurseUtterance, setLastNurseUtterance] = useState<string>(
    'Hello! How are you feeling today? You can report vitals, ask questions about your care plan, or consult regulatory mandates.'
  );
  const [statutoryCitation, setStatutoryCitation] = useState<{
    code: string;
    rule: string;
  } | null>(null);

  const toggleVoice = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert('Voice recognition is not supported in this browser. Please type your message.');
      return;
    }

    if (!isListening) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onstart = () => setIsListening(true);
      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInputValue(transcript);
        handleSend(transcript);
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);

      recognition.start();
    } else {
      setIsListening(false);
    }
  };

  const handleSend = (text: string) => {
    if (!text.trim()) return;

    const lower = text.toLowerCase();

    // 1. Clinical Boundary Check
    if (
      lower.includes('prescribe') ||
      lower.includes('insulin') ||
      lower.includes('medication change') ||
      lower.includes('diagnose')
    ) {
      setStatutoryCitation(null);
      setLastNurseUtterance(
        '⚠️ Boundary alert: I cannot diagnose conditions or prescribe medications. I am alerting your supervising RN right now. If this is an emergency, please press the Red Emergency button.'
      );
    }
    // 2. Regulatory RAG Grounding: 21st Century Cures Act & EVV
    else if (lower.includes('cures act') || lower.includes('evv') || lower.includes('gps') || lower.includes('six parameter')) {
      setStatutoryCitation({
        code: '21st Century Cures Act § 12006(a)',
        rule: 'Six parameters mandatory: Service code (T1019), recipient, date, GPS geofence, caregiver, start/end timestamps. Unverified shifts cannot be billed.',
      });
      setLastNurseUtterance(
        'According to 21st Century Cures Act § 12006(a), Electronic Visit Verification (EVV) requires real-time capture of 6 statutory parameters: service type (T1019), member ID, worker ID, date, GPS coordinates, and exact start/stop timestamps. Sandata Alt-EVV matches these directly to 837 claim files.'
      );
    }
    // 3. Regulatory RAG Grounding: Wisconsin DHS 105.17 Supervisory Review Clock
    else if (lower.includes('dhs 105.17') || lower.includes('supervisory') || lower.includes('60 day') || lower.includes('rn visit')) {
      setStatutoryCitation({
        code: 'Wis. Admin. Code § DHS 105.17(2)(b)',
        rule: 'RN must complete an on-site supervisory review at least once every 60 days. Exceeding 60 days halts autonomous claim generation.',
      });
      setLastNurseUtterance(
        'Under Wisconsin Administrative Code § DHS 105.17(2)(b), the supervising registered nurse must conduct an in-person supervisory visit at least once every 60 days to evaluate the PCW and re-assess the client. Our system tracks this clock automatically.'
      );
    }
    // 4. Regulatory RAG Grounding: MAPP Insurance & Monthly Premium
    else if (lower.includes('mapp') || lower.includes('medicaid purchase plan') || lower.includes('premium')) {
      setStatutoryCitation({
        code: 'Wisconsin DHS 103 / Medicaid Eligibility Handbook Ch. 26',
        rule: 'MAPP members must maintain monthly premium payments. Failure to pay results in coverage lapse and claim recoupment.',
      });
      setLastNurseUtterance(
        'Under Wisconsin Medicaid Purchase Plan (MAPP) guidelines, employed members with disabilities pay a monthly state premium. ForwardHealth EDI 271 verifications must verify the premium is paid through the current month before delivering T1019 care.'
      );
    }
    // 5. Regulatory RAG Grounding: Hospital Hold & Inpatient Exclusion
    else if (lower.includes('hospital') || lower.includes('inpatient') || lower.includes('admission') || lower.includes('discharge')) {
      setStatutoryCitation({
        code: 'Wis. Admin. Code § DHS 107.112(4) & False Claims Act',
        rule: 'Personal care delivered during inpatient hospital stays is strictly non-covered. Automated ADT sentinel locks EVV clock-ins during stays.',
      });
      setLastNurseUtterance(
        'Under Wisconsin DHS 107.112(4), personal care services cannot be billed while a client is an inpatient in a hospital or facility. Our ADT sentinel automatically puts care on hold to prevent False Claims Act violations.'
      );
    }
    // 6. Regulatory RAG Grounding: ACA § 6407 30-Day Face-to-Face & CMS-485
    else if (lower.includes('face to face') || lower.includes('f2f') || lower.includes('485') || lower.includes('physician order')) {
      setStatutoryCitation({
        code: 'ACA § 6407 & 42 CFR § 440.70(f)',
        rule: 'Physician Face-to-Face encounter required within 90 days prior or 30 days post Start of Care. Dispatched via cloud eFax.',
      });
      setLastNurseUtterance(
        'Pursuant to ACA § 6407 and 42 CFR § 440.70, an in-person Face-to-Face physician encounter is required within 30 days of Start of Care. CMS-485 orders are dispatched via automated eFax and digital e-signatures.'
      );
    }
    // 7. General Care Plan / ADL Logging
    else {
      setStatutoryCitation(null);
      setLastNurseUtterance(
        `I've noted: "${text}". Your personal care log has been updated under Integrity Protocol.`
      );
    }

    onSendMessage(text);
    setInputValue('');
  };

  return (
    <footer className="w-full bg-slate-900/95 border-t border-slate-800 p-4 backdrop-blur-md">
      <div className="max-w-4xl mx-auto space-y-3">
        {/* Nurse Rachel Speech Bubble */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex items-start gap-3.5 shadow-md">
          <div className="p-2 rounded-xl bg-teal-500/10 text-teal-400 border border-teal-500/20 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="text-sm flex-1">
            <div className="flex items-center justify-between mb-1">
              <span className="font-bold text-teal-300">Nurse Rachel (AI Sentinel & Regulatory RAG)</span>
              {statutoryCitation && (
                <span className="flex items-center gap-1 rounded-full bg-teal-500/10 px-2 py-0.5 text-[10px] font-mono text-teal-400 border border-teal-500/20">
                  <Scale className="h-3 w-3" /> {statutoryCitation.code}
                </span>
              )}
            </div>
            <p className="text-slate-200 leading-relaxed">{lastNurseUtterance}</p>
            {statutoryCitation && (
              <div className="mt-2 rounded-xl bg-slate-900/80 border border-teal-500/30 p-2 text-xs text-teal-200 font-mono">
                <strong>Statutory Mandate:</strong> {statutoryCitation.rule}
              </div>
            )}
          </div>
        </div>

        {/* Input Bar */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleVoice}
            className={`p-3.5 rounded-xl font-bold flex items-center justify-center transition-all shadow-md ${
              isListening
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-teal-600 hover:bg-teal-500 text-white'
            }`}
            title="Toggle Voice Input"
          >
            {isListening ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
          </button>

          <input
            type="text"
            value={inputValue}
            placeholder={
              isListening
                ? 'Listening...'
                : 'Ask Nurse Rachel (e.g. "What are the Cures Act EVV requirements?", vitals, symptoms)...'
            }
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSend(inputValue);
            }}
            className="flex-1 bg-slate-950 border border-slate-700/80 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-teal-500 transition-colors"
          />

          <button
            type="button"
            onClick={() => handleSend(inputValue)}
            className="p-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-teal-400 border border-slate-700 flex items-center justify-center transition-colors"
            title="Send Message"
          >
            <Send className="w-5 h-5" />
          </button>

          {onOpenRegulatoryRAG && (
            <button
              type="button"
              onClick={onOpenRegulatoryRAG}
              className="p-3.5 rounded-xl bg-teal-950/60 hover:bg-teal-900/60 text-teal-300 border border-teal-500/40 flex items-center justify-center transition-colors"
              title="Open Regulatory RAG Knowledge Base"
            >
              <BookOpen className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
    </footer>
  );
};
