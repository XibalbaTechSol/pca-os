import { CheckCircle2, FileSignature, FileText, RefreshCw } from "lucide-react";
import { useState } from "react";
import EnvelopeCenter from "@/components/esign/EnvelopeCenter";
import FormsModuleView from "@/components/forms/FormsModuleView";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import { api, type ESignItem } from "@/lib/api";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { useAgencyStore } from "@/store/agencyStore";

interface ESignCenterViewProps {
  actionHandlers: OpenUIActionHandlers;
}

export default function ESignCenterView({
  actionHandlers,
}: ESignCenterViewProps) {
  const { dashboard, loadDashboard, pushToast } = useAgencyStore();
  const [section, setSection] = useState<"queue" | "studio">(() => {
    try { return window.sessionStorage.getItem("pca-esign-section") === "studio" ? "studio" : "queue"; } catch { return "queue"; }
  });
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "SIGNED">("ALL");
  const [selectedDoc, setSelectedDoc] = useState<ESignItem | null>(null);
  const [formNumber, setFormNumber] = useState("F-82009");
  const [clientId, setClientId] = useState("");
  const [filling, setFilling] = useState(false);

  const queue = (dashboard?.esign_queue ?? []).filter((item) => {
    if (filter === "ALL") return true;
    return item.status === filter;
  });

  const activeDoc: ESignItem | null =
    selectedDoc ??
    queue[0] ?? {
      id: "template-f82009",
      source: "template",
      form_number: "F-82009",
      title: "HIPAA Release of Information (ROI)",
      client_name: dashboard?.new_clients[0]?.name ?? "Active Client",
      signer_role: "Client / Authorized Rep",
      status: "PENDING",
      pdf_url: "/api/forms/template/F-82009/pdf",
    };

  const handleAutofillNew = async () => {
    const client =
      dashboard?.new_clients.find((c) => c.id === clientId) ??
      dashboard?.new_clients[0];
    setFilling(true);
    try {
      const res = await api.autofillForm({
        form_number: formNumber,
        client_id: client?.id,
      });
      const filledId = res.form_id ?? res.id;
      const newDoc: ESignItem = {
        id: filledId ?? `frm-${Date.now()}`,
        source: "form",
        form_number: formNumber,
        title:
          res.title ??
          dashboard?.fillable_forms.find((f) => f.form_number === formNumber)
            ?.title ??
          formNumber,
        client_id: client?.id,
        client_name: res.client_name ?? client?.name ?? "Agency Client",
        signer_role: "Supervising RN / Client",
        status: "PENDING",
        pdf_url: filledId
          ? `/api/forms/${filledId}/pdf`
          : `/api/forms/template/${formNumber}/pdf`,
      };
      setSelectedDoc(newDoc);
      pushToast(
        `Auto-filled ${formNumber} (${res.fields_populated_count ?? 9} EHR fields) for ${newDoc.client_name}`,
        "success",
      );
      void loadDashboard();
    } catch (err) {
      pushToast(`Auto-fill failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setFilling(false);
    }
  };

  const viewerDsl = activeDoc
    ? `root = Stack([v], "column", "m")\nv = PdfSignatureViewer(${JSON.stringify(activeDoc.id)}, ${JSON.stringify(activeDoc.title)}, ${JSON.stringify(activeDoc.form_number)}, ${JSON.stringify(activeDoc.client_name)}, ${JSON.stringify(activeDoc.signer_role)}, ${JSON.stringify(activeDoc.pdf_url)}, ${JSON.stringify(activeDoc.status)})`
    : "";

  return (
    <div className="mx-auto max-w-[1480px] space-y-4 p-5 lg:p-6">
      {/* Sub-header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3e4850] pb-3">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#7bd0ff]">
          <FileSignature className="h-3.5 w-3.5" />
          <span>HIPAA 45 CFR § 164.508</span>
          <span className="text-[#3e4850]">|</span>
          <span className="normal-case tracking-normal text-[#bec8d2]">
            ROI &amp; E-Signature Workstation · Ed25519 Cryptographic Seal
          </span>
        </div>
        <div className="font-mono text-[11px] tabular-nums text-[#88929b]">
          NODE: WI-PCA-44910 · SYNC: LIVE
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-headline text-lg font-semibold tracking-tight text-[#e1e2e8]">
            e-Signature &amp; Auto-Fill PDF Center
          </h1>
          <p className="mt-0.5 text-xs text-[#bec8d2]">
            ESIGN / UETA consent model · tamper-evident seal + audit · queue, envelopes, auto-fill and signer workspace.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="inline-flex items-center gap-1.5 rounded-none border border-[#3e4850] bg-[#1d2024] px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#bec8d2] transition-colors hover:bg-[#272a2f] hover:text-[#e1e2e8]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Queue
        </button>
      </div>

      {/* Module sections */}
      <div className="flex flex-wrap gap-1 border-b border-[#3e4850]">
        {([
          { id: "queue" as const, label: "Signature Queue & Envelopes", icon: FileText },
          { id: "studio" as const, label: "Autofill & Multi-Party E-Sign Studio", icon: FileSignature },
        ]).map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button key={t.id} type="button" onClick={() => setSection(t.id)}
              className={`inline-flex items-center gap-2 border-b-2 px-2.5 py-2 font-mono text-[10px] uppercase tracking-wider transition-colors ${active ? "border-[#7bd0ff] text-[#7bd0ff]" : "border-transparent text-[#88929b] hover:text-[#e1e2e8]"}`}>
              <Icon className="h-3.5 w-3.5" />{t.label}
            </button>
          );
        })}
      </div>

      {section === "studio" ? (
        <FormsModuleView studioOnly />
      ) : (<>
      {/* KPI strip */}
      <section aria-label="E-signature indicators" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "Pending Signatures",
            value: String(queue.filter((d) => d.status === "PENDING").length),
            hint: "ACTIVE QUEUE",
            tone: "text-[#e3c27e]",
          },
          {
            label: "Signed & Vaulted",
            value: String(queue.filter((d) => d.status === "SIGNED").length),
            hint: "SHA-256 SEALED",
            tone: "text-[#4fdbc8]",
          },
          {
            label: "Queue Total",
            value: String(queue.length),
            hint: filter.toUpperCase(),
            tone: "text-[#e1e2e8]",
          },
          {
            label: "Active Document",
            value: activeDoc?.form_number ?? "—",
            hint: activeDoc?.status ?? "NO SELECTION",
            tone: "text-[#7bd0ff]",
          },
        ].map((kpi) => (
          <div key={kpi.label} className="flex flex-col justify-between border border-[#3e4850] bg-[#1d2024] p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#bec8d2]">{kpi.label}</span>
              <span className="h-1.5 w-1.5 bg-[#7bd0ff]" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className={`font-mono text-lg font-semibold tabular-nums ${kpi.tone}`}>{kpi.value}</span>
              <span className="truncate font-mono text-[10px] uppercase text-[#88929b]">{kpi.hint}</span>
            </div>
          </div>
        ))}
      </section>

      {/* Auto-Fill Official DHS PDF Bar */}
      <section className="flex flex-wrap items-center gap-2.5 rounded-none border border-[#3e4850] bg-[#1d2024] p-3 text-xs">
        <FileText className="h-4 w-4 text-[#7bd0ff]" />
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">Auto-Fill DHS PDF</span>
        <select
          value={clientId || (dashboard?.new_clients[0]?.id ?? "")}
          onChange={(e) => setClientId(e.target.value)}
          className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-[11px] text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
        >
          {(dashboard?.new_clients ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={formNumber}
          onChange={(e) => setFormNumber(e.target.value)}
          className="rounded-none border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-[11px] text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
        >
          {(dashboard?.fillable_forms ?? []).map((f) => (
            <option key={f.form_number} value={f.form_number}>
              {f.form_number} — {f.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={filling}
          onClick={() => void handleAutofillNew()}
          className="rounded-none bg-[#7bd0ff] px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#00354a] transition-colors hover:bg-[#a7e0ff] disabled:opacity-50"
        >
          {filling ? "Filling..." : "Populate & Load Signer"}
        </button>
      </section>

      <EnvelopeCenter
        docUrl={activeDoc?.pdf_url}
        docTitle={activeDoc ? `${activeDoc.form_number} ${activeDoc.title}` : undefined}
        clientName={activeDoc?.client_name}
        pushToast={pushToast}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Document Queue */}
        <aside className="overflow-hidden rounded-none border border-[#3e4850] bg-[#1d2024] xl:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
            <div className="flex items-center gap-1.5">
              <FileSignature className="h-4 w-4 text-[#7bd0ff]" />
              <h2 className="font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
                Live Signature Queue
              </h2>
              <span className="rounded-none border border-[#3e4850] bg-[#272a2f] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#7bd0ff]">
                {queue.length}
              </span>
            </div>
            <div className="flex border border-[#3e4850] bg-[#0b0e12] p-0.5 font-mono text-[10px]">
              {(["ALL", "PENDING", "SIGNED"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`rounded-none px-2 py-0.5 font-medium uppercase transition-colors ${
                    filter === f
                      ? "bg-[#272a2f] text-[#7bd0ff]"
                      : "text-[#88929b] hover:text-[#e1e2e8]"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[560px] divide-y divide-[#3e4850] overflow-y-auto">
            {queue.length === 0 && (
              <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center">
                <FileText className="h-5 w-5 text-[#88929b]" />
                <p className="text-xs text-[#bec8d2]">Nothing in the signature queue</p>
                <p className="text-[11px] text-[#88929b]">Auto-filled forms awaiting signature will appear here.</p>
              </div>
            )}
            {queue.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => setSelectedDoc(doc)}
                className={`flex w-full flex-col gap-1.5 border-l-2 px-4 py-3 text-left text-xs transition-colors ${
                  activeDoc?.id === doc.id
                    ? "border-l-[#7bd0ff] bg-[#272a2f] text-[#e1e2e8]"
                    : "border-l-transparent text-[#e1e2e8] hover:bg-[#272a2f]/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#7bd0ff]">
                    {doc.form_number}
                  </span>
                  {doc.status === "SIGNED" ? (
                    <span className="inline-flex items-center gap-1 rounded-none border border-[#4fdbc8]/50 bg-[#4fdbc8]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#4fdbc8]">
                      <CheckCircle2 className="h-3 w-3" />
                      SIGNED
                    </span>
                  ) : (
                    <span className="rounded-none border border-[#e3c27e]/50 bg-[#e3c27e]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#e3c27e]">
                      PENDING
                    </span>
                  )}
                </div>
                <p className="truncate font-medium">{doc.title}</p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-[#bec8d2]">
                  {doc.client_name} · {doc.signer_role}
                </p>
              </button>
            ))}
          </div>
        </aside>

        {/* Live Interactive PDF & Signature Pad */}
        <div className="overflow-hidden rounded-none border border-[#3e4850] bg-[#1d2024] xl:col-span-7">
          <div className="flex items-center justify-between gap-2 border-b border-[#3e4850] bg-[#191c20] px-4 py-3">
            <span className="flex items-center gap-2 font-headline text-sm font-semibold tracking-tight text-[#e1e2e8]">
              <FileText className="h-4 w-4 text-[#4fdbc8]" />
              Signature Workspace
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
              {activeDoc ? `${activeDoc.form_number} · ${activeDoc.status}` : "NO DOCUMENT"}
            </span>
          </div>
          <div className="p-4">
            {viewerDsl && (
              <OpenUIRenderer
                code={viewerDsl}
                actionHandlers={actionHandlers}
                showToolbar={false}
              />
            )}
          </div>
        </div>
      </div>
      </>)}
    </div>
  );
}
