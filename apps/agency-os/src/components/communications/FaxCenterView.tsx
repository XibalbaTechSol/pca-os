import {
  Eye,
  FileText,
  FolderOpen,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import FaxPdfAnnotatorModal from "@/components/communications/FaxPdfAnnotatorModal";
import PdfThumbnail from "@/components/shared/PdfThumbnail";
import EntityNameAutocompleteInput from "@/components/shared/EntityNameAutocompleteInput";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

/* Seeded demo rows carry [DEMO]/DEMO_ markers in storage; the module banner
   states demo mode once, so rows display clean. */
const stripDemo = (s: unknown) => String(s ?? "").replace(/^\[DEMO\]\s*/i, "").replace(/^DEMO[_-]/i, "");

interface CustomCoverPage {
  id: string;
  label: string;
  agency_header: string;
  subject: string;
  body: string;
  confidentiality_footer: string;
}

const FIELD_CLASS =
  "w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3.5 py-2.5 text-sm text-[#e1e2e8] placeholder:text-[#88929b] outline-none transition focus:border-[#7bd0ff] focus:ring-2 focus:ring-[#7bd0ff]/25";

const LABEL_CLASS = "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#88929b]";

export default function FaxCenterView() {
  const { dashboard, loadDashboard, openClientEhr, pushToast } = useAgencyStore();
  const [folder, setFolder] = useState<"sent" | "inbox" | "covers">("sent");
  const [faxSearch, setFaxSearch] = useState("");
  const [previewFax, setPreviewFax] = useState<Record<string, any> | null>(null);
  const [coverPages, setCoverPages] = useState<CustomCoverPage[]>([]);
  const [selectedCoverId, setSelectedCoverId] = useState("");

  // New Fax composer state
  const [recipientName, setRecipientName] = useState("");
  const [recipientFax, setRecipientFax] = useState("");
  const [clientId, setClientId] = useState("");
  const [attachedForm, setAttachedForm] = useState("CMS-485");
  const [attachedEhrFiles, setAttachedEhrFiles] = useState<Array<{ id: string; title: string; source: "EHR" | "UPLOAD"; base64?: string }>>([]);
  const [showEhrPicker, setShowEhrPicker] = useState(false);
  const [composerHighlight, setComposerHighlight] = useState(false);
  const composerRef = useRef<HTMLElement>(null);
  const [resolution, setResolution] = useState<"FINE" | "STANDARD">("FINE");
  const [subject, setSubject] = useState("HIPAA FAX: Physician Face-to-Face & Personal Care Orders");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  // Custom Cover Page Builder state
  const [newCoverLabel, setNewCoverLabel] = useState("");
  const [newCoverHeader, setNewCoverHeader] = useState(
    "Personal Care Agency OS · Clinical Operations",
  );
  const [newCoverSubject, setNewCoverSubject] = useState("");
  const [newCoverBody, setNewCoverBody] = useState("");
  const [newCoverFooter, setNewCoverFooter] = useState(
    "CONFIDENTIAL HIPAA NOTICE: Protected Health Information (PHI) enclosed.",
  );

  const loadCovers = async () => {
    try {
      const res = await api.listFaxCovers();
      const list = (res.covers ?? []) as CustomCoverPage[];
      setCoverPages(list);
      if (list.length > 0 && !selectedCoverId) {
        setSelectedCoverId(list[0].id);
        setSubject(list[0].subject);
        setBody(list[0].body);
      }
    } catch {
      // ignore if offline
    }
  };

  useEffect(() => {
    void loadCovers();
  }, []);

  const allFaxes = dashboard?.faxes ?? [];
  const faxes = allFaxes.filter((fx) => {
    const dirMatch =
      folder === "inbox"
        ? String(fx.direction ?? "").toUpperCase() === "INBOUND"
        : String(fx.direction ?? "").toUpperCase() !== "INBOUND";
    if (!dirMatch) return false;
    if (!faxSearch.trim()) return true;
    const q = faxSearch.toLowerCase();
    return `${fx.subject ?? ""} ${fx.recipient ?? ""} ${fx.client_name ?? ""} ${fx.body ?? ""}`
      .toLowerCase()
      .includes(q);
  });

  const activeCover =
    coverPages.find((c) => c.id === selectedCoverId) ?? coverPages[0];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? "");
        const b64 = result.includes(",") ? result.split(",")[1] : result;
        setAttachedEhrFiles((prev) => [
          ...prev,
          { id: `up-${Date.now()}-${file.name}`, title: file.name, source: "UPLOAD", base64: b64 },
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = "";
  };

  const handleStartNewFax = () => {
    setFolder("sent");
    setRecipientName("");
    setRecipientFax("");
    setSubject("HIPAA FAX: Clinical Documentation & Orders");
    setBody(activeCover?.body ?? "");
    setAttachedEhrFiles([]);
    setShowEhrPicker(false);
    setComposerHighlight(true);
    composerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => setComposerHighlight(false), 1400);
    pushToast("New HIPAA Fax composer ready — select recipient and attach EHR or local files.", "info");
  };

  const ehrAvailableDocs = [
    ...(dashboard?.esign_queue ?? [])
      .filter((d) => !clientId || d.client_id === clientId || !d.client_id)
      .map((d) => ({ id: d.id, title: `${d.form_number} — ${d.title} (${d.client_name})` })),
    ...(dashboard?.fillable_forms ?? []).map((f) => ({
      id: `dhs-${f.form_number}`,
      title: `WI DHS ${f.form_number} — ${f.title}`,
    })),
    ...(clientId
      ? [
          {
            id: `ehr-summary-${clientId}`,
            title: `Client EHR Clinical Summary & Medication List (${dashboard?.new_clients.find((c) => c.id === clientId)?.name ?? clientId})`,
          },
        ]
      : []),
  ];

  const handleCreateCustomCover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCoverLabel.trim() || !newCoverSubject.trim()) return;
    try {
      const created = (await api.createFaxCover({
        label: newCoverLabel.trim(),
        agency_header: newCoverHeader.trim(),
        subject: newCoverSubject.trim(),
        body: newCoverBody.trim(),
        confidentiality_footer: newCoverFooter.trim(),
      })) as CustomCoverPage;
      setSelectedCoverId(created.id);
      setSubject(created.subject);
      setBody(created.body);
      setNewCoverLabel("");
      setNewCoverSubject("");
      setNewCoverBody("");
      pushToast(`Saved custom cover page "${created.label}" to database`, "success");
      void loadCovers();
    } catch (err) {
      pushToast(`Save cover failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };

  const handleSendFax = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientFax.trim() || !recipientName.trim()) {
      pushToast("Enter a recipient name and fax number before sending.", "error");
      return;
    }
    setSending(true);
    try {
      const cl = dashboard?.new_clients.find((c) => c.id === clientId);
      const attachmentSummary =
        attachedEhrFiles.length > 0
          ? `Attached Files (${attachedEhrFiles.length}): ${attachedEhrFiles.map((f) => `[${f.source}] ${f.title}${f.base64 ? "" : " (reference only)"}`).join("; ")}`
          : "";
      const composedBody = [
        activeCover?.agency_header ?? "",
        `Cover: ${activeCover?.label ?? "Standard"} · Resolution: ${resolution}`,
        attachmentSummary,
        "",
        body.trim(),
        "",
        activeCover?.confidentiality_footer ?? "",
      ]
        .filter(Boolean)
        .join("\n");

      // The fax gateway accepts a single document payload: only the first
      // uploaded file is transmitted; the rest are listed on the cover text.
      const firstUploadB64 = attachedEhrFiles.find((f) => f.base64)?.base64;
      if (attachedEhrFiles.length > 1 && firstUploadB64) {
        pushToast("Fax gateway accepts one document: only the first uploaded file is transmitted.", "info");
      }
      const res = await api.sendFax({
        recipient_name: recipientName.trim(),
        recipient_fax: recipientFax.trim(),
        subject: `${attachedForm ? `[${attachedForm}] ` : ""}${subject.trim()}`,
        body: composedBody,
        client_id: cl?.id,
        client_name: cl?.name,
        file_attachment: firstUploadB64 || undefined,
      });
      pushToast(
        `SRFax HIPAA transmission (${res.status ?? "QUEUED"}) to ${recipientName} (${recipientFax})`,
        "success",
      );
      setAttachedEhrFiles([]);
      setFolder("sent");
      void loadDashboard();
    } catch (err) {
      pushToast(`SRFax error: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setSending(false);
    }
  };

  const tabs = [
    { id: "inbox" as const, label: `Inbound (${allFaxes.filter((f) => String(f.direction ?? "").toUpperCase() === "INBOUND").length})` },
    { id: "sent" as const, label: `Sent Outbox (${allFaxes.filter((f) => String(f.direction ?? "").toUpperCase() !== "INBOUND").length})` },
    { id: "covers" as const, label: `Cover Pages (${coverPages.length})` },
  ];

  const srfaxNotConfigured = allFaxes.some(
    (f) => String(f.status ?? "").toUpperCase() === "NOT_CONFIGURED",
  );

  const statusTone = (status: string) => {
    const s = status.toUpperCase();
    if (s.includes("NOT_CONFIGURED")) {
      return "border-[#f5c97b]/50 bg-[#f5c97b]/10 text-[#f5c97b]";
    }
    if (s.includes("FAIL") || s.includes("ERROR")) {
      return "border-[#ffb4ab]/50 bg-[#ffb4ab]/10 text-[#ffb4ab]";
    }
    if (s.includes("SENT") || s.includes("DELIVER") || s.includes("RECEIVED") || s.includes("COMPLETE")) {
      return "border-[#4fdbc8]/50 bg-[#4fdbc8]/10 text-[#4fdbc8]";
    }
    return "border-[#7bd0ff]/50 bg-[#7bd0ff]/10 text-[#7bd0ff]";
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0b0e12] text-[#e1e2e8]">
      <div className="shrink-0 border-b border-amber-400/30 bg-amber-400/10 px-4 py-1.5 text-[11px] text-amber-200 lg:px-6">
        Demo mode: seeded mock faxes — not transmitted or received. SRFax delivery is unverified unless configured.
      </div>
      {/* Sub-navigation bar */}
      <div className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#272a2f] bg-[#1d2024] px-4 py-2 lg:px-6">
        <div className="flex h-full items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFolder(tab.id)}
              className={`shrink-0 rounded-none px-4 py-2 text-[13px] font-medium transition-colors ${
                folder === tab.id
                  ? "bg-[#7bd0ff]/15 text-[#a7e0ff] ring-1 ring-inset ring-[#7bd0ff]/40"
                  : "text-[#bec8d2] hover:bg-white/5 hover:text-[#e1e2e8]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div
          className={`flex shrink-0 items-center gap-2 rounded-none px-3 py-1.5 text-xs font-medium ring-1 ring-inset ${
            srfaxNotConfigured
              ? "bg-[#f5c97b]/10 text-[#f5c97b] ring-[#f5c97b]/40"
              : "bg-[#4fdbc8]/10 text-[#4fdbc8] ring-[#4fdbc8]/40"
          }`}
          title={
            srfaxNotConfigured
              ? "SRFax credentials are not set on the server (SRFAX_ACCESS_ID / SRFAX_ACCESS_PWD / SRFAX_CALLER_ID / SRFAX_SENDER_EMAIL). Faxes cannot transmit until configured."
              : "SRFax integration status is reported per fax below."
          }
        >
          <span className={`h-2 w-2 rounded-none ${srfaxNotConfigured ? "bg-[#f5c97b]" : "bg-[#4fdbc8]"}`} />
          <span>{srfaxNotConfigured ? "SRFax not configured — sending disabled" : "SRFax integration"}</span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left: fax queue list */}
        <section className="flex min-h-0 w-full flex-col border-b border-[#272a2f] bg-[#0b0e12] lg:w-[40%] lg:border-b-0 lg:border-r">
          <div className="flex shrink-0 items-center gap-2 border-b border-[#272a2f] bg-[#1d2024] px-4 py-3 lg:px-5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#88929b]" />
              <input
                type="text"
                value={faxSearch}
                onChange={(e) => setFaxSearch(e.target.value)}
                placeholder="Filter by sender, fax #, MID, or patient..."
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] py-2 pl-9 pr-3 text-sm text-[#e1e2e8] placeholder:text-[#88929b] outline-none transition focus:border-[#7bd0ff] focus:ring-2 focus:ring-[#7bd0ff]/25"
              />
            </div>
            <button
              type="button"
              onClick={handleStartNewFax}
              className="shrink-0 border border-[#7bd0ff] bg-[#7bd0ff]/10 p-1.5 text-[#7bd0ff] transition-colors hover:bg-[#7bd0ff]/20"
              title="New Fax"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="shrink-0 border border-[#3e4850] bg-[#1d2024] p-1.5 text-[#bec8d2] transition-colors hover:border-[#7bd0ff] hover:text-[#7bd0ff]"
              title="Poll SRFax"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="min-h-0 flex-1 divide-y divide-[#272a2f] overflow-y-auto">
            {faxes.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#88929b]">
                No faxes in this folder. Use the New Fax composer to transmit a HIPAA fax.
              </p>
            ) : (
              faxes.map((fx) => {
                const status = String(fx.status ?? "QUEUED");
                return (
                  <div
                    key={fx.id}
                    className="cursor-pointer border-l-2 border-transparent px-4 py-4 transition-colors hover:border-[#7bd0ff] hover:bg-white/[0.03] lg:px-5"
                  >
                    <div className="flex gap-3">
                      <PdfThumbnail src={`/api/comms/fax/${encodeURIComponent(fx.id)}/pdf`} title={stripDemo(fx.subject) || "Fax document"} onOpen={() => setPreviewFax(fx)} className="h-20 w-16 shrink-0" />
                      <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-start justify-between gap-2">
                      <span className="truncate [font-family:var(--font-serif)] text-[13px] font-medium text-[#e1e2e8]">
                        {fx.client_name ?? fx.recipient ?? "SRFax Document"}
                      </span>
                      <span className={`shrink-0 rounded-none border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${statusTone(status)}`}>
                        {status.toUpperCase() === "NOT_CONFIGURED" ? "NOT CONFIGURED" : stripDemo(status).toUpperCase()}
                      </span>
                    </div>
                    <div className="mb-2 truncate text-xs text-[#bec8d2]">{stripDemo(fx.subject)}</div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#88929b] tabular-nums">
                      <span className="truncate">
                        {fx.recipient ?? "—"} · {String(fx.created_at ?? "").slice(0, 16)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const st = await api.getFaxStatus(String(fx.id));
                              pushToast(`Fax status (${fx.id}): ${st.status ?? st.Status ?? JSON.stringify(st).slice(0, 60)}`, "info");
                            } catch (err) {
                              pushToast(`Status check unavailable: ${err instanceof Error ? err.message : String(err)}`, "error");
                            }
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#3e4850] bg-[#191c20] px-2 py-0.5 text-[10px] text-[#4fdbc8] transition-colors hover:border-[#4fdbc8]"
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                          Status
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewFax(fx)}
                          className="inline-flex shrink-0 items-center gap-1 border border-[#3e4850] bg-[#191c20] px-2 py-0.5 text-[10px] text-[#7bd0ff] transition-colors hover:border-[#7bd0ff]"
                        >
                          <Eye className="h-3 w-3" />
                          Preview
                        </button>
                      </div>
                    </div>
                    {fx.client_name && fx.client_id && (
                      <button
                        type="button"
                        onClick={() => openClientEhr(fx.client_id)}
                        className="mt-1.5 font-mono text-[10px] text-[#7bd0ff] hover:underline"
                      >
                        Open {fx.client_name} chart →
                      </button>
                    )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: composer or cover page manager */}
        <section
          ref={composerRef}
          className={`flex min-h-0 min-w-0 flex-1 flex-col bg-[#0b0e12] transition-shadow ${
            composerHighlight ? "ring-1 ring-inset ring-[#7bd0ff]" : ""
          }`}
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#272a2f] bg-[#1d2024] px-4 py-3 lg:px-6">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#bec8d2]">
              <FileText className="h-4 w-4 text-[#7bd0ff]" />
              {folder === "covers" ? "Cover page library" : "New HIPAA fax (SRFax)"}
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className="flex items-center gap-1 rounded-none bg-[#4fdbc8]/10 px-2.5 py-1 text-[11px] font-medium text-[#4fdbc8] ring-1 ring-inset ring-[#4fdbc8]/40"
                title="Transmissions use SRFax's HTTPS API when configured; delivery status is reported per fax."
              >
                <Lock className="h-3 w-3" />
                Encrypted transport
              </span>
              <button
                type="button"
                onClick={() => setFolder(folder === "covers" ? "sent" : "covers")}
                className="border border-[#3e4850] bg-[#1d2024] px-2.5 py-1 text-[11px] text-[#7bd0ff] transition-colors hover:border-[#7bd0ff]"
              >
                {folder === "covers" ? "Back to Composer" : "Manage Covers"}
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
            {folder === "covers" ? (
              <div className="mx-auto w-full max-w-3xl space-y-5 text-sm">
                <div>
                  <h2 className="[font-family:var(--font-serif)] text-sm font-semibold text-[#e1e2e8]">
                    Custom HIPAA Fax Cover Pages ({coverPages.length})
                  </h2>
                  <p className="mt-0.5 text-[#bec8d2]">
                    Create reusable agency cover sheets with custom letterhead and HIPAA notices.
                  </p>
                </div>

                <form onSubmit={handleCreateCustomCover} className="space-y-2 border border-[#3e4850] bg-[#191c20] p-3.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#7bd0ff]">
                    Create custom cover page
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <input
                      required
                      value={newCoverLabel}
                      onChange={(e) => setNewCoverLabel(e.target.value)}
                      placeholder="Cover Page Name (e.g. MCO PA Urgent) *"
                      className={FIELD_CLASS}
                    />
                    <input
                      value={newCoverHeader}
                      onChange={(e) => setNewCoverHeader(e.target.value)}
                      placeholder="Agency Letterhead"
                      className={FIELD_CLASS}
                    />
                  </div>
                  <input
                    required
                    value={newCoverSubject}
                    onChange={(e) => setNewCoverSubject(e.target.value)}
                    placeholder="Default Cover Subject *"
                    className={FIELD_CLASS}
                  />
                  <textarea
                    rows={2}
                    value={newCoverBody}
                    onChange={(e) => setNewCoverBody(e.target.value)}
                    placeholder="Default cover page clinical message..."
                    className={`${FIELD_CLASS} resize-none`}
                  />
                  <input
                    value={newCoverFooter}
                    onChange={(e) => setNewCoverFooter(e.target.value)}
                    placeholder="HIPAA Confidentiality Footer"
                    className={FIELD_CLASS}
                  />
                  <label className="flex cursor-pointer items-center justify-between border border-dashed border-[#3e4850] bg-[#1d2024] px-3 py-2 text-[11px] text-[#bec8d2] transition-colors hover:border-[#7bd0ff]">
                    <span className="flex min-w-0 items-center gap-2 truncate">
                      <Upload className="h-3.5 w-3.5 text-[#7bd0ff]" />
                      Add Cover Page Reference (file name only)
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.txt"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (!newCoverLabel.trim()) {
                          setNewCoverLabel(file.name.replace(/\.[^.]+$/, ""));
                        }
                        if (!newCoverSubject.trim()) {
                          setNewCoverSubject(`HIPAA Fax Cover — ${file.name}`);
                        }
                        setNewCoverBody((prev) =>
                          prev
                            ? `${prev}\n[Uploaded Custom Cover File: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)]`
                            : `[Uploaded Custom Cover File: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)]`,
                        );
                        pushToast(`Added "${file.name}" as a cover-page text reference — the file itself is not transmitted.`, "info");
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 bg-[#7bd0ff] px-3 py-1.5 font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Save Custom Cover Page
                  </button>
                </form>

                <div className="space-y-2">
                  {coverPages.map((cp) => (
                    <div key={cp.id} className="border border-[#3e4850] bg-[#191c20] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#e1e2e8]">{cp.label}</p>
                          <p className="truncate text-[11px] text-[#88929b]">{cp.agency_header}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCoverId(cp.id);
                              setSubject(cp.subject);
                              setBody(cp.body);
                              setFolder("sent");
                              pushToast(`Applied cover page "${cp.label}" to New Fax`, "info");
                            }}
                            className="border border-[#3e4850] bg-[#1d2024] px-2.5 py-1 text-[11px] font-medium text-[#7bd0ff] transition-colors hover:border-[#7bd0ff]"
                          >
                            Use Cover
                          </button>
                          {coverPages.length > 1 && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.deleteFaxCover(cp.id);
                                void loadCovers();
                              }}
                              className="border border-[#3e4850] bg-[#1d2024] p-1 text-[#88929b] transition-colors hover:border-[#ffb4ab] hover:text-[#ffb4ab]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="mt-1.5 text-[11px] text-[#bec8d2]">{cp.subject}</p>
                      <p className="mt-1 font-mono text-[10px] italic text-[#88929b]">
                        {cp.confidentiality_footer}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendFax} className="mx-auto w-full max-w-3xl space-y-5 text-sm">
                <div>
                  <label className={LABEL_CLASS}>Cover page template</label>
                  <select
                    value={selectedCoverId}
                    onChange={(e) => {
                      const chosen = coverPages.find((c) => c.id === e.target.value);
                      setSelectedCoverId(e.target.value);
                      if (chosen) {
                        setSubject(chosen.subject);
                        setBody(chosen.body);
                      }
                    }}
                    className={FIELD_CLASS}
                  >
                    {coverPages.map((cp) => (
                      <option key={cp.id} value={cp.id}>
                        {cp.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={LABEL_CLASS}>Recipient (auto-fill)</label>
                    <EntityNameAutocompleteInput
                      value={recipientName}
                      onChange={setRecipientName}
                      onSelectEntity={(ent) => {
                        if (ent.fax) setRecipientFax(ent.fax);
                        if (ent.entity_type === "client") setClientId(ent.id);
                      }}
                      placeholder="Recipient Name (Auto-fill) *"
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Fax number</label>
                    <input
                      type="text"
                      required
                      value={recipientFax}
                      onChange={(e) => setRecipientFax(e.target.value)}
                      placeholder="Fax # (10-digit) *"
                      className={`${FIELD_CLASS} font-mono tabular-nums`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={LABEL_CLASS}>Client PHI</label>
                    <select
                      value={clientId}
                      onChange={async (e) => {
                        const cid = e.target.value;
                        setClientId(cid);
                        if (!cid) return;
                        try {
                          const chart = await api.getEhrClientDetail(cid);
                          if (chart.physician && !recipientName.trim()) {
                            setRecipientName(chart.physician);
                          }
                          const dx = Array.isArray(chart.diagnoses)
                            ? chart.diagnoses.map((d: any) => (typeof d === "string" ? d : d.code || d.description)).join(", ")
                            : "";
                          setSubject(
                            `HIPAA FAX [${attachedForm || "Clinical"}]: ${chart.name} (Medicaid ID: ${chart.medicaid_id || "Pending"})`,
                          );
                          setBody(
                            `Patient: ${chart.name} | DOB: ${chart.dob || "On file"} | MRN: ${chart.mrn || chart.id}\n` +
                              `Medicaid ID: ${chart.medicaid_id || "Pending"} | Address: ${chart.address || "On file"}\n` +
                              `Primary Physician: ${chart.physician || "On file"}${dx ? `\nActive Diagnoses: ${dx}` : ""}\n\n` +
                              `Please review, sign, and return via fax to our agency.`,
                          );
                          pushToast(`Auto-filled HIPAA Fax context for ${chart.name}`, "info");
                        } catch {
                          // ignore
                        }
                      }}
                      className={FIELD_CLASS}
                    >
                      <option value="">Select Client PHI</option>
                      {(dashboard?.new_clients ?? []).map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>WI DHS form</label>
                    <select
                      value={attachedForm}
                      onChange={(e) => setAttachedForm(e.target.value)}
                      className={FIELD_CLASS}
                    >
                      <option value="">No DHS Form</option>
                      {(dashboard?.fillable_forms ?? []).map((f) => (
                        <option key={f.form_number} value={f.form_number}>
                          Attach {f.form_number}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Attach files from EHR or upload local PDF */}
                <div className="space-y-3 rounded-none border border-[#272a2f] bg-[#1d2024] p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEhrPicker((v) => !v)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 border border-[#7bd0ff]/40 bg-[#7bd0ff]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#7bd0ff] transition-colors hover:bg-[#7bd0ff]/20"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Add File from EHR
                    </button>
                    <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 border border-dashed border-[#3e4850] bg-[#1d2024] px-2.5 py-1.5 text-[11px] font-medium text-[#bec8d2] transition-colors hover:border-[#7bd0ff]">
                      <Upload className="h-3.5 w-3.5 text-[#7bd0ff]" />
                      Upload File(s)
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.txt"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {showEhrPicker && (
                    <div className="max-h-36 space-y-1 overflow-y-auto border border-[#3e4850] bg-[#0b0e12] p-2">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
                        Select Client EHR / DHS documents to attach
                      </div>
                      {ehrAvailableDocs.map((doc) => {
                        const already = attachedEhrFiles.some((f) => f.id === doc.id);
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            disabled={already}
                            onClick={() => {
                              setAttachedEhrFiles((prev) => [
                                ...prev,
                                { id: doc.id, title: doc.title, source: "EHR" },
                              ]);
                              pushToast(`Attached EHR file: ${doc.title}`, "success");
                            }}
                            className="flex w-full items-center justify-between px-2 py-1 text-left text-[11px] text-[#bec8d2] transition-colors hover:bg-[#7bd0ff]/10 disabled:opacity-40"
                          >
                            <span className="truncate">{doc.title}</span>
                            <span className="ml-2 shrink-0 font-mono text-[10px] text-[#7bd0ff]">
                              {already ? "Added" : "+ Attach"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {attachedEhrFiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {attachedEhrFiles.map((f) => (
                        <span
                          key={f.id}
                          className="inline-flex items-center gap-1.5 border border-[#3e4850] bg-[#1d2024] px-2 py-1 text-[10px] text-[#e1e2e8]"
                        >
                          <span
                            className={`px-1 py-0.5 font-mono text-[9px] font-bold ${
                              f.source === "EHR"
                                ? "bg-[#7bd0ff]/15 text-[#7bd0ff]"
                                : "bg-[#4fdbc8]/15 text-[#4fdbc8]"
                            }`}
                          >
                            {f.source}
                          </span>
                          <span className="max-w-[160px] truncate">{f.title}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setAttachedEhrFiles((prev) => prev.filter((x) => x.id !== f.id))
                            }
                            className="text-[#88929b] transition-colors hover:text-[#ffb4ab]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-none border border-[#272a2f] bg-[#1d2024] px-4 py-3">
                  <span className="font-mono text-[11px] text-[#88929b]">Resolution</span>
                  <div className="flex gap-1">
                    {(["FINE", "STANDARD"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setResolution(r)}
                        className={`px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                          resolution === r
                            ? "bg-[#7bd0ff] text-[#00354a]"
                            : "border border-[#3e4850] bg-[#1d2024] text-[#bec8d2] hover:text-[#e1e2e8]"
                        }`}
                      >
                        {r === "FINE" ? "Fine (200 DPI)" : "Standard"}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className={LABEL_CLASS}>Cover sheet subject</label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Cover Sheet Subject"
                    className={FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Cover sheet instructions</label>
                  <textarea
                    rows={4}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="HIPAA cover sheet instructions..."
                    className={`${FIELD_CLASS} resize-none`}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#3e4850] pt-2.5">
                  <span className="flex items-center gap-1.5 font-mono text-[10px] text-[#4fdbc8]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {srfaxNotConfigured ? "SRFax not configured — this fax will not transmit" : "PHI handling per agency policy · SRFax delivery status per fax"}
                  </span>
                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center justify-center gap-1.5 bg-[#7bd0ff] px-4 py-2 [font-family:var(--font-serif)] text-xs font-semibold text-[#00354a] transition-colors hover:bg-[#a7e0ff] disabled:opacity-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    {sending ? "Sending…" : srfaxNotConfigured ? "Queue fax (SRFax not configured)" : "Send fax via SRFax"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>

      <FaxPdfAnnotatorModal fax={previewFax} onClose={() => setPreviewFax(null)} />
    </div>
  );
}
