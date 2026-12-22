import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSignature,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

interface PcwOnboardingPanelProps {
  staffId: string;
  staffName: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  background_check: "Background Checks & Federal Exclusions",
  tax_hr: "Tax & Payroll (I-9, W-4/W-2, Direct Deposit)",
  clinical_compliance: "Clinical & WI DHS 105.17 Credentials",
  doc_signature: "Policy & HIPAA e-Signatures",
};

export default function PcwOnboardingPanel({
  staffId,
  staffName,
}: PcwOnboardingPanelProps) {
  const { pushToast } = useAgencyStore();
  const [packet, setPacket] = useState<{
    completion_pct: number;
    completed_count: number;
    required_count: number;
    readiness: string;
    items: Array<Record<string, any>>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Sign / Verify modal
  const [activeItem, setActiveItem] = useState<Record<string, any> | null>(null);
  const [signerName, setSignerName] = useState(staffName);
  const [signStatus, setSignStatus] = useState<"SIGNED" | "VERIFIED" | "SUBMITTED" | "IN_PROGRESS">("SIGNED");
  const [signNotes, setSignNotes] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [saving, setSaving] = useState(false);

  const loadPacket = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.getStaffOnboarding(staffId);
      setPacket(res);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
      pushToast(`Failed to load onboarding packet: ${String(err)}`, "error");
    } finally {
      setLoading(false);
    }
  }, [staffId, pushToast]);

  useEffect(() => {
    void loadPacket();
  }, [loadPacket]);

  function openSignModal(item: Record<string, any>) {
    setActiveItem(item);
    setSignerName(
      item.category === "background_check" || item.category === "clinical_compliance"
        ? "Rachel Vance, RN"
        : staffName,
    );
    setSignStatus(
      item.category === "background_check" || item.category === "clinical_compliance"
        ? "VERIFIED"
        : "SIGNED",
    );
    setSignNotes(item.notes || "");
    setExpiresAt(item.expires_at || "");
  }

  async function handleSignSubmit() {
    if (!activeItem || !signerName.trim()) return;
    setSaving(true);
    try {
      await api.signStaffOnboardingItem(staffId, activeItem.item_key, {
        status: signStatus,
        signed_by: signerName.trim(),
        notes: signNotes.trim() || undefined,
        expires_at: expiresAt.trim() || undefined,
      });
      pushToast(
        `${activeItem.form_code} marked ${signStatus} & sealed with SHA-256.`,
        "success",
      );
      setActiveItem(null);
      await loadPacket();
    } catch (err) {
      pushToast(`Onboarding sign failed: ${String(err)}`, "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-none border border-[#3e4850] bg-[#0b1117] p-6 text-center text-xs text-[#88929b]">
        Loading PCW onboarding & credentialing packet...
      </div>
    );
  }

  if (!packet) {
    return (
      <div className="rounded-none border border-rose-400/30 bg-rose-950/20 p-6 text-center text-xs text-rose-200">
        <p className="font-semibold">Could not load the onboarding packet for {staffName}.</p>
        {loadError && <p className="mt-1 break-words text-[11px] text-rose-300/80">{loadError}</p>}
        <button
          type="button"
          onClick={() => void loadPacket()}
          className="mt-3 rounded-none border border-rose-400/40 px-3 py-1.5 text-[11px] font-medium text-rose-100 hover:bg-rose-500/15"
        >
          Retry
        </button>
      </div>
    );
  }

  const categories = ["background_check", "tax_hr", "clinical_compliance", "doc_signature"];

  return (
    <div className="space-y-4">
      {/* Progress Header */}
      <div className="rounded-none border border-[#3e4850] bg-[#0b1117] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[#7bd0ff]" />
              <h3 className="text-sm font-bold text-[#e1e2e8]">
                PCW Onboarding Packet — {staffName}
              </h3>
            </div>
            <p className="mt-0.5 text-[11px] text-[#88929b]">
              WI DHS 105.17 Background Checks (BID F-82064, DOJ WORCS, OIG LEIE), USCIS I-9, IRS W-4/W-2, and e-Signatures.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-none px-3 py-1 text-xs font-semibold ${
              packet.readiness === "READY_FOR_DISPATCH"
                ? "bg-[#4fdbc8]/15 text-[#4fdbc8] ring-1 ring-[#4fdbc8]/30"
                : "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
            }`}
          >
            {packet.readiness === "READY_FOR_DISPATCH" ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
            {packet.completed_count}/{packet.required_count} Complete ({packet.completion_pct}%)
          </span>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-none bg-[#272a2f]">
          <div
            className={`h-full transition-all ${
              packet.completion_pct === 100 ? "bg-[#4fdbc8]" : "bg-[#7bd0ff]"
            }`}
            style={{ width: `${packet.completion_pct ?? 0}%` }}
          />
        </div>
      </div>

      {/* Category Groups */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {categories.map((cat) => {
          const items = (packet.items ?? []).filter((i) => i.category === cat);
          if (items.length === 0) return null;
          return (
            <div
              key={cat}
              className="rounded-none border border-[#3e4850] bg-[#0b1117] p-3.5"
            >
              <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#7bd0ff]">
                {CATEGORY_LABELS[cat]}
              </div>
              <div className="space-y-2">
                {items.map((item) => {
                  const done = item.status === "VERIFIED" || item.status === "SIGNED";
                  return (
                    <div
                      key={item.item_key}
                      className="flex items-start justify-between gap-2 rounded-none border border-[#3e4850] bg-[#101820] p-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {done ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#4fdbc8]" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                          )}
                          <span className="text-xs font-semibold text-[#e1e2e8]">
                            {item.title}
                          </span>
                          <span className="rounded bg-[#272a2f] px-1.5 py-0.5 font-mono text-[9px] text-[#88929b]">
                            {item.form_code}
                          </span>
                        </div>
                        <div className="mt-1 pl-5 text-[10px] text-[#88929b]">
                          {done ? (
                            <span>
                              {item.status} by{" "}
                              <strong className="text-[#e1e2e8]">{item.signed_by}</strong>
                              {item.sha256_seal ? ` · SHA-256: ${String(item.sha256_seal).slice(0, 12)}…` : ""}
                            </span>
                          ) : (
                            <span>Status: {item.status} · Required prior to field dispatch</span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openSignModal(item)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-none px-2.5 py-1 text-[11px] font-semibold transition ${
                          done
                            ? "bg-[#272a2f] text-[#bec8d2] hover:bg-[#272a2f]"
                            : "bg-[#7bd0ff] text-[#00354a] hover:bg-[#7bd0ff]"
                        }`}
                      >
                        <FileSignature className="h-3 w-3" />
                        {done ? "Update" : "Sign / Verify"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Sign / Verify Modal */}
      {activeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-none border border-[#3e4850] bg-[#101820] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#3e4850] pb-3">
              <div>
                <span className="font-mono text-[10px] text-[#7bd0ff]">
                  {activeItem.form_code}
                </span>
                <h4 className="text-sm font-bold text-[#e1e2e8]">{activeItem.title}</h4>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="rounded-none bg-[#272a2f] p-1.5 text-[#88929b] hover:text-[#e1e2e8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="text-[11px] text-[#88929b]">Action Status</label>
                <select
                  value={signStatus}
                  onChange={(e) => setSignStatus(e.target.value as any)}
                  className="mt-1 w-full rounded-none border border-[#3e4850] bg-[#0b1117] px-2.5 py-1.5 text-xs text-[#e1e2e8]"
                >
                  <option value="SIGNED">SIGNED (Electronic Signature Sealed)</option>
                  <option value="VERIFIED">VERIFIED (Background / Credential Cleared)</option>
                  <option value="SUBMITTED">SUBMITTED (Pending Agency Review)</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-[#88929b]">
                  Typed Electronic Signature / Verifying Officer
                </label>
                <input
                  type="text"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  className="mt-1 w-full rounded-none border border-[#3e4850] bg-[#0b1117] px-3 py-2 font-serif text-sm italic text-[#7bd0ff] outline-none focus:border-[#7bd0ff]/50"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#88929b]">
                  Expiration / Renewal Date (Optional, e.g. TB / Background 4-yr)
                </label>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="mt-1 w-full rounded-none border border-[#3e4850] bg-[#0b1117] px-2.5 py-1.5 text-xs text-[#e1e2e8]"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#88929b]">
                  Verification / Document Notes (e.g., WORCS Confirmation #, I-9 List A/B)
                </label>
                <textarea
                  rows={2}
                  value={signNotes}
                  onChange={(e) => setSignNotes(e.target.value)}
                  placeholder="Enter confirmation ID, I-9 document type, or W-4/W-2 attestation..."
                  className="mt-1 w-full rounded-none border border-[#3e4850] bg-[#0b1117] px-3 py-2 text-xs text-[#e1e2e8] outline-none focus:border-[#7bd0ff]/50"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="rounded-none bg-[#272a2f] px-3.5 py-2 text-xs text-[#bec8d2]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving || !signerName.trim()}
                  onClick={() => void handleSignSubmit()}
                  className="inline-flex items-center gap-1.5 rounded-none bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#00354a] hover:bg-[#4fdbc8] disabled:opacity-50"
                >
                  <FileSignature className="h-3.5 w-3.5" />
                  {saving ? "Sealing..." : "Sign & Seal (SHA-256)"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
