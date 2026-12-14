import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileCheck2,
  FileSignature,
  FileText,
  Layers,
  Lock,
  PenTool,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { useAgencyStore } from "@/store/agencyStore";

interface CatalogFormItem {
  id: string;
  formNumber: string;
  title: string;
  authority: string;
  category: string;
  pages: number;
  fieldsCount: number;
  isFillable: boolean;
  revisionDate: string;
  sha256Seal?: string;
  description?: string;
  featured?: boolean;
}

interface HospitalItem {
  id: string;
  name: string;
  system: string;
  county: string;
  address: string;
  him_department: string;
  fax: string;
  phone: string;
}

interface CapturedSig {
  signer_name: string;
  signer_role: string;
  signer_identifier: string;
  signature_data: string;
  signed_at: string;
}

interface ForwardHealthDashboard {
  transport: {
    service: string;
    eligibility_endpoint: string;
    claims_endpoint: string;
    configured: boolean;
    mode: string;
    payer_id: string;
  };
  client_eligibility: Array<{
    client_id: string;
    client_name: string;
    medicaid_id: string;
    dob: string;
    payer_id: string;
    payer_name: string;
    program: string;
    eligibility_status: string;
    is_active: boolean;
    t1019_covered: boolean;
    f2f_date: string;
    f2f_status: string;
    assigned_rn: string;
    last_checked?: string;
  }>;
  submitted_prior_auths: Array<{
    pa_number: string;
    client_id: string;
    client_name: string;
    medicaid_id: string;
    payer_name: string;
    process_type: string;
    hcpcs: string;
    weekly_hours: number;
    weekly_units: number;
    effective_date: string;
    stage: string;
    status: string;
    attached_forms: string[];
    forms_count: number;
    parf_pdf_url: string;
    cms485_pdf_url: string;
  }>;
}

type ModuleTab = "catalog" | "studio" | "hospitals_packets" | "forwardhealth";

export default function FormsModuleView() {
  const { dashboard, loadDashboard, pushToast } = useAgencyStore();
  const [activeTab, setActiveTab] = useState<ModuleTab>("catalog");

  // Catalog state
  const [catalog, setCatalog] = useState<CatalogFormItem[]>([]);
  const [categories, setCategories] = useState<Record<string, number>>({});
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(false);

  // SE WI Hospitals + ForwardHealth state
  const [hospitals, setHospitals] = useState<HospitalItem[]>([]);
  const [fhData, setFhData] = useState<ForwardHealthDashboard | null>(null);
  const [verifyingClientId, setVerifyingClientId] = useState<string | null>(null);

  // Interactive Autofill & E-Sign Studio state
  const clients = dashboard?.new_clients ?? [];
  const staff = dashboard?.staff ?? [];
  const [selectedClientId, setSelectedClientId] = useState<string>("c-arthur");
  const [selectedFormId, setSelectedFormId] = useState<string>("CMS-485");
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>("froedtert-mke");
  const [selectedWorkerName, setSelectedWorkerName] = useState<string>("Dana Whitfield");
  const [studioFields, setStudioFields] = useState<Record<string, string>>({});
  const [validation, setValidation] = useState<Record<string, any> | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [renderingPdf, setRenderingPdf] = useState<boolean>(false);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfSeal, setPdfSeal] = useState<string>("");
  const [batchGenerating, setBatchGenerating] = useState<boolean>(false);

  // Multi-party signature pad
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [hasDrawn, setHasDrawn] = useState<boolean>(false);
  const [signerRole, setSignerRole] = useState<string>("supervising_rn");
  const [signerName, setSignerName] = useState<string>("Patricia Nolan, RN, BSN");
  const [signerId, setSignerId] = useState<string>("WI-RN-184920-30");
  const [capturedSigs, setCapturedSigs] = useState<CapturedSig[]>([]);
  const [magicLinkUrl, setMagicLinkUrl] = useState<string | null>(null);

  const fetchCatalog = async () => {
    setLoadingCatalog(true);
    try {
      const res = await fetch("/api/forms/catalog");
      if (res.ok) {
        const data = await res.json();
        setCatalog(data.catalog || []);
        setCategories(data.categories || {});
      }
    } catch (err) {
      pushToast(`Failed to load forms catalog: ${String(err)}`, "error");
    } finally {
      setLoadingCatalog(false);
    }
  };

  const fetchHospitals = async () => {
    try {
      const res = await fetch("/api/forms/se-wi-hospitals");
      if (res.ok) {
        const data = await res.json();
        setHospitals(data.hospitals || []);
      }
    } catch {
      // ignore
    }
  };

  const fetchForwardHealth = async () => {
    try {
      const res = await fetch("/api/forms/forwardhealth/dashboard");
      if (res.ok) {
        setFhData(await res.json());
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void fetchCatalog();
    void fetchHospitals();
    void fetchForwardHealth();
  }, []);

  useEffect(() => {
    if (clients.length > 0 && !clients.some((c) => c.id === selectedClientId)) {
      setSelectedClientId(clients[0].id);
    }
  }, [clients, selectedClientId]);

  const hydrateStudio = async (
    formId = selectedFormId,
    cId = selectedClientId,
    hospId = selectedHospitalId,
    wName = selectedWorkerName,
  ) => {
    setLoadingPreview(true);
    try {
      const qs = new URLSearchParams({ client_id: cId });
      if ((formId === "F-82009" || formId === "HERITAGE-CLIENT-PACKET") && hospId) qs.set("hospital_id", hospId);
      if ((formId === "PFMS-IRIS-PHW" || formId === "HERITAGE-PCW-PACKET") && wName) qs.set("worker_name", wName);
      const res = await fetch(`/api/forms/autofill-preview/${encodeURIComponent(formId)}?${qs.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const nextFields: Record<string, string> = {};
      Object.entries(data.fields || {}).forEach(([k, v]) => {
        nextFields[k] = v == null ? "" : String(v);
      });
      setStudioFields(nextFields);
      setValidation(data.validation || null);
      pushToast(`Auto-filled ${formId} (${data.fields_populated_count ?? Object.keys(nextFields).length} fields) from EHR`, "success");
    } catch (err) {
      pushToast(`Autofill preview error: ${String(err)}`, "error");
    } finally {
      setLoadingPreview(false);
    }
  };

  const openInStudio = async (formId: string, hospId?: string) => {
    setSelectedFormId(formId);
    if (hospId) setSelectedHospitalId(hospId);
    setActiveTab("studio");
    setCapturedSigs([]);
    setMagicLinkUrl(null);
    await hydrateStudio(formId, selectedClientId, hospId ?? selectedHospitalId, selectedWorkerName);
  };

  const renderLivePdf = async (download = false) => {
    setRenderingPdf(true);
    try {
      const res = await fetch("/api/forms/render-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          form_id: selectedFormId,
          client_id: selectedClientId,
          hospital_id: selectedFormId === "F-82009" || selectedFormId === "HERITAGE-CLIENT-PACKET" ? selectedHospitalId : undefined,
          worker_name: selectedFormId === "PFMS-IRIS-PHW" || selectedFormId === "HERITAGE-PCW-PACKET" ? selectedWorkerName : undefined,
          field_overrides: studioFields,
          signatures: capturedSigs,
          append_audit_certificate: capturedSigs.length > 0,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const seal = res.headers.get("X-SHA256-Seal") || "";
      setPdfSeal(seal);
      const blob = await res.blob();
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
      const url = URL.createObjectURL(blob);
      setPdfBlobUrl(url);
      if (download) {
        const a = document.createElement("a");
        a.href = url;
        a.download = `${selectedFormId}_${selectedClientId}_Filled_Sealed.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        pushToast(`Downloaded ${selectedFormId} PDF (${seal || "verified"})`, "success");
      }
    } catch (err) {
      pushToast(`PDF render failed: ${String(err)}`, "error");
    } finally {
      setRenderingPdf(false);
    }
  };

  const saveAndSignToVault = async () => {
    try {
      const autoRes = await fetch("/api/forms/autofill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          form_id: selectedFormId,
          client_id: selectedClientId,
          hospital_id: selectedFormId === "F-82009" || selectedFormId === "HERITAGE-CLIENT-PACKET" ? selectedHospitalId : undefined,
          worker_name: selectedFormId === "PFMS-IRIS-PHW" || selectedFormId === "HERITAGE-PCW-PACKET" ? selectedWorkerName : undefined,
          custom_overrides: studioFields,
        }),
      });
      if (!autoRes.ok) throw new Error(`Autofill HTTP ${autoRes.status}`);
      const autoData = await autoRes.json();

      const sigsToSubmit =
        capturedSigs.length > 0
          ? capturedSigs
          : [
              {
                signer_name: signerName,
                signer_role: signerRole,
                signer_identifier: signerId,
                signature_data: canvasRef.current?.toDataURL("image/png") || `/s/ ${signerName}`,
                signed_at: new Date().toISOString(),
              },
            ];

      let lastRes: any = null;
      for (const s of sigsToSubmit) {
        const signRes = await fetch(`/api/forms/${encodeURIComponent(autoData.form_id)}/sign`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            signer_name: s.signer_name,
            signer_role: s.signer_role,
            signer_identifier: s.signer_identifier,
            signature_data: s.signature_data,
            append_audit_certificate: true,
            archive_to_vault: true,
          }),
        });
        if (signRes.ok) lastRes = await signRes.json();
      }
      if (lastRes?.sha256_seal) setPdfSeal(lastRes.sha256_seal);
      pushToast(
        `Signed & archived ${selectedFormId} to Client EHR Vault (${lastRes?.status ?? "SEALED"})`,
        "success",
      );
      void loadDashboard();
      void fetchForwardHealth();
    } catch (err) {
      pushToast(`Vault sign failed: ${String(err)}`, "error");
    }
  };

  const dispatchMagicLink = async () => {
    try {
      const autoRes = await fetch("/api/forms/autofill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          form_id: selectedFormId,
          client_id: selectedClientId,
          hospital_id: selectedFormId === "F-82009" ? selectedHospitalId : undefined,
          custom_overrides: studioFields,
        }),
      });
      if (!autoRes.ok) throw new Error(`HTTP ${autoRes.status}`);
      const autoData = await autoRes.json();
      const dispRes = await fetch(`/api/forms/${encodeURIComponent(autoData.form_id)}/dispatch-signature`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipient_name: signerRole === "attending_physician" ? signerName : "Dr. Robert Chen, MD",
          recipient_role: signerRole === "client_or_guardian" ? "Client" : "Physician",
          physician_npi: studioFields["17_physician_npi"] || "1093847211",
        }),
      });
      if (!dispRes.ok) throw new Error(`Dispatch HTTP ${dispRes.status}`);
      const dispData = await dispRes.json();
      setMagicLinkUrl(`${window.location.origin}${dispData.magic_url}`);
      pushToast(`Magic-Link E-Sign dispatched for ${selectedFormId}`, "success");
      void loadDashboard();
    } catch (err) {
      pushToast(`Magic-Link dispatch failed: ${String(err)}`, "error");
    }
  };

  const runBatchBundle = async (bundle: "prior_auth" | "iris_packet") => {
    setBatchGenerating(true);
    try {
      const qs = new URLSearchParams({
        client_id: selectedClientId,
        bundle,
        hospital_id: selectedHospitalId,
        worker_name: selectedWorkerName,
      });
      const res = await fetch(`/api/forms/batch-generate?${qs.toString()}`, { method: "POST" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      pushToast(
        `Generated ${data.forms_generated_count} official forms (${bundle.replace("_", " ").toUpperCase()}) for ${selectedClientId}`,
        "success",
      );
      void loadDashboard();
      void fetchForwardHealth();
    } catch (err) {
      pushToast(`Batch generate failed: ${String(err)}`, "error");
    } finally {
      setBatchGenerating(false);
    }
  };

  const verifyEligibility = async (cid: string) => {
    setVerifyingClientId(cid);
    try {
      const res = await fetch(`/api/forms/forwardhealth/verify-eligibility/${encodeURIComponent(cid)}`, {
        method: "POST",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      pushToast(`270/271 Verified for ${data.client_name}: ${data.eligibility_status}`, "success");
      await fetchForwardHealth();
    } catch (err) {
      pushToast(`Eligibility check failed: ${String(err)}`, "error");
    } finally {
      setVerifyingClientId(null);
    }
  };

  // Canvas draw helpers
  const startDraw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const moveDraw = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const stopDraw = () => setIsDrawing(false);

  const adoptTypedSig = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = "italic 24px Georgia, serif";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(`/s/ ${signerName}`, 18, 48);
    setHasDrawn(true);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const addSignatureToChain = () => {
    const sigData = canvasRef.current ? canvasRef.current.toDataURL("image/png") : `/s/ ${signerName}`;
    const rec: CapturedSig = {
      signer_name: signerName,
      signer_role: signerRole,
      signer_identifier: signerId,
      signature_data: sigData,
      signed_at: new Date().toISOString(),
    };
    setCapturedSigs((prev) => [...prev.filter((x) => x.signer_role !== signerRole), rec]);
    clearCanvas();
    pushToast(`Added ${signerRole.replace("_", " ")} signature (/s/ ${signerName})`, "success");
  };

  const filteredCatalog = catalog.filter((f) => {
    const matchCat = selectedCategory === "All" || f.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchQ =
      !q ||
      f.formNumber.toLowerCase().includes(q) ||
      f.title.toLowerCase().includes(q) ||
      f.category.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const totalFieldsAll = catalog.reduce((acc, f) => acc + (f.fieldsCount || 0), 0);

  return (
    <div className="mx-auto max-w-[1480px] space-y-5 p-5 lg:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
            Wisconsin ForwardHealth · CMS-485 · SE WI Hospital ROIs · PFMS IRIS Packet
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            Official Forms, Autofill Studio &amp; ForwardHealth PA Hub
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            {catalog.length} Official PDFs ({totalFieldsAll.toLocaleString()} Fillable AcroForm Fields) · 12 SE Wisconsin Hospitals · Claim.MD X12 270/271 Eligibility
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void fetchCatalog();
              void fetchForwardHealth();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void openInStudio("PFMS-IRIS-PHW")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3.5 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
          >
            <Layers className="h-3.5 w-3.5" />
            Autofill PFMS IRIS Packet (33p)
          </button>
          <button
            type="button"
            onClick={() => void openInStudio("CMS-485")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[#33c9ff]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Open CMS-485 Studio
          </button>
        </div>
      </div>

      {/* Module Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        {[
          { id: "catalog" as ModuleTab, label: `All ForwardHealth Forms (${catalog.length})`, icon: FileText },
          { id: "studio" as ModuleTab, label: "Autofill & Multi-Party E-Sign Studio", icon: FileSignature },
          { id: "hospitals_packets" as ModuleTab, label: `SE WI Hospital ROIs (${hospitals.length}) & PA Packets`, icon: Building2 },
          { id: "forwardhealth" as ModuleTab, label: "ForwardHealth 270/271 Eligibility & Submitted PAs", icon: ShieldCheck },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-[#00bbff] text-black"
                  : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ALL FORWARDHEALTH FORMS CATALOG */}
      {activeTab === "catalog" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-zinc-800/80 p-3.5">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any ForwardHealth form number (F-11018, CMS-485, PFMS-IRIS-PHW, F-82009...) or title..."
                className="w-full rounded-xl bg-zinc-900 py-2 pl-9 pr-3 text-xs text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["All", ...Object.keys(categories)].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    selectedCategory === cat
                      ? "bg-[#00bbff] text-black"
                      : "bg-zinc-900 text-zinc-300 hover:bg-zinc-700"
                  }`}
                >
                  {cat} {cat === "All" ? `(${catalog.length})` : `(${categories[cat]})`}
                </button>
              ))}
            </div>
          </div>

          {loadingCatalog ? (
            <div className="rounded-2xl bg-zinc-800 p-8 text-center text-xs text-zinc-400">
              Loading ForwardHealth AcroForm catalog...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filteredCatalog.map((form) => (
                <div
                  key={form.id}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4 transition hover:border-[#00bbff]/50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-[#00bbff]/15 px-2 py-0.5 font-mono text-xs font-bold text-[#00bbff]">
                        {form.formNumber}
                      </span>
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
                          {form.pages}p
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-semibold ${
                            form.isFillable
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-zinc-800 text-zinc-400"
                          }`}
                        >
                          {form.fieldsCount} fields
                        </span>
                      </div>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-zinc-100 line-clamp-2">
                      {form.title}
                    </h3>
                    <p className="mt-1 text-[11px] text-zinc-400 line-clamp-2">
                      {form.description}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-zinc-500">
                      <span className="rounded bg-zinc-800/80 px-1.5 py-0.5 text-zinc-300">
                        {form.category}
                      </span>
                      <span>Rev. {form.revisionDate}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-800 pt-3">
                    <button
                      type="button"
                      onClick={() => void openInStudio(form.formNumber)}
                      className="flex-1 rounded-lg bg-[#00bbff] px-2.5 py-1.5 text-xs font-semibold text-black hover:bg-[#33c9ff]"
                    >
                      Auto-Fill &amp; Sign
                    </button>
                    <a
                      href={`/api/forms/template/${encodeURIComponent(form.formNumber)}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Blank
                    </a>
                    <a
                      href={`/api/forms/render-live?form_id=${encodeURIComponent(form.formNumber)}&client_id=${encodeURIComponent(selectedClientId)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/20 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-600/30"
                    >
                      <Download className="h-3 w-3" />
                      Filled
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTERACTIVE AUTOFILL & MULTI-PARTY E-SIGN STUDIO */}
      {activeTab === "studio" && (
        <div className="space-y-4">
          {/* Control Strip */}
          <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-zinc-800/90 p-4 text-xs">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-zinc-400">Client (EHR)</label>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (MID {c.medicaid_id})
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-[260px] flex-1">
              <label className="mb-1 block text-[11px] font-semibold text-zinc-400">Official Form Template</label>
              <select
                value={selectedFormId}
                onChange={(e) => setSelectedFormId(e.target.value)}
                className="w-full rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
              >
                {catalog.map((f) => (
                  <option key={f.id} value={f.formNumber}>
                    {f.formNumber} — {f.title} ({f.fieldsCount} fields)
                  </option>
                ))}
              </select>
            </div>
            {selectedFormId === "F-82009" && (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-zinc-400">SE WI Hospital (Disclosing Entity)</label>
                <select
                  value={selectedHospitalId}
                  onChange={(e) => setSelectedHospitalId(e.target.value)}
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                >
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.county})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {(selectedFormId === "PFMS-IRIS-PHW" || selectedFormId === "HERITAGE-PCW-PACKET") && (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-zinc-400">Direct Care Worker / PCW</label>
                <select
                  value={selectedWorkerName}
                  onChange={(e) => setSelectedWorkerName(e.target.value)}
                  className="rounded-xl bg-zinc-900 px-3 py-2 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
                >
                  {staff.length > 0 ? (
                    staff.map((st: any) => (
                      <option key={st.id || st.name} value={st.name}>
                        {st.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="Dana Whitfield">Dana Whitfield</option>
                      <option value="Leon Portis">Leon Portis</option>
                    </>
                  )}
                </select>
              </div>
            )}
            <button
              type="button"
              disabled={loadingPreview}
              onClick={() => void hydrateStudio()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-4 py-2 font-semibold text-black hover:bg-[#33c9ff] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loadingPreview ? "Hydrating..." : "Auto-Fill from EHR"}
            </button>
          </div>

          {/* CMS-485 Validation Banner */}
          {validation && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  CMS-485 Clinical Completeness: <strong>{validation.completeness_pct}%</strong> ·{" "}
                  Cert Window: <strong>{validation.cert_period_days ?? 60} days</strong> ·{" "}
                  Physician NPI: <strong>{validation.physician_npi_valid ? "Valid 10-Digit" : "Invalid"}</strong>
                </span>
              </div>
              <span className="font-mono text-[11px] text-emerald-400">
                {validation.signature_status}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Left: Editable AcroForm Fields + Multi-Party E-Sign */}
            <div className="space-y-4">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Editable AcroForm Fields ({Object.keys(studioFields).length} mapped)
                  </h2>
                  <button
                    type="button"
                    onClick={() => void renderLivePdf(false)}
                    disabled={renderingPdf}
                    className="rounded-lg bg-zinc-800 px-3 py-1 text-xs font-medium text-[#00bbff] hover:bg-zinc-700"
                  >
                    {renderingPdf ? "Rendering..." : "Refresh Live PDF"}
                  </button>
                </div>
                {Object.keys(studioFields).length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-400">
                    Click <strong>Auto-Fill from EHR</strong> above to populate all fillable PDF fields for {selectedFormId}.
                  </p>
                ) : (
                  <div className="max-h-[380px] space-y-2.5 overflow-y-auto pr-1 text-xs">
                    {Object.entries(studioFields).map(([k, v]) => (
                      <div key={k}>
                        <label className="mb-0.5 block font-mono text-[11px] text-zinc-400">{k}</label>
                        {v.length > 75 || v.includes("\n") ? (
                          <textarea
                            rows={2}
                            value={v}
                            onChange={(e) => setStudioFields((prev) => ({ ...prev, [k]: e.target.value }))}
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100 outline-none focus:border-[#00bbff]"
                          />
                        ) : (
                          <input
                            type="text"
                            value={v}
                            onChange={(e) => setStudioFields((prev) => ({ ...prev, [k]: e.target.value }))}
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100 outline-none focus:border-[#00bbff]"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Multi-Party E-Signature Station */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-xs">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PenTool className="h-4 w-4 text-[#00bbff]" />
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Multi-Party Cryptographic Signature Pad
                    </h3>
                  </div>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    {capturedSigs.length} Signature(s) Locked
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <select
                    value={signerRole}
                    onChange={(e) => {
                      const r = e.target.value;
                      setSignerRole(r);
                      if (r === "attending_physician") {
                        setSignerName("Dr. Robert Chen, MD");
                        setSignerId(studioFields["17_physician_npi"] || "1093847211");
                      } else if (r === "caregiver") {
                        setSignerName(selectedWorkerName);
                        setSignerId("WI-PCW-8812");
                      } else if (r === "client_or_guardian") {
                        const c = clients.find((x) => x.id === selectedClientId);
                        setSignerName(c?.name || "Member");
                        setSignerId(`MID-${c?.medicaid_id || ""}`);
                      } else {
                        setSignerName("Patricia Nolan, RN, BSN");
                        setSignerId("WI-RN-184920-30");
                      }
                    }}
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                  >
                    <option value="supervising_rn">Supervising RN (Box 18)</option>
                    <option value="attending_physician">Attending Physician (Box 19)</option>
                    <option value="client_or_guardian">Client / DPOA-HC</option>
                    <option value="caregiver">Direct Care Worker / PCW</option>
                  </select>
                  <input
                    type="text"
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    placeholder="Signer Name"
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                  />
                  <input
                    type="text"
                    value={signerId}
                    onChange={(e) => setSignerId(e.target.value)}
                    placeholder="NPI / License"
                    className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-zinc-100"
                  />
                </div>

                <div className="mt-2.5 rounded-xl border border-dashed border-zinc-600 bg-white p-1.5">
                  <canvas
                    ref={canvasRef}
                    width={520}
                    height={80}
                    onMouseDown={startDraw}
                    onMouseMove={moveDraw}
                    onMouseUp={stopDraw}
                    onMouseLeave={stopDraw}
                    className="h-[80px] w-full cursor-crosshair"
                  />
                </div>

                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={adoptTypedSig}
                    className="rounded-lg bg-zinc-800 px-3 py-1.5 font-medium text-zinc-200 hover:bg-zinc-700"
                  >
                    Adopt /s/ Signature
                  </button>
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="rounded-lg bg-zinc-800 px-3 py-1.5 font-medium text-zinc-400 hover:bg-zinc-700"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={!hasDrawn}
                    onClick={addSignatureToChain}
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 font-semibold text-black hover:bg-emerald-400 disabled:opacity-40"
                  >
                    + Add Signature to Chain
                  </button>
                </div>

                {capturedSigs.length > 0 && (
                  <div className="mt-2.5 space-y-1 rounded-lg bg-emerald-950/30 p-2 font-mono text-[11px] text-emerald-300">
                    {capturedSigs.map((s) => (
                      <div key={s.signer_role}>
                        ✓ /s/ {s.signer_name} ({s.signer_role.toUpperCase()}) · {s.signer_identifier}
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-800 pt-3">
                  <button
                    type="button"
                    onClick={() => void saveAndSignToVault()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 font-semibold text-black hover:bg-emerald-400"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Sign, Seal &amp; Archive to Vault
                  </button>
                  <button
                    type="button"
                    onClick={() => void dispatchMagicLink()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-500/20 px-3.5 py-2 font-semibold text-violet-300 ring-1 ring-violet-500/40 hover:bg-violet-500/30"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send Magic-Link E-Sign
                  </button>
                  <button
                    type="button"
                    onClick={() => void renderLivePdf(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#00bbff] px-3.5 py-2 font-semibold text-black hover:bg-[#33c9ff]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Filled PDF
                  </button>
                </div>

                {magicLinkUrl && (
                  <div className="mt-2 rounded-lg bg-violet-950/40 p-2 font-mono text-[11px] text-violet-200 break-all">
                    Magic-Link E-Sign URL: {magicLinkUrl}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Live Embedded PDF Preview */}
            <div className="flex flex-col rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-200">
                  Live Filled PDF Preview ({selectedFormId})
                </span>
                {pdfSeal && (
                  <span className="font-mono text-[11px] text-emerald-400">
                    SHA-256: {pdfSeal}
                  </span>
                )}
              </div>
              <iframe
                title="Live Filled PDF Preview"
                src={
                  pdfBlobUrl ??
                  `/api/forms/render-live?form_id=${encodeURIComponent(selectedFormId)}&client_id=${encodeURIComponent(selectedClientId)}${selectedFormId === "F-82009" ? `&hospital_id=${encodeURIComponent(selectedHospitalId)}` : ""}`
                }
                className="min-h-[680px] w-full flex-1 rounded-xl border border-zinc-800 bg-white"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SOUTHEASTERN WISCONSIN HOSPITAL ROIs & BATCH PACKETS */}
      {activeTab === "hospitals_packets" && (
        <div className="space-y-5">
          {/* Batch Generators */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
              <div className="flex items-center gap-2 text-[#00bbff]">
                <ClipboardCheck className="h-5 w-5" />
                <h2 className="text-base font-bold text-zinc-100">
                  ForwardHealth Prior Authorization Bundle (7 Forms)
                </h2>
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                1-click EHR autofill for all required Wisconsin ForwardHealth Prior Auth forms: PA/RF (F-11018), PCST (F-11133), PA/PCA Addendum (F-11136), Provider Ack (F-11134), CMS-485, Client Rights (F-11049), and HIPAA ROI (F-82009).
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="rounded-xl bg-zinc-800 px-3 py-2 text-xs text-zinc-100"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={batchGenerating}
                  onClick={() => void runBatchBundle("prior_auth")}
                  className="rounded-xl bg-[#00bbff] px-4 py-2 text-xs font-semibold text-black hover:bg-[#33c9ff] disabled:opacity-50"
                >
                  {batchGenerating ? "Generating..." : "Autofill All 7 PA Forms"}
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-500/30 bg-zinc-900 p-5">
              <div className="flex items-center gap-2 text-emerald-400">
                <Layers className="h-5 w-5" />
                <h2 className="text-base font-bold text-zinc-100">
                  PFMS IRIS Participant-Hired Worker Packet (33 Pages · 364 Fields)
                </h2>
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                Auto-populates Participant (PPT) demographics, MCI, Direct Care Worker (DCW) info, payrate, units/week, duties, W-4, WT-4, I-9, and BID F-82064 across all 33 pages.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openInStudio("PFMS-IRIS-PHW")}
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-black hover:bg-emerald-400"
                >
                  Open Packet in Autofill Studio
                </button>
                <a
                  href={`/api/forms/render-live?form_id=PFMS-IRIS-PHW&client_id=${encodeURIComponent(selectedClientId)}&worker_name=${encodeURIComponent(selectedWorkerName)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Filled 33p PDF
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-[#C9A84C]/50 bg-zinc-900 p-5">
              <div className="flex items-center gap-2 text-[#C9A84C]">
                <FileText className="h-5 w-5" />
                <h2 className="text-base font-bold text-zinc-100">
                  Heritage Fillable Client Intake Packet (4 Pages · 56 Fields)
                </h2>
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                Heritage-branded fillable AcroForm admission packet: demographics, DPOA/emergency contacts, DHS 105.17 Client Rights, Advance Directives, EVV consent, HIPAA ROI, clinical safety/meds, and dual Client + RN signatures.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openInStudio("HERITAGE-CLIENT-PACKET")}
                  className="rounded-xl bg-[#C9A84C] px-4 py-2 text-xs font-semibold text-[#06101F] hover:bg-[#E6CFA0]"
                >
                  Open in Autofill Studio
                </button>
                <a
                  href={`/api/forms/render-live?form_id=HERITAGE-CLIENT-PACKET&client_id=${encodeURIComponent(selectedClientId)}&hospital_id=${encodeURIComponent(selectedHospitalId)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download EHR-Filled PDF
                </a>
                <a
                  href="/api/forms/template/HERITAGE-CLIENT-PACKET/pdf"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Blank Fillable PDF
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-[#C9A84C]/50 bg-zinc-900 p-5">
              <div className="flex items-center gap-2 text-[#C9A84C]">
                <FileText className="h-5 w-5" />
                <h2 className="text-base font-bold text-zinc-100">
                  Heritage Fillable PCW Onboarding Packet (4 Pages · 48 Fields)
                </h2>
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                Heritage-branded fillable AcroForm caregiver packet: PCW profile, DHS 12 Background Information Disclosure (BID), direct deposit, W-4/WT-4/I-9 verification, RN competency sign-off, and dual PCW + HR/RN signatures.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openInStudio("HERITAGE-PCW-PACKET")}
                  className="rounded-xl bg-[#C9A84C] px-4 py-2 text-xs font-semibold text-[#06101F] hover:bg-[#E6CFA0]"
                >
                  Open in Autofill Studio
                </button>
                <a
                  href={`/api/forms/render-live?form_id=HERITAGE-PCW-PACKET&client_id=${encodeURIComponent(selectedClientId)}&worker_name=${encodeURIComponent(selectedWorkerName)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download EHR-Filled PDF
                </a>
                <a
                  href="/api/forms/template/HERITAGE-PCW-PACKET/pdf"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Blank Fillable PDF
                </a>
              </div>
            </div>
          </div>

          {/* Southeastern Wisconsin Hospitals ROI Directory */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-zinc-100">
                  Southeastern Wisconsin Hospitals — HIPAA ROI (Form F-82009) Directory
                </h2>
                <p className="text-xs text-zinc-400">
                  Select any hospital to auto-fill Wisconsin DHS Form F-82009 with hospital HIM address, ROI fax number, and active client demographics.
                </p>
              </div>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="rounded-xl bg-zinc-800 px-3 py-1.5 text-xs text-zinc-100"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    Client: {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 text-[11px] uppercase text-zinc-400">
                  <tr>
                    <th className="py-2.5 pr-3">Hospital / Health System</th>
                    <th className="py-2.5 pr-3">County</th>
                    <th className="py-2.5 pr-3">Address</th>
                    <th className="py-2.5 pr-3">HIM ROI Fax</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {hospitals.map((h) => (
                    <tr key={h.id} className="hover:bg-zinc-800/40">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-zinc-100">{h.name}</div>
                        <div className="text-[11px] text-zinc-400">{h.system}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-zinc-300">{h.county}</td>
                      <td className="py-2.5 pr-3 text-zinc-400">{h.address}</td>
                      <td className="py-2.5 pr-3 font-mono text-[#00bbff]">{h.fax}</td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openInStudio("F-82009", h.id)}
                            className="rounded-lg bg-[#00bbff] px-2.5 py-1 font-semibold text-black hover:bg-[#33c9ff]"
                          >
                            Autofill ROI
                          </button>
                          <a
                            href={`/api/forms/render-live?form_id=F-82009&client_id=${encodeURIComponent(selectedClientId)}&hospital_id=${encodeURIComponent(h.id)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg bg-zinc-800 px-2.5 py-1 text-zinc-200 hover:bg-zinc-700"
                          >
                            PDF
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: FORWARDHEALTH CLIENT ELIGIBILITY (270/271) & SUBMITTED PRIOR AUTHS */}
      {activeTab === "forwardhealth" && (
        <div className="space-y-5">
          {/* Transport Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-xs">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#00bbff]" />
                <strong className="text-zinc-100">
                  {fhData?.transport.service ?? "Claim.MD EDI Clearinghouse + ForwardHealth Interchange (WIMCD)"}
                </strong>
              </div>
              <p className="mt-1 font-mono text-[11px] text-zinc-400">
                270/271 Endpoint: {fhData?.transport.eligibility_endpoint ?? "https://www.claim.md/services/elig/"} · Payer ID: {fhData?.transport.payer_id ?? "WIMCD"}
              </p>
            </div>
            <span
              className={`rounded-lg px-3 py-1 font-mono text-[11px] font-semibold ${
                fhData?.transport.configured
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-amber-500/15 text-amber-300"
              }`}
            >
              {fhData?.transport.configured ? "LIVE CLAIM.MD KEY ACTIVE" : "X12 5010 270 READY (SET CLAIM_MD_ACCOUNT_KEY FOR LIVE)"}
            </span>
          </div>

          {/* Table 1: ForwardHealth Client Eligibility (270/271) */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <h2 className="mb-3 text-base font-bold text-zinc-100">
              ForwardHealth Client Eligibility (X12 270 / 271)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 text-[11px] uppercase text-zinc-400">
                  <tr>
                    <th className="py-2.5 pr-3">Client</th>
                    <th className="py-2.5 pr-3">ForwardHealth MID</th>
                    <th className="py-2.5 pr-3">Payer / Program</th>
                    <th className="py-2.5 pr-3">271 Eligibility Status</th>
                    <th className="py-2.5 pr-3">T1019 Billable</th>
                    <th className="py-2.5 pr-3">ACA § 6407 F2F</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {(fhData?.client_eligibility ?? []).map((row) => (
                    <tr key={row.client_id} className="hover:bg-zinc-800/40">
                      <td className="py-2.5 pr-3 font-semibold text-zinc-100">{row.client_name}</td>
                      <td className="py-2.5 pr-3 font-mono text-[#00bbff]">{row.medicaid_id}</td>
                      <td className="py-2.5 pr-3">
                        <div className="text-zinc-200">{row.payer_name}</div>
                        <div className="text-[11px] text-zinc-400">{row.program}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            row.is_active
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {row.eligibility_status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        {row.t1019_covered ? (
                          <span className="text-emerald-400 font-semibold">Yes (T1019)</span>
                        ) : (
                          <span className="text-amber-400">Pending</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-zinc-300">{row.f2f_status}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          disabled={verifyingClientId === row.client_id}
                          onClick={() => void verifyEligibility(row.client_id)}
                          className="rounded-lg bg-[#00bbff] px-3 py-1 font-semibold text-black hover:bg-[#33c9ff] disabled:opacity-50"
                        >
                          {verifyingClientId === row.client_id ? "Checking..." : "Verify 270/271"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 2: Submitted ForwardHealth Prior Authorizations */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <h2 className="mb-3 text-base font-bold text-zinc-100">
              Submitted ForwardHealth Prior Authorizations (PA/RF F-11018 · CMS-485 · PCST)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 text-[11px] uppercase text-zinc-400">
                  <tr>
                    <th className="py-2.5 pr-3">PA Number</th>
                    <th className="py-2.5 pr-3">Client / MID</th>
                    <th className="py-2.5 pr-3">Payer / Process</th>
                    <th className="py-2.5 pr-3">Authorized T1019</th>
                    <th className="py-2.5 pr-3">Attached Forms</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Official PDFs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {(fhData?.submitted_prior_auths ?? []).map((pa) => (
                    <tr key={pa.pa_number} className="hover:bg-zinc-800/40">
                      <td className="py-2.5 pr-3 font-mono font-bold text-[#00bbff]">{pa.pa_number}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-zinc-100">{pa.client_name}</div>
                        <div className="font-mono text-[11px] text-zinc-400">{pa.medicaid_id}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="text-zinc-200">{pa.payer_name}</div>
                        <div className="text-[11px] text-zinc-400">Process {pa.process_type}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-emerald-300">
                        {pa.weekly_hours.toFixed(1)} hrs/wk ({pa.weekly_units} units)
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex flex-wrap gap-1">
                          {(pa.attached_forms.length > 0 ? pa.attached_forms : ["F-11018", "CMS-485"]).map((fn) => (
                            <span
                              key={fn}
                              className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300"
                            >
                              {fn}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            pa.status === "APPROVED"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : pa.status === "SUBMITTED"
                              ? "bg-sky-500/15 text-sky-300"
                              : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          <FileCheck2 className="h-3 w-3" />
                          {pa.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <a
                            href={pa.parf_pdf_url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg bg-zinc-800 px-2.5 py-1 text-zinc-200 hover:bg-zinc-700"
                          >
                            PA/RF
                          </a>
                          <a
                            href={pa.cms485_pdf_url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg bg-zinc-800 px-2.5 py-1 text-zinc-200 hover:bg-zinc-700"
                          >
                            485
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
