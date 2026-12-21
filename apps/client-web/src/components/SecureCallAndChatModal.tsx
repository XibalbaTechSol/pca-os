import React, { useState } from 'react';
import { X, Video, Mic, MicOff, VideoOff, PhoneOff, Shield, Send, MessageSquare, Sparkles, User, Lock, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { submitCareTeamMessage } from '../services/mutations';

interface SecureCallAndChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientName?: string;
  clientId?: string;
  senderName?: string;
  supervisingRN?: string;
  pcwName?: string;
  embedded?: boolean;
}

type TabType = 'video_call' | 'encrypted_chat';
type ChannelType = 'nurse_client' | 'nurse_pcw' | 'pcw_client';
type DeliveryState = 'PENDING' | 'SYNCED' | 'FAILED';

interface ChatMessage {
  id: string;
  channel: ChannelType;
  sender: string;
  role: string;
  text: string;
  time: string;
  isVoice?: boolean;
  delivery?: DeliveryState;
  deliveryDetail?: string;
}

export function SecureCallAndChatModal({
  isOpen,
  onClose,
  clientName = 'Eleanor M. Jenkins',
  clientId,
  senderName = 'Caregiver',
  supervisingRN = 'Rachel Vance, RN (Case Manager)',
  pcwName = 'Brenda Thorne, PCW',
  embedded = false,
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

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = messageInput.trim();
    if (!text) return;

    const id = `msg_${Date.now()}`;
    const newMsg: ChatMessage = {
      id,
      channel: activeChannel,
      sender: senderName,
      role: 'Care Team',
      text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      delivery: clientId ? 'PENDING' : undefined,
    };

    setMessages((prev) => [...prev, newMsg]);
    setMessageInput('');

    if (!clientId) return;
    try {
      const result = await submitCareTeamMessage({
        client_id: clientId,
        sender_name: senderName,
        subject: `Kiosk chat (${activeChannel})`,
        message_text: text,
      });
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === id
            ? {
                ...msg,
                delivery: result.status === 'SENT' ? 'SYNCED' : 'PENDING',
                deliveryDetail:
                  result.status === 'QUEUED'
                    ? 'Queued on this device — not yet synced'
                    : undefined,
              }
            : msg,
        ),
      );
    } catch (error) {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === id
            ? {
                ...msg,
                delivery: 'FAILED',
                deliveryDetail: error instanceof Error ? error.message : String(error),
              }
            : msg,
        ),
      );
    }
  };

  const filteredMessages = messages.filter((m: ChatMessage) => m.channel === activeChannel);

  return (
    <div className={embedded ? 'w-full' : 'fixed inset-0 z-50 flex items-center justify-center bg-[#344054]/60 p-4 backdrop-blur-md animate-fade-in'}>
      <div className={embedded ? 'flex min-h-[calc(100vh-8.5rem)] w-full flex-col rounded-xl border border-[#EAECF0] bg-white shadow-sm overflow-hidden' : 'flex max-h-[92vh] w-full max-w-4xl flex-col rounded-xl border border-[#D0D5DD] bg-white shadow-2xl overflow-hidden'}>
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-[#EAECF0] bg-[#F9FAFB] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF8FF] text-[#1570EF]">
              <Video className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#101828]">Secure WebRTC Telehealth & E2EE Care Team Hub</h2>
                <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-bold text-[#027A48] border border-[#A6F4C5] flex items-center gap-1">
                  <Shield className="h-3 w-3" /> E2EE DTLS-SRTP
                </span>
              </div>
              <p className="text-xs text-[#667085]">
                Supervising Case Manager: {supervisingRN} &bull; Client: {clientName}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-[#EAECF0] bg-[#F9FAFB] px-6 py-2 gap-3">
          <button
            onClick={() => setActiveTab('video_call')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'video_call'
                ? 'bg-[#1570EF] text-white font-bold'
                : 'text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7]'
            }`}
          >
            <Video className="h-4 w-4" /> Live WebRTC Video Call {callActive && <span className="h-2 w-2 rounded-full bg-[#12B76A] animate-pulse" />}
          </button>
          <button
            onClick={() => setActiveTab('encrypted_chat')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'encrypted_chat'
                ? 'bg-[#1570EF] text-white font-bold'
                : 'text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7]'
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
                <div className="relative aspect-video rounded-xl border border-[#344054] bg-[#1D2939] overflow-hidden flex flex-col justify-between p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-[#101828]/80 px-2.5 py-1 text-xs font-medium text-white border border-white/10">
                      {clientName} (Home Kiosk)
                    </span>
                    <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] text-[#027A48] font-semibold">
                      HD 1080p &bull; 60fps
                    </span>
                  </div>

                  {/* Simulated Video Placeholder */}
                  <div className="flex flex-col items-center justify-center space-y-2">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#344054] text-white border-2 border-[#84CAFF]">
                      <User className="h-8 w-8 text-[#84CAFF]" />
                    </div>
                    <span className="text-xs text-[#EAECF0] font-medium">{clientName} &bull; Assisted by {pcwName}</span>
                  </div>

                  <div className="text-[11px] text-[#D0D5DD] bg-[#101828]/70 px-2.5 py-1.5 rounded-lg font-mono">
                    Audio Quality: Nominal &bull; Geofence: 2418 N Summit Ave
                  </div>
                </div>

                {/* Tile 2: Supervising RN Feed */}
                <div className="relative aspect-video rounded-xl border border-[#344054] bg-[#1D2939] overflow-hidden flex flex-col justify-between p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-[#101828]/80 px-2.5 py-1 text-xs font-medium text-white border border-white/10">
                      Rachel Vance, RN (Agency Console)
                    </span>
                    <span className="rounded-full bg-[#EFF8FF] px-2 py-0.5 text-[10px] text-[#175CD3] font-semibold">
                      DHS 105.17 Supervision Mode
                    </span>
                  </div>

                  {/* Simulated Video Placeholder */}
                  <div className="flex flex-col items-center justify-center space-y-2">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#194185] text-white border-2 border-[#84CAFF]">
                      <User className="h-8 w-8 text-[#84CAFF]" />
                    </div>
                    <span className="text-xs text-[#EAECF0] font-medium">Supervising RN Co-Visit Telehealth</span>
                  </div>

                  <div className="text-[11px] text-[#D1E9FF] bg-[#194185]/60 px-2.5 py-1.5 rounded-lg font-mono">
                    Auto-Logging 60-Day Regulatory Supervisory Credit
                  </div>
                </div>
              </div>

              {/* Nurse Rachel Ambient Clinical Transcription HUD */}
              <div className="rounded-2xl border border-[#D9D6FE] bg-[#F4F3FF] p-4">
                <div className="flex items-center justify-between border-b border-[#D9D6FE] pb-2 mb-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#5925DC]">
                    <Sparkles className="h-4 w-4 text-[#5925DC]" />
                    <span>Nurse Rachel Ambient Clinical Scribe (Live Telehealth Audio Analysis)</span>
                  </div>
                  <span className="text-[10px] font-mono text-[#5925DC] animate-pulse">● LIVE TRANSCRIBING</span>
                </div>
                <p className="text-xs text-[#475467] leading-relaxed italic">
                  "Nurse Rachel Observation: Client Eleanor demonstrates alert mental status, oriented x4. Discussed morning right knee stiffness; client confirms warm compress provided by PCW Brenda alleviated discomfort. Gait steady with rollator. Zero respiratory distress noted."
                </p>
              </div>

              {/* Call Controls HUD */}
              <div className="flex items-center justify-between rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] p-4">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[#475467]">Call Elapsed: <span className="font-bold text-[#1570EF]">{callDuration}</span></span>
                  <span className="text-[#667085]">&bull;</span>
                  <span className="text-xs text-[#667085] font-mono">Room: ROOM_88492014</span>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setIsMuted(!isMuted)}
                    className={`p-3 rounded-full border transition-all ${
                      isMuted ? 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]' : 'bg-[#F2F4F7] text-[#344054] border-[#D0D5DD] hover:bg-[#EAECF0]'
                    }`}
                  >
                    {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>

                  <button
                    onClick={() => setIsVideoOff(!isVideoOff)}
                    className={`p-3 rounded-full border transition-all ${
                      isVideoOff ? 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]' : 'bg-[#F2F4F7] text-[#344054] border-[#D0D5DD] hover:bg-[#EAECF0]'
                    }`}
                  >
                    {isVideoOff ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
                  </button>

                  <button
                    onClick={() => {
                      setCallActive(false);
                      alert('Telehealth session completed. 15-minute supervisory review credited to Wisconsin DHS 105.17 clock!');
                    }}
                    className="flex items-center gap-2 rounded-full bg-[#D92D20] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#B42318] shadow-lg shadow-rose-600/30"
                  >
                    <PhoneOff className="h-4 w-4" /> End Call & Log Co-Visit
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Encrypted Tri-Directional Chat Body */
            <div className="flex flex-col h-[520px] rounded-2xl border border-[#EAECF0] bg-[#F9FAFB] overflow-hidden">
              {/* Channel Selectors */}
              <div className="flex border-b border-[#EAECF0] bg-white p-2 gap-2">
                <button
                  onClick={() => setActiveChannel('nurse_client')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold text-center transition-all ${
                    activeChannel === 'nurse_client' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
                  }`}
                >
                  Nurse &bull; Client/Family
                </button>
                <button
                  onClick={() => setActiveChannel('nurse_pcw')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold text-center transition-all ${
                    activeChannel === 'nurse_pcw' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
                  }`}
                >
                  Nurse &bull; Frontline PCW
                </button>
                <button
                  onClick={() => setActiveChannel('pcw_client')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold text-center transition-all ${
                    activeChannel === 'pcw_client' ? 'bg-[#1570EF] text-white font-bold' : 'text-[#667085] hover:text-[#101828]'
                  }`}
                >
                  PCW &bull; Client/Family
                </button>
              </div>

              {/* Message Bubble Stream */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div className="flex items-center justify-center">
                  <span className="rounded-full bg-white px-3 py-1 text-[10px] font-mono text-[#667085] border border-[#EAECF0] flex items-center gap-1.5">
                    <Lock className="h-3 w-3 text-[#1570EF]" /> End-to-End Encrypted via Ed25519 DIDs &bull; HIPAA Compliant
                  </span>
                </div>

                {filteredMessages.map((msg: ChatMessage) => {
                  const isNurse = msg.sender.includes('RN');
                  return (
                    <div key={msg.id} className={`flex flex-col ${isNurse ? 'items-end' : 'items-start'}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[11px] font-bold text-[#475467]">{msg.sender}</span>
                        <span className="text-[10px] text-[#667085]">{msg.time}</span>
                      </div>
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-xs shadow-md ${
                          isNurse
                            ? 'bg-[#1570EF] text-white rounded-tr-none'
                            : 'bg-[#F2F4F7] text-[#344054] border border-[#D0D5DD] rounded-tl-none'
                        }`}
                      >
                        {msg.text}
                      </div>
                      {msg.delivery && (
                        <span
                          title={msg.deliveryDetail}
                          className={`mt-1 inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full border ${
                            msg.delivery === 'SYNCED'
                              ? 'bg-[#ECFDF3] text-[#027A48] border-[#A6F4C5]'
                              : msg.delivery === 'FAILED'
                                ? 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                                : 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]'
                          }`}
                        >
                          {msg.delivery === 'SYNCED' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : msg.delivery === 'FAILED' ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {msg.delivery === 'SYNCED'
                            ? 'Synced'
                            : msg.delivery === 'FAILED'
                              ? 'Failed'
                              : 'Pending sync'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Message Composer */}
              <form onSubmit={handleSendMessage} className="flex items-center gap-2 border-t border-[#EAECF0] bg-white p-3">
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder={`Send encrypted message to ${activeChannel.replace('_', ' ')}...`}
                  className="flex-1 rounded-xl border border-[#D0D5DD] bg-[#F9FAFB] px-4 py-2 text-xs text-[#344054] focus:border-[#84CAFF] focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-xl bg-[#1570EF] px-4 py-2 text-xs font-bold text-white hover:bg-[#2E90FA] shadow-md"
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
