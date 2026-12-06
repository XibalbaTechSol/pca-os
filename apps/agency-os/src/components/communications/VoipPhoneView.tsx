import {
  Delete,
  Download,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneCall,
  PhoneOff,
  RefreshCw,
  Send,
  Upload,
  Video,
  Voicemail,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import EntityNameAutocompleteInput from "@/components/shared/EntityNameAutocompleteInput";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

const DIALPAD = [
  { digit: "1", letters: "" },
  { digit: "2", letters: "ABC" },
  { digit: "3", letters: "DEF" },
  { digit: "4", letters: "GHI" },
  { digit: "5", letters: "JKL" },
  { digit: "6", letters: "MNO" },
  { digit: "7", letters: "PQRS" },
  { digit: "8", letters: "TUV" },
  { digit: "9", letters: "WXYZ" },
  { digit: "*", letters: "" },
  { digit: "0", letters: "+" },
  { digit: "#", letters: "" },
];

export default function VoipPhoneView() {
  const { dashboard, pushToast } = useAgencyStore();
  const [tab, setTab] = useState<"calls" | "messages" | "voicemail" | "video">("calls");
  const [calls, setCalls] = useState<Array<Record<string, any>>>([]);
  const [messages, setMessages] = useState<Array<Record<string, any>>>([]);
  const [loading, setLoading] = useState(false);

  // Dialpad state (Google Voice style)
  const [dialNumber, setDialNumber] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [callReason, setCallReason] = useState("Daily Vitals & Visit Check-in");

  // Active call state backed by SQLite call_id
  const [inCall, setInCall] = useState(false);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [onHold, setOnHold] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  // SMS composer
  const [smsText, setSmsText] = useState("");
  const [sendingSms, setSendingSms] = useState(false);

  // Video room
  const [videoRoom, setVideoRoom] = useState<{
    room_id: string;
    session_url: string;
    session_type: string;
  } | null>(null);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const [vRes, sRes] = await Promise.all([
        api.getCommsLogs("voice"),
        api.getCommsLogs("sms"),
      ]);
      setCalls(vRes.communications ?? []);
      setMessages(sRes.communications ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs();
  }, []);

  useEffect(() => {
    if (!inCall) {
      setCallSeconds(0);
      return;
    }
    const timer = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [inCall]);

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const handleStartCall = async () => {
    const phone = dialNumber.trim() || "(414) 555-0192";
    const name = recipientName.trim() || "Client / Caregiver";
    setInCall(true);
    try {
      const res = await api.initiateCall({
        recipient_phone: phone,
        recipient_name: name,
        client_id: selectedClientId || dashboard?.new_clients[0]?.id || "c-arthur",
        call_reason: callReason,
      });
      setActiveCallId(res.call_id);
      pushToast(`VoIP Call connected & logged (${res.call_id})`, "success");
      void loadLogs();
    } catch (err) {
      setInCall(false);
      pushToast(`VoIP call failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleEndCall = async () => {
    const cid = activeCallId;
    const elapsed = callSeconds;
    setInCall(false);
    setActiveCallId(null);
    setMuted(false);
    setOnHold(false);
    if (cid) {
      try {
        await api.endCall(cid, elapsed);
        void loadLogs();
      } catch {
        // ignore if offline
      }
    }
    pushToast(`VoIP call ended (${formatDuration(elapsed)} persisted)`, "info");
  };

  const handleSendSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsText.trim()) return;
    setSendingSms(true);
    try {
      await api.sendSms({
        recipient_phone: dialNumber.trim() || "(414) 555-0192",
        recipient_name: recipientName.trim() || dashboard?.new_clients[0]?.name || "Care Contact",
        client_id: selectedClientId || dashboard?.new_clients[0]?.id || "c-arthur",
        message_text: smsText.trim(),
        channel: "sms",
      });
      pushToast("HIPAA-logged SMS sent", "success");
      setSmsText("");
      void loadLogs();
    } catch (err) {
      pushToast(`SMS failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setSendingSms(false);
    }
  };

  const handleCreateVideoRoom = async () => {
    const cid = selectedClientId || dashboard?.new_clients[0]?.id || "c-arthur";
    try {
      const res = await api.createVideoRoom({
        client_id: cid,
        provider_name: "Rachel Vance, RN",
      });
      setVideoRoom(res);
      pushToast(`Telehealth room ${res.room_id} ready`, "success");
    } catch (err) {
      pushToast(`Video room failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const quickContacts = [
    ...(dashboard?.new_clients ?? []).slice(0, 5).map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone || "(414) 555-0142",
      role: "Client",
      clientId: c.id,
    })),
    ...(dashboard?.staff ?? []).slice(0, 4).map((s) => ({
      id: s.id,
      name: s.name,
      phone: s.phone || "(414) 555-0185",
      role: s.role,
      clientId: "",
    })),
  ];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
            Agency VoIP · Google Voice-Style Softphone, SMS & Telehealth
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            Agency VoIP & SMS Phone
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-xl bg-emerald-400/12 px-3 py-1.5 font-mono text-xs font-medium text-emerald-400">
            Agency DID: (414) 555-2273 · HD Opus Ready
          </span>
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="rounded-xl bg-zinc-800 p-2 text-zinc-400 hover:text-zinc-100"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#00bbff]" : ""}`} />
          </button>
        </div>
      </div>

      {/* Google Voice 3-Column Layout */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Rail: Navigation + Speed-Dial Contacts */}
        <aside className="space-y-4 rounded-2xl bg-zinc-800 p-3 lg:col-span-3">
          <div className="space-y-1">
            {[
              { id: "calls", label: `Calls (${calls.length})`, icon: Phone },
              { id: "messages", label: `Messages (${messages.length})`, icon: MessageSquare },
              { id: "voicemail", label: "Call Notes & Voicemail", icon: Voicemail },
              { id: "video", label: "RN Telehealth Room", icon: Video },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as typeof tab)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                    tab === item.id
                      ? "bg-[#00364b] text-[#00bbff]"
                      : "text-zinc-300 hover:bg-zinc-700/70"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="border-t border-zinc-700/60 pt-3">
            <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Speed Dial (Clients & PCWs)
            </p>
            <div className="max-h-72 space-y-1.5 overflow-y-auto">
              {quickContacts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setDialNumber(c.phone);
                    setRecipientName(c.name);
                    if (c.clientId) setSelectedClientId(c.clientId);
                  }}
                  className="flex w-full items-center justify-between rounded-xl bg-zinc-900 px-2.5 py-2 text-left text-xs transition hover:bg-zinc-700/80"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-100">{c.name}</p>
                    <p className="truncate font-mono text-[10px] text-zinc-400">
                      {c.phone}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                    {c.role.split(" ")[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Center Feed: Calls / SMS / Voicemail / Video */}
        <section className="flex flex-col rounded-2xl bg-zinc-800 p-4 lg:col-span-5">
          {tab === "calls" && (
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-zinc-100">Recent VoIP Calls</h2>
              {calls.length === 0 ? (
                <p className="rounded-xl bg-zinc-900 p-4 text-xs text-zinc-500">
                  No VoIP calls logged yet. Use the dialpad on the right to place a call.
                </p>
              ) : (
                calls.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900 p-3 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-zinc-100">{c.recipient}</p>
                      <p className="text-[11px] text-zinc-400">{c.subject}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                        {String(c.created_at ?? "").slice(0, 16)} · {c.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRecipientName(String(c.recipient ?? ""));
                        setCallReason(String(c.subject ?? "Follow-up Call"));
                        void handleStartCall();
                      }}
                      className="rounded-lg bg-[#00bbff]/15 p-2 text-[#00bbff] hover:bg-[#00bbff]/25"
                      title="Call back"
                    >
                      <PhoneCall className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "messages" && (
            <div className="flex h-full flex-col justify-between space-y-3">
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-zinc-100">
                  SMS Messages {recipientName ? `· ${recipientName}` : ""}
                </h2>
                <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                  {messages.length === 0 ? (
                    <p className="rounded-xl bg-zinc-900 p-4 text-xs text-zinc-500">
                      No SMS messages yet. Send a text message below.
                    </p>
                  ) : (
                    messages.map((m) => (
                      <div key={m.id} className="rounded-xl bg-zinc-900 p-3 text-xs">
                        <div className="flex items-center justify-between text-[11px] text-zinc-400">
                          <span className="font-semibold text-[#00bbff]">{m.recipient}</span>
                          <span className="font-mono text-[10px]">
                            {String(m.created_at ?? "").slice(0, 16)}
                          </span>
                        </div>
                        <p className="mt-1 text-zinc-200">{m.body}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <form onSubmit={handleSendSms} className="flex gap-2">
                <input
                  type="text"
                  value={smsText}
                  onChange={(e) => setSmsText(e.target.value)}
                  placeholder="Type SMS message to selected client or PCW..."
                  className="flex-1 rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
                <button
                  type="submit"
                  disabled={sendingSms || !smsText.trim()}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#00bbff] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[#33c9ff] disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </form>
            </div>
          )}

          {tab === "voicemail" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Voicemail Playback, Downloads & Transcripts ({calls.length})
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Play inline HIPAA call recordings or download archival .wav files.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Voicemail Audio
                  <input
                    type="file"
                    accept="audio/*,.wav,.mp3,.m4a,.webm,.ogg"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = async () => {
                        const resStr = String(reader.result ?? "");
                        const b64 = resStr.includes(",") ? resStr.split(",")[1] : resStr;
                        await fetch("/api/comms/voicemail/upload", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            caller_name: recipientName.trim() || file.name.replace(/\.[^.]+$/, ""),
                            caller_phone: dialNumber || "(414) 555-0199",
                            client_id: selectedClientId || undefined,
                            transcript: `Uploaded voicemail audio: ${file.name}`,
                            audio_base64: b64,
                            mime_type: file.type || "audio/wav",
                          }),
                        });
                        pushToast(`Uploaded voicemail "${file.name}"`, "success");
                        void loadLogs();
                      };
                      reader.readAsDataURL(file);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>

              {calls.length === 0 ? (
                <p className="rounded-xl bg-zinc-900 p-6 text-center text-xs text-zinc-500">
                  No voicemails or call recordings yet.
                </p>
              ) : (
                calls.map((c) => (
                  <div key={c.id} className="space-y-2 rounded-xl bg-zinc-900 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-zinc-100">
                          {c.direction === "INBOUND" ? c.sender : c.recipient}
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          {String(c.created_at ?? "").slice(0, 19)} · {c.status}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={`/api/comms/voicemail/${encodeURIComponent(c.id)}/audio?download=true`}
                          download={`voicemail-${c.id}.wav`}
                          className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-zinc-700"
                        >
                          <Download className="h-3 w-3" />
                          Download WAV
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setRecipientName(c.direction === "INBOUND" ? c.sender : c.recipient);
                            setTab("calls");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-zinc-700"
                        >
                          <PhoneCall className="h-3 w-3" />
                          Call Back
                        </button>
                      </div>
                    </div>
                    <audio
                      controls
                      preload="none"
                      src={`/api/comms/voicemail/${encodeURIComponent(c.id)}/audio`}
                      className="h-8 w-full"
                    />
                    <p className="text-zinc-300">{c.body}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "video" && (
            <div className="space-y-3 text-xs">
              <h2 className="text-sm font-semibold text-zinc-100">
                HIPAA WebRTC Telehealth Room
              </h2>
              <p className="text-zinc-400">
                Launch an encrypted video session for RN supervisory visits or family care plan reviews.
              </p>
              <button
                type="button"
                onClick={() => void handleCreateVideoRoom()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#00bbff] px-4 py-2.5 font-semibold text-black hover:bg-[#33c9ff]"
              >
                <Video className="h-4 w-4" />
                Provision Telehealth Video Room
              </button>
              {videoRoom && (
                <div className="rounded-xl bg-zinc-900 p-3.5 space-y-1.5">
                  <p className="font-semibold text-emerald-400">Room Ready: {videoRoom.room_id}</p>
                  <p className="text-zinc-400">{videoRoom.session_type}</p>
                  <p className="font-mono text-[#00bbff] break-all">{videoRoom.session_url}</p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right Pane: Google Voice Dialpad */}
        <section className="flex flex-col justify-between rounded-2xl bg-zinc-800 p-4 lg:col-span-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                {inCall ? "Active VoIP Call" : "Call as (414) 555-2273"}
              </span>
              {inCall && (
                <span className="rounded-md bg-emerald-400/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-400">
                  {onHold ? "ON HOLD" : formatDuration(callSeconds)}
                </span>
              )}
            </div>

            <div className="rounded-xl bg-zinc-900 p-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={dialNumber}
                  onChange={(e) => setDialNumber(e.target.value)}
                  placeholder="Enter a name or number"
                  className="w-full bg-transparent font-mono text-lg font-semibold text-zinc-100 placeholder-zinc-600 outline-none"
                />
                {dialNumber && (
                  <button
                    type="button"
                    onClick={() => setDialNumber((n) => n.slice(0, -1))}
                    className="text-zinc-400 hover:text-zinc-100"
                  >
                    <Delete className="h-4 w-4" />
                  </button>
                )}
              </div>
              <EntityNameAutocompleteInput
                value={recipientName}
                onChange={setRecipientName}
                onSelectEntity={(ent) => {
                  if (ent.phone) setDialNumber(ent.phone);
                }}
                placeholder="Type client, PCW, or contact name (auto-fills phone)..."
                className="mt-1.5 w-full bg-transparent text-xs text-zinc-300 placeholder-zinc-600 outline-none"
              />
            </div>

            <select
              value={callReason}
              onChange={(e) => setCallReason(e.target.value)}
              className="w-full rounded-xl bg-zinc-900 px-3 py-2 text-xs text-zinc-200 outline-none focus:ring-1 focus:ring-[#00bbff]"
            >
              <option value="Daily Vitals & Visit Check-in">Daily Vitals & Visit Check-in</option>
              <option value="EVV Shift Dispatch & Coverage">EVV Shift Dispatch & Coverage</option>
              <option value="Prior Auth / Physician Office">Prior Auth / Physician Office</option>
              <option value="60-Day RN Supervisory Scheduling">60-Day RN Supervisory Scheduling</option>
            </select>

            {/* Google Voice Circular 3x4 DTMF Keypad */}
            <div className="grid grid-cols-3 gap-2.5 px-2 py-1">
              {DIALPAD.map((k) => (
                <button
                  key={k.digit}
                  type="button"
                  onClick={() => setDialNumber((n) => n + k.digit)}
                  className="mx-auto flex h-14 w-14 flex-col items-center justify-center rounded-full border border-slate-400/15 bg-[#15202b] transition hover:bg-sky-500/20 hover:border-sky-400/40"
                >
                  <span className="text-lg font-semibold leading-none text-zinc-100">{k.digit}</span>
                  <span className="mt-0.5 text-[9px] tracking-widest text-zinc-400">
                    {k.letters || "\u00A0"}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Google Voice Call / Active Call Controls */}
          <div className="mt-4 flex justify-center">
            {!inCall ? (
              <button
                type="button"
                onClick={() => void handleStartCall()}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1a73e8] px-8 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-[#1b66c9]"
              >
                <PhoneCall className="h-4 w-4" />
                Call
              </button>
            ) : (
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className={`rounded-full p-3 transition ${
                    muted ? "bg-amber-400/20 text-amber-400" : "bg-zinc-900 text-zinc-200"
                  }`}
                  title={muted ? "Unmute" : "Mute"}
                >
                  {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setOnHold((h) => !h)}
                  className={`rounded-full p-3 transition ${
                    onHold ? "bg-[#00bbff]/20 text-[#00bbff]" : "bg-zinc-900 text-zinc-200"
                  }`}
                  title="Hold"
                >
                  <Pause className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleEndCall}
                  className="inline-flex items-center gap-1.5 rounded-full bg-red-500 px-5 py-3 text-xs font-semibold text-white hover:bg-red-400"
                >
                  <PhoneOff className="h-4 w-4" />
                  End Call
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
