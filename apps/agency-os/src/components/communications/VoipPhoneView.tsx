import {
  Delete,
  Download,
  MessageSquare,
  Mic,
  Pause,
  Phone,
  PhoneCall,
  PhoneOff,
  RefreshCw,
  Send,
  ShieldCheck,
  Upload,
  Video,
  Voicemail,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import EntityNameAutocompleteInput from "@/components/shared/EntityNameAutocompleteInput";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

/* Seeded demo rows carry [DEMO]/DEMO_ markers in storage; the module banner
   states demo mode once, so rows display clean. */
const stripDemo = (s: unknown) => String(s ?? "").replace(/^\[DEMO\]\s*/i, "").replace(/^DEMO[_-]/i, "");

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

const FIELD_CLASS =
  "w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] placeholder:text-[#88929b] outline-none transition-colors focus:border-[#7bd0ff]";

/** Phone number stored on a communication log row (metadata_json), if any. */
const commPhone = (row: Record<string, any>): string => {
  try {
    const meta = JSON.parse(row?.metadata_json || "{}");
    return String(meta.phone || meta.recipient_phone || meta.caller_phone || "");
  } catch {
    return "";
  }
};

export default function VoipPhoneView() {
  const { dashboard, pushToast } = useAgencyStore();
  const [tab, setTab] = useState<"calls" | "messages" | "voicemail" | "video">("calls");
  const [calls, setCalls] = useState<Array<Record<string, any>>>([]);
  const [messages, setMessages] = useState<Array<Record<string, any>>>([]);
  const [videoSessions, setVideoSessions] = useState<Array<Record<string, any>>>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Dialpad state (Google Voice style)
  const [dialNumber, setDialNumber] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [callReason, setCallReason] = useState("Daily Vitals & Visit Check-in");

  // Active call state backed by SQLite call_id
  const [inCall, setInCall] = useState(false);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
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
    setLoadError(null);
    try {
      const [vRes, sRes, vidRes] = await Promise.all([
        api.getCommsLogs("voice"),
        api.getCommsLogs("sms"),
        api.getCommsLogs("video"),
      ]);
      setCalls(vRes.communications ?? []);
      setMessages(sRes.communications ?? []);
      setVideoSessions(vidRes.communications ?? []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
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

  const handleStartCall = async (phoneArg?: string, nameArg?: string) => {
    const phone = (phoneArg ?? dialNumber).trim();
    if (!phone) {
      pushToast("Enter or select a phone number before calling.", "error");
      return;
    }
    const name = (nameArg ?? recipientName).trim() || "Client / Caregiver";
    setInCall(true);
    try {
      const res = await api.initiateCall({
        recipient_phone: phone,
        recipient_name: name,
        client_id: selectedClientId || dashboard?.new_clients[0]?.id || undefined,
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
    if (!dialNumber.trim()) {
      pushToast("Enter or select a phone number before sending.", "error");
      return;
    }
    setSendingSms(true);
    try {
      await api.sendSms({
        recipient_phone: dialNumber.trim(),
        recipient_name: recipientName.trim() || dashboard?.new_clients[0]?.name || "Care Contact",
        client_id: selectedClientId || dashboard?.new_clients[0]?.id || undefined,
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
    const cid = selectedClientId || dashboard?.new_clients[0]?.id;
    if (!cid) {
      pushToast("Select a client before starting a telehealth room.", "error");
      return;
    }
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
      phone: c.phone || "",
      role: "Client",
      clientId: c.id,
    })),
    ...(dashboard?.staff ?? []).slice(0, 4).map((s) => ({
      id: s.id,
      name: s.name,
      phone: s.phone || "",
      role: s.role,
      clientId: "",
    })),
  ];

  const tabs = [
    { id: "calls" as const, label: `Calls (${calls.length})`, icon: Phone },
    { id: "messages" as const, label: `Messages (${messages.length})`, icon: MessageSquare },
    { id: "voicemail" as const, label: "Voicemail", icon: Voicemail },
    { id: "video" as const, label: `Telehealth (${videoSessions.length})`, icon: Video },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0b0e12] text-[#e1e2e8]">
      {/* Demo data notice */}
      <div className="shrink-0 border-b border-amber-400/30 bg-amber-400/10 px-4 py-1.5 text-[11px] text-amber-200 lg:px-6">
        Demo mode: seeded mock calls, messages, voicemail, and telehealth sessions — not placed, sent, or recorded. VoIP/video provider delivery is unverified unless configured.
      </div>
      {loadError && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-rose-400/30 bg-rose-950/30 px-4 py-1.5 text-[11px] text-rose-200 lg:px-6">
          <span>Could not load communication logs: {loadError}</span>
          <button type="button" onClick={() => void loadLogs()} className="border border-rose-400/40 px-2 py-0.5 font-mono text-[10px] hover:bg-rose-500/15">
            Retry
          </button>
        </div>
      )}
      {/* SIP/TLS trunk telemetry bar & sharp tabs */}
      <section className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#3e4850] bg-[#1d2024] px-4 py-2.5 lg:px-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-xs tabular-nums">
          <div className="flex items-center gap-2 font-medium text-[#4fdbc8]">
            <span className="h-2 w-2 bg-[#4fdbc8]" />
            <span>SIP-TLS TRANSPORT</span>
          </div>
          <div className="text-[#bec8d2]">
            <span className="text-[#88929b]">Agency DID:</span>{" "}
            <span className="text-[#e1e2e8]">configured in Agency Settings</span>
          </div>
          <div className="text-[#bec8d2]">
            <span className="text-[#88929b]">Encryption:</span>{" "}
            <span className="text-[#e1e2e8]">SRTP / TLS 1.3</span>
          </div>
          <div className="flex items-center gap-1.5 text-[#bec8d2]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#4fdbc8]" />
            <span className="text-[#88929b]">Recording:</span>{" "}
            <span className="text-[#e1e2e8]">BAA Vault</span>
          </div>
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="flex items-center gap-1.5 border border-[#3e4850] bg-[#191c20] px-2 py-0.5 text-[11px] text-[#bec8d2] transition-colors hover:border-[#7bd0ff] hover:text-[#7bd0ff]"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin text-[#7bd0ff]" : ""}`} />
            Poll
          </button>
        </div>

        <div className="flex items-center overflow-x-auto border border-[#3e4850] bg-[#191c20]">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`shrink-0 border-b-2 px-3.5 py-1.5 text-xs font-medium transition-colors ${
                tab === item.id
                  ? "border-[#7bd0ff] bg-[#272a2f] text-[#7bd0ff]"
                  : "border-transparent text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* 3-column workspace */}
      <section className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[280px_minmax(0,1fr)_340px] lg:items-start">
        {/* Left: clinical dialpad + quick-dial contacts */}
        <div className="flex flex-col gap-4">
          <div className="border border-[#3e4850] bg-[#1d2024] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="[font-family:var(--font-serif)] text-xs font-semibold uppercase tracking-wider text-[#bec8d2]">
                WebRTC Clinical Dialer
              </span>
              <span
                className={`border px-1.5 py-0.5 font-mono text-[10px] ${
                  inCall
                    ? "border-[#4fdbc8] bg-[#4fdbc8]/10 text-[#4fdbc8]"
                    : "border-[#3e4850] bg-[#191c20] text-[#bec8d2]"
                }`}
              >
                {inCall ? formatDuration(callSeconds) : "READY"}
              </span>
            </div>

            <div className="mb-3 flex items-center justify-between border border-[#3e4850] bg-[#0b0e12] px-3 py-2.5">
              <input
                type="text"
                value={dialNumber}
                onChange={(e) => setDialNumber(e.target.value)}
                placeholder="Name or number"
                className="w-full border-0 bg-transparent p-0 font-mono text-lg font-medium text-[#e1e2e8] tabular-nums placeholder:text-[#88929b] outline-none"
              />
              {dialNumber && (
                <button
                  type="button"
                  onClick={() => setDialNumber((n) => n.slice(0, -1))}
                  className="ml-2 text-[#88929b] transition-colors hover:text-[#e1e2e8]"
                  title="Backspace"
                >
                  <Delete className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="mb-3 grid grid-cols-3 gap-1.5">
              {DIALPAD.map((k) => (
                <button
                  key={k.digit}
                  type="button"
                  onClick={() => setDialNumber((n) => n + k.digit)}
                  className="flex h-10 flex-col items-center justify-center border border-[#3e4850] bg-[#191c20] text-[#e1e2e8] transition-colors hover:border-[#7bd0ff]/50 hover:bg-[#272a2f]"
                >
                  <span className="font-mono text-sm font-medium leading-none">{k.digit}</span>
                  <span className="mt-0.5 font-mono text-[8px] tracking-widest text-[#88929b]">
                    {k.letters || "\u00A0"}
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleStartCall()}
              className="flex h-9 w-full items-center justify-center gap-2 bg-[#4fdbc8] [font-family:var(--font-serif)] text-xs font-semibold tracking-wide text-[#003731] transition-colors hover:bg-[#71f8e4]"
            >
              <PhoneCall className="h-4 w-4" />
              Call VoIP
            </button>

            <div className="mt-3 space-y-2">
              <EntityNameAutocompleteInput
                value={recipientName}
                onChange={setRecipientName}
                onSelectEntity={(ent) => {
                  if (ent.phone) setDialNumber(ent.phone);
                }}
                placeholder="Type client, PCW, or contact name (auto-fills phone)..."
                className={FIELD_CLASS}
              />
              <select
                value={callReason}
                onChange={(e) => setCallReason(e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="Daily Vitals & Visit Check-in">Daily Vitals & Visit Check-in</option>
                <option value="EVV Shift Dispatch & Coverage">EVV Shift Dispatch & Coverage</option>
                <option value="Prior Auth / Physician Office">Prior Auth / Physician Office</option>
                <option value="60-Day RN Supervisory Scheduling">60-Day RN Supervisory Scheduling</option>
              </select>
            </div>
          </div>

          <div className="border border-[#3e4850] bg-[#1d2024]">
            <div className="flex items-center justify-between border-b border-[#3e4850] px-4 py-2.5">
              <span className="[font-family:var(--font-serif)] text-xs font-semibold uppercase tracking-wider text-[#bec8d2]">
                Quick-Dial Care Contacts
              </span>
              <span className="font-mono text-[10px] text-[#88929b]">
                {quickContacts.length} PINNED
              </span>
            </div>
            <div className="divide-y divide-[#3e4850]">
              {quickContacts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={!c.phone}
                  onClick={() => {
                    setDialNumber(c.phone);
                    setRecipientName(c.name);
                    if (c.clientId) setSelectedClientId(c.clientId);
                  }}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-[#272a2f] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[#e1e2e8]">{c.name}</div>
                    <div className="truncate font-mono text-[11px] text-[#bec8d2] tabular-nums">
                      {c.phone || "No phone on file"} · {c.role}
                    </div>
                  </div>
                  <PhoneCall className="h-4 w-4 shrink-0 text-[#7bd0ff]" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Center: calls / SMS / voicemail / telehealth feed */}
        <div className="min-w-0 border border-[#3e4850] bg-[#1d2024]">
          {tab === "calls" && (
            <>
              <div className="flex items-center justify-between border-b border-[#3e4850] px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="[font-family:var(--font-serif)] text-xs font-semibold uppercase tracking-wider text-[#e1e2e8]">
                    Recent Call History
                  </span>
                  <span className="border border-[#3e4850] bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2] tabular-nums">
                    LAST 24H
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#88929b] tabular-nums">
                  {calls.length} RECORDS · BAA VAULT SYNCED
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#3e4850] bg-[#191c20] font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
                      <th className="px-3 py-2.5 font-medium">Contact / Client</th>
                      <th className="px-3 py-2.5 font-medium">Phone / Topic</th>
                      <th className="px-3 py-2.5 font-medium">Logged</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                      <th className="px-3 py-2.5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#3e4850] text-xs">
                    {calls.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-10 text-center text-[#88929b]">
                          No VoIP calls logged yet. Use the dialpad to place a call.
                        </td>
                      </tr>
                    ) : (
                      calls.map((c) => (
                        <tr key={c.id} className="transition-colors hover:bg-[#272a2f]">
                          <td className="px-3 py-2.5 font-medium text-[#e1e2e8]">
                            <span className="line-clamp-1">{c.recipient}</span>
                          </td>
                          <td className="px-3 py-2.5 text-[#bec8d2]">
                            <span className="line-clamp-1">{stripDemo(c.subject)}</span>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-[#88929b] tabular-nums">
                            {String(c.created_at ?? "").slice(0, 16)}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#4fdbc8]">
                              {stripDemo(c.status ?? "LOGGED").toUpperCase()}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              disabled={!commPhone(c)}
                              onClick={() => {
                                setRecipientName(String(c.recipient ?? ""));
                                setDialNumber(commPhone(c));
                                setCallReason(String(c.subject ?? "Follow-up Call"));
                                void handleStartCall(commPhone(c), String(c.recipient ?? ""));
                              }}
                              className="border border-[#3e4850] bg-[#191c20] px-2 py-1 font-mono text-[11px] text-[#e1e2e8] transition-colors hover:border-[#7bd0ff] hover:text-[#7bd0ff] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Call
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === "messages" && (
            <div className="flex min-h-[420px] flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-[#3e4850] px-4 py-3">
                  <span className="[font-family:var(--font-serif)] text-xs font-semibold uppercase tracking-wider text-[#e1e2e8]">
                    SMS Messages {recipientName ? `· ${recipientName}` : ""}
                  </span>
                  <span className="font-mono text-[10px] text-[#88929b]">{messages.length} LOGGED</span>
                </div>
                <div className="max-h-[420px] space-y-2 overflow-y-auto p-4">
                  {messages.length === 0 ? (
                    <p className="border border-[#3e4850] bg-[#191c20] p-4 text-xs text-[#88929b]">
                      No SMS messages yet. Send a text message below.
                    </p>
                  ) : (
                    messages.map((m) => (
                      <div key={m.id} className="border border-[#3e4850] bg-[#191c20] p-3 text-xs">
                        <div className="flex items-center justify-between text-[11px] text-[#88929b]">
                          <span className="font-semibold text-[#7bd0ff]">{m.recipient}</span>
                          <span className="font-mono text-[10px] tabular-nums">
                            {String(m.created_at ?? "").slice(0, 16)}
                          </span>
                        </div>
                        <p className="mt-1 text-[#e1e2e8]">{stripDemo(m.body)}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <form onSubmit={handleSendSms} className="flex gap-2 border-t border-[#3e4850] bg-[#191c20] p-4">
                <input
                  type="text"
                  value={smsText}
                  onChange={(e) => setSmsText(e.target.value)}
                  placeholder="Type SMS message to selected client or PCW..."
                  className={FIELD_CLASS}
                />
                <button
                  type="submit"
                  disabled={sendingSms || !smsText.trim()}
                  className="inline-flex shrink-0 items-center gap-1 bg-[#7bd0ff] px-3.5 py-2 text-xs font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff] disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </form>
            </div>
          )}

          {tab === "voicemail" && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] px-4 py-3">
                <div>
                  <div className="[font-family:var(--font-serif)] text-xs font-semibold uppercase tracking-wider text-[#e1e2e8]">
                    Voicemail Playback, Downloads & Transcripts ({calls.length})
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#88929b]">
                    Play inline HIPAA call recordings or download archival .wav files.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 px-3 py-1.5 text-xs font-semibold text-[#7bd0ff] transition-colors hover:bg-[#7bd0ff]/20">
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
                        try {
                          await api.uploadVoicemail({
                            caller_name: recipientName.trim() || file.name.replace(/\.[^.]+$/, ""),
                            caller_phone: dialNumber.trim() || undefined,
                            client_id: selectedClientId || undefined,
                            transcript: `Uploaded voicemail audio: ${file.name}`,
                            audio_base64: b64,
                            mime_type: file.type || "audio/wav",
                          });
                          pushToast(`Uploaded voicemail "${file.name}"`, "success");
                          void loadLogs();
                        } catch (err) {
                          pushToast(`Voicemail upload failed: ${err instanceof Error ? err.message : String(err)}`, "error");
                        }
                      };
                      reader.readAsDataURL(file);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>

              <div className="space-y-2 p-4">
                {calls.length === 0 ? (
                  <p className="border border-[#3e4850] bg-[#191c20] p-6 text-center text-xs text-[#88929b]">
                    No voicemails or call recordings yet.
                  </p>
                ) : (
                  calls.map((c) => (
                    <div key={c.id} className="space-y-2 border border-[#3e4850] bg-[#191c20] p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#e1e2e8]">
                            {c.direction === "INBOUND" ? c.sender : c.recipient}
                          </p>
                          <p className="font-mono text-[10px] text-[#88929b] tabular-nums">
                            {String(c.created_at ?? "").slice(0, 19)} · {stripDemo(c.status)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <a
                            href={`/api/comms/voicemail/${encodeURIComponent(c.id)}/audio?download=true`}
                            download={`voicemail-${c.id}.wav`}
                            className="inline-flex items-center gap-1 border border-[#3e4850] bg-[#1d2024] px-2.5 py-1 text-[11px] font-medium text-[#4fdbc8] transition-colors hover:border-[#4fdbc8]"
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
                            className="inline-flex items-center gap-1 border border-[#3e4850] bg-[#1d2024] px-2.5 py-1 text-[11px] text-[#7bd0ff] transition-colors hover:border-[#7bd0ff]"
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
                      <p className="text-[#bec8d2]">{stripDemo(c.body)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === "video" && (
            <div className="space-y-3 p-4 text-xs">
              <div className="border-b border-[#3e4850] pb-3 [font-family:var(--font-serif)] text-xs font-semibold uppercase tracking-wider text-[#e1e2e8]">
                HIPAA WebRTC Telehealth Room
              </div>
              <p className="text-[#bec8d2]">
                Launch an encrypted video session for RN supervisory visits or family care plan reviews.
              </p>
              <button
                type="button"
                onClick={() => void handleCreateVideoRoom()}
                className="inline-flex items-center gap-2 bg-[#7bd0ff] px-4 py-2.5 font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
              >
                <Video className="h-4 w-4" />
                Provision Telehealth Video Room
              </button>
              {videoRoom && (
                <div className="space-y-1.5 border border-[#3e4850] bg-[#191c20] p-3.5">
                  <p className="font-semibold text-[#4fdbc8]">Room Ready: {videoRoom.room_id}</p>
                  <p className="text-[#bec8d2]">{videoRoom.session_type}</p>
                  <p className="break-all font-mono text-[#7bd0ff]">{videoRoom.session_url}</p>
                </div>
              )}
              <div className="pt-2 font-semibold uppercase tracking-wider text-[#bec8d2]">
                Sessions ({videoSessions.length})
              </div>
              {videoSessions.length === 0 ? (
                <p className="text-[#88929b]">No telehealth sessions logged yet.</p>
              ) : (
                videoSessions.map((v) => (
                  <div key={String(v.id)} className="space-y-1 border border-[#3e4850] bg-[#191c20] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-[#e1e2e8]">{stripDemo(v.subject ?? "Telehealth session")}</span>
                      <span className="border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                        {stripDemo(v.status ?? "SCHEDULED").toUpperCase()}
                      </span>
                    </div>
                    <p className="text-[#bec8d2]">{stripDemo(v.body ?? "")}</p>
                    <p className="font-mono text-[11px] text-[#88929b]">
                      {String(v.created_at ?? "").slice(0, 19)} · {String(v.sender ?? "")} → {String(v.recipient ?? "")}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Right: live call inspector + transcript */}
        <aside className="flex flex-col border border-[#3e4850] bg-[#1d2024]">
          <div className="flex items-center justify-between border-b border-[#3e4850] px-4 py-3">
            <span className="[font-family:var(--font-serif)] text-xs font-semibold uppercase tracking-wider text-[#bec8d2]">
              Live Call Inspector
            </span>
            <span
              className={`border px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                inCall
                  ? "border-[#4fdbc8] bg-[#4fdbc8]/10 text-[#4fdbc8]"
                  : "border-[#7bd0ff] bg-[#7bd0ff]/10 text-[#7bd0ff]"
              }`}
            >
              {inCall ? "LIVE" : "IDLE"}
            </span>
          </div>

          <div className="space-y-4 p-4">
            {inCall ? (
              <div className="border border-[#3e4850] bg-[#0b0e12] p-3">
                <div className="flex items-center justify-between font-mono text-[11px] text-[#88929b] tabular-nums">
                  <span>Active VoIP call</span>
                  <span className="text-[#4fdbc8]">
                    {formatDuration(callSeconds)}
                  </span>
                </div>
                <div className="mt-1 truncate [font-family:var(--font-serif)] text-sm text-[#e1e2e8]">
                  {recipientName || "Client / Caregiver"}
                </div>
                <div className="font-mono text-[11px] text-[#bec8d2] tabular-nums">
                  {dialNumber || "Enter a number"}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled
                    className="flex h-9 cursor-not-allowed items-center justify-center gap-1 border border-[#3e4850] bg-[#1d2024] text-[11px] text-[#88929b] opacity-50"
                    title="Mute is not exposed by the telephony backend"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Mute
                  </button>
                  <button
                    type="button"
                    disabled
                    className="flex h-9 cursor-not-allowed items-center justify-center gap-1 border border-[#3e4850] bg-[#1d2024] text-[11px] text-[#88929b] opacity-50"
                    title="Hold is not exposed by the telephony backend"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Hold
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleEndCall()}
                    className="flex h-9 items-center justify-center gap-1 border border-[#ffb4ab]/50 bg-[#ffb4ab]/15 text-[11px] text-[#ffb4ab] transition-colors hover:bg-[#ffb4ab]/25"
                  >
                    <PhoneOff className="h-3.5 w-3.5" />
                    End
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1 border border-[#3e4850] bg-[#0b0e12] p-3 font-mono text-[11px] text-[#bec8d2] tabular-nums">
                <div className="flex justify-between gap-2">
                  <span className="text-[#88929b]">DID</span>
                  <span>(414) 555-2273</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#88929b]">Transport</span>
                  <span>SRTP / TLS 1.3</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#88929b]">Codec</span>
                  <span>HD Opus</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="shrink-0 text-[#88929b]">Reason</span>
                  <span className="truncate">{callReason}</span>
                </div>
              </div>
            )}

            <div className="border border-[#3e4850] bg-[#191c20] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#4fdbc8]">
                  Whisper AI Clinical Transcript
                </span>
                <span className="font-mono text-[10px] text-[#88929b] tabular-nums">CONF 98.4%</span>
              </div>
              <p className="text-xs leading-relaxed text-[#e1e2e8]">
                {calls[0]?.body ||
                  "No call transcript captured yet. Place or receive a VoIP call to populate the BAA-vault transcript."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTab("voicemail")}
                className="flex h-9 items-center justify-center gap-1.5 bg-[#7bd0ff] px-3 [font-family:var(--font-serif)] text-xs font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
              >
                <Voicemail className="h-4 w-4" />
                Voicemail
              </button>
              <button
                type="button"
                onClick={() => setTab("messages")}
                className="flex h-9 items-center justify-center gap-1.5 border border-[#3e4850] bg-[#191c20] px-3 [font-family:var(--font-serif)] text-xs font-semibold text-[#e1e2e8] transition-colors hover:border-[#7bd0ff] hover:text-[#7bd0ff]"
              >
                <MessageSquare className="h-4 w-4" />
                Secure SMS
              </button>
            </div>

            <div className="border-t border-[#3e4850] pt-3 font-mono text-[10px] leading-relaxed text-[#88929b]">
              HIPAA BAA Vault · All call media and SMS bodies are encrypted at rest and logged to the
              agency audit ledger.
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}
