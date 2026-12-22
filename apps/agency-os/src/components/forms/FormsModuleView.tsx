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
  LayoutGrid,
  List,
  Lock,
  PenTool,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import {
  api,
  type FormValidation,
  type ForwardHealthDashboard,
  type FormsCatalogItem,
  type SeWiHospital,
} from "@/lib/api";
import PdfViewer from "@/components/shared/PdfViewer";
import PdfThumbnail from "@/components/shared/PdfThumbnail";
import { useAgencyStore } from "@/store/agencyStore";

interface CapturedSig {
  signer_name: string;
  signer_role: string;
  signer_identifier: string;
  signature_data: string;
  signed_at: string;
}

type ModuleTab = "catalog" | "studio" | "hospitals_packets" | "forwardhealth";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}


type CatalogView = "cards" | "list";

const FIELD_ACRONYMS: Record<string, string> = {
  medicaid: "Medicaid", npi: "NPI", dob: "DOB", id: "ID", pa: "PA",
  pcst: "PCST", roi: "ROI", hipaa: "HIPAA", cms: "CMS", ehr: "EHR",
  rn: "RN", md: "MD", wi: "WI", dhs: "DHS", icd: "ICD", hcpcs: "HCPCS",
  mid: "MID", mrn: "MRN", ssn: "SSN", fax: "Fax", no: "No.",
};

/** "1_patient_medicaid_no" -> "Patient Medicaid No." (raw key kept as tooltip). */
function humanizeFieldLabel(key: string): string {
  const cleaned = key.replace(/^\d+[_\-.]?/, "").replace(/[_\-]+/g, " ").trim();
  if (!cleaned) return key;
  return cleaned
    .split(" ")
    .map((w) => FIELD_ACRONYMS[w.toLowerCase()] ?? (w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

const FIELD_GROUPS: Array<{ title: string; test: RegExp }> = [
  { title: "Client & coverage", test: /patient|client|member|medicaid|dob|birth|address|phone|guardian/i },
  { title: "Certification period", test: /cert|start_of_care|period|admission|discharge/i },
  { title: "Provider & agency", test: /provider|agency|facility|supplier/i },
  { title: "Physician", test: /physician|doctor|npi|ordering/i },
  { title: "Orders & clinical", test: /diagnos|icd|order|service|frequency|duration|prognos|medication|functional|mental|nutrition|allergy|equipment|supplies|safety|visit/i },
  { title: "Signatures", test: /sign|signature/i },
];

function groupStudioFields(fields: Record<string, string>) {
  const groups = new Map<string, Array<[string, string]>>();
  for (const entry of Object.entries(fields)) {
    const title = FIELD_GROUPS.find((g) => g.test.test(entry[0]))?.title ?? "Additional fields";
    groups.set(title, [...(groups.get(title) ?? []), entry]);
  }
  const order = [...FIELD_GROUPS.map((g) => g.title), "Additional fields"];
  return order.filter((t) => groups.has(t)).map((t) => ({ title: t, entries: groups.get(t)! }));
}

export default function FormsModuleView({ catalogOnly = false }: { catalogOnly?: boolean }) {
  // catalogOnly: dedicated ForwardHealth Forms module — catalog content directly,
  // no top tabs. Studio still opens inline via Auto-Fill, with a back bar.
  const { dashboard, loadDashboard, pushToast } = useAgencyStore();
  const [activeTab, setActiveTab] = useState<ModuleTab>("catalog");

  // Catalog state
  const [catalog, setCatalog] = useState<FormsCatalogItem[]>([]);
  const [categories, setCategories] = useState<Record<string, number>>({});
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogView, setCatalogView] = useState<CatalogView>(() => {
    try {
      return window.localStorage.getItem("pca-forms-catalog-view") === "list" ? "list" : "cards";
    } catch {
      return "cards";
    }
  });
  const chooseCatalogView = (view: CatalogView) => {
    setCatalogView(view);
    try { window.localStorage.setItem("pca-forms-catalog-view", view); } catch { /* private mode */ }
  };

  // SE WI Hospitals + ForwardHealth state
  const [hospitals, setHospitals] = useState<SeWiHospital[]>([]);
  const [hospitalsError, setHospitalsError] = useState<string | null>(null);
  const [fhData, setFhData] = useState<ForwardHealthDashboard | null>(null);
  const [fhError, setFhError] = useState<string | null>(null);
  const [verifyingClientId, setVerifyingClientId] = useState<string | null>(null);

  // Interactive Autofill & E-Sign Studio state
  const clients = dashboard?.new_clients ?? [];
  const staff = dashboard?.staff ?? [];
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [selectedFormId, setSelectedFormId] = useState<string>("");
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>("");
  const [selectedWorkerName, setSelectedWorkerName] = useState<string>("");
  const [studioFields, setStudioFields] = useState<Record<string, string>>({});
  const [validation, setValidation] = useState<FormValidation | null>(null);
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
  const [signerName, setSignerName] = useState<string>("");
  const [signerId, setSignerId] = useState<string>("");
  const [capturedSigs, setCapturedSigs] = useState<CapturedSig[]>([]);
  const [magicLinkUrl, setMagicLinkUrl] = useState<string | null>(null);

  const fetchCatalog = async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const data = await api.formsCatalog();
      const items = data.catalog ?? [];
      setCatalog(items);
      setCategories(data.categories ?? {});
      setSelectedFormId((prev) => prev || items[0]?.formNumber || "");
    } catch (err) {
      setCatalog([]);
      setCategories({});
      setCatalogError(errorMessage(err));
      pushToast(`Failed to load forms catalog: ${errorMessage(err)}`, "error");
    } finally {
      setLoadingCatalog(false);
    }
  };

  const fetchHospitals = async () => {
    setHospitalsError(null);
    try {
      const data = await api.seWiHospitals();
      const items = data.hospitals ?? [];
      setHospitals(items);
      setSelectedHospitalId((prev) => prev || items[0]?.id || "");
    } catch (err) {
      setHospitals([]);
      setHospitalsError(errorMessage(err));
    }
  };

  const fetchForwardHealth = async () => {
    setFhError(null);
    try {
      setFhData(await api.forwardHealthDashboard());
    } catch (err) {
      setFhData(null);
      setFhError(errorMessage(err));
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

  useEffect(() => {
    const names = staff.map((st: any) => String(st.name || "")).filter(Boolean);
    if (names.length > 0 && !names.includes(selectedWorkerName)) {
      setSelectedWorkerName(names[0]);
    }
  }, [staff, selectedWorkerName]);

  const hydrateStudio = async (
    formId = selectedFormId,
    cId = selectedClientId,
    hospId = selectedHospitalId,
    wName = selectedWorkerName,
  ) => {
    if (!formId || !cId) {
      pushToast("Select an official form and a client before auto-filling.", "error");
      return;
    }
    setLoadingPreview(true);
    try {
      const data = await api.autofillPreview(formId, {
        clientId: cId,
        hospitalId: (formId === "F-82009" || formId === "HERITAGE-CLIENT-PACKET") ? hospId || undefined : undefined,
        workerName: (formId === "PFMS-IRIS-PHW" || formId === "HERITAGE-PCW-PACKET") ? wName || undefined : undefined,
      });
      const nextFields: Record<string, string> = {};
      Object.entries(data.fields || {}).forEach(([k, v]) => {
        nextFields[k] = v == null ? "" : String(v);
      });
      setStudioFields(nextFields);
      setValidation(data.validation ?? null);
      setPdfSeal("");
      setPdfBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      pushToast(
        `Auto-filled ${data.form_id} (${data.fields_populated_count} fields) for ${data.client_name} from EHR`,
        "success",
      );
    } catch (err) {
      setStudioFields({});
      setValidation(null);
      pushToast(`Autofill preview error: ${errorMessage(err)}`, "error");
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
    if (!selectedFormId || !selectedClientId) {
      pushToast("Select an official form and a client before rendering a PDF.", "error");
      return;
    }
    setRenderingPdf(true);
    try {
      const result = await api.renderLiveFormPdf({
        form_id: selectedFormId,
        client_id: selectedClientId,
        hospital_id: (selectedFormId === "F-82009" || selectedFormId === "HERITAGE-CLIENT-PACKET") ? selectedHospitalId || undefined : undefined,
        worker_name: (selectedFormId === "PFMS-IRIS-PHW" || selectedFormId === "HERITAGE-PCW-PACKET") ? selectedWorkerName || undefined : undefined,
        field_overrides: studioFields,
        signatures: capturedSigs,
        append_audit_certificate: capturedSigs.length > 0,
      });
      setPdfSeal(result.seal);
      setPdfBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(result.blob);
      });
      if (download) {
        const url = URL.createObjectURL(result.blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${selectedFormId}_${selectedClientId}_Filled_Sealed.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        pushToast(`Downloaded ${selectedFormId} PDF (${result.seal || "unsealed"})`, "success");
      }
    } catch (err) {
      pushToast(`PDF render failed: ${errorMessage(err)}`, "error");
    } finally {
      setRenderingPdf(false);
    }
  };

  const saveAndSignToVault = async () => {
    if (!selectedFormId || !selectedClientId) {
      pushToast("Select an official form and a client before signing.", "error");
      return;
    }
    if (capturedSigs.length === 0) {
      pushToast("Add at least one signature to the chain before signing.", "error");
      return;
    }
    try {
      const autoData = await api.autofillFormRecord({
        form_id: selectedFormId,
        client_id: selectedClientId,
        hospital_id: (selectedFormId === "F-82009" || selectedFormId === "HERITAGE-CLIENT-PACKET") ? selectedHospitalId || undefined : undefined,
        worker_name: (selectedFormId === "PFMS-IRIS-PHW" || selectedFormId === "HERITAGE-PCW-PACKET") ? selectedWorkerName || undefined : undefined,
        custom_overrides: studioFields,
      });

      let lastRes = null;
      const failures: string[] = [];
      for (const s of capturedSigs) {
        try {
          lastRes = await api.signFormRecord(autoData.form_id, {
            signer_name: s.signer_name,
            signer_role: s.signer_role,
            signer_identifier: s.signer_identifier,
            signature_data: s.signature_data,
            append_audit_certificate: true,
            archive_to_vault: true,
          });
        } catch (err) {
          failures.push(`${s.signer_role}: ${errorMessage(err)}`);
        }
      }
      if (!lastRes) {
        throw new Error(failures.join("; ") || "No signature was accepted by the server.");
      }
      setPdfSeal(lastRes.sha256_seal);
      pushToast(
        `Signed & archived ${selectedFormId} to Client EHR Vault (${lastRes.status}, seal ${lastRes.sha256_seal})${
          failures.length ? ` · ${failures.length} signature(s) failed` : ""
        }`,
        failures.length ? "info" : "success",
      );
      void loadDashboard();
      void fetchForwardHealth();
    } catch (err) {
      pushToast(`Vault sign failed: ${errorMessage(err)}`, "error");
    }
  };

  const dispatchMagicLink = async () => {
    if (!selectedFormId || !selectedClientId) {
      pushToast("Select an official form and a client before dispatching e-sign.", "error");
      return;
    }
    const recipientName = signerName.trim();
    if (!recipientName) {
      pushToast("Enter the recipient's name before dispatching a magic link.", "error");
      return;
    }
    try {
      const autoData = await api.autofillFormRecord({
        form_id: selectedFormId,
        client_id: selectedClientId,
        hospital_id: selectedFormId === "F-82009" ? selectedHospitalId || undefined : undefined,
        custom_overrides: studioFields,
      });
      const dispData = await api.dispatchFormSignature(autoData.form_id, {
        recipient_name: recipientName,
        recipient_role:
          signerRole === "client_or_guardian"
            ? "Client"
            : signerRole === "attending_physician"
              ? "Physician"
              : signerRole === "caregiver"
                ? "Caregiver"
                : "RN",
        physician_npi: studioFields["17_physician_npi"]?.trim() || undefined,
      });
      setMagicLinkUrl(
        dispData.magic_url.startsWith("http")
          ? dispData.magic_url
          : `${window.location.origin}${dispData.magic_url}`,
      );
      pushToast(`Magic-Link E-Sign dispatched for ${selectedFormId}`, "success");
      void loadDashboard();
    } catch (err) {
      pushToast(`Magic-Link dispatch failed: ${errorMessage(err)}`, "error");
    }
  };

  const runBatchBundle = async (bundle: "prior_auth" | "iris_packet") => {
    if (!selectedClientId) {
      pushToast("Select a client before generating a packet.", "error");
      return;
    }
    setBatchGenerating(true);
    try {
      const data = await api.batchGenerateForms({
        clientId: selectedClientId,
        bundle,
        hospitalId: selectedHospitalId || undefined,
        workerName: selectedWorkerName || undefined,
      });
      pushToast(
        `Generated ${data.forms_generated_count} official forms (${bundle.replace("_", " ").toUpperCase()}) for ${selectedClientId}`,
        "success",
      );
      void loadDashboard();
      void fetchForwardHealth();
    } catch (err) {
      pushToast(`Batch generate failed: ${errorMessage(err)}`, "error");
    } finally {
      setBatchGenerating(false);
    }
  };

  const verifyEligibility = async (cid: string) => {
    setVerifyingClientId(cid);
    try {
      const data = await api.verifyForwardHealthEligibility(cid);
      pushToast(`270/271 Verified for ${data.client_name}: ${data.eligibility_status}`, "success");
      await fetchForwardHealth();
    } catch (err) {
      pushToast(`Eligibility check failed: ${errorMessage(err)}`, "error");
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
    if (!signerName.trim()) return;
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
    if (!hasDrawn || !signerName.trim()) return;
    const sigData = canvasRef.current ? canvasRef.current.toDataURL("image/png") : "";
    const rec: CapturedSig = {
      signer_name: signerName.trim(),
      signer_role: signerRole,
      signer_identifier: signerId.trim(),
      signature_data: sigData,
      signed_at: new Date().toISOString(),
    };
    setCapturedSigs((prev) => [...prev.filter((x) => x.signer_role !== signerRole), rec]);
    clearCanvas();
    pushToast(`Added ${signerRole.replace("_", " ")} signature (/s/ ${rec.signer_name})`, "success");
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

  const packetMeta = (formNumber: string) => {
    const form = catalog.find((f) => f.formNumber === formNumber);
    return form ? `${form.pages} Pages · ${form.fieldsCount} Fields` : "";
  };

  return (
    <div className="mx-auto h-full min-h-0 w-full max-w-[1480px] space-y-5 overflow-y-auto p-5 pb-24 lg:p-6 lg:pb-24">
      {/* Sub-header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] pb-3">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#7bd0ff]">
          <FileText className="h-3.5 w-3.5" />
          <span>Wisconsin ForwardHealth · CMS-485 · SE WI Hospital ROIs · PFMS IRIS Packet</span>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-[#88929b]">X12 270/271 · Payer WIMCD</span>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-headline text-lg font-semibold tracking-tight text-[#e1e2e8]">
            {catalogOnly ? "ForwardHealth Forms" : "Official Forms, Autofill Studio & ForwardHealth PA Hub"}
          </h1>
          <p className="mt-0.5 text-xs text-[#bec8d2]">
            {catalogOnly ? "All official ForwardHealth forms — search, preview, auto-fill and sign." : "Statutory AcroForm library, multi-party e-signature chain and ForwardHealth eligibility workspace."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void fetchCatalog();
              void fetchForwardHealth();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#bec8d2] transition-colors hover:bg-[#272a2f] hover:text-[#e1e2e8]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void openInStudio("PFMS-IRIS-PHW")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#4fdbc8] bg-[#4fdbc8]/10 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#4fdbc8] transition-colors hover:bg-[#4fdbc8]/20"
          >
            <Layers className="h-3.5 w-3.5" />
            Autofill PFMS IRIS (33p)
          </button>
          <button
            type="button"
            onClick={() => void openInStudio("CMS-485")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7bd0ff] px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#00354a] transition-colors hover:bg-[#a7e0ff]"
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
          { label: "Schema Coverage", value: `${totalFieldsAll.toLocaleString()} Fields`, hint: "FROM CATALOG", tone: "text-[#e1e2e8]" },
          { label: "Hospital ROIs", value: `${hospitals.length} SE WI`, hint: "F-82009 ROI", tone: "text-[#4fdbc8]" },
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

      {/* Module Tabs (hidden in dedicated ForwardHealth Forms module) */}
      {catalogOnly && activeTab !== "catalog" && (
        <button type="button" onClick={() => setActiveTab("catalog")} className="inline-flex items-center gap-2 rounded-full border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 text-xs font-medium text-[#7bd0ff] hover:bg-[#272a2f]">
          ← All ForwardHealth Forms
        </button>
      )}
      {!catalogOnly && (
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
      )}

      {/* TAB 1: ALL FORWARDHEALTH FORMS CATALOG */}
      {activeTab === "catalog" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3e4850] bg-[#1d2024] p-3.5">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#bec8d2]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any ForwardHealth form number (F-11018, CMS-485, PFMS-IRIS-PHW, F-82009...) or title..."
                className="w-full rounded-xl border border-[#3e4850] bg-[#0b0e12] py-2 pl-9 pr-3 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["All", ...Object.keys(categories)].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-xl border px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                    selectedCategory === cat
                      ? "border-[#7bd0ff] bg-[#272a2f] text-[#7bd0ff]"
                      : "border-[#3e4850] bg-[#0b0e12] text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                  }`}
                >
                  {cat} {cat === "All" ? `(${catalog.length})` : `(${categories[cat]})`}
                </button>
              ))}
            </div>
            <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-[#3e4850] pt-3">
              <p className="text-xs text-[#88929b]" aria-live="polite">
                Showing <span className="font-semibold text-[#e1e2e8]">{filteredCatalog.length}</span> of {catalog.length} forms
                {selectedCategory !== "All" ? <> in <span className="text-[#bec8d2]">{selectedCategory}</span></> : null}
                {searchQuery.trim() ? <> matching “{searchQuery.trim()}”</> : null}
              </p>
              <div className="inline-flex rounded-full border border-[#3e4850] bg-[#0b0e12] p-1" role="group" aria-label="Catalog view">
                {([
                  { id: "cards" as CatalogView, label: "Cards", icon: LayoutGrid },
                  { id: "list" as CatalogView, label: "List", icon: List },
                ]).map((v) => {
                  const Icon = v.icon;
                  const active = catalogView === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => chooseCatalogView(v.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                        active ? "bg-[#7bd0ff] text-[#00354a]" : "text-[#bec8d2] hover:text-[#e1e2e8]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {v.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {loadingCatalog ? (
            <div className="rounded-xl bg-[#272a2f] p-8 text-center text-xs text-[#bec8d2]">
              Loading ForwardHealth AcroForm catalog...
            </div>
          ) : catalogError ? (
            <div className="flex flex-col items-center justify-center gap-2 border border-[#e3c27e]/40 bg-[#e3c27e]/5 px-4 py-10 text-center">
              <p className="text-xs font-semibold text-[#e3c27e]">Forms catalog unavailable</p>
              <p className="max-w-xl break-words font-mono text-[11px] text-[#bec8d2]">{catalogError}</p>
              <button
                type="button"
                onClick={() => void fetchCatalog()}
                className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry catalog
              </button>
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 border border-dashed border-[#3e4850] px-4 py-10 text-center">
              <p className="text-xs text-[#bec8d2]">No forms match this filter</p>
              <p className="text-[11px] text-[#88929b]">
                {catalog.length === 0
                  ? "The forms catalog returned no forms."
                  : "Try a different category or clear the search."}
              </p>
            </div>
          ) : (
            catalogView === "list" ? (
            <div className="overflow-hidden rounded-2xl border border-[#3e4850] bg-[#1d2024]">
              <div className="hidden grid-cols-[150px_minmax(0,1fr)_150px_150px_auto] gap-3 border-b border-[#3e4850] bg-[#191c20] px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-[#88929b] lg:grid">
                <span>Preview</span><span>Form</span><span>Title</span><span>Category</span><span>Status</span><span className="text-right">Actions</span>
              </div>
              {filteredCatalog.map((form) => (
                <div
                  key={form.id}
                  className={`grid grid-cols-1 gap-3 border-b border-[#3e4850]/70 px-4 py-3.5 transition-colors last:border-b-0 hover:bg-[#272a2f]/60 lg:grid-cols-[76px_150px_minmax(0,1fr)_150px_150px_auto] lg:items-center ${
                    selectedFormId === form.formNumber ? "bg-[#7bd0ff]/5" : ""
                  }`}
                >
                  <PdfThumbnail src={`/api/forms/template/${encodeURIComponent(form.formNumber)}/pdf`} title={`${form.formNumber} — ${form.title}`} subtitle={form.category} className="h-20 w-16" />
                  <div>
                    <span className="inline-block rounded-lg border border-[#3e4850] bg-[#0b0e12] px-2 py-0.5 font-mono text-xs font-bold text-[#7bd0ff]">{form.formNumber}</span>
                    <div className="mt-1 text-[11px] text-[#88929b]">Rev. {form.revisionDate}</div>
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-[#e1e2e8]" title={form.title}>{form.title}</h3>
                    {form.description ? <p className="mt-0.5 line-clamp-1 text-[11px] text-[#88929b]">{form.description}</p> : null}
                  </div>
                  <span className="w-fit rounded-full bg-[#272a2f] px-2 py-0.5 text-[11px] text-[#bec8d2]">{form.category}</span>
                  <div className="text-[11px] leading-relaxed text-[#bec8d2]">
                    <span className={form.isFillable ? "font-semibold text-[#4fdbc8]" : "text-[#88929b]"}>
                      {form.isFillable ? "Fillable" : "Blank only"}
                    </span>
                    <span className="text-[#88929b]"> · {form.pages}p · {form.fieldsCount} fields</span>
                  </div>
                  <div className="flex flex-wrap gap-2 lg:justify-end">
                    <button type="button" onClick={() => void openInStudio(form.formNumber)} className="rounded-full bg-[#7bd0ff] px-3 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]">
                      Auto-Fill &amp; Sign
                    </button>
                    <a href={`/api/forms/template/${encodeURIComponent(form.formNumber)}/pdf`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-[#272a2f] px-3 py-1.5 text-xs font-medium text-[#e1e2e8] hover:bg-[#32353a]">
                      <ExternalLink className="h-3 w-3" /> Blank
                    </a>
                  </div>
                </div>
              ))}
            </div>
            ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filteredCatalog.map((form) => (
                <div
                  key={form.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-[#1d2024] p-4 transition-colors hover:border-[#7bd0ff] ${selectedFormId === form.formNumber ? "border-[#7bd0ff] ring-1 ring-[#7bd0ff]/40" : "border-[#3e4850]"}`}
                >
                  <div>
                    <PdfThumbnail src={`/api/forms/template/${encodeURIComponent(form.formNumber)}/pdf`} title={`${form.formNumber} — ${form.title}`} subtitle={form.category} className="mb-3 h-40 w-full" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-xl border border-[#3e4850] bg-[#0b0e12] px-2 py-0.5 font-mono text-xs font-bold text-[#7bd0ff]">
                        {form.formNumber}
                      </span>
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span className="rounded-xl bg-[#272a2f] px-1.5 py-0.5 text-[#bec8d2]">
                          {form.pages}p
                        </span>
                        <span
                          className={`rounded-xl px-1.5 py-0.5 font-semibold ${
                            form.isFillable
                              ? "bg-[#4fdbc8]/10 text-[#4fdbc8]"
                              : "bg-[#272a2f] text-[#bec8d2]"
                          }`}
                        >
                          {form.isFillable ? "Fillable" : "Blank only"} · {form.fieldsCount} fields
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
                      <span className="rounded-xl bg-[#272a2f] px-1.5 py-0.5 text-[#bec8d2]">
                        {form.category}
                      </span>
                      <span>Rev. {form.revisionDate}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#3e4850] pt-3">
                    <button
                      type="button"
                      onClick={() => void openInStudio(form.formNumber)}
                      className="flex-1 rounded-xl bg-[#7bd0ff] px-2.5 py-1.5 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                    >
                      Auto-Fill &amp; Sign
                    </button>
                    <a
                      href={`/api/forms/template/${encodeURIComponent(form.formNumber)}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#272a2f] px-2.5 py-1.5 text-xs font-medium text-[#e1e2e8] hover:bg-[#32353a]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Blank
                    </a>
                    <a
                      href={`/api/forms/render-live?form_id=${encodeURIComponent(form.formNumber)}&client_id=${encodeURIComponent(selectedClientId)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-[#4fdbc8]/10 px-2.5 py-1.5 text-xs font-medium text-[#4fdbc8] hover:bg-[#4fdbc8]/10"
                    >
                      <Download className="h-3 w-3" />
                      Filled
                    </a>
                  </div>
                </div>
              ))}
            </div>
            )
          )}
        </div>
      )}

      {/* TAB 2: INTERACTIVE AUTOFILL & MULTI-PARTY E-SIGN STUDIO */}
      {activeTab === "studio" && (
        <div className="space-y-4">
          {/* Control Strip */}
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[#3e4850] bg-[#1d2024] p-4 text-xs">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Client (EHR)</label>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="rounded-xl border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
              >
                {clients.length === 0 ? (
                  <option value="">No clients available</option>
                ) : (
                  clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (MID {c.medicaid_id})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="min-w-[260px] flex-1">
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Official Form Template</label>
              <select
                value={selectedFormId}
                onChange={(e) => setSelectedFormId(e.target.value)}
                className="w-full rounded-xl border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
              >
                {catalog.length === 0 ? (
                  <option value="">No forms available</option>
                ) : (
                  catalog.map((f) => (
                    <option key={f.id} value={f.formNumber}>
                      {f.formNumber} — {f.title} ({f.fieldsCount} fields)
                    </option>
                  ))
                )}
              </select>
            </div>
            {selectedFormId === "F-82009" && (
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">SE WI Hospital (Disclosing Entity)</label>
                <select
                  value={selectedHospitalId}
                  onChange={(e) => setSelectedHospitalId(e.target.value)}
                  className="rounded-xl border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                >
                  {hospitals.length === 0 ? (
                    <option value="">No hospitals available</option>
                  ) : (
                    hospitals.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.county})
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}
            {(selectedFormId === "PFMS-IRIS-PHW" || selectedFormId === "HERITAGE-PCW-PACKET") && (
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Direct Care Worker / PCW</label>
                <select
                  value={selectedWorkerName}
                  onChange={(e) => setSelectedWorkerName(e.target.value)}
                  className="rounded-xl border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
                >
                  {staff.length === 0 ? (
                    <option value="">No staff available</option>
                  ) : (
                    staff.map((st: any) => (
                      <option key={st.id || st.name} value={st.name}>
                        {st.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}
            <button
              type="button"
              disabled={loadingPreview || !selectedClientId || !selectedFormId}
              onClick={() => void hydrateStudio()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7bd0ff] px-4 py-2 font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loadingPreview ? "Hydrating..." : "Auto-Fill from EHR"}
            </button>
          </div>

          {/* CMS-485 Validation Banner */}
          {validation && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-[#4fdbc8]">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {selectedFormId} completeness: <strong>{validation.completeness_pct}%</strong> ·{" "}
                  Cert Window: <strong>{validation.cert_period_days != null ? `${validation.cert_period_days} days` : "n/a"}</strong> ·{" "}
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
              <div className="rounded-xl border border-[#3e4850] bg-[#191c20] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                      Form fields
                    </h2>
                    <p className="mt-0.5 text-[11px] text-[#88929b]">
                      {Object.values(studioFields).filter((v) => v.trim()).length} of {Object.keys(studioFields).length} filled
                      {Object.keys(studioFields).length > 0
                        ? ` · ${Object.values(studioFields).filter((v) => !v.trim()).length} still blank`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void renderLivePdf(false)}
                    disabled={renderingPdf}
                    className="rounded-xl bg-[#272a2f] px-3 py-1 text-xs font-medium text-[#7bd0ff] hover:bg-[#32353a]"
                  >
                    {renderingPdf ? "Rendering..." : "Refresh Live PDF"}
                  </button>
                </div>
                {Object.keys(studioFields).length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#bec8d2]">
                    Click <strong>Auto-Fill from EHR</strong> above to populate all fillable PDF fields for {selectedFormId}.
                  </p>
                ) : (
                  <div className="max-h-[520px] space-y-5 overflow-y-auto pr-1 text-xs">
                    <div
                      className="h-1.5 overflow-hidden rounded-full bg-[#272a2f]"
                      role="progressbar"
                      aria-label="Fields filled"
                      aria-valuemin={0}
                      aria-valuemax={Object.keys(studioFields).length}
                      aria-valuenow={Object.values(studioFields).filter((v) => v.trim()).length}
                    >
                      <div
                        className="h-full rounded-full bg-[#4fdbc8] transition-all"
                        style={{
                          width: `${Object.keys(studioFields).length ? (Object.values(studioFields).filter((v) => v.trim()).length / Object.keys(studioFields).length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                    {groupStudioFields(studioFields).map((group) => (
                      <fieldset key={group.title} className="space-y-2.5">
                        <legend className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7bd0ff]">
                          {group.title}
                        </legend>
                        {group.entries.map(([k, v]) => (
                          <div key={k}>
                            <label
                              htmlFor={`studio-field-${k}`}
                              title={k}
                              className="mb-1 flex items-baseline justify-between gap-2 text-xs font-medium text-[#bec8d2]"
                            >
                              <span>{humanizeFieldLabel(k)}</span>
                              {!v.trim() ? <span className="shrink-0 text-[10px] font-normal text-[#e3c27e]">blank</span> : null}
                            </label>
                            {v.length > 75 || v.includes("\n") ? (
                              <textarea
                                id={`studio-field-${k}`}
                                rows={2}
                                value={v}
                                onChange={(e) => setStudioFields((prev) => ({ ...prev, [k]: e.target.value }))}
                                className="w-full rounded-xl border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-sm leading-relaxed text-[#e1e2e8] outline-none focus:border-[#7bd0ff] focus:ring-2 focus:ring-[#7bd0ff]/25"
                              />
                            ) : (
                              <input
                                id={`studio-field-${k}`}
                                type="text"
                                value={v}
                                onChange={(e) => setStudioFields((prev) => ({ ...prev, [k]: e.target.value }))}
                                className="w-full rounded-xl border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-sm text-[#e1e2e8] outline-none focus:border-[#7bd0ff] focus:ring-2 focus:ring-[#7bd0ff]/25"
                              />
                            )}
                          </div>
                        ))}
                      </fieldset>
                    ))}
                  </div>
                )}
              </div>

              {/* Multi-Party E-Signature Station */}
              <div className="rounded-xl border border-[#3e4850] bg-[#191c20] p-4 text-xs">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PenTool className="h-4 w-4 text-[#7bd0ff]" />
                    <h3 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                      Multi-Party Cryptographic Signature Pad
                    </h3>
                  </div>
                  <span className="rounded-xl bg-[#4fdbc8]/10 px-2 py-0.5 text-[10px] font-semibold text-[#4fdbc8]">
                    {capturedSigs.length} Signature(s) Locked
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <select
                    value={signerRole}
                    onChange={(e) => {
                      const r = e.target.value;
                      setSignerRole(r);
                      const c = clients.find((x) => x.id === selectedClientId);
                      if (r === "attending_physician") {
                        setSignerName("");
                        setSignerId(studioFields["17_physician_npi"] || "");
                      } else if (r === "caregiver") {
                        setSignerName(selectedWorkerName);
                        setSignerId("");
                      } else if (r === "client_or_guardian") {
                        setSignerName(c?.name || "");
                        setSignerId(c?.medicaid_id ? `MID-${c.medicaid_id}` : "");
                      } else {
                        setSignerName("");
                        setSignerId("");
                      }
                    }}
                    className="rounded-xl border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-[#e1e2e8]"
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
                    className="rounded-xl border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 text-[#e1e2e8]"
                  />
                  <input
                    type="text"
                    value={signerId}
                    onChange={(e) => setSignerId(e.target.value)}
                    placeholder="NPI / License"
                    className="rounded-xl border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-[#e1e2e8]"
                  />
                </div>

                <div className="mt-2.5 rounded-xl border border-dashed border-[#3e4850] bg-[#e1e2e8] p-1.5">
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
                    disabled={!signerName.trim()}
                    className="rounded-xl bg-[#272a2f] px-3 py-1.5 font-medium text-[#e1e2e8] hover:bg-[#32353a] disabled:opacity-40"
                  >
                    Adopt /s/ Signature
                  </button>
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="rounded-xl bg-[#272a2f] px-3 py-1.5 font-medium text-[#bec8d2] hover:bg-[#32353a]"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={!hasDrawn || !signerName.trim()}
                    onClick={addSignatureToChain}
                    className="rounded-xl bg-[#4fdbc8] px-3 py-1.5 font-semibold text-[#00354a] hover:bg-[#8be9dc] disabled:opacity-40"
                  >
                    + Add Signature to Chain
                  </button>
                </div>

                {capturedSigs.length > 0 && (
                  <div className="mt-2.5 space-y-1 rounded-xl bg-[#4fdbc8]/10 p-2 font-mono text-[11px] text-[#4fdbc8]">
                    {capturedSigs.map((s) => (
                      <div key={s.signer_role}>
                        ✓ /s/ {s.signer_name} ({s.signer_role.toUpperCase()})
                        {s.signer_identifier ? ` · ${s.signer_identifier}` : ""}
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2 border-t border-[#3e4850] pt-3">
                  <button
                    type="button"
                    disabled={capturedSigs.length === 0 || !selectedFormId || !selectedClientId}
                    onClick={() => void saveAndSignToVault()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#4fdbc8] px-3.5 py-2 font-semibold text-[#00354a] hover:bg-[#8be9dc] disabled:opacity-40"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Sign, Seal &amp; Archive to Vault
                  </button>
                  <button
                    type="button"
                    disabled={!signerName.trim() || !selectedFormId || !selectedClientId}
                    onClick={() => void dispatchMagicLink()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7bd0ff]/10 px-3.5 py-2 font-semibold text-[#7bd0ff] ring-1 ring-[#7bd0ff]/40 hover:bg-[#7bd0ff]/10 disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send Magic-Link E-Sign
                  </button>
                  <button
                    type="button"
                    disabled={!selectedFormId || !selectedClientId}
                    onClick={() => void renderLivePdf(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7bd0ff] px-3.5 py-2 font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Filled PDF
                  </button>
                </div>

                {magicLinkUrl && (
                  <div className="mt-2 rounded-xl bg-[#7bd0ff]/10 p-2 font-mono text-[11px] text-[#7bd0ff] break-all">
                    Magic-Link E-Sign URL: {magicLinkUrl}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Live Embedded PDF Preview */}
            <div className="flex flex-col rounded-xl border border-[#3e4850] bg-[#1d2024] p-4 lg:col-span-3">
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
              {selectedFormId && selectedClientId ? (
                <PdfViewer
                  title={`Live Filled PDF Preview (${selectedFormId})`}
                  subtitle={pdfSeal ? `SHA-256: ${pdfSeal}` : undefined}
                  src={
                    pdfBlobUrl ??
                    `/api/forms/render-live?form_id=${encodeURIComponent(selectedFormId)}&client_id=${encodeURIComponent(selectedClientId)}${selectedFormId === "F-82009" ? `&hospital_id=${encodeURIComponent(selectedHospitalId)}` : ""}`
                  }
                  className="flex-1"
                  heightClassName="min-h-[680px] flex-1"
                />
              ) : (
                <div className="flex min-h-[680px] flex-1 items-center justify-center border border-dashed border-[#3e4850] text-center text-[11px] text-[#88929b]">
                  Select a form and client to render an official PDF preview.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SOUTHEASTERN WISCONSIN HOSPITAL ROIs & BATCH PACKETS */}
      {activeTab === "hospitals_packets" && (
        <div className="space-y-5">
          {/* Batch Generators */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-[#3e4850] bg-[#191c20] p-5">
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
                  className="rounded-xl border border-[#3e4850] bg-[#0b0e12] px-3 py-2 text-xs text-[#e1e2e8]"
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
                  className="rounded-xl bg-[#7bd0ff] px-4 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50"
                >
                  {batchGenerating ? "Generating..." : "Autofill All 7 PA Forms"}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#4fdbc8]/40 bg-[#191c20] p-5">
              <div className="flex items-center gap-2 text-[#4fdbc8]">
                <Layers className="h-5 w-5" />
                <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  PFMS IRIS Participant-Hired Worker Packet
                  {packetMeta("PFMS-IRIS-PHW") ? ` (${packetMeta("PFMS-IRIS-PHW")})` : ""}
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#bec8d2]">
                Auto-populates Participant (PPT) demographics, MCI, Direct Care Worker (DCW) info, payrate, units/week, duties, W-4, WT-4, I-9, and BID F-82064 across all 33 pages.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openInStudio("PFMS-IRIS-PHW")}
                  className="rounded-xl bg-[#4fdbc8] px-4 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#8be9dc]"
                >
                  Open Packet in Autofill Studio
                </button>
                <a
                  href={`/api/forms/render-live?form_id=PFMS-IRIS-PHW&client_id=${encodeURIComponent(selectedClientId)}&worker_name=${encodeURIComponent(selectedWorkerName)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-[#272a2f] px-3.5 py-2 text-xs font-medium text-[#e1e2e8] hover:bg-[#32353a]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Filled PDF
                </a>
              </div>
            </div>

            <div className="rounded-xl border border-[#7bd0ff]/50 bg-[#191c20] p-5">
              <div className="flex items-center gap-2 text-[#7bd0ff]">
                <FileText className="h-5 w-5" />
                <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  Heritage Fillable Client Intake Packet
                  {packetMeta("HERITAGE-CLIENT-PACKET") ? ` (${packetMeta("HERITAGE-CLIENT-PACKET")})` : ""}
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#bec8d2]">
                Heritage-branded fillable AcroForm admission packet: demographics, DPOA/emergency contacts, DHS 105.17 Client Rights, Advance Directives, EVV consent, HIPAA ROI, clinical safety/meds, and dual Client + RN signatures.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openInStudio("HERITAGE-CLIENT-PACKET")}
                  className="rounded-xl bg-[#7bd0ff] px-4 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                >
                  Open in Autofill Studio
                </button>
                <a
                  href={`/api/forms/render-live?form_id=HERITAGE-CLIENT-PACKET&client_id=${encodeURIComponent(selectedClientId)}&hospital_id=${encodeURIComponent(selectedHospitalId)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-[#272a2f] px-3.5 py-2 text-xs font-medium text-[#e1e2e8] hover:bg-[#32353a]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download EHR-Filled PDF
                </a>
                <a
                  href="/api/forms/template/HERITAGE-CLIENT-PACKET/pdf"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-[#3e4850] px-3 py-2 text-xs font-medium text-[#bec8d2] hover:bg-[#272a2f]"
                >
                  Blank Fillable PDF
                </a>
              </div>
            </div>

            <div className="rounded-xl border border-[#7bd0ff]/50 bg-[#191c20] p-5">
              <div className="flex items-center gap-2 text-[#7bd0ff]">
                <FileText className="h-5 w-5" />
                <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                  Heritage Fillable PCW Onboarding Packet
                  {packetMeta("HERITAGE-PCW-PACKET") ? ` (${packetMeta("HERITAGE-PCW-PACKET")})` : ""}
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#bec8d2]">
                Heritage-branded fillable AcroForm caregiver packet: PCW profile, DHS 12 Background Information Disclosure (BID), direct deposit, W-4/WT-4/I-9 verification, RN competency sign-off, and dual PCW + HR/RN signatures.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openInStudio("HERITAGE-PCW-PACKET")}
                  className="rounded-xl bg-[#7bd0ff] px-4 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#a7e0ff]"
                >
                  Open in Autofill Studio
                </button>
                <a
                  href={`/api/forms/render-live?form_id=HERITAGE-PCW-PACKET&client_id=${encodeURIComponent(selectedClientId)}&worker_name=${encodeURIComponent(selectedWorkerName)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-[#272a2f] px-3.5 py-2 text-xs font-medium text-[#e1e2e8] hover:bg-[#32353a]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download EHR-Filled PDF
                </a>
                <a
                  href="/api/forms/template/HERITAGE-PCW-PACKET/pdf"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-[#3e4850] px-3 py-2 text-xs font-medium text-[#bec8d2] hover:bg-[#272a2f]"
                >
                  Blank Fillable PDF
                </a>
              </div>
            </div>
          </div>

          {/* Southeastern Wisconsin Hospitals ROI Directory */}
          <div className="rounded-xl border border-[#3e4850] bg-[#191c20] p-5">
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
                className="rounded-xl border border-[#3e4850] bg-[#0b0e12] px-3 py-1.5 text-xs text-[#e1e2e8]"
              >
                {clients.length === 0 ? (
                  <option value="">No clients available</option>
                ) : (
                  clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      Client: {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>
            {hospitalsError ? (
              <div className="border border-[#e3c27e]/40 bg-[#e3c27e]/5 px-4 py-6 text-center">
                <p className="text-xs font-semibold text-[#e3c27e]">Hospital ROI directory unavailable</p>
                <p className="mt-1 break-words font-mono text-[11px] text-[#bec8d2]">{hospitalsError}</p>
                <button
                  type="button"
                  onClick={() => void fetchHospitals()}
                  className="mt-2 rounded-xl border border-[#3e4850] bg-[#1d2024] px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
                >
                  Retry
                </button>
              </div>
            ) : (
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
                  {hospitals.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-[11px] text-[#88929b]">
                        No hospitals returned by the ROI directory.
                      </td>
                    </tr>
                  ) : (
                    hospitals.map((h) => (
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
                              disabled={!selectedClientId}
                              onClick={() => void openInStudio("F-82009", h.id)}
                              className="rounded-xl bg-[#7bd0ff] px-2.5 py-1 font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-40"
                            >
                              Autofill ROI
                            </button>
                            <a
                              href={`/api/forms/render-live?form_id=F-82009&client_id=${encodeURIComponent(selectedClientId)}&hospital_id=${encodeURIComponent(h.id)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-xl bg-[#272a2f] px-2.5 py-1 text-[#e1e2e8] hover:bg-[#32353a]"
                            >
                              PDF
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: FORWARDHEALTH CLIENT ELIGIBILITY (270/271) & SUBMITTED PRIOR AUTHS */}
      {activeTab === "forwardhealth" && (
        <div className="space-y-5">
          {/* Transport Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3e4850] bg-[#191c20] p-4 text-xs">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#7bd0ff]" />
                <strong className="text-[#e1e2e8]">
                  {fhData?.transport.service ?? "ForwardHealth EDI transport"}
                </strong>
              </div>
              <p className="mt-1 font-mono text-[11px] text-[#bec8d2]">
                {fhData
                  ? `270/271 Endpoint: ${fhData.transport.eligibility_endpoint} · Payer ID: ${fhData.transport.payer_id}`
                  : "270/271 endpoint and payer ID are unavailable until the ForwardHealth dashboard loads."}
              </p>
            </div>
            <span
              className={`rounded-xl px-3 py-1 font-mono text-[11px] font-semibold ${
                !fhData
                  ? "bg-[#272a2f] text-[#bec8d2]"
                  : fhData.transport.configured
                    ? "bg-[#4fdbc8]/10 text-[#4fdbc8]"
                    : "bg-[#e3c27e]/10 text-[#e3c27e]"
              }`}
            >
              {!fhData
                ? "TRANSPORT STATUS UNAVAILABLE"
                : fhData.transport.configured
                  ? "LIVE CLAIM.MD KEY ACTIVE"
                  : "X12 270 SANDBOX FALLBACK (SET CLAIM_MD_ACCOUNT_KEY FOR LIVE)"}
            </span>
          </div>

          {fhError && (
            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#e3c27e]/40 bg-[#e3c27e]/5 px-4 py-3 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-[#e3c27e]">ForwardHealth dashboard unavailable</p>
                <p className="mt-0.5 break-words font-mono text-[11px] text-[#bec8d2]">{fhError}</p>
              </div>
              <button
                type="button"
                onClick={() => void fetchForwardHealth()}
                className="rounded-xl border border-[#3e4850] bg-[#1d2024] px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-[#bec8d2] hover:bg-[#272a2f] hover:text-[#e1e2e8]"
              >
                Retry
              </button>
            </div>
          )}

          {/* Table 1: ForwardHealth Client Eligibility (270/271) */}
          <div className="rounded-xl border border-[#3e4850] bg-[#191c20] p-5">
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
                  {(fhData?.client_eligibility ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[11px] text-[#88929b]">
                        {fhData ? "No client eligibility records returned." : "No eligibility data loaded."}
                      </td>
                    </tr>
                  ) : (
                    (fhData?.client_eligibility ?? []).map((row) => (
                    <tr key={row.client_id} className="hover:bg-[#272a2f]">
                      <td className="py-2.5 pr-3 font-semibold text-[#e1e2e8]">{row.client_name}</td>
                      <td className="py-2.5 pr-3 font-mono text-[#7bd0ff]">{row.medicaid_id}</td>
                      <td className="py-2.5 pr-3">
                        <div className="text-[#e1e2e8]">{row.payer_name}</div>
                        <div className="text-[11px] text-[#bec8d2]">{row.program}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-xl px-2 py-0.5 text-[11px] font-semibold ${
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
                          className="rounded-xl bg-[#7bd0ff] px-3 py-1 font-semibold text-[#00354a] hover:bg-[#a7e0ff] disabled:opacity-50"
                        >
                          {verifyingClientId === row.client_id ? "Checking..." : "Verify 270/271"}
                        </button>
                      </td>
                    </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 2: Submitted ForwardHealth Prior Authorizations */}
          <div className="rounded-xl border border-[#3e4850] bg-[#191c20] p-5">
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
                  {(fhData?.submitted_prior_auths ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-[11px] text-[#88929b]">
                        {fhData ? "No submitted prior authorizations returned." : "No prior authorization data loaded."}
                      </td>
                    </tr>
                  ) : (
                    (fhData?.submitted_prior_auths ?? []).map((pa) => (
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
                          {pa.attached_forms.length === 0 ? (
                            <span className="font-mono text-[10px] text-[#88929b]">None attached</span>
                          ) : (
                            pa.attached_forms.map((fn) => (
                              <span
                                key={fn}
                                className="rounded-xl bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] text-[#bec8d2]"
                              >
                                {fn}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-xl px-2 py-0.5 text-[11px] font-semibold ${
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
                          <span className="flex flex-col items-center gap-1">
                            <PdfThumbnail src={pa.parf_pdf_url} title={`PA/RF — ${pa.client_name ?? pa.id}`} className="h-16 w-[52px]" />
                            <span className="text-[10px] text-[#bec8d2]">PA/RF</span>
                          </span>
                          <span className="flex flex-col items-center gap-1">
                            <PdfThumbnail src={pa.cms485_pdf_url} title={`CMS-485 — ${pa.client_name ?? pa.id}`} className="h-16 w-[52px]" />
                            <span className="text-[10px] text-[#bec8d2]">485</span>
                          </span>
                        </div>
                      </td>
                    </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
