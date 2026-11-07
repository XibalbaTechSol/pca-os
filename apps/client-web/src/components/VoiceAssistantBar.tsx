import React, { useState } from 'react';
import { Mic, MicOff, Send, Sparkles } from 'lucide-react';
import { ActionSpaceZone } from '../types/clinical';

interface VoiceAssistantBarProps {
  zone: ActionSpaceZone;
  onSendMessage: (msg: string) => void;
}

export const VoiceAssistantBar: React.FC<VoiceAssistantBarProps> = ({ zone: _zone, onSendMessage }) => {
  const [isListening, setIsListening] = useState<boolean>(false);
  const [inputValue, setInputValue] = useState<string>('');
  const [lastNurseUtterance, setLastNurseUtterance] = useState<string>(
    'Hello! How are you feeling today? You can tell me your vitals, report symptoms, or ask about your care schedule.'
  );

  const toggleVoice = () => {
    // Check Web Speech API support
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

    // Simulate Agent reasoning with Clinical Boundary check
    const lower = text.toLowerCase();
    if (lower.includes('prescribe') || lower.includes('insulin') || lower.includes('medication change') || lower.includes('diagnose')) {
      setLastNurseUtterance(
        '⚠️ Boundary alert: I cannot diagnose conditions or prescribe medications. I am alerting your supervising RN right now. If this is an emergency, please press the Red Emergency button.'
      );
    } else {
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
          <div className="text-sm">
            <span className="font-bold text-teal-300 block mb-0.5">Nurse Rachel (AI Sentinel)</span>
            <p className="text-slate-200 leading-relaxed">{lastNurseUtterance}</p>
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
            placeholder={isListening ? 'Listening...' : 'Type or speak your question or symptoms...'}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend(inputValue)}
            className="flex-1 bg-slate-800 border border-slate-700 text-white px-4 py-3.5 rounded-xl text-base focus:outline-none focus:border-teal-500 font-sans"
          />

          <button
            type="button"
            onClick={() => handleSend(inputValue)}
            className="p-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center justify-center transition-all"
            title="Send Message"
          >
            <Send className="w-5 h-5 text-teal-400" />
          </button>
        </div>
      </div>
    </footer>
  );
};
