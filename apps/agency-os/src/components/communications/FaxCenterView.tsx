import {
  Eye,
  FileText,
  FolderOpen,
  Inbox,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import FaxPdfAnnotatorModal from "@/components/communications/FaxPdfAnnotatorModal";
import EntityNameAutocompleteInput from "@/components/shared/EntityNameAutocompleteInput";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

interface CustomCoverPage {
  id: string;
  label: string;
  agency_header: string;
  subject: string;
  body: string;
  confidentiality_footer: string;
}

export default function FaxCenterView() {
  const { dashboard, loadDashboard, openClientEhr, pushToast } = useAgencyStore();
  const [folder, setFolder] = useState<"sent" | "inbox" | "covers">("sent");
  const [faxSearch, setFaxSearch] = useState("");
  const [previewFax, setPreviewFax] = useState<Record<string, any> | null>(null);
  const [coverPages, setCoverPages] = useState<CustomCoverPage[]>([]);
  const [selectedCoverId, setSelectedCoverId] = useState("");

  // New Fax composer state
  const [recipientName, setRecipientName] = useState("Dr. Sarah Chen, MD");
  const [recipientFax, setRecipientFax] = useState("414-555-0148");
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
    if (!recipientFax.trim() || !recipientName.trim()) return;
    setSending(true);
    try {
      const cl = dashboard?.new_clients.find((c) => c.id === clientId);
      const attachmentSummary =
        attachedEhrFiles.length > 0
          ? `Attached Files (${attachedEhrFiles.length}): ${attachedEhrFiles.map((f) => `[${f.source}] ${f.title}`).join("; ")}`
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

      const firstUploadB64 = attachedEhrFiles.find((f) => f.base64)?.base64;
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

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      {/* SRFax HIPAA Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-400">
            <Printer className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-100">
              SRFax HIPAA eFax Console
            </h1>
            <p className="text-[11px] text-emerald-400">
              Dedicated HIPAA Fax Line: (414) 555-0199 · TLS 1.3 · Custom Cover Pages
            </p>
          </div>
        </div>
        <div className="flex flex-1 items-center gap-2 lg:max-w-xl">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={faxSearch}
              onChange={(e) => setFaxSearch(e.target.value)}
              placeholder="Search HIPAA faxes (recipient, fax #, client, DHS form)..."
              className="w-full rounded-full border border-slate-400/15 bg-[#15202b] py-2 pl-10 pr-4 text-xs text-zinc-100 placeholder-zinc-400 outline-none focus:border-sky-400/50"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#15202b] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Poll SRFax
          </button>
        </div>
      </div>

      {/* Google Workspace-Style SRFax 3-Zone Console */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Gmail-Style Fax Sidebar */}
        <aside className="space-y-3 rounded-2xl bg-[#101820] py-3 pr-3 pl-0 ring-1 ring-slate-400/15 lg:col-span-2">
          <div className="px-3">
            <button
              type="button"
              onClick={handleStartNewFax}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#c2e7ff] px-5 py-3 text-xs font-semibold text-[#001d35] shadow-md hover:bg-[#d3eeff]"
            >
              <Send className="h-3.5 w-3.5" />
              New Fax
            </button>
          </div>

          <nav className="space-y-1 text-xs">
            {[
              {
                id: "sent",
                label: "Sent Faxes",
                count: allFaxes.filter((f) => String(f.direction ?? "").toUpperCase() !== "INBOUND").length,
                icon: Send,
              },
              {
                id: "inbox",
                label: "Fax Inbox",
                count: allFaxes.filter((f) => String(f.direction ?? "").toUpperCase() === "INBOUND").length,
                icon: Inbox,
              },
              {
                id: "covers",
                label: "Cover Pages",
                count: coverPages.length,
                icon: FileText,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFolder(item.id as "sent" | "inbox" | "covers")}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 font-medium transition ${
                    folder === item.id
                      ? "bg-[#00364b] text-[#00bbff]"
                      : "text-zinc-300 hover:bg-zinc-700/70"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </span>
                  <span className="font-mono text-[10px] opacity-75">{item.count}</span>
                </button>
              );
            })}
          </nav>

          <div className="rounded-xl bg-zinc-900 p-2.5 text-[11px] text-zinc-400">
            <div className="flex items-center gap-1.5 text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="font-semibold">PHI Protected</span>
            </div>
            <p className="mt-1 leading-snug text-zinc-500">
              Zero unencrypted SMTP attachments. Real SRFax API status polling.
            </p>
          </div>
        </aside>

        {/* Center Pane: Queue OR Custom Cover Pages Builder */}
        <section className="rounded-2xl bg-zinc-800 p-4 lg:col-span-6">
          {folder === "covers" ? (
            <div className="space-y-4 text-xs">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Custom HIPAA Fax Cover Pages ({coverPages.length})
                </h2>
                <p className="mt-0.5 text-zinc-400">
                  Create reusable agency cover sheets with custom letterhead and HIPAA notices.
                </p>
              </div>

              <form onSubmit={handleCreateCustomCover} className="space-y-2 rounded-xl bg-zinc-900 p-3.5">
                <p className="font-semibold text-[#00bbff]">Create Custom Cover Page</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    required
                    value={newCoverLabel}
                    onChange={(e) => setNewCoverLabel(e.target.value)}
                    placeholder="Cover Page Name (e.g. MCO PA Urgent) *"
                    className="rounded-lg bg-zinc-800 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                  />
                  <input
                    value={newCoverHeader}
                    onChange={(e) => setNewCoverHeader(e.target.value)}
                    placeholder="Agency Letterhead"
                    className="rounded-lg bg-zinc-800 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                  />
                </div>
                <input
                  required
                  value={newCoverSubject}
                  onChange={(e) => setNewCoverSubject(e.target.value)}
                  placeholder="Default Cover Subject *"
                  className="w-full rounded-lg bg-zinc-800 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
                <textarea
                  rows={2}
                  value={newCoverBody}
                  onChange={(e) => setNewCoverBody(e.target.value)}
                  placeholder="Default cover page clinical message..."
                  className="w-full rounded-lg bg-zinc-800 p-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
                <input
                  value={newCoverFooter}
                  onChange={(e) => setNewCoverFooter(e.target.value)}
                  placeholder="HIPAA Confidentiality Footer"
                  className="w-full rounded-lg bg-zinc-800 px-2.5 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                />
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-slate-500/40 bg-zinc-800/80 px-3 py-2 text-[11px] text-zinc-300 hover:border-[#00bbff]">
                  <span className="flex items-center gap-2 truncate">
                    <Upload className="h-3.5 w-3.5 text-[#00bbff]" />
                    Upload Custom Cover Page Template (PDF / DOCX / PNG / TXT)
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
                      pushToast(`Loaded custom cover file "${file.name}" — click Save Custom Cover Page.`, "success");
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#00bbff] px-3 py-1.5 font-semibold text-black hover:bg-[#33c9ff]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Save Custom Cover Page
                </button>
              </form>

              <div className="space-y-2">
                {coverPages.map((cp) => (
                  <div key={cp.id} className="rounded-xl bg-zinc-900 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-zinc-100">{cp.label}</p>
                        <p className="text-[11px] text-zinc-400">{cp.agency_header}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCoverId(cp.id);
                            setSubject(cp.subject);
                            setBody(cp.body);
                            pushToast(`Applied cover page "${cp.label}" to New Fax`, "info");
                          }}
                          className="rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-[#00bbff] hover:bg-zinc-700"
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
                            className="rounded-lg bg-zinc-800 p-1 text-zinc-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-1.5 text-[11px] text-zinc-300">{cp.subject}</p>
                    <p className="mt-1 text-[10px] italic text-zinc-500">
                      {cp.confidentiality_footer}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-100">
                  {folder === "inbox" ? "Received HIPAA Faxes" : "Sent HIPAA Fax Queue"} ({faxes.length})
                </h2>
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-400/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                  <Lock className="h-3 w-3" />
                  SRFax HIPAA
                </span>
              </div>

              <div className="space-y-2">
                {faxes.length === 0 ? (
                  <p className="rounded-xl bg-zinc-900 p-6 text-center text-xs text-zinc-500">
                    No faxes in this folder. Use the New Fax composer on the right to transmit a HIPAA fax.
                  </p>
                ) : (
                  faxes.map((fx) => (
                    <div key={fx.id} className="rounded-xl bg-zinc-900 p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-100">{fx.subject}</p>
                          <p className="mt-0.5 text-zinc-400">
                            Remote: <span className="font-mono text-zinc-200">{fx.recipient}</span>
                            {fx.client_name ? (
                              <>
                                {" · Client: "}
                                <button
                                  type="button"
                                  onClick={() => fx.client_id && openClientEhr(fx.client_id)}
                                  className="text-sky-300 hover:underline"
                                >
                                  {fx.client_name}
                                </button>
                              </>
                            ) : null}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewFax(fx)}
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2.5 py-1 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/25"
                          >
                            <Eye className="h-3 w-3" />
                            Preview & Annotate PDF
                          </button>
                          <span className="font-mono text-[10px] text-zinc-500">
                            {String(fx.created_at ?? "").slice(0, 16)}
                          </span>
                          <span className="rounded-md bg-emerald-400/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                            {fx.status}
                          </span>
                        </div>
                      </div>
                      {fx.body && (
                        <p className="mt-2 border-t border-zinc-800 pt-2 text-[11px] text-zinc-400">
                          {fx.body}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        {/* Right SRFax New Fax Composer */}
        <section
          ref={composerRef}
          className={`rounded-2xl bg-zinc-800 p-4 transition lg:col-span-4 ${
            composerHighlight ? "ring-2 ring-[#00bbff]" : ""
          }`}
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#00bbff]" />
              <h2 className="text-sm font-semibold text-zinc-100">
                New HIPAA Fax (SRFax)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setFolder("covers")}
              className="text-[11px] text-[#00bbff] hover:underline"
            >
              Manage Covers
            </button>
          </div>

          <form onSubmit={handleSendFax} className="space-y-2.5 text-xs">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                Cover Page Template
              </label>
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
                className="w-full rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
              >
                {coverPages.map((cp) => (
                  <option key={cp.id} value={cp.id}>
                    {cp.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <EntityNameAutocompleteInput
                value={recipientName}
                onChange={setRecipientName}
                onSelectEntity={(ent) => {
                  if (ent.fax) setRecipientFax(ent.fax);
                  if (ent.entity_type === "client") setClientId(ent.id);
                }}
                placeholder="Recipient Name (Auto-fill) *"
                className="w-full rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
              />
              <input
                type="text"
                required
                value={recipientFax}
                onChange={(e) => setRecipientFax(e.target.value)}
                placeholder="Fax # (10-digit) *"
                className="rounded-xl bg-zinc-900 px-3 py-2 font-mono text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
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
                        `Please review, sign, and return to our HIPAA Fax Line (414) 555-0199.`,
                    );
                    pushToast(`Auto-filled HIPAA Fax context for ${chart.name}`, "info");
                  } catch {
                    // ignore
                  }
                }}
                className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
              >
                <option value="">Select Client PHI</option>
                {(dashboard?.new_clients ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={attachedForm}
                onChange={(e) => setAttachedForm(e.target.value)}
                className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
              >
                <option value="">No DHS Form</option>
                {(dashboard?.fillable_forms ?? []).map((f) => (
                  <option key={f.form_number} value={f.form_number}>
                    Attach {f.form_number}
                  </option>
                ))}
              </select>
            </div>

            {/* Attach Files from EHR or Upload Local PDF */}
            <div className="space-y-2 rounded-xl border border-slate-500/20 bg-zinc-900/80 p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowEhrPicker((v) => !v)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/25"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Add File from EHR
                </button>
                <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-500/40 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 hover:border-[#00bbff]">
                  <Upload className="h-3.5 w-3.5 text-[#00bbff]" />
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
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg bg-[#0b1117] p-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Select Client EHR / DHS Documents to Attach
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
                        className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-sky-500/15 disabled:opacity-40"
                      >
                        <span className="truncate">{doc.title}</span>
                        <span className="ml-2 shrink-0 text-[10px] text-sky-400">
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-2 py-1 text-[10px] text-zinc-200"
                    >
                      <span
                        className={`rounded px-1 py-0.5 text-[9px] font-bold ${
                          f.source === "EHR"
                            ? "bg-sky-500/20 text-sky-300"
                            : "bg-emerald-500/20 text-emerald-300"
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
                        className="text-zinc-400 hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between rounded-xl bg-zinc-900 px-3 py-2">
              <span className="text-zinc-400">Resolution</span>
              <div className="flex gap-1">
                {(["FINE", "STANDARD"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setResolution(r)}
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      resolution === r
                        ? "bg-[#00bbff] text-black"
                        : "bg-zinc-800 text-zinc-400"
                    }`}
                  >
                    {r === "FINE" ? "Fine (200 DPI)" : "Standard"}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Cover Sheet Subject"
              className="w-full rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
            />
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="HIPAA cover sheet instructions..."
              className="w-full rounded-xl bg-zinc-900 p-3 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#00bbff] py-2.5 font-semibold text-black hover:bg-[#33c9ff] disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              {sending ? "Transmitting via SRFax..." : "Send New HIPAA Fax"}
            </button>
          </form>
        </section>
      </div>
      <FaxPdfAnnotatorModal fax={previewFax} onClose={() => setPreviewFax(null)} />
    </div>
  );
}
