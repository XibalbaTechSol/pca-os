import {
  FileText,
  Inbox,
  Lock,
  Pencil,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import React, { useState } from "react";
import EntityNameAutocompleteInput from "@/components/shared/EntityNameAutocompleteInput";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";


/* Seeded demo rows carry [DEMO]/DEMO_ markers in storage; the module banner
   states demo mode once, so rows display clean. */
const stripDemo = (s: unknown) => String(s ?? "").replace(/^\[DEMO\]\s*/i, "").replace(/^DEMO[_-]/i, "");

const EMAIL_TEMPLATES = [
  {
    label: "MCO Care Coordination",
    subject: "Care Coordination Update — Wisconsin Medicaid Personal Care",
    body: "Hello Care Manager,\n\nAttached is the updated Plan of Care and weekly EVV utilization summary for our shared member. Please let us know if you need any additional clinical documentation.\n\nBest regards,\nPersonal Care Agency RN Team",
  },
  {
    label: "60-Day Recertification",
    subject: "Upcoming 60-Day Recertification & CMS-485 Renewal",
    body: "Hello,\n\nOur 60-day Plan of Care recertification window is approaching. We have scheduled the RN supervisory home visit and will submit the renewed CMS-485 for signature.\n\nThank you,\nAgency Clinical Operations",
  },
  {
    label: "Physician Order Follow-Up",
    subject: "Follow-Up: Signed Physician F2F & Personal Care Orders",
    body: "Hello Clinic Team,\n\nFollowing up on our HIPAA fax requesting signed Face-to-Face (42 CFR 440.70) and Personal Care Orders for Medicaid Prior Authorization. Please fax back at your earliest convenience.\n\nThank you.",
  },
];

type FolderId =
  | "all"
  | "inbox"
  | "unread"
  | "starred"
  | "sent"
  | "phi"
  | "mco"
  | "physicians";

const FIELD_CLASS =
  "w-full border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8] placeholder:text-[#88929b] outline-none transition-colors focus:border-[#7bd0ff]";

export default function EmailCenterView() {
  const { dashboard, loadDashboard, pushToast } = useAgencyStore();
  const [folder, setFolder] = useState<FolderId>("all");
  const [search, setSearch] = useState("");
  const [starredIds, setStarredIds] = useState<Record<string, boolean>>({});
  const [readIds, setReadIds] = useState<Record<string, boolean>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Floating Gmail-style New Mail Composer
  const [composeOpen, setComposeOpen] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [ccRecipient, setCcRecipient] = useState("");
  const [quickFill, setQuickFill] = useState("");
  const [clientId, setClientId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [phiEncrypt, setPhiEncrypt] = useState(true);
  const [sending, setSending] = useState(false);

  const allEmails = dashboard?.emails ?? [];
  const isDemo = (e: (typeof allEmails)[number]) =>
    String(e.status ?? "").toUpperCase() === "DEMO" ||
    String(e.subject ?? "").startsWith("[DEMO]") ||
    String(e.metadata_json ?? "").includes('"demo": true');
  const demoCount = allEmails.filter(isDemo).length;
  const hayOf = (e: (typeof allEmails)[number]) =>
    `${e.subject ?? ""} ${e.recipient ?? ""} ${e.sender ?? ""} ${e.body ?? ""}`.toLowerCase();
  const filtered = allEmails.filter((e) => {
    const dir = String(e.direction ?? "").toUpperCase();
    const hay = `${e.subject ?? ""} ${e.recipient ?? ""} ${e.sender ?? ""} ${e.body ?? ""}`.toLowerCase();
    if (folder === "inbox" && dir !== "INBOUND") return false;
    if (folder === "unread" && (readIds[e.id] || e.is_read)) return false;
    if (folder === "starred" && !(starredIds[e.id] ?? e.is_starred)) return false;
    if (folder === "sent" && dir !== "OUTBOUND") return false;
    if (folder === "phi" && !e.client_name && !hay.includes("hipaa")) return false;
    if (folder === "mco" && !hay.includes("mco") && !hay.includes("medicaid") && !hay.includes("care manager") && !hay.includes("forwardhealth")) return false;
    if (folder === "physicians" && !hay.includes("dr.") && !hay.includes("md") && !hay.includes("physician") && !hay.includes("f2f") && !hay.includes("485")) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return hay.includes(q);
  });

  const selected = filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? null;

  const toggleStar = async (id: string) => {
    setStarredIds((s) => ({ ...s, [id]: !s[id] }));
    try {
      await api.toggleCommStar(id);
      void loadDashboard();
    } catch {
      // ignore if offline
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipient.trim() || !subject.trim()) return;
    setSending(true);
    try {
      const cl = dashboard?.new_clients.find((c) => c.id === clientId);
      const finalSubject = phiEncrypt && !subject.startsWith("[HIPAA]")
        ? `[HIPAA] ${subject.trim()}`
        : subject.trim();
      await api.sendEmail({
        recipient: recipient.trim(),
        cc: ccRecipient.trim() || undefined,
        subject: finalSubject,
        body: body.trim() || subject.trim(),
        client_id: cl?.id,
        client_name: cl?.name,
      });
      pushToast(`Email logged for ${recipient.trim()} — delivery not verified`, "success");
      setRecipient("");
      setCcRecipient("");
      setSubject("");
      setBody("");
      setComposeOpen(false);
      void loadDashboard();
    } catch (err) {
      pushToast(`Email send failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setSending(false);
    }
  };

  const folders = [
    { id: "all", label: "All Mail", count: allEmails.length, icon: FileText },
    {
      id: "inbox",
      label: "Inbox",
      count: allEmails.filter((e) => String(e.direction ?? "").toUpperCase() === "INBOUND").length,
      icon: Inbox,
    },
    {
      id: "unread",
      label: "Unread",
      count: allEmails.filter((e) => !readIds[e.id] && !e.is_read).length,
      icon: FileText,
    },
    {
      id: "starred",
      label: "Starred",
      count: allEmails.filter((e) => starredIds[e.id] ?? e.is_starred).length,
      icon: Star,
    },
    {
      id: "sent",
      label: "Sent",
      count: allEmails.filter((e) => String(e.direction ?? "").toUpperCase() === "OUTBOUND").length,
      icon: Send,
    },
    {
      id: "phi",
      label: "PHI-linked",
      count: allEmails.filter((e) => e.client_name || String(e.subject ?? "").toLowerCase().includes("hipaa")).length,
      icon: Lock,
    },
    {
      id: "mco",
      label: "MCO / Payers",
      count: allEmails.filter((e) => ["mco", "medicaid", "care manager", "forwardhealth"].some((k) => hayOf(e).includes(k))).length,
      icon: ShieldCheck,
    },
    {
      id: "physicians",
      label: "Physicians",
      count: allEmails.filter((e) => ["dr.", "md", "physician", "f2f", "485"].some((k) => hayOf(e).includes(k))).length,
      icon: FileText,
    },
  ] as const;

  const openReply = (from: string, reSubject: string) => {
    setRecipient(from);
    setSubject(`Re: ${reSubject}`);
    setComposeOpen(true);
  };
  /** Reply to the other party: inbound → sender, outbound → recipient. */
  const replyAddress = (m: Record<string, any>): string => {
    const raw = String(
      (m.direction === "OUTBOUND" ? m.recipient : m.sender) ?? m.sender ?? "",
    );
    const email = raw.match(/<([^>]+)>/)?.[1] ?? raw;
    return email.trim();
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-[#0b0e12] text-[#e1e2e8] lg:flex-row">
      {/* Left column: compose, folders, Transport status */}
      <aside className="flex w-full shrink-0 flex-col justify-between border-b border-[#3e4850] bg-[#191c20] lg:min-h-0 lg:w-[220px] lg:border-b-0 lg:border-r">
        <div className="flex flex-col gap-3 p-3">
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="flex w-full items-center justify-center gap-1.5 bg-[#7bd0ff] px-3 py-2 [font-family:var(--font-serif)] text-xs font-semibold tracking-tight text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
          >
            <Pencil className="h-3.5 w-3.5" />
            + Compose
          </button>

          <nav className="mt-1 flex gap-0.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {folders.map((item) => {
              const Icon = item.icon;
              const active = folder === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFolder(item.id as FolderId)}
                  className={`flex shrink-0 items-center justify-between gap-3 border-l-2 px-2.5 py-1.5 text-xs transition-colors lg:w-full ${
                    active
                      ? "border-[#7bd0ff] bg-[#272a2f] font-medium text-[#e1e2e8]"
                      : "border-transparent text-[#bec8d2] hover:bg-[#272a2f]/60 hover:text-[#e1e2e8]"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? "text-[#7bd0ff]" : "text-[#88929b]"}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== null && (
                    <span
                      className={`shrink-0 font-mono text-[11px] tabular-nums ${
                        active ? "text-[#7bd0ff]" : "text-[#88929b]"
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden border-t border-[#3e4850] bg-[#0b0e12] p-3 lg:block">
          <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
            Transport status
          </div>
          <div className="flex flex-col gap-1.5 font-mono text-[11px] tabular-nums">
            <div className="flex items-center gap-1.5 text-[#4fdbc8]">
              <Lock className="h-3.5 w-3.5" />
              <span>SMTP transport: not verified</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#bec8d2]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#4fdbc8]" />
              <span>BAA: not verified in app</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#bec8d2]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#7bd0ff]" />
              <span>Handle PHI per agency policy</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Middle column: search + encrypted thread list */}
      <section className="flex min-h-0 w-full flex-1 flex-col border-b border-[#3e4850] bg-[#0b0e12] lg:w-[330px] lg:flex-none lg:border-b-0 lg:border-r">
        <div className="shrink-0 border-b border-[#3e4850] bg-[#191c20] p-2.5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-[#88929b]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search mail..."
              className="w-full border border-[#3e4850] bg-[#0b0e12] py-1.5 pl-8 pr-2.5 text-xs text-[#e1e2e8] placeholder:text-[#88929b] outline-none transition-colors focus:border-[#7bd0ff]"
            />
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="ml-1.5 shrink-0 border border-[#3e4850] bg-[#1d2024] p-1.5 text-[#bec8d2] transition-colors hover:border-[#7bd0ff] hover:text-[#7bd0ff]"
              title="Refresh Mail"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {demoCount > 0 && (
          <div className="shrink-0 border-b border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[11px] leading-snug text-amber-200">
            Demo mode: {demoCount} seeded mock email{demoCount === 1 ? "" : "s"} — not sent or delivered, no real PHI.
          </div>
        )}
        <div className="min-h-0 flex-1 divide-y divide-[#3e4850] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#88929b]">
              No messages in this folder. Click <strong className="text-[#bec8d2]">Compose</strong> to write a message.
            </div>
          ) : (
            filtered.map((em) => {
              const isSelected = selected?.id === em.id;
              const isStarred = starredIds[em.id] ?? Boolean(em.is_starred);
              return (
                <div
                  key={em.id}
                  onClick={() => {
                    setSelectedId(em.id);
                    setReadIds((r) => ({ ...r, [em.id]: true }));
                    void api.markCommRead(em.id).catch(() => {});
                  }}
                  className={`cursor-pointer border-l-2 px-3 py-3 text-xs transition-colors ${
                    isSelected
                      ? "border-[#7bd0ff] bg-[#272a2f]"
                      : "border-transparent bg-[#191c20] hover:bg-[#1d2024]"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Lock className="h-3 w-3 shrink-0 text-[#4fdbc8]" />
                      <span className={`truncate text-xs ${readIds[em.id] || em.is_read ? "font-normal text-[#bec8d2]" : "font-semibold text-[#e1e2e8]"}`}>
                        {String(em.direction ?? "").toUpperCase() === "INBOUND" ? em.sender : em.recipient}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          void toggleStar(em.id);
                        }}
                        className={isStarred ? "text-[#4fdbc8]" : "text-[#88929b] hover:text-[#bec8d2]"}
                        title="Star thread"
                      >
                        <Star className="h-3 w-3" />
                      </button>
                      <span className="font-mono text-[10px] text-[#88929b] tabular-nums">
                        {String(em.created_at ?? "").slice(0, 10)}
                      </span>
                    </div>
                  </div>
                  <div className="mb-1 truncate text-xs font-medium text-[#7bd0ff]">
                    {stripDemo(em.subject)}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] text-[#bec8d2]">{em.body}</span>
                    <span className="shrink-0 border border-[#4fdbc8] bg-[#4fdbc8]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#4fdbc8]">
                      PHI-linked
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Right column: reading pane + quick encrypted reply */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#0b0e12]">
        {selected ? (
          <>
            <div className="shrink-0 border-b border-[#3e4850] bg-[#191c20] px-5 py-4">
              <div className="mb-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="mb-1.5 break-words [font-family:var(--font-serif)] text-lg font-semibold leading-snug tracking-tight text-[#e1e2e8]">
                    {stripDemo(selected.subject)}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex items-center gap-1 border border-[#4fdbc8] bg-[#4fdbc8]/15 px-2 py-0.5 font-mono text-[10px] text-[#4fdbc8]">
                      <Lock className="h-3 w-3" />
                      Email log · delivery unverified
                    </span>
                    <span className="font-mono text-[11px] text-[#88929b] tabular-nums">
                      {String(selected.created_at ?? "").slice(0, 19)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openReply(replyAddress(selected), selected.subject)}
                  className="flex shrink-0 items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-2.5 py-1.5 text-xs text-[#bec8d2] transition-colors hover:border-[#7bd0ff] hover:text-[#e1e2e8]"
                >
                  <Send className="h-3.5 w-3.5" />
                  Reply
                </button>
              </div>
              <div className="grid grid-cols-[52px_1fr] gap-y-1 text-xs">
                <span className="font-mono text-[#88929b]">From:</span>
                <span className="truncate font-medium text-[#e1e2e8]">{selected.sender}</span>
                <span className="font-mono text-[#88929b]">To:</span>
                <span className="truncate text-[#bec8d2]">{selected.recipient}</span>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="max-w-3xl space-y-4">
                <div className="grid grid-cols-2 gap-4 border border-[#3e4850] bg-[#1d2024] p-3.5 font-mono text-xs tabular-nums sm:grid-cols-3">
                  <div>
                    <div className="mb-0.5 text-[10px] uppercase text-[#88929b]">Status</div>
                    <div className="text-[#4fdbc8]">{selected.status ?? "DELIVERED"}</div>
                  </div>
                  <div>
                    <div className="mb-0.5 text-[10px] uppercase text-[#88929b]">Linked Client</div>
                    <div className="truncate text-[#e1e2e8]">{selected.client_name ?? "Unlinked"}</div>
                  </div>
                  <div>
                    <div className="mb-0.5 text-[10px] uppercase text-[#88929b]">Channel</div>
                    <div className="text-[#7bd0ff]">Email</div>
                  </div>
                </div>

                <div className="whitespace-pre-wrap text-[13px] leading-relaxed text-[#e1e2e8]">
                  {selected.body}
                </div>
              </div>
            </div>

            <div className="shrink-0 border-t border-[#3e4850] bg-[#191c20] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border border-[#3e4850] bg-[#0b0e12] px-3 py-2">
                <span className="flex items-center gap-2 font-mono text-[11px] text-[#88929b]">
                  <Lock className="h-3.5 w-3.5 text-[#4fdbc8]" />
                  Transport/BAA not verified in app — confirm before sending PHI
                </span>
                <button
                  type="button"
                  onClick={() => openReply(replyAddress(selected), selected.subject)}
                  className="flex items-center gap-1.5 bg-[#7bd0ff] px-3 py-1.5 [font-family:var(--font-serif)] text-xs font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-[#88929b]">
            <FileText className="h-8 w-8 opacity-40" />
            <p>Select a conversation thread to read</p>
          </div>
        )}
      </section>

      {/* Floating compose window */}
      {composeOpen && (
        <div className="fixed bottom-4 right-4 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg overflow-y-auto border border-[#3e4850] bg-[#191c20] shadow-2xl sm:bottom-6 sm:right-6">
          <div className="flex items-center justify-between border-b border-[#3e4850] bg-[#272a2f] px-4 py-2.5">
            <div className="flex items-center gap-2 [font-family:var(--font-serif)] text-xs font-semibold text-[#e1e2e8]">
              <Lock className="h-3.5 w-3.5 text-[#4fdbc8]" />
              New Message
            </div>
            <button
              type="button"
              onClick={() => setComposeOpen(false)}
              className="text-[#bec8d2] transition-colors hover:text-[#e1e2e8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSend} className="space-y-2.5 p-4 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {EMAIL_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setSubject(tpl.subject);
                    setBody(tpl.body);
                  }}
                  className="border border-[#3e4850] bg-[#1d2024] px-2 py-1 text-[11px] text-[#bec8d2] transition-colors hover:border-[#7bd0ff] hover:text-[#7bd0ff]"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
            <EntityNameAutocompleteInput
              value={quickFill}
              onChange={setQuickFill}
              onSelectEntity={(ent) => {
                if (ent.email) setRecipient(ent.email);
                if (ent.entity_type === "client") setClientId(ent.id);
                setQuickFill("");
              }}
              placeholder="Quick-fill To: type client, PCW, or physician name..."
              className={FIELD_CLASS}
            />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="email"
                required
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="To (Recipient Email) *"
                className={FIELD_CLASS}
              />
              <input
                type="email"
                value={ccRecipient}
                onChange={(e) => setCcRecipient(e.target.value)}
                placeholder="CC (Optional)"
                className={FIELD_CLASS}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={clientId}
                onChange={async (e) => {
                  const cid = e.target.value;
                  setClientId(cid);
                  if (!cid) return;
                  try {
                    const chart = await api.getEhrClientDetail(cid);
                    const dx = Array.isArray(chart.diagnoses)
                      ? chart.diagnoses.map((d: any) => (typeof d === "string" ? d : d.code || d.description)).join(", ")
                      : "";
                    setSubject(
                      `Care Coordination Update — ${chart.name} (${chart.medicaid_id || chart.id})`,
                    );
                    setBody(
                      `Hello,\n\nSharing encrypted care coordination details for:\n` +
                        `• Member: ${chart.name} (MRN: ${chart.mrn || chart.id}, DOB: ${chart.dob || "On file"})\n` +
                        `• Medicaid ID: ${chart.medicaid_id || "Pending"}\n` +
                        `• Address: ${chart.address || "On file"}\n` +
                        `• Primary Physician: ${chart.physician || "On file"}\n` +
                        (dx ? `• Active Diagnoses: ${dx}\n` : "") +
                        `\nPlease reply securely if any plan-of-care updates are needed.\n\nBest regards,\nPersonal Care Agency RN Team`,
                    );
                    pushToast(`Auto-filled email with ${chart.name}'s EHR context`, "info");
                  } catch {
                    // ignore
                  }
                }}
                className={FIELD_CLASS}
              >
                <option value="">Attach Client PHI (optional)</option>
                {(dashboard?.new_clients ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <label className="flex items-center gap-2 border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#4fdbc8]">
                <input
                  type="checkbox"
                  checked={phiEncrypt}
                  onChange={(e) => setPhiEncrypt(e.target.checked)}
                  className="accent-[#4fdbc8]"
                />
                Tag subject [HIPAA]
              </label>
            </div>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject *"
              className={FIELD_CLASS}
            />
            <textarea
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your message..."
              className={`${FIELD_CLASS} resize-none`}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="border border-[#3e4850] bg-[#1d2024] px-3.5 py-2 text-[#bec8d2] transition-colors hover:border-[#88929b] hover:text-[#e1e2e8]"
              >
                Discard
              </button>
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-1.5 bg-[#7bd0ff] px-4 py-2 font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
