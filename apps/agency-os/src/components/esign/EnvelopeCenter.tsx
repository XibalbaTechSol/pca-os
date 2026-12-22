import {
  Award, Bell, CheckCircle2, Copy, FileSignature, Link2, Plus, Send,
  ShieldCheck, Trash2, XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import PdfAnnotator, { type PdfAnnotation, type SignField } from "@/components/shared/PdfAnnotator";
import PdfViewer from "@/components/shared/PdfViewer";
import { api } from "@/lib/api";

/**
 * EnvelopeCenter — DocuSign-style envelope workflow on the shared
 * PdfViewer + PdfAnnotator: prepare (recipients, signing order, placed
 * fields, annotations) → send (signer links; email delivery not configured,
 * stated plainly) → track (status, remind, void, hash-chained audit) →
 * sign (consent + field completion) → completion certificate + seal.
 */

interface Recipient {
  id: string; name: string; email?: string | null; role?: string;
  sign_order: number; status: string; token?: string | null;
  signed_at?: string | null; reminded_at?: string | null;
}
interface Envelope {
  id: string; title: string; doc_title?: string; doc_url?: string;
  client_name?: string; status: string; seal_hash?: string | null;
  created_at: string; sent_at?: string; completed_at?: string;
  recipients: Recipient[]; fields: SignField[]; annotations: PdfAnnotation[];
  audit: Array<{ id: string; event: string; actor?: string; detail?: string; created_at: string; entry_hash?: string }>;
  recipient_count?: number; signed_count?: number;
}

const STATUS_TONE: Record<string, string> = {
  DRAFT: "text-[#bec8d2]", SENT: "text-[#7bd0ff]", IN_PROGRESS: "text-[#e3c27e]",
  COMPLETED: "text-[#4fdbc8]", VOIDED: "text-[#ffb4ab]", DECLINED: "text-[#ffb4ab]",
};
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 10)}`;

export default function EnvelopeCenter({ docUrl, docTitle, clientName, pushToast }: {
  docUrl?: string; docTitle?: string; clientName?: string;
  pushToast: (msg: string, kind?: "success" | "error" | "info") => void;
}) {
  const [envelopes, setEnvelopes] = useState<Envelope[]>([]);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const [listError, setListError] = useState("");
  const [active, setActive] = useState<Envelope | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [signLinks, setSignLinks] = useState<Array<{ name: string; sign_url: string }>>([]);
  const [consent, setConsent] = useState(false);
  const [signerToken, setSignerToken] = useState<string | null>(null);
  const [auditCheck, setAuditCheck] = useState<string>("");

  const load = useCallback(async () => {
    setListState("loading");
    try {
      const res = await api.listEnvelopes();
      setEnvelopes(res.envelopes as unknown as Envelope[]);
      setListState("ready");
    } catch (err) {
      setListError(err instanceof Error ? err.message : String(err));
      setListState("error");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const open = async (id: string) => {
    setBusy(true); setSignLinks([]); setSignerToken(null); setAuditCheck("");
    try { setActive(await api.getEnvelope(id) as unknown as Envelope); }
    catch (e) { pushToast(`Open envelope failed: ${String(e)}`, "error"); }
    finally { setBusy(false); }
  };

  const create = async () => {
    setBusy(true);
    try {
      const env = await api.createEnvelope({
        title: docTitle ? `Sign: ${docTitle}` : "New envelope",
        doc_title: docTitle, doc_url: docUrl, client_name: clientName,
      }) as unknown as Envelope;
      const prepared = await api.prepareEnvelope(env.id, {
        recipients: [{ id: uid("rcp"), name: clientName || "Signer", role: "Signer", sign_order: 1 }],
        fields: [], annotations: [],
      }) as unknown as Envelope;
      setActive(prepared); void load();
      pushToast("Envelope created — add recipients, place fields, then send.", "success");
    } catch (e) { pushToast(`Create failed: ${String(e)}`, "error"); }
    finally { setBusy(false); }
  };

  const savePrepare = async (env: Envelope) => {
    const saved = await api.prepareEnvelope(env.id, {
      recipients: env.recipients, fields: env.fields, annotations: env.annotations,
    }) as unknown as Envelope;
    setActive(saved); return saved;
  };

  const send = async () => {
    if (!active) return; setBusy(true);
    try {
      await savePrepare(active);
      const res = await api.sendEnvelope(active.id) as unknown as Envelope &
        { signer_links: Array<{ name: string; sign_url: string }>; delivery: string };
      setActive(res); setSignLinks(res.signer_links ?? []);
      pushToast(`Envelope sent. ${res.delivery}`, "info"); void load();
    } catch (e) { pushToast(`Send failed: ${String(e)}`, "error"); }
    finally { setBusy(false); }
  };

  const patch = (p: Partial<Envelope>) => active && setActive({ ...active, ...p });
  const draft = active?.status === "DRAFT";
  const signingRecipient = active?.recipients.find((r) => r.token === signerToken);

  const submitSignature = async () => {
    if (!active || !signerToken || !signingRecipient) return;
    if (!consent) { pushToast("Consent is required to sign electronically.", "error"); return; }
    setBusy(true);
    try {
      const values: Record<string, string> = {};
      active.fields.forEach((f) => { if (f.value) values[f.id] = f.value; });
      const sig = active.fields.find((f) => f.field_type === "signature" && f.value);
      const res = await api.signEnvelope(signerToken, {
        consent, signer_name: signingRecipient.name, field_values: values,
        signature_data: sig?.value ?? undefined,
      }) as unknown as Envelope;
      setActive(res); setSignerToken(null); setConsent(false); void load();
      pushToast(res.status === "COMPLETED"
        ? "Envelope completed and sealed. Certificate is ready below."
        : "Signed. Waiting on remaining recipients.", "success");
    } catch (e) { pushToast(`Signing failed: ${String(e)}`, "error"); }
    finally { setBusy(false); }
  };

  const btn = "inline-flex items-center gap-1.5 rounded-none bg-white/[0.07] px-3.5 py-2 text-[12px] font-medium text-[#bec8d2] transition hover:bg-white/[0.13] hover:text-white disabled:opacity-40";
  const primary = "inline-flex items-center gap-1.5 rounded-none bg-[#7bd0ff] px-4 py-2 text-[12.5px] font-semibold text-[#0b1117] transition hover:bg-[#a7e0ff] disabled:opacity-40";
  const input = "rounded-none border border-white/10 bg-[#0b1117] px-3 py-2 text-[12.5px] text-white outline-none focus:border-[#7bd0ff]/60";

  return (
    <section className="rounded-none border border-white/[0.08] bg-[#11181f] p-4 sm:p-5" aria-label="Envelope center">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-white">
            <FileSignature className="h-5 w-5 text-[#7bd0ff]" /> Envelopes
          </h2>
          <p className="mt-0.5 max-w-2xl text-[12px] text-[#88929b]">
            Prepare fields, send signer links, track every step. ESIGN/UETA consent model with a
            tamper-evident seal and hash-chained audit — not DocuSign, no third-party PKI certificate.
            Email delivery is not configured; signer links are copied to email or the companion app.
          </p>
        </div>
        <button type="button" className={primary} disabled={busy} onClick={() => void create()}>
          <Plus className="h-4 w-4" /> New envelope{docTitle ? ` for ${docTitle}` : ""}
        </button>
      </div>

      {/* Envelope list */}
      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {listState === "loading" && envelopes.length === 0 && (
          <p className="text-[12.5px] text-[#88929b]">Loading envelopes…</p>
        )}
        {listState === "error" && (
          <div className="flex items-center justify-between gap-3 border border-[#ffb4ab]/30 bg-[#93000a]/20 px-3 py-2 text-[12.5px] text-[#ffb4ab]">
            <span>Envelopes failed to load: {listError}</span>
            <button type="button" onClick={() => void load()} className="border border-[#ffb4ab]/40 px-2 py-0.5 font-mono text-[10px] hover:bg-[#ffb4ab]/10">
              Retry
            </button>
          </div>
        )}
        {listState === "ready" && envelopes.length === 0 && (
          <p className="text-[12.5px] text-[#88929b]">No envelopes yet. Create one from the document above.</p>
        )}
        {envelopes.map((e) => (
          <button key={e.id} type="button" onClick={() => void open(e.id)}
            className={`rounded-none border p-3.5 text-left transition ${
              active?.id === e.id ? "border-[#7bd0ff]/60 bg-[#7bd0ff]/[0.06]" : "border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06]"}`}>
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-[13px] font-medium text-white">{e.title}</span>
              <span className={`shrink-0 text-[11px] font-semibold ${STATUS_TONE[e.status] ?? ""}`}>{e.status}</span>
            </span>
            <span className="mt-1 block text-[11.5px] text-[#88929b]">
              {e.client_name ?? "—"} · {e.signed_count ?? 0}/{e.recipient_count ?? 0} signed · {new Date(e.created_at).toLocaleDateString()}
            </span>
          </button>
        ))}
      </div>

      {active && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-2 text-[14px] font-semibold text-white">{active.title}</h3>
            <span className={`text-[12px] font-semibold ${STATUS_TONE[active.status] ?? ""}`}>{active.status}</span>
            {active.seal_hash && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[#4fdbc8]">
                <ShieldCheck className="h-3.5 w-3.5" /> Seal sha256:{active.seal_hash.slice(0, 16)}…
              </span>
            )}
            <span className="flex-1" />
            {draft && <button type="button" className={primary} disabled={busy} onClick={() => void send()}>
              <Send className="h-4 w-4" /> Send envelope</button>}
            {active.status === "SENT" || active.status === "IN_PROGRESS" ? (
              <>
                <button type="button" className={btn} disabled={busy} onClick={() => void (async () => {
                  const r = await api.remindEnvelope(active.id);
                  pushToast(`Reminder logged for ${r.reminded}. ${r.delivery}`, "info"); void open(active.id);
                })()}><Bell className="h-3.5 w-3.5" /> Remind</button>
                <button type="button" className={btn} disabled={busy} onClick={() => void (async () => {
                  const reason = window.prompt("Void reason"); if (!reason) return;
                  setActive(await api.voidEnvelope(active.id, reason) as unknown as Envelope); void load();
                })()}><XCircle className="h-3.5 w-3.5" /> Void</button>
              </>
            ) : null}
            <a className={btn} href={`/api/envelopes/${encodeURIComponent(active.id)}/certificate.pdf`}>
              <Award className="h-3.5 w-3.5" /> Certificate</a>
            <button type="button" className={btn} onClick={() => void (async () => {
              const v = await api.verifyEnvelopeAudit(active.id);
              setAuditCheck(v.chain_valid ? `Audit chain valid · ${v.entries} entries` : "AUDIT CHAIN BROKEN");
            })()}><ShieldCheck className="h-3.5 w-3.5" /> Verify audit</button>
            {auditCheck && <span className="text-[11.5px] text-[#4fdbc8]">{auditCheck}</span>}
          </div>

          {signLinks.length > 0 && (
            <div className="rounded-none border border-[#e3c27e]/30 bg-[#e3c27e]/[0.06] p-3.5">
              <p className="text-[12px] font-medium text-[#e3c27e]">Signer links — deliver by email or companion app (server email not configured)</p>
              {signLinks.map((l) => (
                <div key={l.sign_url} className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-[#bec8d2]">
                  <Link2 className="h-3.5 w-3.5" /> {l.name}
                  <code className="rounded bg-black/30 px-2 py-1 text-[11px]">{window.location.origin}{l.sign_url}</code>
                  <button type="button" className={btn} onClick={() => {
                    void navigator.clipboard?.writeText(`${window.location.origin}${l.sign_url}`);
                    pushToast("Signer link copied.", "success");
                  }}><Copy className="h-3.5 w-3.5" /> Copy</button>
                </div>
              ))}
            </div>
          )}

          {/* Recipients */}
          <div className="rounded-none border border-white/[0.08] bg-white/[0.02] p-3.5">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-[#88929b]">Recipients &amp; signing order</p>
            <div className="mt-2 space-y-2">
              {active.recipients.map((r, i) => (
                <div key={r.id} className="flex flex-wrap items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-none bg-[#7bd0ff]/15 text-[11px] font-semibold text-[#7bd0ff]">{r.sign_order}</span>
                  {draft ? (
                    <>
                      <input className={input} value={r.name} placeholder="Name" aria-label="Recipient name"
                        onChange={(e) => patch({ recipients: active.recipients.map((x) => x.id === r.id ? { ...x, name: e.target.value } : x) })} />
                      <input className={input} value={r.email ?? ""} placeholder="Email (for your delivery)" aria-label="Recipient email"
                        onChange={(e) => patch({ recipients: active.recipients.map((x) => x.id === r.id ? { ...x, email: e.target.value } : x) })} />
                      <input className={`${input} w-32`} value={r.role ?? ""} placeholder="Role" aria-label="Recipient role"
                        onChange={(e) => patch({ recipients: active.recipients.map((x) => x.id === r.id ? { ...x, role: e.target.value } : x) })} />
                      <button type="button" className={btn} aria-label="Remove recipient"
                        onClick={() => patch({ recipients: active.recipients.filter((x) => x.id !== r.id),
                          fields: active.fields.filter((f) => f.recipient_id !== r.id) })}>
                        <Trash2 className="h-3.5 w-3.5" /></button>
                    </>
                  ) : (
                    <>
                      <span className="text-[13px] text-white">{r.name}</span>
                      <span className="text-[11.5px] text-[#88929b]">{r.role}{r.email ? ` · ${r.email}` : ""}</span>
                      <span className={`text-[11.5px] font-semibold ${r.status === "SIGNED" ? "text-[#4fdbc8]" : "text-[#e3c27e]"}`}>
                        {r.status}{r.signed_at ? ` ${new Date(r.signed_at).toLocaleString()}` : ""}
                      </span>
                      {r.status !== "SIGNED" && r.token && active.status !== "VOIDED" && (
                        <button type="button" className={btn} onClick={() => setSignerToken(r.token!)}>
                          <FileSignature className="h-3.5 w-3.5" /> Sign now as {r.name.split(" ")[0]}</button>
                      )}
                    </>
                  )}
                  {i === active.recipients.length - 1 && draft && (
                    <button type="button" className={btn} onClick={() => patch({
                      recipients: [...active.recipients, { id: uid("rcp"), name: "", role: "Signer",
                        sign_order: active.recipients.length + 1, status: "PENDING" }] })}>
                      <Plus className="h-3.5 w-3.5" /> Add recipient</button>
                  )}
                </div>
              ))}
            </div>
            {draft && <p className="mt-2 text-[11.5px] text-[#88929b]">
              Select a field tool above the document, then click the page to place it for the first recipient.
              Drag fields to move; hover to delete. Highlight/comment/pen/stamp annotate the same page.</p>}
          </div>

          {/* Document + annotator */}
          {active.doc_url ? (
            <>
              <div className="flex items-center gap-2 text-[12px] text-[#88929b]">
                Annotating page
                <input type="number" min={1} value={page} aria-label="Annotator page"
                  onChange={(e) => setPage(Math.max(1, Number(e.target.value) || 1))}
                  className="w-16 rounded-none border border-white/10 bg-[#0b1117] px-2 py-1 text-center text-white outline-none" />
                <span>— use the viewer page controls to match, fields are stored per page.</span>
              </div>
              <PdfViewer src={active.doc_url} title={active.doc_title ?? active.title}
                subtitle={active.client_name} heightClassName="h-[620px]">
                <PdfAnnotator
                  page={page}
                  mode={signerToken ? "sign" : draft ? "prepare" : "annotate"}
                  fields={active.fields}
                  annotations={active.annotations}
                  activeRecipientId={signingRecipient?.id ?? active.recipients[0]?.id}
                  signerName={signingRecipient?.name}
                  onFieldsChange={(fields) => patch({ fields })}
                  onAnnotationsChange={(annotations) => patch({ annotations })}
                />
              </PdfViewer>
            </>
          ) : (
            <p className="text-[12.5px] text-[#88929b]">No document attached to this envelope.</p>
          )}

          {signerToken && signingRecipient && (
            <div className="rounded-none border border-[#7bd0ff]/30 bg-[#7bd0ff]/[0.05] p-4">
              <p className="text-[13px] font-medium text-white">Signing as {signingRecipient.name}</p>
              <label className="mt-2 flex items-start gap-2 text-[12.5px] text-[#bec8d2]">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
                I agree to use electronic records and signatures, and I intend my electronic signature
                to be the legal equivalent of my handwritten signature on this document.
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={primary} disabled={busy || !consent} onClick={() => void submitSignature()}>
                  <CheckCircle2 className="h-4 w-4" /> Finish signing</button>
                <button type="button" className={btn} disabled={busy} onClick={() => void (async () => {
                  const reason = window.prompt("Decline reason"); if (!reason) return;
                  await api.declineEnvelope(signerToken, reason); setSignerToken(null); void open(active.id); void load();
                })()}>Decline</button>
                <button type="button" className={btn} onClick={() => setSignerToken(null)}>Cancel</button>
              </div>
            </div>
          )}

          {/* Audit trail */}
          <div className="rounded-none border border-white/[0.08] bg-white/[0.02] p-3.5">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-[#88929b]">Audit trail</p>
            <ol className="mt-2 space-y-1.5">
              {active.audit.map((a) => (
                <li key={a.id} className="flex flex-wrap gap-x-2 text-[12px] text-[#bec8d2]">
                  <span className="font-semibold text-white">{a.event}</span>
                  <span>{a.actor ?? ""}</span><span className="text-[#88929b]">{a.detail ?? ""}</span>
                  <span className="text-[#88929b]">{new Date(a.created_at).toLocaleString()}</span>
                  <code className="text-[10.5px] text-[#88929b]">{(a.entry_hash ?? "").slice(0, 12)}…</code>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}
