import {
  AlertTriangle,
  Hash,
  HeartPulse,
  MessageSquare,
  Mic,
  MicOff,
  Pin,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useVoiceDictation } from "@/hooks/useVoiceDictation";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

/* Seeded demo rows carry [DEMO]/DEMO_ markers in storage; the module banner
   states demo mode once, so rows display clean. */
const stripDemo = (s: unknown) => String(s ?? "").replace(/^\[DEMO\]\s*/i, "").replace(/^DEMO[_-]/i, "");

interface ChannelRoom {
  id: string;
  name: string;
  label: string;
  description: string;
  message_count: number;
  urgent_count: number;
  last_activity?: string | null;
}

interface EmployeeRoom {
  id: string;
  room_id: string;
  name: string;
  role: string;
  status: string;
  message_count: number;
  urgent_count: number;
  last_activity?: string | null;
}

function formatMessageTime(value: unknown): string {
  if (!value) return "";
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function InterofficeChatView() {
  const {
    pushToast,
    openClientEhr,
    openStaffCrm,
    selectedInterofficeRoomId,
  } = useAgencyStore();

  const [channels, setChannels] = useState<ChannelRoom[]>([]);
  const [employees, setEmployees] = useState<EmployeeRoom[]>([]);
  const [clients, setClients] = useState<Array<Record<string, any>>>([]);
  const [activeRoomId, setActiveRoomId] = useState<string>(
    selectedInterofficeRoomId || "general",
  );
  const [messages, setMessages] = useState<Array<Record<string, any>>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [pinnedOnly, setPinnedOnly] = useState(false);

  // Active employee identity switcher (allows testing interoffice between any agency staff)
  const [senderId, setSenderId] = useState("rn-rachel");

  // Composer state
  const [body, setBody] = useState("");
  const [attachedClientId, setAttachedClientId] = useState("");
  const [isUrgent, setIsUrgent] = useState(false);
  const [syncToEhr, setSyncToEhr] = useState(false);
  const [sending, setSending] = useState(false);

  const feedEndRef = useRef<HTMLDivElement>(null);

  const voice = useVoiceDictation((transcript) => {
    setBody((prev) => (prev ? `${prev} ${transcript}` : transcript));
  });

  useEffect(() => {
    if (selectedInterofficeRoomId) {
      setActiveRoomId(selectedInterofficeRoomId);
    }
  }, [selectedInterofficeRoomId]);

  const loadRooms = useCallback(async () => {
    try {
      const [roomRes, clientRes] = await Promise.all([
        api.getInterofficeRooms(),
        api.getEhrClients(),
      ]);
      setChannels(roomRes.channels ?? []);
      setEmployees(roomRes.employees ?? []);
      setClients(clientRes.clients ?? []);
    } catch (err) {
      pushToast(`Failed to load interoffice rooms: ${String(err)}`, "error");
    }
  }, [pushToast]);

  // Debounce free-text search so each keystroke doesn't refetch the thread.
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setMessages([]);
    try {
      const res = await api.getInterofficeMessages(
        activeRoomId,
        debouncedSearch.trim() || undefined,
        pinnedOnly,
      );
      setMessages(res.messages ?? []);
    } catch (err) {
      pushToast(`Failed to load messages: ${String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  }, [activeRoomId, debouncedSearch, pinnedOnly, pushToast]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const activeChannel = channels.find((c) => c.id === activeRoomId);
  const activeEmployee = employees.find((e) => e.room_id === activeRoomId);
  const currentSender =
    employees.find((e) => e.id === senderId) || {
      id: "rn-rachel",
      name: "Rachel Vance, RN",
      role: "RN Supervisor",
    };

  async function handleSend() {
    if (!body.trim()) return;
    setSending(true);
    try {
      const isDm = activeRoomId.startsWith("dm:");
      const res = await api.sendInterofficeMessage({
        room_type: isDm ? "dm" : "channel",
        room_id: activeRoomId,
        sender_id: currentSender.id,
        sender_name: currentSender.name,
        sender_role: currentSender.role,
        recipient_id: isDm ? activeEmployee?.id : null,
        recipient_name: isDm ? activeEmployee?.name : null,
        client_id: attachedClientId || null,
        body: body.trim(),
        is_urgent: isUrgent,
        sync_to_ehr: Boolean(attachedClientId && syncToEhr),
      });
      setBody("");
      setIsUrgent(false);
      if (res.ehr_note_id) {
        pushToast("Message sent & logged to Client EHR handoff notes.", "success");
      } else {
        pushToast("Interoffice message delivered.", "success");
      }
      await Promise.all([loadMessages(), loadRooms()]);
    } catch (err) {
      pushToast(`Send failed: ${String(err)}`, "error");
    } finally {
      setSending(false);
    }
  }

  async function handleTogglePin(msgId: string) {
    try {
      await api.toggleInterofficePin(msgId);
      await loadMessages();
    } catch (err) {
      pushToast(`Pin failed: ${String(err)}`, "error");
    }
  }

  async function handleDelete(msgId: string) {
    try {
      await api.deleteInterofficeMessage(msgId);
      pushToast("Message removed.", "info");
      await Promise.all([loadMessages(), loadRooms()]);
    } catch (err) {
      pushToast(`Delete failed: ${String(err)}`, "error");
    }
  }

  function initials(name: string) {
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || "")
      .join("")
      .toUpperCase();
  }

  const roomTitle = activeChannel
    ? `# ${activeChannel.name}`
    : activeEmployee
      ? activeEmployee.name
      : activeRoomId;

  const roomDescription = activeChannel
    ? activeChannel.description
    : activeEmployee
      ? `Direct HIPAA internal thread · ${activeEmployee.role}`
      : "Internal agency thread";

  const urgentCount = messages.filter((m) => Boolean(m.is_urgent)).length;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#0b0e12] text-[#e1e2e8] lg:flex-row">
      {/* Left: thread sidebar */}
      <aside className="flex w-full shrink-0 flex-col border-b border-[#3e4850] bg-[#191c20] lg:h-full lg:w-[310px] lg:border-b-0 lg:border-r">
        <div className="border-b border-[#3e4850] p-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-[#7bd0ff]" />
            <h1 className="[font-family:var(--font-serif)] text-sm font-semibold text-[#e1e2e8]">
              Agency Interoffice
            </h1>
          </div>
          <p className="mt-0.5 text-[11px] text-[#88929b]">
            HIPAA internal channels &amp; staff DMs · Demo mode: seeded mock team messages
          </p>
          <div className="mt-2.5">
            <label className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
              Posting as
            </label>
            <select
              value={senderId}
              onChange={(e) => setSenderId(e.target.value)}
              className="mt-1 w-full border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none transition-colors focus:border-[#7bd0ff]"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.role})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="border-b border-[#3e4850] p-3">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-[#88929b]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search thread messages..."
              className="w-full border border-[#3e4850] bg-[#0b0e12] py-2 pl-8 pr-3 text-xs text-[#e1e2e8] placeholder:text-[#88929b] outline-none transition-colors focus:border-[#7bd0ff]"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto py-3">
          <div>
            <div className="mb-1.5 px-3 font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
              Agency Channels
            </div>
            <div className="space-y-0.5">
              {channels.map((ch) => {
                const active = activeRoomId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setActiveRoomId(ch.id)}
                    className={`flex w-full items-center justify-between border-l-2 px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? "border-[#7bd0ff] bg-[#1d2024] font-semibold text-[#e1e2e8]"
                        : "border-transparent text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Hash className={`h-3.5 w-3.5 shrink-0 ${active ? "text-[#7bd0ff]" : "text-[#88929b]"}`} />
                      <span className="truncate">{ch.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      {ch.urgent_count > 0 && (
                        <span className="border border-[#ffb4ab]/40 bg-[#ffb4ab]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#ffb4ab]">
                          {ch.urgent_count}
                        </span>
                      )}
                      {ch.message_count > 0 && (
                        <span className="font-mono text-[10px] text-[#88929b] tabular-nums">
                          {ch.message_count}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between px-3 font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
              <span>Direct Messages (Staff)</span>
              <Users className="h-3 w-3" />
            </div>
            <div className="space-y-0.5">
              {employees.map((emp) => {
                const active = activeRoomId === emp.room_id;
                return (
                  <button
                    key={emp.room_id}
                    type="button"
                    onClick={() => setActiveRoomId(emp.room_id)}
                    className={`flex w-full items-center justify-between border-l-2 px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? "border-[#7bd0ff] bg-[#1d2024] font-semibold text-[#e1e2e8]"
                        : "border-transparent text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="relative flex h-6 w-6 shrink-0 items-center justify-center border border-[#3e4850] bg-[#272a2f] font-mono text-[10px] font-bold text-[#7bd0ff]">
                        {initials(emp.name)}
                        <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 bg-[#4fdbc8]" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-medium">{emp.name}</div>
                        <div className="truncate font-mono text-[10px] text-[#88929b]">
                          {emp.role}
                        </div>
                      </div>
                    </div>
                    {emp.message_count > 0 && (
                      <span className="shrink-0 border border-[#3e4850] bg-[#0b0e12] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2] tabular-nums">
                        {emp.message_count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Right: conversation pane */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#3e4850] bg-[#191c20] px-4 py-3 lg:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="truncate [font-family:var(--font-serif)] text-sm font-semibold tracking-tight text-[#e1e2e8]">
                {roomTitle}
              </h2>
              <span className="border border-[#4fdbc8] bg-[#4fdbc8]/10 px-2 py-0.5 font-mono text-[10px] font-medium tracking-wide text-[#4fdbc8]">
                ENCRYPTED INTEROFFICE
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#bec8d2]">
              <span>{roomDescription}</span>
              <span className="text-[#88929b]">·</span>
              <span className="font-mono text-[#e1e2e8] tabular-nums">{activeRoomId}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setPinnedOnly((p) => !p)}
              className={`inline-flex items-center gap-1 border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                pinnedOnly
                  ? "border-[#7bd0ff]/50 bg-[#7bd0ff]/10 text-[#7bd0ff]"
                  : "border-[#3e4850] bg-[#1d2024] text-[#bec8d2] hover:border-[#7bd0ff] hover:text-[#e1e2e8]"
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
              Pinned
            </button>
            {activeEmployee && (
              <button
                type="button"
                onClick={() => openStaffCrm(activeEmployee.id)}
                className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 text-xs font-medium text-[#e1e2e8] transition-colors hover:border-[#7bd0ff] hover:text-[#7bd0ff]"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#7bd0ff]" />
                Open in PCW CRM
              </button>
            )}
          </div>
        </div>

        {/* Shift/room context banner */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#3e4850] bg-[#1d2024] px-4 py-2 lg:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <span className="h-2 w-2 shrink-0 bg-[#4fdbc8]" />
            <span className="truncate font-mono text-[11px] text-[#e1e2e8] tabular-nums">
              ROOM {activeRoomId.toUpperCase()} · {messages.length} MESSAGES · {urgentCount} URGENT
            </span>
          </div>
          <span className="hidden shrink-0 font-mono text-[10px] text-[#4fdbc8] md:inline">
            HIPAA INTERNAL ROUTE
          </span>
        </div>

        {/* Message stream */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 lg:px-6">
          {loading ? (
            <div className="py-12 text-center font-mono text-xs text-[#88929b]">
              Loading interoffice messages...
            </div>
          ) : messages.length === 0 ? (
            <div className="border border-dashed border-[#3e4850] bg-[#191c20]/50 p-8 text-center">
              <MessageSquare className="mx-auto h-7 w-7 text-[#88929b]" />
              <p className="mt-2 text-xs font-medium text-[#bec8d2]">
                No messages in this room yet
              </p>
              <p className="mt-1 text-[11px] text-[#88929b]">
                Start a secure agency conversation or tag a client chart below.
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const outbound = m.sender_id === currentSender.id;
              return (
                <div
                  key={m.id}
                  className={`group flex max-w-2xl flex-col ${
                    outbound ? "ml-auto items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`mb-1 flex flex-wrap items-center gap-2 ${
                      outbound ? "justify-end" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openStaffCrm(m.sender_id)}
                      className={`text-xs font-medium hover:underline ${
                        outbound ? "text-[#7bd0ff]" : "text-[#e1e2e8]"
                      }`}
                    >
                      {m.sender_name}
                    </button>
                    <span className="border border-[#3e4850] px-1 py-0.5 font-mono text-[10px] text-[#88929b]">
                      {m.sender_role}
                    </span>
                    <span className="font-mono text-[11px] text-[#88929b] tabular-nums">
                      {formatMessageTime(m.created_at)}
                    </span>
                    {Boolean(m.is_urgent) && (
                      <span className="inline-flex items-center gap-1 border border-[#ffb4ab]/40 bg-[#ffb4ab]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#ffb4ab]">
                        <AlertTriangle className="h-3 w-3" />
                        URGENT HANDOFF
                      </span>
                    )}
                    {Boolean(m.is_pinned) && (
                      <span className="inline-flex items-center gap-1 border border-[#7bd0ff]/40 bg-[#7bd0ff]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#7bd0ff]">
                        <Pin className="h-2.5 w-2.5" />
                        Pinned
                      </span>
                    )}
                  </div>

                  <div
                    className={`border px-4 py-2.5 text-[13px] leading-relaxed text-[#e1e2e8] ${
                      m.is_urgent
                        ? "border-[#ffb4ab]/35 bg-[#93000a]/20"
                        : m.is_pinned
                          ? "border-[#7bd0ff]/30 bg-[#7bd0ff]/8"
                          : outbound
                            ? "border-[#7bd0ff]/40 bg-[#272a2f]"
                            : "border-[#3e4850] bg-[#1d2024]"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{stripDemo(m.body)}</p>
                    {m.client_id && (
                      <div className="mt-2 border-t border-[#3e4850] pt-2">
                        <button
                          type="button"
                          onClick={() => openClientEhr(m.client_id)}
                          className="inline-flex items-center gap-1.5 border border-[#7bd0ff]/30 bg-[#7bd0ff]/10 px-2.5 py-1 font-mono text-[11px] font-medium text-[#7bd0ff] transition-colors hover:bg-[#7bd0ff]/20"
                        >
                          <HeartPulse className="h-3.5 w-3.5" />
                          Client Chart: {m.client_name || m.client_id}
                        </button>
                      </div>
                    )}
                  </div>

                  <div
                    className={`mt-1 flex items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 ${
                      outbound ? "justify-end" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void handleTogglePin(m.id)}
                      title="Pin message"
                      className="p-1 text-[#88929b] transition-colors hover:bg-[#272a2f] hover:text-[#7bd0ff]"
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(m.id)}
                      title="Delete message"
                      className="p-1 text-[#88929b] transition-colors hover:bg-[#272a2f] hover:text-[#ffb4ab]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
          <div ref={feedEndRef} />
        </div>

        {/* Composer */}
        <footer className="shrink-0 border-t border-[#3e4850] bg-[#191c20]">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#3e4850] px-4 py-2">
            <select
              value={attachedClientId}
              onChange={(e) => setAttachedClientId(e.target.value)}
              aria-label="Attach Client Chart"
              className="border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none transition-colors focus:border-[#7bd0ff]"
            >
              <option value="">Attach Client Chart (Optional)...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.medicaid_id || c.id})
                </option>
              ))}
            </select>

            {attachedClientId && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-2.5 py-1.5 text-[11px] text-[#7bd0ff]">
                <input
                  type="checkbox"
                  checked={syncToEhr}
                  onChange={(e) => setSyncToEhr(e.target.checked)}
                  className="accent-[#7bd0ff]"
                />
                Also log to Client EHR Notes
              </label>
            )}

            <button
              type="button"
              onClick={() => setIsUrgent((u) => !u)}
              className={`inline-flex items-center gap-1 border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                isUrgent
                  ? "border-[#ffb4ab]/50 bg-[#ffb4ab]/15 text-[#ffb4ab]"
                  : "border-[#3e4850] bg-[#1d2024] text-[#bec8d2] hover:text-[#e1e2e8]"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {isUrgent ? "Urgent Handoff ON" : "Mark Urgent"}
            </button>

            {voice.supported && (
              <button
                type="button"
                onClick={voice.toggle}
                className={`inline-flex items-center gap-1 border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  voice.listening
                    ? "border-[#ffb4ab]/50 bg-[#ffb4ab]/15 text-[#ffb4ab]"
                    : "border-[#3e4850] bg-[#1d2024] text-[#bec8d2] hover:text-[#e1e2e8]"
                }`}
              >
                {voice.listening ? (
                  <>
                    <MicOff className="h-3.5 w-3.5" />
                    Stop Dictation
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" />
                    Dictate
                  </>
                )}
              </button>
            )}
          </div>

          <div className="flex items-end gap-2 p-4 pr-4 lg:pr-52">
            <textarea
              rows={2}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={`Message ${activeChannel ? `#${activeChannel.name}` : activeEmployee?.name || activeRoomId} as ${currentSender.name}... (Enter to send)`}
              className="flex-1 resize-none border border-[#3e4850] bg-[#0b0e12] px-3.5 py-2.5 text-xs text-[#e1e2e8] placeholder:text-[#88929b] outline-none transition-colors focus:border-[#7bd0ff]"
            />
            <button
              type="button"
              disabled={sending || !body.trim()}
              onClick={() => void handleSend()}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 bg-[#7bd0ff] px-4 text-xs font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
