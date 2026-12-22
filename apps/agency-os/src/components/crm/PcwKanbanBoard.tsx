import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Circle,
  GripVertical,
  Mail,
  Smartphone,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

export const PCW_STAGES = [
  { id: "applied", label: "Applied", hint: "Collect application, ID, and contact details. Confirm W-2 employment intent." },
  { id: "background", label: "Background Checks", hint: "BID F-82064, DOJ WORCS, and OIG LEIE / SAM exclusion screening must clear before dispatch." },
  { id: "tax", label: "I-9 & W-4", hint: "Verify I-9 documents in person, collect W-4 withholding and electronic W-2 consent." },
  { id: "payroll", label: "Direct Deposit", hint: "Collect ACH direct-deposit authorization and set up payroll before the first pay run." },
  { id: "training", label: "Training & Signatures", hint: "40-hour PCW training, TB screening, HIPAA and handbook e-signatures, RN competency sign-off." },
  { id: "ready", label: "Ready for Dispatch", hint: "All required items complete. Assign clients and schedule the first shift." },
] as const;

export type PcwStageId = (typeof PCW_STAGES)[number]["id"];

const ITEM_STAGE: Record<string, PcwStageId> = {
  wi_bid_f82064: "background",
  doj_worcs: "background",
  oig_leie: "background",
  form_i9: "tax",
  form_w4_w2: "tax",
  direct_deposit: "payroll",
  tb_health_screen: "training",
  pcw_competency: "training",
  hipaa_confidentiality: "training",
  employee_handbook: "training",
};

interface Packet {
  completion_pct: number;
  completed_count: number;
  required_count: number;
  readiness: string;
  items: Array<Record<string, any>>;
}

function deriveStage(packet?: Packet): PcwStageId {
  if (!packet) return "applied";
  if (packet.completion_pct >= 100) return "ready";
  const open = (packet.items ?? []).filter(
    (i) => i.required && !["VERIFIED", "SIGNED"].includes(i.status),
  );
  if (open.length === 0) return "ready";
  if (packet.completed_count === 0) return "applied";
  const order = PCW_STAGES.map((s) => s.id);
  const stages = open
    .map((i) => ITEM_STAGE[i.item_key] ?? "training")
    .sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return stages[0];
}

export default function PcwKanbanBoard({
  staff,
  selectedStaffId,
  onSelect,
  onStageMoved,
}: {
  staff: Array<Record<string, any>>;
  selectedStaffId: string;
  onSelect: (staffId: string) => void;
  onStageMoved: () => void;
}) {
  const { pushToast, openInterofficeRoom } = useAgencyStore();
  const [packets, setPackets] = useState<Record<string, Packet>>({});
  const [packetErrors, setPacketErrors] = useState<Record<string, string>>({});
  const [dragId, setDragId] = useState<string>("");
  const [dropStage, setDropStage] = useState<string>("");
  const [sending, setSending] = useState<string>("");

  const loadPackets = useCallback(async () => {
    const errors: Record<string, string> = {};
    const entries = await Promise.all(
      staff.map(async (s) => {
        try {
          return [s.id, await api.getStaffOnboarding(s.id)] as const;
        } catch (err) {
          errors[s.id] = err instanceof Error ? err.message : String(err);
          return [s.id, undefined] as const;
        }
      }),
    );
    setPacketErrors(errors);
    setPackets(
      Object.fromEntries(entries.filter(([, p]) => p)) as Record<string, Packet>,
    );
  }, [staff]);

  useEffect(() => {
    if (staff.length) void loadPackets();
  }, [loadPackets, staff.length]);

  const stageOf = useCallback(
    (s: Record<string, any>): PcwStageId => {
      const saved = s.workflow_stage as PcwStageId | undefined;
      if (saved && PCW_STAGES.some((st) => st.id === saved)) return saved;
      return deriveStage(packets[s.id]);
    },
    [packets],
  );

  const selected = staff.find((s) => s.id === selectedStaffId) ?? staff[0];
  const selectedPacket = selected ? packets[selected.id] : undefined;
  const openItems = useMemo(
    () =>
      (selectedPacket?.items ?? []).filter(
        (i) => i.required && !["VERIFIED", "SIGNED"].includes(i.status),
      ),
    [selectedPacket],
  );
  const nextItem = openItems[0];

  async function moveStage(s: Record<string, any>, stage: PcwStageId) {
    if (stageOf(s) === stage) return;
    try {
      await api.updateStaff(s.id, { workflow_stage: stage });
      pushToast(
        `${s.name} moved to ${PCW_STAGES.find((st) => st.id === stage)?.label}`,
        "success",
      );
      onStageMoved();
    } catch (err) {
      pushToast(`Move failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }

  async function sendForSignature(channel: "email" | "companion") {
    if (!selected || !nextItem) return;
    const key = `${channel}-${nextItem.item_key}`;
    setSending(key);
    const body = `Hi ${selected.name}, your next onboarding step is "${nextItem.title}" (${nextItem.form_code}). Please complete and sign it so we can finish your W-2 setup. Remaining items: ${openItems.map((i) => i.title).join("; ")}.`;
    try {
      if (channel === "email") {
        await api.sendEmail({
          recipient: selected.email || "pcw@agencyos.local",
          recipient_name: selected.name,
          subject: `[Action needed] Sign ${nextItem.form_code} — PCW onboarding`,
          body,
        });
        pushToast(
          `Signature request logged for ${selected.name} by email — delivery unverified until SMTP is configured.`,
          "success",
        );
      } else {
        await api.sendInterofficeMessage({
          room_type: "dm",
          room_id: `dm:${selected.id}`,
          sender_id: "agency-admin",
          sender_name: "Agency Admin",
          sender_role: "Administrator",
          recipient_id: selected.id,
          recipient_name: selected.name,
          body: `[Signature requested] ${body}`,
          is_urgent: true,
        });
        pushToast(
          `Signature request sent to ${selected.name} in the companion app inbox.`,
          "success",
        );
      }
    } catch (err) {
      pushToast(`Send failed: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setSending("");
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-none border border-[#3e4850] bg-[#0b1117] p-4">
        <h2 className="text-sm font-bold text-[#e1e2e8]">
          W-2 Onboarding Workflow — start to finish
        </h2>
        <p className="mt-1 text-[11px] leading-relaxed text-[#88929b]">
          Drag a card (or use the arrows) as each PCW clears a stage. Stage is
          saved on the server. Click a card to see exactly what to do next;
          forms, background checks, ACH and payroll items stay in the packet
          below.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {PCW_STAGES.map((stage, stageIdx) => {
          const cards = staff.filter((s) => stageOf(s) === stage.id);
          return (
            <section
              key={stage.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDropStage(stage.id);
              }}
              onDragLeave={() => setDropStage("")}
              onDrop={(e) => {
                e.preventDefault();
                const s = staff.find((x) => x.id === (dragId || e.dataTransfer.getData("text/plain")));
                setDropStage("");
                if (s) void moveStage(s, stage.id);
              }}
              className={`min-h-[180px] rounded-none border p-3 transition ${
                dropStage === stage.id
                  ? "border-[#7bd0ff]/40 bg-[#7bd0ff]/5"
                  : "border-[#3e4850] bg-[#0b1117]"
              }`}
            >
              <header className="mb-1 flex items-center justify-between">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#7bd0ff]">
                  {stageIdx + 1}. {stage.label}
                </h3>
                <span className="rounded-none bg-[#272a2f] px-2 py-0.5 text-[10px] font-semibold text-[#bec8d2]">
                  {cards.length}
                </span>
              </header>
              <p className="mb-3 text-[10px] leading-snug text-[#88929b]">{stage.hint}</p>
              <div className="space-y-2">
                {cards.map((s) => {
                  const packet = packets[s.id];
                  const pct = packet?.completion_pct ?? 0;
                  return (
                    <article
                      key={s.id}
                      draggable
                      onDragStart={(e) => {
                        setDragId(s.id);
                        e.dataTransfer.setData("text/plain", s.id);
                      }}
                      onDragEnd={() => setDragId("")}
                      onClick={() => onSelect(s.id)}
                      className={`cursor-pointer rounded-none border bg-[#101820] p-3 transition hover:border-[#7bd0ff]/40 ${
                        selected?.id === s.id ? "border-[#7bd0ff]/50" : "border-[#3e4850]"
                      }`}
                    >
                      <div className="flex items-start gap-1.5">
                        <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#88929b]" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-[#e1e2e8]">{s.name}</p>
                          <p className="truncate text-[10px] text-[#88929b]">
                            {s.role} · {s.employee_number || "EMP-PENDING"}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-none bg-[#272a2f]">
                        <div
                          className={`h-full ${pct === 100 ? "bg-[#4fdbc8]" : "bg-[#7bd0ff]"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#88929b]">
                        <span>
                          {packet
                            ? `${packet.completed_count}/${packet.required_count} items · ${pct}%`
                            : packetErrors[s.id]
                              ? "Packet unavailable — retry"
                              : "Loading packet…"}
                        </span>
                        <span className="flex gap-1">
                          <button
                            type="button"
                            aria-label={`Move ${s.name} back a stage`}
                            disabled={stageIdx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              void moveStage(s, PCW_STAGES[stageIdx - 1].id);
                            }}
                            className="rounded bg-[#272a2f] p-1 text-[#bec8d2] hover:bg-[#272a2f] disabled:opacity-30"
                          >
                            <ArrowLeft className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${s.name} forward a stage`}
                            disabled={stageIdx === PCW_STAGES.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              void moveStage(s, PCW_STAGES[stageIdx + 1].id);
                            }}
                            className="rounded bg-[#272a2f] p-1 text-[#bec8d2] hover:bg-[#272a2f] disabled:opacity-30"
                          >
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </span>
                      </div>
                    </article>
                  );
                })}
                {cards.length === 0 && (
                  <p className="rounded-none border border-dashed border-[#3e4850] px-2 py-4 text-center text-[10px] text-[#88929b]">
                    Drop PCWs here
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {selected && (
        <section className="rounded-none border border-[#7bd0ff]/25 bg-[#0b1117] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#e1e2e8]">
                Next steps for {selected.name}
              </h3>
              <p className="mt-0.5 text-[11px] text-[#88929b]">
                Stage:{" "}
                <strong className="text-[#7bd0ff]">
                  {PCW_STAGES.find((st) => st.id === stageOf(selected))?.label}
                </strong>{" "}
                · {selectedPacket?.completed_count ?? 0}/
                {selectedPacket?.required_count ?? 0} required items complete
              </p>
            </div>
            {nextItem ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!!sending}
                  onClick={() => void sendForSignature("email")}
                  className="inline-flex items-center gap-1.5 rounded-none bg-[#7bd0ff] px-3 py-2 text-[11px] font-semibold text-[#00354a] hover:bg-[#7bd0ff] disabled:opacity-50"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {sending.startsWith("email") ? "Sending…" : `Email ${nextItem.form_code} for signature`}
                </button>
                <button
                  type="button"
                  disabled={!!sending}
                  onClick={() => void sendForSignature("companion")}
                  className="inline-flex items-center gap-1.5 rounded-none border border-[#4fdbc8]/40 bg-[#4fdbc8]/10 px-3 py-2 text-[11px] font-semibold text-[#4fdbc8] hover:bg-[#4fdbc8]/20 disabled:opacity-50"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  {sending.startsWith("companion") ? "Sending…" : "Send to companion app"}
                </button>
                <button
                  type="button"
                  onClick={() => openInterofficeRoom(`dm:${selected.id}`)}
                  className="inline-flex items-center gap-1 rounded-none bg-[#272a2f] px-3 py-2 text-[11px] font-semibold text-[#e1e2e8] hover:bg-[#272a2f]"
                >
                  Open DM <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-none bg-[#4fdbc8]/15 px-3 py-1.5 text-[11px] font-semibold text-[#4fdbc8] ring-1 ring-[#4fdbc8]/30">
                <CheckCircle2 className="h-3.5 w-3.5" /> Ready for dispatch
              </span>
            )}
          </div>

          <ol className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {PCW_STAGES.map((stage) => {
              const items = (selectedPacket?.items ?? []).filter(
                (i) => (ITEM_STAGE[i.item_key] ?? "training") === stage.id,
              );
              const done =
                stage.id === "applied"
                  ? true
                  : stage.id === "ready"
                    ? openItems.length === 0
                    : items.length > 0 &&
                      items.every((i) => ["VERIFIED", "SIGNED"].includes(i.status));
              return (
                <li
                  key={stage.id}
                  className={`rounded-none border p-3 ${
                    stageOf(selected) === stage.id
                      ? "border-[#7bd0ff]/40 bg-[#7bd0ff]/5"
                      : "border-[#3e4850] bg-[#101820]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#e1e2e8]">
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#4fdbc8]" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    {stage.label}
                  </div>
                  <p className="mt-1 text-[10px] leading-snug text-[#88929b]">{stage.hint}</p>
                  {items.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {items.map((i) => (
                        <li key={i.item_key} className="flex items-center gap-1.5 text-[10px] text-[#bec8d2]">
                          {["VERIFIED", "SIGNED"].includes(i.status) ? (
                            <CheckCircle2 className="h-3 w-3 shrink-0 text-[#4fdbc8]" />
                          ) : (
                            <Circle className="h-3 w-3 shrink-0 text-[#88929b]" />
                          )}
                          <span className="truncate">
                            {i.title} <span className="text-[#88929b]">({i.form_code} · {i.status})</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-[10px] text-[#88929b]">
            Email signature requests are logged in the email module; delivery is
            unverified until a BAA-covered SMTP provider is configured.
            Companion-app requests land in the PCW's interoffice DM inbox.
            Complete or verify each item in the onboarding packet below.
          </p>
        </section>
      )}
    </div>
  );
}
