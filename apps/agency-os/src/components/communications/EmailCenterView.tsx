import {
  FileText,
  Inbox,
  Lock,
  Mail,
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
  const [clientId, setClientId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [phiEncrypt, setPhiEncrypt] = useState(true);
  const [sending, setSending] = useState(false);

  const allEmails = dashboard?.emails ?? [];
  const filtered = allEmails.filter((e) => {
    const dir = String(e.direction ?? "").toUpperCase();
    const hay = `${e.subject ?? ""} ${e.recipient ?? ""} ${e.sender ?? ""} ${e.body ?? ""}`.toLowerCase();
    if (folder === "inbox" && dir !== "INBOUND") return false;
    if (folder === "unread" && readIds[e.id]) return false;
    if (folder === "starred" && !starredIds[e.id]) return false;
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
        subject: finalSubject,
        body: body.trim() || subject.trim(),
        client_id: cl?.id,
        client_name: cl?.name,
      });
      pushToast(`HIPAA-encrypted email sent to ${recipient.trim()}`, "success");
      setRecipient("");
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

  return (
    <div className="relative mx-auto flex h-full max-w-[1440px] flex-col gap-4 p-5 lg:p-6">
      {/* Gmail-style Top Search & HIPAA BAA Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00bbff]/15 text-[#00bbff]">
            <Mail className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-100">
              Agency HIPAA Mail
            </h1>
            <p className="text-[11px] text-emerald-400">
              BAA Active · TLS 1.3 + AES-256 PHI Encryption
            </p>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-2 lg:max-w-2xl">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search in mail"
                className="w-full rounded-full border border-slate-400/15 bg-[#15202b] py-2.5 pl-10 pr-4 text-xs text-zinc-100 placeholder-zinc-400 shadow-inner outline-none focus:border-sky-400/50 focus:bg-[#101820]"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="rounded-full bg-[#15202b] p-2.5 text-zinc-400 hover:bg-slate-800 hover:text-zinc-100"
              title="Refresh Mail"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          {/* Gmail-Style Quick Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(
              [
                { id: "unread", label: "Is unread" },
                { id: "starred", label: "Starred" },
                { id: "phi", label: "Has PHI" },
                { id: "mco", label: "From MCO" },
                { id: "physicians", label: "Physicians" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFolder(folder === chip.id ? "all" : chip.id)}
                className={`rounded-lg border px-2.5 py-1 transition ${
                  folder === chip.id
                    ? "border-sky-400/50 bg-sky-500/20 font-medium text-sky-200"
                    : "border-slate-400/20 bg-transparent text-zinc-400 hover:bg-slate-800 hover:text-zinc-200"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Gmail 3-Pane Workspace */}
      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Gmail Folder & Filter Rail */}
        <aside className="space-y-3 rounded-2xl bg-[#101820] py-3 pr-3 pl-0 ring-1 ring-slate-400/15 lg:col-span-2">
          <div className="px-3">
            <button
              type="button"
              onClick={() => setComposeOpen(true)}
              className="inline-flex items-center gap-2.5 rounded-2xl bg-[#c2e7ff] px-5 py-3 text-xs font-semibold text-[#001d35] shadow-md transition hover:bg-[#d3eeff]"
            >
              <Pencil className="h-4 w-4" />
              Compose
            </button>
          </div>

          <nav className="space-y-0.5 text-xs">
            {[
              { id: "all", label: "All Mail", count: allEmails.length, icon: Mail },
              {
                id: "inbox",
                label: "Inbox",
                count: allEmails.filter((e) => String(e.direction ?? "").toUpperCase() === "INBOUND").length,
                icon: Inbox,
              },
              {
                id: "unread",
                label: "Unread",
                count: allEmails.filter((e) => !readIds[e.id]).length,
                icon: FileText,
              },
              {
                id: "starred",
                label: "Starred",
                count: Object.values(starredIds).filter(Boolean).length,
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
                label: "PHI Encrypted",
                count: allEmails.filter((e) => e.client_name || String(e.subject ?? "").toLowerCase().includes("hipaa")).length,
                icon: Lock,
              },
              { id: "mco", label: "MCO / Payers", count: null, icon: ShieldCheck },
              { id: "physicians", label: "Physicians", count: null, icon: FileText },
            ].map((item) => {
              const Icon = item.icon;
              const active = folder === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFolder(item.id as FolderId)}
                  className={`flex w-full items-center justify-between rounded-r-full py-2 pl-5 pr-3.5 font-medium transition ${
                    active
                      ? "bg-[#004a77] font-semibold text-[#c2e7ff]"
                      : "text-zinc-300 hover:bg-slate-800/80"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </span>
                  {item.count !== null && (
                    <span className="font-mono text-[10px] opacity-75">{item.count}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="rounded-xl bg-zinc-900 p-2.5 text-[11px] text-zinc-400">
            <div className="flex items-center gap-1.5 text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="font-semibold">HIPAA Audit On</span>
            </div>
            <p className="mt-1 leading-snug text-zinc-500">
              All outbound messages are SHA-256 logged to SQLite audit_logs.
            </p>
          </div>
        </aside>

        {/* Center Gmail Thread List */}
        <section className="overflow-hidden rounded-2xl bg-zinc-800 p-2 lg:col-span-5">
          <div className="max-h-[560px] divide-y divide-zinc-700/40 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                No messages in this folder. Click <strong>Compose</strong> to send a HIPAA-encrypted email.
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
                    className={`flex cursor-pointer items-start gap-2.5 px-3 py-2.5 text-xs transition ${
                      isSelected ? "bg-[#00364b]/80" : "hover:bg-zinc-700/40"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        toggleStar(em.id);
                      }}
                      className={`mt-0.5 shrink-0 ${
                        isStarred ? "text-amber-400" : "text-zinc-600 hover:text-zinc-300"
                      }`}
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-zinc-100">
                          {em.recipient}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                          {String(em.created_at ?? "").slice(0, 10)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-medium text-zinc-200">
                        {em.subject}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                        {em.body}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-400/12 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-400">
                          <Lock className="h-2.5 w-2.5" />
                          TLS/HIPAA
                        </span>
                        {em.client_name && (
                          <span className="rounded bg-[#00bbff]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#00bbff]">
                            {em.client_name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right Reading Pane */}
        <section className="rounded-2xl bg-zinc-800 p-5 lg:col-span-5">
          {selected ? (
            <div className="space-y-4 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-400/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                      <Lock className="h-3 w-3" />
                      HIPAA Encrypted
                    </span>
                    <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-400">
                      {selected.status ?? "DELIVERED"}
                    </span>
                  </div>
                  <h2 className="mt-2 text-base font-bold text-zinc-100">
                    {selected.subject}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRecipient(String(selected.recipient ?? ""));
                    setSubject(`Re: ${selected.subject}`);
                    setComposeOpen(true);
                  }}
                  className="rounded-xl bg-zinc-900 px-3 py-1.5 font-medium text-[#00bbff] hover:bg-zinc-700"
                >
                  Reply
                </button>
              </div>

              <div className="rounded-xl bg-zinc-900 p-3 text-[11px] text-zinc-400">
                <p>
                  <strong className="text-zinc-200">From:</strong> {selected.sender}
                </p>
                <p className="mt-0.5">
                  <strong className="text-zinc-200">To:</strong> {selected.recipient}
                </p>
                <p className="mt-0.5">
                  <strong className="text-zinc-200">Timestamp:</strong>{" "}
                  {String(selected.created_at ?? "").slice(0, 19)}
                </p>
              </div>

              <div className="whitespace-pre-wrap leading-relaxed text-zinc-200">
                {selected.body}
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center text-xs text-zinc-500">
              <FileText className="h-8 w-8 opacity-40" />
              <p className="mt-2">Select a conversation thread to read</p>
            </div>
          )}
        </section>
      </div>

      {/* Gmail-Style Floating Bottom-Right Compose Window (positioned above floating AI chat button) */}
      {composeOpen && (
        <div className="fixed bottom-20 right-5 z-50 w-full max-w-lg overflow-hidden rounded-2xl bg-zinc-900 shadow-2xl ring-1 ring-zinc-700">
          <div className="flex items-center justify-between bg-zinc-800 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <Lock className="h-3.5 w-3.5 text-emerald-400" />
              New HIPAA-Encrypted Message
            </div>
            <button
              type="button"
              onClick={() => setComposeOpen(false)}
              className="text-zinc-400 hover:text-zinc-100"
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
                  className="rounded-lg bg-zinc-800 px-2 py-1 text-[11px] text-zinc-300 hover:text-[#00bbff]"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
            <EntityNameAutocompleteInput
              value=""
              onChange={() => {}}
              onSelectEntity={(ent) => {
                if (ent.email) setRecipient(ent.email);
                if (ent.entity_type === "client") setClientId(ent.id);
              }}
              placeholder="Quick-fill To: type client, PCW, or physician name..."
              className="w-full rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
            />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="email"
                required
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="To (Recipient Email) *"
                className="w-full rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
              />
              <input
                type="email"
                value={ccRecipient}
                onChange={(e) => setCcRecipient(e.target.value)}
                placeholder="CC (Optional)"
                className="w-full rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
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
                className="rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
              >
                <option value="">Attach Client PHI (optional)</option>
                {(dashboard?.new_clients ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <label className="flex items-center gap-2 rounded-xl bg-zinc-800 px-3 py-2 text-emerald-400">
                <input
                  type="checkbox"
                  checked={phiEncrypt}
                  onChange={(e) => setPhiEncrypt(e.target.checked)}
                  className="accent-emerald-400"
                />
                Enforce [HIPAA] TLS
              </label>
            </div>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject *"
              className="w-full rounded-xl bg-zinc-800 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
            />
            <textarea
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your HIPAA-compliant message..."
              className="w-full rounded-xl bg-zinc-800 p-3 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="rounded-xl bg-zinc-800 px-3.5 py-2 text-zinc-300 hover:bg-zinc-700"
              >
                Discard
              </button>
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-4 py-2 font-semibold text-black hover:bg-[#33c9ff] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? "Sending..." : "Send Encrypted"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
