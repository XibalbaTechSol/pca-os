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
      {/* Sub-header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] pb-3">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#7bd0ff]">
          <FileText className="h-3.5 w-3.5" />
          <span>Wisconsin ForwardHealth · CMS-485 · SE WI Hospital ROIs · PFMS IRIS Packet</span>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-[#88929b]">NODE: WI-PCA-44910 · X12 270/271</span>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-headline text-lg font-semibold tracking-tight text-[#e1e2e8]">
            Official Forms, Autofill Studio &amp; ForwardHealth PA Hub
          </h1>
          <p className="mt-0.5 text-xs text-[#bec8d2]">
            Statutory AcroForm library, multi-party e-signature chain and ForwardHealth eligibility workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void fetchCatalog();
              void fetchForwardHealth();
            }}
            className="inline-flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#bec8d2] transition-colors hover:bg-[#272a2f] hover:text-[#e1e2e8]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void openInStudio("PFMS-IRIS-PHW")}
            className="inline-flex items-center gap-1.5 rounded-none border border-[#4fdbc8] bg-[#4fdbc8]/10 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#4fdbc8] transition-colors hover:bg-[#4fdbc8]/20"
          >
            <Layers className="h-3.5 w-3.5" />
            Autofill PFMS IRIS (33p)
          </button>
          <button
            type="button"
            onClick={() => void openInStudio("CMS-485")}
            className="inline-flex items-center gap-1.5 rounded-none bg-[#7bd0ff] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Open CMS-485 Studio
          </button>
        </div>
      </div>

      {/* KPI strip */}
      <section aria-label="Forms indicators" className="grid grid-cols-1 border border-[#3e4850] bg-[#1d2024] sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Statutory Catalog", value: `${catalog.length} Official Forms`, hint: "WI DHS / CMS", tone: "text-[#e1e2e8]" },
          { label: "Schema Coverage", value: `${totalFieldsAll.toLocaleString()} Fields`, hint: "ACROFORM VERIFIED", tone: "text-[#e1e2e8]" },
          { label: "Hospital ROIs", value: `${hospitals.length} SE WI`, hint: "F-82009 READY", tone: "text-[#4fdbc8]" },
          {
            label: "Active Packet Target",
            value: clients.find((c) => c.id === selectedClientId)?.name ?? "No client",
            hint: `MID ${clients.find((c) => c.id === selectedClientId)?.medicaid_id ?? "—"}`,
            tone: "text-[#7bd0ff]",
          },
        ].map((kpi) => (
          <div key={kpi.label} className="border-b border-[#3e4850] p-3.5 last:border-b-0 sm:border-r sm:last:border-r-0 xl:border-b-0">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">{kpi.label}</div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className={`truncate font-headline text-sm font-semibold ${kpi.tone}`}>{kpi.value}</span>
              <span className="shrink-0 font-mono text-[10px] uppercase text-[#88929b]">{kpi.hint}</span>
            </div>
          </div>
        ))}
      </section>

      {/* Module Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[#3e4850]">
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
              className={`inline-flex items-center gap-2 border-b-2 px-2.5 py-2 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                active
                  ? "border-[#7bd0ff] text-[#7bd0ff]"
                  : "border-transparent text-[#88929b] hover:text-[#e1e2e8]"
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-[#3e4850] bg-[#1d2024] p-3.5">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#bec8d2]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any ForwardHealth form number (F-11018, CMS-485, PFMS-IRIS-PHW, F-82009...) or title..."
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] py-2 pl-9 pr-3 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["All", ...Object.keys(categories)].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-none border px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                    selectedCategory === cat
                      ? "border-[#7bd0ff] bg-[#272a2f] text-[#7bd0ff]"
                      : "border-[#3e4850] bg-[#0b0e12] text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                  }`}
                >
                  {cat} {cat === "All" ? `(${catalog.length})` : `(${categories[cat]})`}
                </button>
              ))}
            </div>
          </div>

          {loadingCatalog ? (
            <div className="rounded-none bg-[#272a2f] p-8 text-center text-xs text-[#bec8d2]">
              Loading ForwardHealth AcroForm catalog...
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 border border-dashed border-[#3e4850] px-4 py-10 text-center">
              <p className="text-xs text-[#bec8d2]">No forms match this filter</p>
              <p className="text-[11px] text-[#88929b]">
                {catalog.length === 0
                  ? "The ForwardHealth form catalog has not been synced yet."
                  : "Try a different category or clear the search."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {filteredCatalog.map((form) => (
                <div
                  key={form.id}
                  className="flex flex-col justify-between rounded-none border border-[#3e4850] bg-[#1d2024] p-4 transition-colors hover:border-[#7bd0ff]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2 py-0.5 font-mono text-xs font-bold text-[#7bd0ff]">
                        {form.formNumber}
                      </span>
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span className="rounded-none bg-[#272a2f] px-1.5 py-0.5 text-[#bec8d2]">
                          {form.pages}p
                        </span>
                        <span
                          className={`rounded-none px-1.5 py-0.5 font-semibold ${
                            form.isFillable
                              ? "bg-[#4fdbc8]/10 text-[#4fdbc8]"
                              : "bg-[#272a2f] text-[#bec8d2]"
                          }`}
                        >
                          {form.fieldsCount} fields
                        </span>
                      </div>
                    </div>
                    <h3 className="mt-2 font-headline text-sm font-semibold tracking-tight text-[#e1e2e8] line-clamp-2">
                      {form.title}
                    </h3>
                    <p className="mt-1 text-[11px] text-[#bec8d2] line-clamp-2">
                      {form.description}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-[#88929b]">
                      <span className="rounded-none bg-[#272a2f] px-1.5 py-0.5 text-[#bec8d2]">
                        {form.category}
                      </span>
                      <span>Rev. {form.revisionDate}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#3e4850] pt-3">
                    <button
                      type="button"
                      onClick={() => void openInStudio(form.formNumber)}
                      className="flex-1 rounded-none bg-[#7bd0ff] px-2.5 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                    >
                      Auto-Fill &amp; Sign
                    </button>
                    <a
                      href={`/api/forms/template/${encodeURIComponent(form.formNumber)}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-none bg-[#272a2f] px-2.5 py-1.5 text-xs font-medium text-[#e1e2e8] hover:bg-[#32353a]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Blank
                    </a>
                    <a
                      href={`/api/forms/render-live?form_id=${encodeURIComponent(form.formNumber)}&client_id=${encodeURIComponent(selectedClientId)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-none bg-[#4fdbc8]/10 px-2.5 py-1.5 text-xs font-medium text-[#4fdbc8] hover:bg-[#4fdbc8]/10"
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
          <div className="flex flex-wrap items-end gap-3 rounded-none border border-[#3e4850] bg-[#1d2024] p-4 text-xs">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Client (EHR)</label>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (MID {c.medicaid_id})
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-[260px] flex-1">
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Official Form Template</label>
              <select
                value={selectedFormId}
                onChange={(e) => setSelectedFormId(e.target.value)}
                className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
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
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">SE WI Hospital (Disclosing Entity)</label>
                <select
                  value={selectedHospitalId}
                  onChange={(e) => setSelectedHospitalId(e.target.value)}
                  className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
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
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Direct Care Worker / PCW</label>
                <select
                  value={selectedWorkerName}
                  onChange={(e) => setSelectedWorkerName(e.target.value)}
                  className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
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
              className="inline-flex items-center gap-1.5 rounded-none bg-[#7bd0ff] px-4 py-2 font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loadingPreview ? "Hydrating..." : "Auto-Fill from EHR"}
            </button>
          </div>

          {/* CMS-485 Validation Banner */}
          {validation && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-none border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-[#4fdbc8]">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  CMS-485 Clinical Completeness: <strong>{validation.completeness_pct}%</strong> ·{" "}
                  Cert Window: <strong>{validation.cert_period_days ?? 60} days</strong> ·{" "}
                  Physician NPI: <strong>{validation.physician_npi_valid ? "Valid 10-Digit" : "Invalid"}</strong>
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#4fdbc8]">
                {validation.signature_status}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            {/* Left: Editable AcroForm Fields + Multi-Party E-Sign */}
            <div className="space-y-4 lg:col-span-2">
              <div className="rounded-none border border-[#3e4850] bg-[#191c20] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                    Editable AcroForm Fields ({Object.keys(studioFields).length} mapped)
                  </h2>
                  <button
                    type="button"
                    onClick={() => void renderLivePdf(false)}
                    disabled={renderingPdf}
                    className="rounded-none bg-[#272a2f] px-3 py-1 text-xs font-medium text-[#7bd0ff] hover:bg-[#32353a]"
                  >
                    {renderingPdf ? "Rendering..." : "Refresh Live PDF"}
                  </button>
                </div>
                {Object.keys(studioFields).length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#bec8d2]">
                    Click <strong>Auto-Fill from EHR</strong> above to populate all fillable PDF fields for {selectedFormId}.
                  </p>
                ) : (
                  <div className="max-h-[380px] space-y-2.5 overflow-y-auto pr-1 text-xs">
                    {Object.entries(studioFields).map(([k, v]) => (
                      <div key={k}>
                        <label className="mb-0.5 block font-mono text-[11px] text-[#bec8d2]">{k}</label>
                        {v.length > 75 || v.includes("\n") ? (
                          <textarea
                            rows={2}
                            value={v}
                            onChange={(e) => setStudioFields((prev) => ({ ...prev, [k]: e.target.value }))}
                            className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-[11px] text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                          />
                        ) : (
                          <input
                            type="text"
                            value={v}
                            onChange={(e) => setStudioFields((prev) => ({ ...prev, [k]: e.target.value }))}
                            className="w-full rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-[11px] text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Multi-Party E-Signature Station */}
              <div className="rounded-none border border-[#3e4850] bg-[#191c20] p-4 text-xs">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PenTool className="h-4 w-4 text-[#7bd0ff]" />
                    <h3 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                      Multi-Party Cryptographic Signature Pad
                    </h3>
                  </div>
                  <span className="rounded-none bg-[#4fdbc8]/10 px-2 py-0.5 text-[10px] font-semibold text-[#4fdbc8]">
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
                    className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-[#e1e2e8]"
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
                    className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-[#e1e2e8]"
                  />
                  <input
                    type="text"
                    value={signerId}
                    onChange={(e) => setSignerId(e.target.value)}
                    placeholder="NPI / License"
                    className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-[#e1e2e8]"
                  />
                </div>

                <div className="mt-2.5 rounded-none border border-dashed border-[#3e4850] bg-[#e1e2e8] p-1.5">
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
                    className="rounded-none bg-[#272a2f] px-3 py-1.5 font-medium text-[#e1e2e8] hover:bg-[#32353a]"
                  >
                    Adopt /s/ Signature
                  </button>
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="rounded-none bg-[#272a2f] px-3 py-1.5 font-medium text-[#bec8d2] hover:bg-[#32353a]"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={!hasDrawn}
                    onClick={addSignatureToChain}
                    className="rounded-none bg-[#4fdbc8] px-3 py-1.5 font-semibold text-[#00354a] hover:bg-[#8be9dc] disabled:opacity-40"
                  >
                    + Add Signature to Chain
                  </button>
                </div>

                {capturedSigs.length > 0 && (
                  <div className="mt-2.5 space-y-1 rounded-none bg-[#4fdbc8]/10 p-2 font-mono text-[11px] text-[#4fdbc8]">
                    {capturedSigs.map((s) => (
                      <div key={s.signer_role}>
                        ✓ /s/ {s.signer_name} ({s.signer_role.toUpperCase()}) · {s.signer_identifier}
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2 border-t border-[#3e4850] pt-3">
                  <button
                    type="button"
                    onClick={() => void saveAndSignToVault()}
                    className="inline-flex items-center gap-1.5 rounded-none bg-[#4fdbc8] px-3.5 py-2 font-semibold text-[#00354a] hover:bg-[#8be9dc]"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Sign, Seal &amp; Archive to Vault
                  </button>
                  <button
                    type="button"
                    onClick={() => void dispatchMagicLink()}
                    className="inline-flex items-center gap-1.5 rounded-none bg-[#7bd0ff]/10 px-3.5 py-2 font-semibold text-[#7bd0ff] ring-1 ring-[#7bd0ff]/40 hover:bg-[#7bd0ff]/10"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send Magic-Link E-Sign
                  </button>
                  <button
                    type="button"
                    onClick={() => void renderLivePdf(true)}
                    className="inline-flex items-center gap-1.5 rounded-none bg-[#7bd0ff] px-3.5 py-2 font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Filled PDF
                  </button>
                </div>

                {magicLinkUrl && (
                  <div className="mt-2 rounded-none bg-[#7bd0ff]/10 p-2 font-mono text-[11px] text-[#7bd0ff] break-all">
                    Magic-Link E-Sign URL: {magicLinkUrl}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Live Embedded PDF Preview */}
            <div className="flex flex-col rounded-none border border-[#3e4850] bg-[#1d2024] p-4 lg:col-span-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#e1e2e8]">
                  Live Filled PDF Preview ({selectedFormId})
                </span>
                {pdfSeal && (
                  <span className="font-mono text-[11px] text-[#4fdbc8]">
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
                className="min-h-[680px] w-full flex-1 rounded-none border border-[#3e4850] bg-[#e1e2e8]"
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
            <div className="rounded-none border border-[#3e4850] bg-[#191c20] p-5">
              <div className="flex items-center gap-2 text-[#7bd0ff]">
                <ClipboardCheck className="h-5 w-5" />
                <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  ForwardHealth Prior Authorization Bundle (7 Forms)
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#bec8d2]">
                1-click EHR autofill for all required Wisconsin ForwardHealth Prior Auth forms: PA/RF (F-11018), PCST (F-11133), PA/PCA Addendum (F-11136), Provider Ack (F-11134), CMS-485, Client Rights (F-11049), and HIPAA ROI (F-82009).
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8]"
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
                  className="rounded-none bg-[#7bd0ff] px-4 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50"
                >
                  {batchGenerating ? "Generating..." : "Autofill All 7 PA Forms"}
                </button>
              </div>
            </div>

            <div className="rounded-none border border-[#4fdbc8]/40 bg-[#191c20] p-5">
              <div className="flex items-center gap-2 text-[#4fdbc8]">
                <Layers className="h-5 w-5" />
                <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  PFMS IRIS Participant-Hired Worker Packet (33 Pages · 364 Fields)
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#bec8d2]">
                Auto-populates Participant (PPT) demographics, MCI, Direct Care Worker (DCW) info, payrate, units/week, duties, W-4, WT-4, I-9, and BID F-82064 across all 33 pages.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openInStudio("PFMS-IRIS-PHW")}
                  className="rounded-none bg-[#4fdbc8] px-4 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#8be9dc]"
                >
                  Open Packet in Autofill Studio
                </button>
                <a
                  href={`/api/forms/render-live?form_id=PFMS-IRIS-PHW&client_id=${encodeURIComponent(selectedClientId)}&worker_name=${encodeURIComponent(selectedWorkerName)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-none bg-[#272a2f] px-3.5 py-2 text-xs font-medium text-[#e1e2e8] hover:bg-[#32353a]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Filled 33p PDF
                </a>
              </div>
            </div>

            <div className="rounded-none border border-[#7bd0ff]/50 bg-[#191c20] p-5">
              <div className="flex items-center gap-2 text-[#7bd0ff]">
                <FileText className="h-5 w-5" />
                <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  Heritage Fillable Client Intake Packet (4 Pages · 56 Fields)
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#bec8d2]">
                Heritage-branded fillable AcroForm admission packet: demographics, DPOA/emergency contacts, DHS 105.17 Client Rights, Advance Directives, EVV consent, HIPAA ROI, clinical safety/meds, and dual Client + RN signatures.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openInStudio("HERITAGE-CLIENT-PACKET")}
                  className="rounded-none bg-[#7bd0ff] px-4 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                >
                  Open in Autofill Studio
                </button>
                <a
                  href={`/api/forms/render-live?form_id=HERITAGE-CLIENT-PACKET&client_id=${encodeURIComponent(selectedClientId)}&hospital_id=${encodeURIComponent(selectedHospitalId)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-none bg-[#272a2f] px-3.5 py-2 text-xs font-medium text-[#e1e2e8] hover:bg-[#32353a]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download EHR-Filled PDF
                </a>
                <a
                  href="/api/forms/template/HERITAGE-CLIENT-PACKET/pdf"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-none border border-[#3e4850] px-3 py-2 text-xs font-medium text-[#bec8d2] hover:bg-[#272a2f]"
                >
                  Blank Fillable PDF
                </a>
              </div>
            </div>

            <div className="rounded-none border border-[#7bd0ff]/50 bg-[#191c20] p-5">
              <div className="flex items-center gap-2 text-[#7bd0ff]">
                <FileText className="h-5 w-5" />
                <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  Heritage Fillable PCW Onboarding Packet (4 Pages · 48 Fields)
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#bec8d2]">
                Heritage-branded fillable AcroForm caregiver packet: PCW profile, DHS 12 Background Information Disclosure (BID), direct deposit, W-4/WT-4/I-9 verification, RN competency sign-off, and dual PCW + HR/RN signatures.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openInStudio("HERITAGE-PCW-PACKET")}
                  className="rounded-none bg-[#7bd0ff] px-4 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                >
                  Open in Autofill Studio
                </button>
                <a
                  href={`/api/forms/render-live?form_id=HERITAGE-PCW-PACKET&client_id=${encodeURIComponent(selectedClientId)}&worker_name=${encodeURIComponent(selectedWorkerName)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-none bg-[#272a2f] px-3.5 py-2 text-xs font-medium text-[#e1e2e8] hover:bg-[#32353a]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download EHR-Filled PDF
                </a>
                <a
                  href="/api/forms/template/HERITAGE-PCW-PACKET/pdf"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-none border border-[#3e4850] px-3 py-2 text-xs font-medium text-[#bec8d2] hover:bg-[#272a2f]"
                >
                  Blank Fillable PDF
                </a>
              </div>
            </div>
          </div>

          {/* Southeastern Wisconsin Hospitals ROI Directory */}
          <div className="rounded-none border border-[#3e4850] bg-[#191c20] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  Southeastern Wisconsin Hospitals — HIPAA ROI (Form F-82009) Directory
                </h2>
                <p className="text-xs text-[#bec8d2]">
                  Select any hospital to auto-fill Wisconsin DHS Form F-82009 with hospital HIM address, ROI fax number, and active client demographics.
                </p>
              </div>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-xs text-[#e1e2e8]"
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
                <thead className="border-b border-[#3e4850] bg-[#191c20] font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
                  <tr>
                    <th className="py-2.5 pr-3">Hospital / Health System</th>
                    <th className="py-2.5 pr-3">County</th>
                    <th className="py-2.5 pr-3">Address</th>
                    <th className="py-2.5 pr-3">HIM ROI Fax</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3e4850]">
                  {hospitals.map((h) => (
                    <tr key={h.id} className="hover:bg-[#272a2f]">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#e1e2e8]">{h.name}</div>
                        <div className="text-[11px] text-[#bec8d2]">{h.system}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-[#bec8d2]">{h.county}</td>
                      <td className="py-2.5 pr-3 text-[#bec8d2]">{h.address}</td>
                      <td className="py-2.5 pr-3 font-mono text-[#7bd0ff]">{h.fax}</td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openInStudio("F-82009", h.id)}
                            className="rounded-none bg-[#7bd0ff] px-2.5 py-1 font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                          >
                            Autofill ROI
                          </button>
                          <a
                            href={`/api/forms/render-live?form_id=F-82009&client_id=${encodeURIComponent(selectedClientId)}&hospital_id=${encodeURIComponent(h.id)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-none bg-[#272a2f] px-2.5 py-1 text-[#e1e2e8] hover:bg-[#32353a]"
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
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-[#3e4850] bg-[#191c20] p-4 text-xs">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#7bd0ff]" />
                <strong className="text-[#e1e2e8]">
                  {fhData?.transport.service ?? "Claim.MD EDI Clearinghouse + ForwardHealth Interchange (WIMCD)"}
                </strong>
              </div>
              <p className="mt-1 font-mono text-[11px] text-[#bec8d2]">
                270/271 Endpoint: {fhData?.transport.eligibility_endpoint ?? "https://www.claim.md/services/elig/"} · Payer ID: {fhData?.transport.payer_id ?? "WIMCD"}
              </p>
            </div>
            <span
              className={`rounded-none px-3 py-1 font-mono text-[11px] font-semibold ${
                fhData?.transport.configured
                  ? "bg-[#4fdbc8]/10 text-[#4fdbc8]"
                  : "bg-[#e3c27e]/10 text-[#e3c27e]"
              }`}
            >
              {fhData?.transport.configured ? "LIVE CLAIM.MD KEY ACTIVE" : "X12 5010 270 READY (SET CLAIM_MD_ACCOUNT_KEY FOR LIVE)"}
            </span>
          </div>

          {/* Table 1: ForwardHealth Client Eligibility (270/271) */}
          <div className="rounded-none border border-[#3e4850] bg-[#191c20] p-5">
            <h2 className="mb-3 font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
              ForwardHealth Client Eligibility (X12 270 / 271)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#3e4850] bg-[#191c20] font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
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
                <tbody className="divide-y divide-[#3e4850]">
                  {(fhData?.client_eligibility ?? []).map((row) => (
                    <tr key={row.client_id} className="hover:bg-[#272a2f]">
                      <td className="py-2.5 pr-3 font-semibold text-[#e1e2e8]">{row.client_name}</td>
                      <td className="py-2.5 pr-3 font-mono text-[#7bd0ff]">{row.medicaid_id}</td>
                      <td className="py-2.5 pr-3">
                        <div className="text-[#e1e2e8]">{row.payer_name}</div>
                        <div className="text-[11px] text-[#bec8d2]">{row.program}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-none px-2 py-0.5 text-[11px] font-semibold ${
                            row.is_active
                              ? "bg-[#4fdbc8]/10 text-[#4fdbc8]"
                              : "bg-[#e3c27e]/10 text-[#e3c27e]"
                          }`}
                        >
                          {row.eligibility_status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        {row.t1019_covered ? (
                          <span className="text-[#4fdbc8] font-semibold">Yes (T1019)</span>
                        ) : (
                          <span className="text-[#e3c27e]">Pending</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-[#bec8d2]">{row.f2f_status}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          disabled={verifyingClientId === row.client_id}
                          onClick={() => void verifyEligibility(row.client_id)}
                          className="rounded-none bg-[#7bd0ff] px-3 py-1 font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50"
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
          <div className="rounded-none border border-[#3e4850] bg-[#191c20] p-5">
            <h2 className="mb-3 font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
              Submitted ForwardHealth Prior Authorizations (PA/RF F-11018 · CMS-485 · PCST)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#3e4850] bg-[#191c20] font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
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
                <tbody className="divide-y divide-[#3e4850]">
                  {(fhData?.submitted_prior_auths ?? []).map((pa) => (
                    <tr key={pa.pa_number} className="hover:bg-[#272a2f]">
                      <td className="py-2.5 pr-3 font-mono font-bold text-[#7bd0ff]">{pa.pa_number}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#e1e2e8]">{pa.client_name}</div>
                        <div className="font-mono text-[11px] text-[#bec8d2]">{pa.medicaid_id}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="text-[#e1e2e8]">{pa.payer_name}</div>
                        <div className="text-[11px] text-[#bec8d2]">Process {pa.process_type}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#4fdbc8]">
                        {pa.weekly_hours.toFixed(1)} hrs/wk ({pa.weekly_units} units)
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex flex-wrap gap-1">
                          {(pa.attached_forms.length > 0 ? pa.attached_forms : ["F-11018", "CMS-485"]).map((fn) => (
                            <span
                              key={fn}
                              className="rounded-none bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2]"
                            >
                              {fn}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-none px-2 py-0.5 text-[11px] font-semibold ${
                            pa.status === "APPROVED"
                              ? "bg-[#4fdbc8]/10 text-[#4fdbc8]"
                              : pa.status === "SUBMITTED"
                              ? "bg-[#7bd0ff]/10 text-[#7bd0ff]"
                              : "bg-[#e3c27e]/10 text-[#e3c27e]"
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
                            className="rounded-none bg-[#272a2f] px-2.5 py-1 text-[#e1e2e8] hover:bg-[#32353a]"
                          >
                            PA/RF
                          </a>
                          <a
                            href={pa.cms485_pdf_url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-none bg-[#272a2f] px-2.5 py-1 text-[#e1e2e8] hover:bg-[#32353a]"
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
