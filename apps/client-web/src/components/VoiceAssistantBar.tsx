import React, { useState } from 'react';
import { Mic, MicOff, Send, Sparkles, Scale, BookOpen } from 'lucide-react';
import { ActionSpaceZone } from '../types/clinical';
import { sendToNurseRachel } from '../services/nurseRachelAgent';

interface VoiceAssistantBarProps {
  zone: ActionSpaceZone;
  onSendMessage: (msg: string) => void;
  onOpenRegulatoryRAG?: () => void;
  activeRole?: 'agency_admin' | 'client' | 'pcw';
  clientId?: string;
  clientName?: string;
}

export const VoiceAssistantBar: React.FC<VoiceAssistantBarProps> = ({
  zone: _zone,
  onSendMessage,
  onOpenRegulatoryRAG,
  activeRole = 'pcw',
  clientId = 'WI_LTC_9901',
  clientName = 'Eleanor M. Jenkins',
}) => {
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [inputValue, setInputValue] = useState<string>('');
  const [lastNurseUtterance, setLastNurseUtterance] = useState<string>(
    'Hello! How are you feeling today? You can report vitals, ask questions about your care plan, or consult Wisconsin Medicaid regulatory mandates.'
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
        void handleSend(transcript);
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);

      recognition.start();
    } else {
      setIsListening(false);
    }
  };

  const handleSend = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;

    const lower = trimmed.toLowerCase();
    setInputValue('');
    onSendMessage(trimmed);

    // Immediate local safety interlock for out-of-scope clinical commands
    if (
      lower.includes('prescribe') ||
      lower.includes('insulin') ||
      lower.includes('medication change') ||
      lower.includes('diagnose')
    ) {
      setStatutoryCitation({
        code: 'Wis. Admin. Code § DHS 105.17',
        rule: 'Personal care workers and AI assistants cannot diagnose conditions or prescribe/modify medications. Supervising RN alert triggered.',
      });
      setLastNurseUtterance(
        'Boundary alert: I cannot diagnose conditions or prescribe medications. I am alerting your supervising RN right now. If this is an emergency, please press the Emergency / RN Call button.'
      );
      return;
    }

    setStatutoryCitation(null);
    setIsSending(true);
    setLastNurseUtterance('Nurse Rachel is reviewing your request…');

    const isClientScope = activeRole === 'client';
    const staffOnlyPattern = /\b(list all|other clients|agency roster|open crm|open ehr|all patients|payroll|supervisory audit for)\b/i;
    if (isClientScope && staffOnlyPattern.test(trimmed)) {
      setIsSending(false);
      setLastNurseUtterance(
        'Access restricted: Agency and RN clinical tools or other client records are not available in Client / Guardian scope.'
      );
      return;
    }

    try {
      const reply = await sendToNurseRachel(trimmed, {
        scopeKey: activeRole,
        context: {
          view: isClientScope ? 'My Care Dashboard' : 'Shift Workspace',
          surface: 'VoiceAssistantBar',
          role: activeRole,
          client_scope: clientId,
          client_name: clientName,
          access_boundary: isClientScope
            ? `CLIENT_SELF_ONLY: Only discuss care, vitals, schedule, and rights for ${clientId} (${clientName}). Do NOT disclose other clients, agency roster, staff notes, or billing/CRM details.`
            : 'STAFF_ACTIVE_CLIENT',
        },
      });
      setLastNurseUtterance(reply);
    } catch (error) {
      setLastNurseUtterance(
        `I could not reach the live Nurse Rachel agent: ${
          error instanceof Error ? error.message : 'unknown error'
        }`
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section className="w-full bg-white border border-[#EAECF0] rounded-xl p-4 sm:p-5">
      <div className="space-y-3">
        {/* Nurse Rachel Clinical Response Callout */}
        <div className="bg-[#F9FAFB] border border-[#EAECF0] rounded-xl px-4 py-3 flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#EFF8FF] text-[#1570EF] border border-[#D1E9FF] flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="text-sm flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-0.5">
              <span className="font-semibold text-xs text-[#1570EF]">
                Nurse Rachel · Live Clinical Agent
              </span>
              {statutoryCitation && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF8FF] px-2.5 py-0.5 text-[11px] font-mono text-[#175CD3] border border-[#B2DDFF]">
                  <Scale className="h-3 w-3" /> {statutoryCitation.code}
                </span>
              )}
            </div>
            <p className="text-[#475467] text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap">
              {lastNurseUtterance}
            </p>
            {statutoryCitation && (
              <div className="mt-2 rounded-lg bg-[#EFF8FF] border border-[#B2DDFF] px-3 py-2 text-xs text-[#194185]">
                <strong className="font-semibold">Statutory Mandate:</strong> {statutoryCitation.rule}
              </div>
            )}
          </div>
        </div>

        {/* Input Bar */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={isSending}
            onClick={toggleVoice}
            className={`h-10 w-10 rounded-lg font-medium flex items-center justify-center transition-colors shrink-0 disabled:opacity-50 ${
              isListening
                ? 'bg-[#D92D20] hover:bg-[#B42318] text-white'
                : 'bg-[#1570EF] hover:bg-[#2E90FA] text-white'
            }`}
            title="Toggle Voice Input"
            aria-label="Toggle Voice Input"
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={inputValue}
            disabled={isSending}
            placeholder={
              isSending
                ? 'Waiting for Nurse Rachel…'
                : isListening
                ? 'Listening...'
                : 'Ask Nurse Rachel (e.g. "Audit DHS 105.17 supervisory visits", EVV, care plan)...'
            }
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleSend(inputValue);
            }}
            className="flex-1 h-10 bg-white border border-[#D0D5DD] rounded-lg px-3.5 text-sm text-[#101828] placeholder-[#667085] focus:outline-none focus:border-[#84CAFF] focus:ring-4 focus:ring-[#D1E9FF] transition-shadow disabled:opacity-60"
          />

          <button
            type="button"
            disabled={isSending || !inputValue.trim()}
            onClick={() => void handleSend(inputValue)}
            className="h-10 px-4 rounded-lg bg-[#1570EF] hover:bg-[#2E90FA] disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-1.5 transition-colors shrink-0"
            title="Send Message"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{isSending ? 'Thinking…' : 'Send'}</span>
          </button>

          {onOpenRegulatoryRAG && (
            <button
              type="button"
              onClick={onOpenRegulatoryRAG}
              className="h-10 px-3.5 rounded-lg bg-white hover:bg-[#F9FAFB] text-[#344054] border border-[#D0D5DD] text-sm font-medium flex items-center justify-center gap-1.5 transition-colors shrink-0"
              title="Open Regulatory RAG Knowledge Base"
            >
              <BookOpen className="w-4 h-4 text-[#1570EF]" />
              <span className="hidden md:inline">RAG Library</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
