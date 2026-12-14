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

  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getInterofficeMessages(
        activeRoomId,
        search.trim() || undefined,
        pinnedOnly,
      );
      setMessages(res.messages ?? []);
    } catch (err) {
      pushToast(`Failed to load messages: ${String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  }, [activeRoomId, search, pinnedOnly, pushToast]);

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

  return (
    <div className="flex h-full min-h-[calc(100vh-1rem)] bg-[#0b1117] text-slate-100">
      {/* Left Rail: Agency Channels & Staff DMs */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-slate-400/15 bg-[#101820]">
        <div className="border-b border-slate-400/15 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-sky-400" />
            <h1 className="text-sm font-bold text-slate-100">
              Agency Interoffice
            </h1>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            HIPAA internal channels & staff DMs
          </p>

          {/* Posting As Switcher */}
          <div className="mt-3">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Active Employee Identity
            </label>
            <select
              value={senderId}
              onChange={(e) => setSenderId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-400/20 bg-[#0b1117] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-500"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.role})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
          {/* Channels */}
          <div>
            <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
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
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      active
                        ? "bg-sky-500/15 font-semibold text-sky-300 ring-1 ring-sky-500/30"
                        : "text-slate-300 hover:bg-slate-800/70"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Hash className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <span className="truncate">{ch.name}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      {ch.urgent_count > 0 && (
                        <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                          {ch.urgent_count}
                        </span>
                      )}
                      {ch.message_count > 0 && (
                        <span className="text-[10px] text-slate-500">
                          {ch.message_count}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direct Messages */}
          <div>
            <div className="mb-1.5 flex items-center justify-between px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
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
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      active
                        ? "bg-sky-500/15 font-semibold text-sky-300 ring-1 ring-sky-500/30"
                        : "text-slate-300 hover:bg-slate-800/70"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-sky-300">
                        {initials(emp.name)}
                        <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#101820]" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-medium">{emp.name}</div>
                        <div className="truncate text-[10px] text-slate-500">
                          {emp.role}
                        </div>
                      </div>
                    </div>
                    {emp.message_count > 0 && (
                      <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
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

      {/* Main Message Thread */}
      <section className="flex flex-1 flex-col overflow-hidden">
        {/* Room Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 bg-[#101820]/90 px-5 py-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-100">
                {activeChannel
                  ? `# ${activeChannel.name}`
                  : activeEmployee
                    ? activeEmployee.name
                    : activeRoomId}
              </h2>
              {activeEmployee && (
                <button
                  type="button"
                  onClick={() => openStaffCrm(activeEmployee.id)}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-sky-300 hover:bg-slate-700"
                >
                  <UserCheck className="h-3 w-3" />
                  Open in PCW CRM
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {activeChannel
                ? activeChannel.description
                : activeEmployee
                  ? `Direct HIPAA internal thread · ${activeEmployee.role}`
                  : "Internal agency thread"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search thread..."
                className="w-44 rounded-lg border border-slate-400/20 bg-[#0b1117] py-1.5 pl-8 pr-2.5 text-xs text-slate-200 outline-none focus:border-sky-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setPinnedOnly((p) => !p)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                pinnedOnly
                  ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
              Pinned
            </button>
          </div>
        </header>

        {/* Messages Feed */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Loading interoffice messages...
            </div>
          ) : messages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-400/20 bg-[#101820]/50 p-8 text-center">
              <MessageSquare className="mx-auto h-7 w-7 text-slate-600" />
              <p className="mt-2 text-xs font-medium text-slate-300">
                No messages in this room yet
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Start a secure agency conversation or tag a client chart below.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`group rounded-xl border p-3.5 transition ${
                  m.is_urgent
                    ? "border-rose-500/35 bg-rose-950/20"
                    : m.is_pinned
                      ? "border-amber-500/30 bg-amber-950/15"
                      : "border-slate-400/15 bg-[#101820]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-xs font-bold text-sky-300 ring-1 ring-sky-500/25">
                      {initials(m.sender_name || "ST")}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openStaffCrm(m.sender_id)}
                          className="text-xs font-semibold text-slate-100 hover:text-sky-300 hover:underline"
                        >
                          {m.sender_name}
                        </button>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                          {m.sender_role}
                        </span>
                        {Boolean(m.is_urgent) && (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                            <AlertTriangle className="h-3 w-3" />
                            URGENT HANDOFF
                          </span>
                        )}
                        {Boolean(m.is_pinned) && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            <Pin className="h-2.5 w-2.5" />
                            Pinned
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500">
                        {m.created_at
                          ? new Date(m.created_at).toLocaleString()
                          : ""}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 opacity-70 transition group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => handleTogglePin(m.id)}
                      title="Pin message"
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-amber-300"
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(m.id)}
                      title="Delete message"
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="mt-2 whitespace-pre-wrap pl-10 text-xs leading-relaxed text-slate-200">
                  {m.body}
                </p>

                {m.client_id && (
                  <div className="mt-2.5 pl-10">
                    <button
                      type="button"
                      onClick={() => openClientEhr(m.client_id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-300 transition hover:bg-sky-500/20"
                    >
                      <HeartPulse className="h-3.5 w-3.5" />
                      Client Chart: {m.client_name || m.client_id}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
          <div ref={feedEndRef} />
        </div>

        {/* Composer (right-padded so bottom-right floating AI / OpenUI pills never intercept Send) */}
        <footer className="border-t border-slate-400/15 bg-[#101820] p-4 pr-52">
          <div className="mb-2.5 flex flex-wrap items-center gap-2.5 text-xs">
            <select
              value={attachedClientId}
              onChange={(e) => setAttachedClientId(e.target.value)}
              aria-label="Attach Client Chart"
              className="rounded-lg border border-slate-400/20 bg-[#0b1117] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-500"
            >
              <option value="">Attach Client Chart (Optional)...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.medicaid_id || c.id})
                </option>
              ))}
            </select>

            {attachedClientId && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-800/80 px-2.5 py-1.5 text-[11px] text-sky-300">
                <input
                  type="checkbox"
                  checked={syncToEhr}
                  onChange={(e) => setSyncToEhr(e.target.checked)}
                  className="accent-sky-400"
                />
                Also log to Client EHR Notes
              </label>
            )}

            <button
              type="button"
              onClick={() => setIsUrgent((u) => !u)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                isUrgent
                  ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                  : "bg-slate-800 text-slate-400 hover:text-slate-200"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {isUrgent ? "Urgent Handoff ON" : "Mark Urgent"}
            </button>

            {voice.supported && (
              <button
                type="button"
                onClick={voice.toggle}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                  voice.listening
                    ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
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

          <div className="flex items-end gap-2">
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
              className="flex-1 resize-none rounded-xl border border-slate-400/20 bg-[#0b1117] px-3.5 py-2.5 text-xs text-slate-100 outline-none focus:border-sky-500"
            />
            <button
              type="button"
              disabled={sending || !body.trim()}
              onClick={() => void handleSend()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-40"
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
