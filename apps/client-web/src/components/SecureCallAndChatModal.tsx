import React, { useState } from 'react';
import { X, Video, Mic, MicOff, VideoOff, PhoneOff, Shield, Send, MessageSquare, Sparkles, User, Lock } from 'lucide-react';

interface SecureCallAndChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientName?: string;
  supervisingRN?: string;
  pcwName?: string;
}

type TabType = 'video_call' | 'encrypted_chat';
type ChannelType = 'nurse_client' | 'nurse_pcw' | 'pcw_client';

interface ChatMessage {
  id: string;
  channel: ChannelType;
  sender: string;
  role: string;
  text: string;
  time: string;
  isVoice?: boolean;
}

export function SecureCallAndChatModal({
  isOpen,
  onClose,
  clientName = 'Eleanor M. Jenkins',
  supervisingRN = 'Rachel Vance, RN (Case Manager)',
  pcwName = 'Brenda Thorne, PCW',
}: SecureCallAndChatModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>('video_call');
  const [activeChannel, setActiveChannel] = useState<ChannelType>('nurse_client');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isVideoOff, setIsVideoOff] = useState<boolean>(false);
  const [callActive, setCallActive] = useState<boolean>(true);
  const [callDuration] = useState<string>('04:18');
  const [messageInput, setMessageInput] = useState<string>('');

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'm1',
      channel: 'nurse_client',
      sender: 'Rachel Vance, RN',
      role: 'Nurse Case Manager',
      text: 'Good morning Eleanor! I saw the notes from Brenda regarding slight knee stiffness. How are you feeling right now?',
      time: '09:15 AM',
    },
    {
      id: 'm2',
      channel: 'nurse_client',
      sender: 'Eleanor Jenkins',
      role: 'Client',
      text: 'Good morning Rachel. It felt stiff when getting out of bed, but after Brenda helped me with the warm compress it is much better.',
      time: '09:18 AM',
    },
    {
      id: 'm3',
      channel: 'nurse_pcw',
      sender: 'Rachel Vance, RN',
      role: 'Nurse Case Manager',
      text: 'Brenda, please make sure Eleanor takes her morning Lisinopril with a full glass of water, and ensure her non-skid socks are on for today’s walk.',
      time: '08:45 AM',
    },
    {
      id: 'm4',
      channel: 'nurse_pcw',
      sender: 'Brenda Thorne, PCW',
      role: 'Personal Care Worker',
      text: 'Understood Nurse Rachel! Breakfast and hydration completed. Starting gentle range of motion exercises now.',
      time: '08:52 AM',
    },
  ]);

  if (!isOpen) return null;

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim()) return;

    const newMsg = {
      id: `msg_${Date.now()}`,
      channel: activeChannel,
      sender: 'Rachel Vance, RN',
      role: 'Nurse Case Manager',
      text: messageInput.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages([...messages, newMsg]);
    setMessageInput('');
  };

  const filteredMessages = messages.filter((m: ChatMessage) => m.channel === activeChannel);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md animate-fade-in">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10 text-teal-400">
              <Video className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-100">Secure WebRTC Telehealth & E2EE Care Team Hub</h2>
                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                  <Shield className="h-3 w-3" /> E2EE DTLS-SRTP
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Supervising Case Manager: {supervisingRN} &bull; Client: {clientName}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-slate-800 bg-slate-950/40 px-6 py-2 gap-3">
          <button
            onClick={() => setActiveTab('video_call')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'video_call'
                ? 'bg-teal-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Video className="h-4 w-4" /> Live WebRTC Video Call {callActive && <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />}
          </button>
          <button
            onClick={() => setActiveTab('encrypted_chat')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'encrypted_chat'
                ? 'bg-teal-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <MessageSquare className="h-4 w-4" /> Encrypted Care Circle Chat (3-Way)
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'video_call' ? (
            <div className="space-y-4">
              {/* Video Call Canvas Tiles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Tile 1: Client Feed */}
                <div className="relative aspect-video rounded-2xl border border-slate-700 bg-slate-950 overflow-hidden flex flex-col justify-between p-4 shadow-lg">
                  <div className="flex items-center justify-between">
                    <span className="rounded-lg bg-slate-900/80 px-2 py-1 text-xs font-bold text-slate-200 border border-slate-700">
                      {clientName} (Home Kiosk)
                    </span>
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-400 font-semibold">
                      HD 1080p &bull; 60fps
                    </span>
                  </div>

                  {/* Simulated Video Placeholder */}
                  <div className="flex flex-col items-center justify-center space-y-2">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-800 text-slate-300 border-2 border-teal-500">
                      <User className="h-8 w-8 text-teal-400" />
                    </div>
                    <span className="text-xs text-slate-400 font-medium">{clientName} &bull; Assisted by {pcwName}</span>
                  </div>

                  <div className="text-[11px] text-slate-400 bg-slate-900/60 p-2 rounded-lg font-mono">
                    Audio Quality: Nominal &bull; Geofence: 2418 N Summit Ave
                  </div>
                </div>

                {/* Tile 2: Supervising RN Feed */}
                <div className="relative aspect-video rounded-2xl border border-slate-700 bg-slate-950 overflow-hidden flex flex-col justify-between p-4 shadow-lg">
                  <div className="flex items-center justify-between">
                    <span className="rounded-lg bg-slate-900/80 px-2 py-1 text-xs font-bold text-slate-200 border border-slate-700">
                      Rachel Vance, RN (Agency Console)
                    </span>
                    <span className="rounded-full bg-teal-500/20 px-2 py-0.5 text-[10px] text-teal-300 font-semibold">
                      DHS 105.17 Supervision Mode
                    </span>
                  </div>

                  {/* Simulated Video Placeholder */}
                  <div className="flex flex-col items-center justify-center space-y-2">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-teal-950/60 text-teal-300 border-2 border-teal-400">
                      <User className="h-8 w-8 text-teal-300" />
                    </div>
                    <span className="text-xs text-slate-400 font-medium">Supervising RN Co-Visit Telehealth</span>
                  </div>

                  <div className="text-[11px] text-teal-300 bg-teal-950/40 p-2 rounded-lg font-mono">
                    Auto-Logging 60-Day Regulatory Supervisory Credit
                  </div>
                </div>
              </div>

              {/* Nurse Rachel Ambient Clinical Transcription HUD */}
              <div className="rounded-2xl border border-purple-500/30 bg-purple-950/20 p-4">
                <div className="flex items-center justify-between border-b border-purple-800/40 pb-2 mb-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-purple-300">
                    <Sparkles className="h-4 w-4 text-purple-400" />
                    <span>Nurse Rachel Ambient Clinical Scribe (Live Telehealth Audio Analysis)</span>
                  </div>
                  <span className="text-[10px] font-mono text-purple-400 animate-pulse">● LIVE TRANSCRIBING</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed italic">
                  "Nurse Rachel Observation: Client Eleanor demonstrates alert mental status, oriented x4. Discussed morning right knee stiffness; client confirms warm compress provided by PCW Brenda alleviated discomfort. Gait steady with rollator. Zero respiratory distress noted."
                </p>
              </div>

              {/* Call Controls HUD */}
              <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950 p-4">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-slate-300">Call Elapsed: <span className="font-bold text-teal-400">{callDuration}</span></span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-xs text-slate-400 font-mono">Room: ROOM_88492014</span>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setIsMuted(!isMuted)}
                    className={`p-3 rounded-full border transition-all ${
                      isMuted ? 'bg-rose-500/20 text-rose-400 border-rose-500/40' : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>

                  <button
                    onClick={() => setIsVideoOff(!isVideoOff)}
                    className={`p-3 rounded-full border transition-all ${
                      isVideoOff ? 'bg-rose-500/20 text-rose-400 border-rose-500/40' : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {isVideoOff ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
                  </button>

                  <button
                    onClick={() => {
                      setCallActive(false);
                      alert('Telehealth session completed. 15-minute supervisory review credited to Wisconsin DHS 105.17 clock!');
                    }}
                    className="flex items-center gap-2 rounded-full bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-500 shadow-lg shadow-rose-600/30"
                  >
                    <PhoneOff className="h-4 w-4" /> End Call & Log Co-Visit
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Encrypted Tri-Directional Chat Body */
            <div className="flex flex-col h-[520px] rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden">
              {/* Channel Selectors */}
              <div className="flex border-b border-slate-800 bg-slate-900/60 p-2 gap-2">
                <button
                  onClick={() => setActiveChannel('nurse_client')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold text-center transition-all ${
                    activeChannel === 'nurse_client' ? 'bg-teal-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Nurse &bull; Client/Family
                </button>
                <button
                  onClick={() => setActiveChannel('nurse_pcw')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold text-center transition-all ${
                    activeChannel === 'nurse_pcw' ? 'bg-teal-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Nurse &bull; Frontline PCW
                </button>
                <button
                  onClick={() => setActiveChannel('pcw_client')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold text-center transition-all ${
                    activeChannel === 'pcw_client' ? 'bg-teal-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  PCW &bull; Client/Family
                </button>
              </div>

              {/* Message Bubble Stream */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="flex items-center justify-center">
                  <span className="rounded-full bg-slate-900 px-3 py-1 text-[10px] font-mono text-slate-500 border border-slate-800 flex items-center gap-1.5">
                    <Lock className="h-3 w-3 text-teal-400" /> End-to-End Encrypted via Ed25519 DIDs &bull; HIPAA Compliant
                  </span>
                </div>

                {filteredMessages.map((msg: ChatMessage) => {
                  const isNurse = msg.sender.includes('RN');
                  return (
                    <div key={msg.id} className={`flex flex-col ${isNurse ? 'items-end' : 'items-start'}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[11px] font-bold text-slate-300">{msg.sender}</span>
                        <span className="text-[10px] text-slate-500">{msg.time}</span>
                      </div>
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-xs shadow-md ${
                          isNurse
                            ? 'bg-teal-600 text-white rounded-tr-none'
                            : 'bg-slate-800 text-slate-200 border border-slate-700 rounded-tl-none'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Message Composer */}
              <form onSubmit={handleSendMessage} className="flex items-center gap-2 border-t border-slate-800 bg-slate-900/80 p-3">
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder={`Send encrypted message to ${activeChannel.replace('_', ' ')}...`}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-xs text-slate-200 focus:border-teal-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-xl bg-teal-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-teal-400 shadow-md"
                >
                  <Send className="h-3.5 w-3.5" /> Send
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
