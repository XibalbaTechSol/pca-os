import {
  ChevronRight,
  Eye,
  X,
  ExternalLink,
  FileSignature,
  FileText,
  Folder,
  FolderOpen,
  HardDrive,
  HeartPulse,
  LayoutGrid,
  List,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import PdfViewer from "@/components/shared/PdfViewer";
import PdfThumbnail from "@/components/shared/PdfThumbnail";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

type Scope = { type?: "client" | "staff"; id?: string; label: string };

function hasHash(f: Record<string, any>) {
  return Boolean(f.file_hash) && f.file_hash !== "pending-signature";
}

export default function FileBrowserView() {
  const { pushToast, openClientEhr, openStaffCrm, openPdfSigner, setActiveView } =
    useAgencyStore();

  const [files, setFiles] = useState<Array<Record<string, any>>>([]);
  const [clientFolders, setClientFolders] = useState<
    Array<{ id: string; name: string; medicaid_id?: string }>
  >([]);
  const [staffFolders, setStaffFolders] = useState<
    Array<{ id: string; name: string; role?: string }>
  >([]);
  const [selectedScope, setSelectedScope] = useState<Scope>({
    label: "All Agency Files",
  });
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [loading, setLoading] = useState(true);
  const [uploadCategory, setUploadCategory] = useState("Clinical Consent");
  const [uploading, setUploading] = useState(false);
  const [previewFile, setPreviewFile] = useState<Record<string, any> | null>(null);
  const [verifyingVault, setVerifyingVault] = useState(false);

  const handleVerifyIntegrity = async () => {
    setVerifyingVault(true);
    try {
      const res = await api.verifyVaultIntegrity(selectedScope.type === "client" ? selectedScope.id : undefined);
      pushToast(
        `Vault integrity ${res.status}: ${res.files_checked} files checked, ${res.checksum_anomalies} anomalies`,
        "success",
      );
    } catch (err) {
      pushToast(`Integrity check failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setVerifyingVault(false);
    }
  };

  const [loadError, setLoadError] = useState<string | null>(null);
  const loadFiles = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.browseVaultFiles(
        selectedScope.type,
        selectedScope.id,
        search.trim() || undefined,
      );
      setFiles(res.files ?? []);
      setClientFolders(res.client_folders ?? []);
      setStaffFolders(res.staff_folders ?? []);
    } catch (err) {
      setFiles([]);
      setLoadError(err instanceof Error ? err.message : String(err));
      pushToast(`Failed to load files: ${String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  }, [selectedScope, search, pushToast]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const targetType: "client" | "staff" = selectedScope.type || "client";
    const targetId =
      selectedScope.id ||
      (targetType === "staff" ? staffFolders[0]?.id : clientFolders[0]?.id) ||
      "";
    if (!targetId) {
      pushToast(`No ${targetType} folder available for this upload. Select a folder first.`, "error");
      e.target.value = "";
      return;
    }

    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = String(reader.result ?? "");
        const b64 = result.includes(",") ? result.split(",")[1] : result;
        await api.uploadVaultFile({
          client_id: targetId,
          entity_type: targetType,
          title: file.name,
          category: uploadCategory,
          file_size_bytes: file.size || 45000,
          file_data_base64: b64,
        });
        pushToast(
          `Uploaded "${file.name}" to ${selectedScope.label} — SHA-256 of file contents recorded`,
          "success",
        );
        await loadFiles();
      } catch (err) {
        pushToast(`Upload failed: ${String(err)}`, "error");
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  async function handleDelete(docId: string, name: string) {
    if (!window.confirm(`Permanently delete "${name}" from the Drive? This cannot be undone.`)) return;
    try {
      await api.deleteVaultFile(docId);
      pushToast(`Deleted "${name}" from Drive`, "info");
      await loadFiles();
    } catch (err) {
      pushToast(`Delete failed: ${String(err)}`, "error");
    }
  }

  const openSigner = (f: Record<string, any>) =>
    openPdfSigner({
      id: f.id,
      title: f.name,
      form_number: f.category || "PDF",
      client_id: f.entity_id,
      client_name: f.entity_name,
      signer_role: f.entity_type === "staff" ? "PCW / Staff" : "Client / RN",
      pdf_url: f.pdf_url,
      source: f.source || "Drive",
      status: "PENDING",
    });

  const openEntity = (f: Record<string, any>) =>
    f.entity_type === "staff"
      ? openStaffCrm(f.entity_id)
      : openClientEhr(f.entity_id);

  const navItem = (active: boolean) =>
    `flex w-full items-center gap-2.5 rounded-full px-3.5 py-2 text-left text-[13px] transition ${
      active
        ? "font-semibold text-[#0b1117]"
        : "text-[#c3ccd4] hover:bg-white/[0.06] hover:text-white"
    }`;
  const navStyle = (active: boolean, accent = "#7bd0ff") =>
    active ? { backgroundColor: accent } : undefined;

  const quickFolders = (
    selectedScope.type === "staff"
      ? staffFolders.map((s) => ({ type: "staff" as const, id: s.id, name: s.name, sub: s.role || "PCW / Nurse" }))
      : selectedScope.type === "client"
        ? clientFolders.map((c) => ({ type: "client" as const, id: c.id, name: c.name, sub: "Client EHR" }))
        : [
            ...clientFolders.map((c) => ({ type: "client" as const, id: c.id, name: c.name, sub: "Client EHR" })),
            ...staffFolders.map((s) => ({ type: "staff" as const, id: s.id, name: s.name, sub: s.role || "PCW / Nurse" })),
          ]
  );

  const stats = [
    { label: "Documents in view", value: files.length, icon: FileText, color: "#7bd0ff" },
    {
      label: "Hash recorded",
      value: files.filter(hasHash).length,
      icon: ShieldCheck,
      color: "#4fdbc8",
      title:
        "Documents with a SHA-256 hash on record. New uploads hash the file contents; older records may hash upload metadata. Hashes are stored in the vault, not anchored on-chain.",
    },
    { label: "Client folders", value: clientFolders.length, icon: HeartPulse, color: "#7bd0ff" },
    { label: "PCW / Nurse folders", value: staffFolders.length, icon: Users, color: "#4fdbc8" },
  ];

  return (
    <div className="flex h-full min-h-0 bg-[#0b1117] text-[#e6ebef]">
      {/* Folder rail */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/[0.07] bg-[#10161d] md:flex lg:w-72">
        <div className="px-5 pb-3 pt-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#7bd0ff]/15">
              <HardDrive className="h-5 w-5 text-[#7bd0ff]" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-semibold tracking-tight">
                Drive
              </h1>
              <p className="truncate text-[11px] text-[#8b98a3]">
                Storage — signed &amp; created docs auto-filed
              </p>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pb-5">
          <nav className="space-y-0.5" aria-label="Drive scopes">
            <button
              type="button"
              onClick={() => void handleVerifyIntegrity()}
              disabled={verifyingVault}
              className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-full border py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)] disabled:opacity-50"
              style={{ borderColor: "var(--pca-teal)", color: "var(--pca-teal)" }}
            >
              <ShieldCheck className={`h-3.5 w-3.5 ${verifyingVault ? "animate-spin" : ""}`} />
              {verifyingVault ? "Verifying…" : "Verify SHA-256 Vault"}
            </button>
            <button
              type="button"
              onClick={() => setSelectedScope({ label: "All Agency Files" })}
              className={navItem(!selectedScope.type && !selectedScope.id)}
              style={navStyle(!selectedScope.type && !selectedScope.id)}
            >
              <Folder className="h-4 w-4 shrink-0" /> All Agency Files
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedScope({ type: "client", label: "All Client Files" })
              }
              className={navItem(selectedScope.type === "client" && !selectedScope.id)}
              style={navStyle(selectedScope.type === "client" && !selectedScope.id)}
            >
              <HeartPulse className="h-4 w-4 shrink-0" />
              <span className="flex-1">Client Folders</span>
              <span className="text-[11px] opacity-70">{clientFolders.length}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedScope({ type: "staff", label: "All PCW & Nurse Files" })
              }
              className={navItem(selectedScope.type === "staff" && !selectedScope.id)}
              style={navStyle(
                selectedScope.type === "staff" && !selectedScope.id,
                "#4fdbc8",
              )}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span className="flex-1">PCW &amp; Nurse Folders</span>
              <span className="text-[11px] opacity-70">{staffFolders.length}</span>
            </button>
          </nav>

          {[
            { title: "Client EHR folders", type: "client" as const, items: clientFolders, accent: "#7bd0ff" },
            { title: "PCW & Nurse HR folders", type: "staff" as const, items: staffFolders, accent: "#4fdbc8" },
          ].map((group) => (
            <div key={group.type}>
              <div className="mb-1.5 px-3.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#71808c]">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active =
                    selectedScope.type === group.type && selectedScope.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.name}
                      onClick={() =>
                        setSelectedScope({
                          type: group.type,
                          id: item.id,
                          label: item.name,
                        })
                      }
                      className={navItem(active)}
                      style={navStyle(active, group.accent)}
                    >
                      <Folder
                        className="h-4 w-4 shrink-0"
                        style={active ? undefined : { color: group.accent }}
                      />
                      <span className="min-w-0 flex-1 break-words leading-snug">
                        {item.name}
                      </span>
                    </button>
                  );
                })}
                {group.items.length === 0 && (
                  <p className="px-3.5 py-1 text-[12px] text-[#71808c]">No folders yet</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* Main pane */}
      <section className="flex min-w-0 flex-1 flex-col">
        {/* Toolbar: breadcrumb + search + actions */}
        <header className="shrink-0 border-b border-white/[0.07] px-4 pb-4 pt-5 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <nav
              aria-label="Breadcrumb"
              className="flex min-w-0 flex-1 items-center gap-1 text-[15px]"
            >
              <button
                type="button"
                onClick={() => setSelectedScope({ label: "All Agency Files" })}
                className={`shrink-0 rounded-full px-2 py-1 transition hover:bg-white/[0.06] ${
                  !selectedScope.type
                    ? "font-semibold text-white"
                    : "text-[#a9b6c0] hover:text-white"
                }`}
              >
                Drive
              </button>
              {selectedScope.type && (
                <>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#55636e]" />
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedScope({
                        type: selectedScope.type,
                        label:
                          selectedScope.type === "staff"
                            ? "All PCW & Nurse Files"
                            : "All Client Files",
                      })
                    }
                    className={`shrink-0 rounded-full px-2 py-1 transition hover:bg-white/[0.06] ${
                      !selectedScope.id
                        ? "font-semibold text-white"
                        : "text-[#a9b6c0] hover:text-white"
                    }`}
                  >
                    {selectedScope.type === "staff" ? "PCWs & Nurses" : "Clients"}
                  </button>
                </>
              )}
              {selectedScope.id && (
                <>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#55636e]" />
                  <span
                    className="min-w-0 truncate px-1 font-semibold text-white"
                    title={selectedScope.label}
                  >
                    {selectedScope.label}
                  </span>
                </>
              )}
            </nav>

            <div className="relative order-3 w-full sm:order-none sm:w-72 lg:w-80">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8b98a3]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Drive — name, client, PCW, folder…"
                aria-label="Search Drive"
                className="w-full rounded-full border border-transparent bg-white/[0.07] py-2.5 pl-11 pr-4 text-[13px] text-white outline-none transition placeholder:text-[#8b98a3] focus:border-[#7bd0ff]/60 focus:bg-white/[0.09]"
              />
            </div>

            <div
              className="flex shrink-0 rounded-full border border-white/10 p-0.5"
              role="group"
              aria-label="View mode"
            >
              {(
                [
                  { mode: "grid" as const, icon: LayoutGrid, label: "Grid view" },
                  { mode: "list" as const, icon: List, label: "List view" },
                ]
              ).map(({ mode, icon: Icon, label }) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={viewMode === mode}
                  aria-label={label}
                  title={label}
                  onClick={() => setViewMode(mode)}
                  className={`rounded-full p-2 transition ${
                    viewMode === mode
                      ? "bg-[#7bd0ff]/20 text-[#7bd0ff]"
                      : "text-[#8b98a3] hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void loadFiles()}
              aria-label="Refresh"
              title="Refresh"
              className="shrink-0 rounded-full p-2.5 text-[#a9b6c0] transition hover:bg-white/[0.06] hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#7bd0ff]" : ""}`} />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <label className="text-[12px] text-[#8b98a3]" htmlFor="drive-upload-category">
              Upload category
            </label>
            <select
              id="drive-upload-category"
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value)}
              className="rounded-full border border-white/10 bg-[#141b23] px-3.5 py-2 text-[13px] text-white outline-none transition focus:border-[#7bd0ff]/60"
            >
              <option value="Clinical Consent">Clinical Consent / F2F</option>
              <option value="Prior Auth">Prior Auth / CMS-485</option>
              <option value="PCST Assessment">PCST F-11133</option>
              <option value="HR / I-9 / W-2">HR / I-9 / W-2</option>
              <option value="Background Check">WI BID / Background Check</option>
              <option value="Lab / Physician Order">Lab / Physician Order</option>
            </select>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#7bd0ff] px-4 py-2 text-[13px] font-semibold text-[#06222f] shadow-sm transition hover:bg-[#a7e0ff]">
              <Upload className="h-4 w-4" />
              {uploading ? "Uploading…" : "Upload file"}
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.txt"
                onChange={handleUpload}
                className="hidden"
              />
            </label>
            <span className="text-[12px] text-[#71808c]">
              Uploads go to {selectedScope.label}; file contents are encrypted at
              rest and a SHA-256 hash is recorded.
            </span>
          </div>

          {/* Slim stat strip */}
          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
            {stats.map((s) => (
              <div key={s.label} className="flex items-baseline gap-2" title={s.title}>
                <s.icon className="h-4 w-4 translate-y-0.5" style={{ color: s.color }} />
                <dd className="text-[15px] font-semibold tabular-nums text-white">
                  {s.value}
                </dd>
                <dt className="text-[12px] text-[#8b98a3]">{s.label}</dt>
              </div>
            ))}
          </dl>
        </header>

        {/* Scrolling content */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {!selectedScope.id && quickFolders.length > 0 && (
            <section aria-label="Folders" className="mb-7">
              <h2 className="mb-3 text-[13px] font-semibold text-[#c3ccd4]">Folders</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {quickFolders.map((fld) => (
                  <button
                    key={`${fld.type}-${fld.id}`}
                    type="button"
                    title={fld.name}
                    onClick={() =>
                      setSelectedScope({ type: fld.type, id: fld.id, label: fld.name })
                    }
                    className="group flex items-center gap-3.5 rounded-2xl border border-white/[0.07] bg-[#141b23] px-4 py-3.5 text-left transition hover:border-[#7bd0ff]/40 hover:bg-[#18222c]"
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor:
                          fld.type === "staff"
                            ? "rgba(79,219,200,0.12)"
                            : "rgba(123,208,255,0.12)",
                      }}
                    >
                      <Folder
                        className="h-5 w-5"
                        style={{ color: fld.type === "staff" ? "#4fdbc8" : "#7bd0ff" }}
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="block break-words text-[13.5px] font-medium leading-snug text-white">
                        {fld.name}
                      </span>
                      <span className="mt-0.5 block text-[11.5px] text-[#8b98a3]">
                        {fld.sub}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section aria-label="Files">
            <h2 className="mb-3 text-[13px] font-semibold text-[#c3ccd4]">
              {search.trim() ? `Results for “${search.trim()}”` : "Files"}
              {!loading && (
                <span className="ml-2 font-normal text-[#71808c]">
                  {files.length} {files.length === 1 ? "document" : "documents"}
                </span>
              )}
            </h2>

            {loading ? (
              <div className="py-16 text-center text-[13px] text-[#8b98a3]">
                Loading Drive…
              </div>
            ) : files.length === 0 ? (
              <div className="flex flex-col items-center rounded-3xl border border-dashed border-white/10 px-6 py-16 text-center">
                <FolderOpen className="h-10 w-10 text-[#55636e]" />
                <p className="mt-3 text-[14px] font-medium text-white">
                  {loadError ? "Could not load this folder" : search.trim() ? "No matching documents" : "This folder is empty"}
                </p>
                <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-[#8b98a3]">
                  {loadError
                    ? loadError
                    : search.trim()
                      ? "Try a different name, client, or category."
                      : "Upload a document above and it will appear here with its category and hash record."}
                </p>
                {loadError && (
                  <button type="button" onClick={() => void loadFiles()} className="mt-3 rounded-full border border-white/15 px-3 py-1 text-[12px] text-[#7bd0ff] hover:bg-white/[0.06]">
                    Retry
                  </button>
                )}
              </div>
            ) : viewMode === "grid" ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {files.map((f) => (
                  <article
                    key={f.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-[#141b23] transition hover:border-[#7bd0ff]/40"
                  >
                    {f.pdf_url ? (
                      <PdfThumbnail src={f.pdf_url} title={f.name} subtitle={f.category} onOpen={() => setPreviewFile(f)} className="h-44 w-full rounded-none border-0" />
                    ) : (
                      <div className="flex h-28 items-center justify-center bg-gradient-to-b from-white/[0.05] to-transparent">
                        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#7bd0ff]/10">
                          <FileText className="h-7 w-7 text-[#7bd0ff]" />
                        </span>
                      </div>
                    )}
                    <div className="flex flex-1 flex-col px-4 pb-4 pt-3">
                      <div className="flex items-start gap-2">
                        <h3
                          className="min-w-0 flex-1 break-words text-[13.5px] font-medium leading-snug text-white"
                          title={f.name}
                        >
                          {f.name}
                        </h3>
                        {f.deletable && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(f.id, f.name)}
                            className="shrink-0 rounded-full p-1.5 text-[#8b98a3] transition hover:bg-white/[0.06] hover:text-[#ffb4ab]"
                            title={`Delete ${f.name}`}
                            aria-label={`Delete ${f.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-[#c3ccd4]">
                          {f.category}
                        </span>
                        {f.folder_path && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#7bd0ff]/10 px-2.5 py-1 text-[11px] font-medium text-[#7bd0ff]" title={f.folder_path}>
                            <Folder className="h-3 w-3" /> {String(f.folder_path).split("/").slice(-1)[0]}
                            {f.auto_filed ? " · auto-filed" : ""}
                          </span>
                        )}
                        {hasHash(f) ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-[#4fdbc8]/10 px-2.5 py-1 text-[11px] font-medium text-[#4fdbc8]"
                            title={`SHA-256 on record: ${f.file_hash}`}
                          >
                            <ShieldCheck className="h-3 w-3" /> Hash recorded
                          </span>
                        ) : (
                          <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[11px] text-[#8b98a3]">
                            Awaiting signature
                          </span>
                        )}
                      </div>
                      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                        <button
                          type="button"
                          onClick={() => openEntity(f)}
                          title={f.entity_name}
                          className="min-w-0 break-words text-left text-[12.5px] font-medium leading-snug text-[#7bd0ff] hover:underline"
                        >
                          {f.entity_name}
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          {f.pdf_url && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPreviewFile(f)}
                                className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-3 py-1.5 text-[11.5px] font-semibold text-[#c3ccd4] transition hover:bg-white/[0.12] hover:text-white"
                              >
                                <Eye className="h-3.5 w-3.5" /> Preview
                              </button>
                              <button
                                type="button"
                                onClick={() => openSigner(f)}
                                className="rounded-full bg-[#7bd0ff]/15 px-3 py-1.5 text-[11.5px] font-semibold text-[#7bd0ff] transition hover:bg-[#7bd0ff]/25"
                              >
                                e-Sign
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setActiveView("fax")}
                            className="rounded-full p-2 text-[#a9b6c0] transition hover:bg-white/[0.06] hover:text-[#4fdbc8]"
                            title="Fax document"
                            aria-label="Fax document"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#11181f]">
                <table className="w-full min-w-[860px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-[11px] uppercase tracking-[0.08em] text-[#71808c]">
                      <th className="px-5 py-3.5 font-semibold">Name</th>
                      <th className="px-5 py-3.5 font-semibold">Client / PCW</th>
                      <th className="px-5 py-3.5 font-semibold">Category</th>
                      <th className="px-5 py-3.5 font-semibold">Hash record</th>
                      <th className="px-5 py-3.5 font-semibold">Date</th>
                      <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {files.map((f) => (
                      <tr key={f.id} className="transition hover:bg-white/[0.03]">
                        <td className="max-w-[320px] px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            {f.pdf_url ? (
                              <PdfThumbnail src={f.pdf_url} title={f.name} onOpen={() => setPreviewFile(f)} className="h-14 w-11 shrink-0" />
                            ) : (
                              <FileText className="h-5 w-5 shrink-0 text-[#7bd0ff]" />
                            )}
                            <span
                              className="break-words font-medium leading-snug text-white"
                              title={f.name}
                            >
                              {f.name}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => openEntity(f)}
                            className="inline-flex items-center gap-1.5 font-medium text-[#7bd0ff] hover:underline"
                          >
                            {f.entity_type === "staff" ? (
                              <Users className="h-3.5 w-3.5 text-[#4fdbc8]" />
                            ) : (
                              <HeartPulse className="h-3.5 w-3.5 text-[#7bd0ff]" />
                            )}
                            {f.entity_name}
                          </button>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="rounded-full bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-[#c3ccd4]">
                            {f.category}
                          </span>
                          <div className="mt-1 text-[11px] text-[#71808c]">{f.source}</div>
                        </td>
                        <td className="px-5 py-3.5">
                          {hasHash(f) ? (
                            <span
                              className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#4fdbc8]"
                              title={f.file_hash}
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              {String(f.file_hash).replace(/^sha256:/, "").slice(0, 12)}…
                            </span>
                          ) : (
                            <span className="text-[11.5px] text-[#8b98a3]">
                              Awaiting signature
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-[12px] text-[#8b98a3]">
                          {f.created_at ? String(f.created_at).slice(0, 10) : "—"}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            {f.pdf_url && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPreviewFile(f)}
                                  title="Preview PDF"
                                  aria-label="Preview PDF"
                                  className="rounded-full p-2 text-[#a9b6c0] transition hover:bg-white/[0.06] hover:text-white"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openSigner(f)}
                                  title="Open & e-Sign PDF"
                                  className="inline-flex items-center gap-1.5 rounded-full bg-[#7bd0ff]/15 px-3 py-1.5 text-[11.5px] font-semibold text-[#7bd0ff] transition hover:bg-[#7bd0ff]/25"
                                >
                                  <FileSignature className="h-3.5 w-3.5" /> e-Sign
                                </button>
                                <a
                                  href={f.pdf_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="Open PDF in new tab"
                                  aria-label="Open PDF in new tab"
                                  className="rounded-full p-2 text-[#a9b6c0] transition hover:bg-white/[0.06] hover:text-[#7bd0ff]"
                                >
                                  <ExternalLink className="h-4 w-4" />
                                </a>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setActiveView("fax")}
                              title="Fax document"
                              aria-label="Fax document"
                              className="rounded-full p-2 text-[#a9b6c0] transition hover:bg-white/[0.06] hover:text-[#4fdbc8]"
                            >
                              <Printer className="h-4 w-4" />
                            </button>
                            {f.deletable && (
                              <button
                                type="button"
                                onClick={() => void handleDelete(f.id, f.name)}
                                title={`Delete ${f.name}`}
                                aria-label={`Delete ${f.name}`}
                                className="rounded-full p-2 text-[#8b98a3] transition hover:bg-white/[0.06] hover:text-[#ffb4ab]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </section>

      {previewFile?.pdf_url && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewFile.name}`}
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="flex max-h-full w-full max-w-5xl flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-[13px] font-semibold text-white" title={previewFile.name}>
                {previewFile.name}
              </p>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                aria-label="Close preview"
                className="shrink-0 rounded-full bg-white/[0.08] p-2 text-[#c3ccd4] transition hover:bg-white/[0.14] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <PdfViewer
              src={previewFile.pdf_url}
              title={previewFile.name}
              subtitle={`${previewFile.entity_name ?? ""}${previewFile.category ? ` · ${previewFile.category}` : ""}`}
              heightClassName="h-[72dvh]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
