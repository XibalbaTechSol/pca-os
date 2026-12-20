import {
  ChevronRight,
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
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

export default function FileBrowserView() {
  const {
    pushToast,
    openClientEhr,
    openStaffCrm,
    openPdfSigner,
    setActiveView,
  } = useAgencyStore();

  const [files, setFiles] = useState<Array<Record<string, any>>>([]);
  const [clientFolders, setClientFolders] = useState<Array<{ id: string; name: string; medicaid_id?: string }>>([]);
  const [staffFolders, setStaffFolders] = useState<Array<{ id: string; name: string; role?: string }>>([]);
  const [selectedScope, setSelectedScope] = useState<{
    type?: "client" | "staff";
    id?: string;
    label: string;
  }>({ label: "All Agency Files" });
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [loading, setLoading] = useState(true);

  // Upload state
  const [uploadCategory, setUploadCategory] = useState("Clinical Consent");
  const [uploading, setUploading] = useState(false);

  const loadFiles = useCallback(async () => {
    setLoading(true);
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
      "c-arthur";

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
        pushToast(`Uploaded & SHA-256 sealed "${file.name}" to ${selectedScope.label}`, "success");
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
    try {
      await api.deleteVaultFile(docId);
      pushToast(`Deleted "${name}" from Document Vault`, "info");
      await loadFiles();
    } catch (err) {
      pushToast(`Delete failed: ${String(err)}`, "error");
    }
  }

  return (
    <div className="flex h-full min-h-[calc(100vh-1rem)] bg-[#0b0e12] text-[#e1e2e8]">
      {/* Left Folder Tree: Clients & PCWs/Staff */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-[#3e4850] bg-[#191c20]">
        <div className="border-b border-[#3e4850] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-[#7bd0ff]" />
            <h1 className="font-serif text-sm font-semibold tracking-tight text-[#e1e2e8]">
              Client & PCW File Browser
            </h1>
          </div>
          <p className="mt-0.5 text-[11px] text-[#88929b]">
            HIPAA SHA-256 Vault · EHR & HR packets
          </p>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-3 py-3 text-xs">
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => setSelectedScope({ label: "All Agency Files" })}
              className={`flex w-full items-center gap-2 rounded-none px-2.5 py-2 font-medium transition ${
                !selectedScope.type && !selectedScope.id
                  ? "bg-[#7bd0ff]/10 text-[#7bd0ff] border border-[#7bd0ff]/40"
                  : "text-[#bec8d2] hover:bg-[#272a2f]"
              }`}
            >
              <Folder className="h-3.5 w-3.5 text-[#7bd0ff]" />
              All Agency Files
            </button>
            <button
              type="button"
              onClick={() => setSelectedScope({ type: "client", label: "All Client Files" })}
              className={`flex w-full items-center gap-2 rounded-none px-2.5 py-2 font-medium transition ${
                selectedScope.type === "client" && !selectedScope.id
                  ? "bg-[#7bd0ff]/10 text-[#7bd0ff] border border-[#7bd0ff]/40"
                  : "text-[#bec8d2] hover:bg-[#272a2f]"
              }`}
            >
              <HeartPulse className="h-3.5 w-3.5 text-[#7bd0ff]" />
              All Client Folders ({clientFolders.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedScope({ type: "staff", label: "All PCW & Nurse Files" })}
              className={`flex w-full items-center gap-2 rounded-none px-2.5 py-2 font-medium transition ${
                selectedScope.type === "staff" && !selectedScope.id
                  ? "bg-[#7bd0ff]/10 text-[#7bd0ff] border border-[#7bd0ff]/40"
                  : "text-[#bec8d2] hover:bg-[#272a2f]"
              }`}
            >
              <Users className="h-3.5 w-3.5 text-[#4fdbc8]" />
              All PCW & Nurse Folders ({staffFolders.length})
            </button>
          </div>

          {/* Client Folders */}
          <div>
            <div className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-[#88929b]">
              Client EHR Folders
            </div>
            <div className="space-y-0.5">
              {clientFolders.map((c) => {
                const active = selectedScope.type === "client" && selectedScope.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setSelectedScope({ type: "client", id: c.id, label: c.name })
                    }
                    className={`flex w-full items-center justify-between rounded-none px-2.5 py-1.5 text-left transition ${
                      active
                        ? "bg-[#7bd0ff]/10 font-semibold text-[#7bd0ff]"
                        : "text-[#bec8d2] hover:bg-[#272a2f]"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Folder className="h-3.5 w-3.5 shrink-0 text-[#7bd0ff]/80" />
                      <span className="truncate">{c.name}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* PCW & Staff Folders */}
          <div>
            <div className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-[#88929b]">
              PCW & Nurse HR Folders
            </div>
            <div className="space-y-0.5">
              {staffFolders.map((s) => {
                const active = selectedScope.type === "staff" && selectedScope.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      setSelectedScope({ type: "staff", id: s.id, label: s.name })
                    }
                    className={`flex w-full items-center justify-between rounded-none px-2.5 py-1.5 text-left transition ${
                      active
                        ? "bg-[#4fdbc8]/10 font-semibold text-[#4fdbc8]"
                        : "text-[#bec8d2] hover:bg-[#272a2f]"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Folder className="h-3.5 w-3.5 shrink-0 text-[#4fdbc8]/80" />
                      <span className="truncate">{s.name}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Main File Explorer Pane */}
      <section className="flex flex-1 flex-col overflow-hidden p-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-[#3e4850] pb-4">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
              <FolderOpen className="h-3.5 w-3.5 text-[#7bd0ff]" />
              Document Vault · HIPAA SHA-256 · {selectedScope.type === "staff" ? "PCW / HR Folder" : selectedScope.type === "client" ? "Client EHR Folder" : "Root"}
            </div>
            <h2 className="mt-1 font-serif text-lg font-semibold tracking-tight text-[#e1e2e8]">
              {selectedScope.label}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value)}
              className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
            >
              <option value="Clinical Consent">Clinical Consent / F2F</option>
              <option value="Prior Auth">Prior Auth / CMS-485</option>
              <option value="PCST Assessment">PCST F-11133</option>
              <option value="HR / I-9 / W-2">HR / I-9 / W-2</option>
              <option value="Background Check">WI BID / Background Check</option>
              <option value="Lab / Physician Order">Lab / Physician Order</option>
            </select>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-none border border-[#7bd0ff] bg-[#7bd0ff] px-3 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? "Sealing..." : "Upload File"}
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.txt"
                onChange={handleUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => void loadFiles()}
              className="rounded-none border border-[#3e4850] bg-[#272a2f] p-1.5 text-[#bec8d2] hover:border-[#7bd0ff] hover:text-[#e1e2e8]"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#7bd0ff]" : ""}`} />
            </button>
          </div>
        </div>

        {/* Integrity KPI strip */}
        <section className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="flex flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
              <span>Sealed Records</span>
              <ShieldCheck className="h-4 w-4 text-[#7bd0ff]" />
            </div>
            <div className="mt-2 font-mono text-xl font-semibold text-[#e1e2e8] tabular-nums">{files.length}</div>
          </div>
          <div className="flex flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
              <span>SHA-256 Anchored</span>
              <HardDrive className="h-4 w-4 text-[#7bd0ff]" />
            </div>
            <div className="mt-2 font-mono text-xl font-semibold text-[#e1e2e8] tabular-nums">
              {files.filter((f) => f.file_hash).length}
            </div>
          </div>
          <div className="flex flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
              <span>Client Folders</span>
              <HeartPulse className="h-4 w-4 text-[#4fdbc8]" />
            </div>
            <div className="mt-2 font-mono text-xl font-semibold text-[#4fdbc8] tabular-nums">{clientFolders.length}</div>
          </div>
          <div className="flex flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5">
            <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
              <span>PCW / Nurse Folders</span>
              <Users className="h-4 w-4 text-[#4fdbc8]" />
            </div>
            <div className="mt-2 font-mono text-xl font-semibold text-[#4fdbc8] tabular-nums">{staffFolders.length}</div>
          </div>
        </section>

        {/* Google Drive-Inspired Top Search & View Mode Bar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-[#88929b]">
            <HardDrive className="h-3.5 w-3.5 text-[#7bd0ff]" />
            <button
              type="button"
              onClick={() => setSelectedScope({ label: "All Agency Files" })}
              className="hover:text-[#7bd0ff]"
            >
              Agency Drive
            </button>
            {selectedScope.type && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-[#3e4850]" />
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
                  className="hover:text-[#7bd0ff]"
                >
                  {selectedScope.type === "staff" ? "PCWs & Nurses" : "Clients"}
                </button>
              </>
            )}
            {selectedScope.id && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-[#3e4850]" />
                <span className="font-semibold text-[#e1e2e8]">{selectedScope.label}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#88929b]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search in Agency Drive..."
                className="w-full rounded-none border border-[#3e4850] bg-[#191c20] py-1.5 pl-9 pr-3 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
              />
            </div>
            <div className="flex rounded-none border border-[#3e4850] bg-[#191c20] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                title="Grid view (Drive Cards)"
                className={`rounded-none p-1.5 ${viewMode === "grid" ? "bg-[#7bd0ff]/15 text-[#7bd0ff]" : "text-[#88929b] hover:text-[#e1e2e8]"}`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                title="List view"
                className={`rounded-none p-1.5 ${viewMode === "list" ? "bg-[#7bd0ff]/15 text-[#7bd0ff]" : "text-[#88929b] hover:text-[#e1e2e8]"}`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Google Drive-Style Quick Folder Cards when at root */}
        {!selectedScope.id && (
          <div className="mb-4">
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[#88929b]">
              Folders
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {(selectedScope.type === "staff"
                ? staffFolders.slice(0, 5).map((s) => ({ type: "staff" as const, id: s.id, name: s.name }))
                : selectedScope.type === "client"
                  ? clientFolders.slice(0, 5).map((c) => ({ type: "client" as const, id: c.id, name: c.name }))
                  : [
                      ...clientFolders.slice(0, 3).map((c) => ({ type: "client" as const, id: c.id, name: c.name })),
                      ...staffFolders.slice(0, 2).map((s) => ({ type: "staff" as const, id: s.id, name: s.name })),
                    ]
              ).map((fld) => (
                <button
                  key={`${fld.type}-${fld.id}`}
                  type="button"
                  onClick={() =>
                    setSelectedScope({ type: fld.type, id: fld.id, label: fld.name })
                  }
                  className="flex items-center gap-2.5 rounded-none border border-[#3e4850] bg-[#191c20] px-3 py-2.5 text-left text-xs font-medium text-[#e1e2e8] transition hover:border-[#7bd0ff]/50 hover:bg-[#272a2f]"
                >
                  <Folder
                    className={`h-4 w-4 shrink-0 ${
                      fld.type === "staff" ? "text-[#4fdbc8]" : "text-[#7bd0ff]"
                    }`}
                  />
                  <span className="truncate">{fld.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Drive Grid View or Table List View */}
        {viewMode === "grid" ? (
          <div className="flex-1 overflow-auto">
            {loading ? (
              <div className="py-12 text-center text-xs text-[#88929b]">
                Loading Agency Drive files...
              </div>
            ) : files.length === 0 ? (
              <div className="rounded-none border border-dashed border-[#3e4850] p-10 text-center text-xs text-[#88929b]">
                No files in this folder yet. Click <strong>Upload File</strong> above to add a document.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {files.map((f) => (
                  <div
                    key={f.id}
                    className="flex flex-col justify-between rounded-none border border-[#3e4850] bg-[#191c20] p-3.5 transition hover:border-[#7bd0ff]/50"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="h-4 w-4 shrink-0 text-[#7bd0ff]" />
                          <span className="truncate text-xs font-semibold text-[#e1e2e8]">
                            {f.name}
                          </span>
                        </div>
                        {f.deletable && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(f.id, f.name)}
                            className="text-[#88929b] hover:text-[#ffb4ab]"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between rounded-none bg-[#0b0e12] px-2.5 py-3">
                        <span className="rounded bg-[#272a2f] px-2 py-0.5 text-[10px] font-medium text-[#bec8d2]">
                          {f.category}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[9px] text-[#4fdbc8]">
                          <ShieldCheck className="h-3 w-3" />
                          SHA-256
                        </span>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#3e4850] pt-2.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          f.entity_type === "staff"
                            ? openStaffCrm(f.entity_id)
                            : openClientEhr(f.entity_id)
                        }
                        className="truncate font-medium text-[#7bd0ff] hover:underline"
                      >
                        {f.entity_name}
                      </button>
                      <div className="flex items-center gap-1">
                        {f.pdf_url && (
                          <button
                            type="button"
                            onClick={() =>
                              openPdfSigner({
                                id: f.id,
                                title: f.name,
                                form_number: f.category || "PDF",
                                client_id: f.entity_id,
                                client_name: f.entity_name,
                                signer_role: f.entity_type === "staff" ? "PCW / Staff" : "Client / RN",
                                pdf_url: f.pdf_url,
                                source: f.source || "Agency Drive",
                                status: "PENDING",
                              })
                            }
                            className="rounded bg-[#7bd0ff]/10 px-2 py-0.5 text-[10px] font-semibold text-[#7bd0ff] hover:bg-[#7bd0ff]/20"
                          >
                            e-Sign
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveView("fax")}
                          className="rounded bg-[#272a2f] p-1 text-[#bec8d2] hover:text-[#4fdbc8]"
                          title="Fax"
                        >
                          <Printer className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
        <div className="flex-1 overflow-auto rounded-none border border-[#3e4850] bg-[#191c20]">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#3e4850] bg-[#191c20] font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
                <th className="px-4 py-3">Document Name</th>
                <th className="px-4 py-3">Associated Client / PCW</th>
                <th className="px-4 py-3">Category & Source</th>
                <th className="px-4 py-3">SHA-256 Integrity</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#3e4850]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#88929b]">
                    Loading encrypted agency files...
                  </td>
                </tr>
              ) : files.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#88929b]">
                    No files in this folder yet. Click Upload File above to add a document.
                  </td>
                </tr>
              ) : (
                files.map((f) => (
                  <tr key={f.id} className="transition hover:bg-[#272a2f]/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-[#7bd0ff]" />
                        <span className="font-semibold text-[#e1e2e8]">{f.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          f.entity_type === "staff"
                            ? openStaffCrm(f.entity_id)
                            : openClientEhr(f.entity_id)
                        }
                        className="inline-flex items-center gap-1 font-medium text-[#7bd0ff] hover:underline"
                      >
                        {f.entity_type === "staff" ? (
                          <Users className="h-3 w-3 text-[#4fdbc8]" />
                        ) : (
                          <HeartPulse className="h-3 w-3 text-[#7bd0ff]" />
                        )}
                        {f.entity_name}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-[#272a2f] px-2 py-0.5 text-[10px] font-medium text-[#e1e2e8]">
                        {f.category}
                      </span>
                      <div className="mt-0.5 text-[10px] text-[#88929b]">{f.source}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#4fdbc8]">
                        <ShieldCheck className="h-3 w-3" />
                        {String(f.file_hash || "").slice(0, 18)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-[#88929b]">
                      {f.created_at ? String(f.created_at).slice(0, 10) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {f.pdf_url && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                openPdfSigner({
                                  id: f.id,
                                  title: f.name,
                                  form_number: f.category || "PDF",
                                  client_id: f.entity_id,
                                  client_name: f.entity_name,
                                  signer_role: f.entity_type === "staff" ? "PCW / Staff" : "Client / RN",
                                  pdf_url: f.pdf_url,
                                  source: f.source || "Agency Drive",
                                  status: "PENDING",
                                })
                              }
                              title="Open & e-Sign PDF"
                              className="inline-flex items-center gap-1 rounded-none bg-[#7bd0ff]/10 px-2 py-1 text-[10px] font-semibold text-[#7bd0ff] hover:bg-[#7bd0ff]/20"
                            >
                              <FileSignature className="h-3 w-3" />
                              e-Sign
                            </button>
                            <a
                              href={f.pdf_url}
                              target="_blank"
                              rel="noreferrer"
                              title="Open PDF in new tab"
                              className="rounded-none bg-[#272a2f] p-1.5 text-[#bec8d2] hover:text-[#7bd0ff]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveView("fax")}
                          title="Fax Document"
                          className="rounded-none bg-[#272a2f] p-1.5 text-[#bec8d2] hover:text-[#4fdbc8]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        {f.deletable && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(f.id, f.name)}
                            title="Delete file"
                            className="rounded-none bg-[#272a2f] p-1.5 text-[#88929b] hover:text-[#ffb4ab]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        )}
      </section>
    </div>
  );
}
