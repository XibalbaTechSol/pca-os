import { CheckCircle2, FileSignature, FileText, RefreshCw } from "lucide-react";
import { useState } from "react";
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
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-[#00bbff]">
            ESIGN / UETA & WI DHS Cryptographic Document Sealing
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-100">
            e-Signature & Auto-Fill PDF Center
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Queue
        </button>
      </div>

      {/* Auto-Fill Official DHS PDF Bar */}
      <section className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-zinc-800 p-3.5 text-xs">
        <FileText className="h-4 w-4 text-[#00bbff]" />
        <span className="font-semibold text-zinc-200">Auto-Fill DHS PDF:</span>
        <select
          value={clientId || (dashboard?.new_clients[0]?.id ?? "")}
          onChange={(e) => setClientId(e.target.value)}
          className="rounded-xl bg-zinc-900 px-3 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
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
          className="rounded-xl bg-zinc-900 px-3 py-1.5 text-zinc-100 outline-none focus:ring-1 focus:ring-[#00bbff]"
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
          className="rounded-xl bg-[#00bbff] px-3.5 py-1.5 font-semibold text-black hover:bg-[#33c9ff] disabled:opacity-50"
        >
          {filling ? "Filling..." : "Populate & Load Signer"}
        </button>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Document Queue */}
        <aside className="space-y-3 rounded-2xl bg-zinc-800 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <FileSignature className="h-4 w-4 text-[#00bbff]" />
              <h2 className="text-sm font-semibold text-zinc-100">
                Queue ({queue.length})
              </h2>
            </div>
            <div className="flex rounded-lg bg-zinc-900 p-0.5 text-[11px]">
              {(["ALL", "PENDING", "SIGNED"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`rounded-md px-2 py-0.5 font-medium ${
                    filter === f ? "bg-zinc-800 text-[#00bbff]" : "text-zinc-400"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
            {queue.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => setSelectedDoc(doc)}
                className={`w-full rounded-xl p-3 text-left text-xs transition ${
                  activeDoc?.id === doc.id
                    ? "bg-[#00364b] text-zinc-100 ring-1 ring-[#00bbff]"
                    : "bg-zinc-900 text-zinc-200 hover:bg-zinc-700/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#00bbff]">
                    {doc.form_number}
                  </span>
                  {doc.status === "SIGNED" ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-400/12 px-1.5 py-0.5 text-[10px] text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" />
                      SIGNED
                    </span>
                  ) : (
                    <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
                      PENDING
                    </span>
                  )}
                </div>
                <p className="mt-1 truncate font-medium">{doc.title}</p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  {doc.client_name} · {doc.signer_role}
                </p>
              </button>
            ))}
          </div>
        </aside>

        {/* Live Interactive PDF & Signature Pad */}
        <div className="lg:col-span-2">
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
  );
}
