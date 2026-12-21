import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  ClipboardCheck,
  DollarSign,
  FileSignature,
  FileText,
  FolderPlus,
  Mail,
  MapPin,
  Printer,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import OpenUIRenderer from "@/components/openui/OpenUIRenderer";
import { api, type GeneratedSurface, type SuggestedOption } from "@/lib/api";
import type { OpenUIActionHandlers } from "@/lib/openui-actions";
import { type AgencyView, useAgencyStore } from "@/store/agencyStore";

interface GenerativeCanvasProps {
  actionHandlers: OpenUIActionHandlers;
  externalTrigger?: { intent: string; params?: Record<string, any>; seq: number } | null;
}

const OPTION_PILLS: Array<{
  intent: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { intent: "overview", label: "Birds-Eye Overview", icon: Sparkles },
  { intent: "prior_auth", label: "Prior Auth Workflow", icon: ClipboardCheck },
  { intent: "pcst_workflow", label: "PCST Gen & Transfer", icon: FileText },
  { intent: "esign_queue", label: "e-Sign & PDF Viewer", icon: FileSignature },
  { intent: "autofill_forms", label: "Auto-Fill DHS PDFs", icon: FileText },
  { intent: "medical_records", label: "Medical Records", icon: FolderPlus },
  { intent: "sixty_day_recerts", label: "60-Day & RN Visits", icon: CalendarClock },
  { intent: "referrals", label: "New Clients & Referrals", icon: Users },
  { intent: "email_center", label: "Email Center", icon: Mail },
  { intent: "fax_center", label: "HIPAA Fax", icon: Printer },
  { intent: "billing_rcm", label: "837P Billing", icon: DollarSign },
  { intent: "audit_dqa", label: "DHS 105.17 Audit", icon: ShieldCheck },
  { intent: "evv_dispatch", label: "EVV & Dispatch Map", icon: MapPin },
];

const E2E_WORKFLOWS = [
  {
    title: "Referral → 271 → ROI → F2F → PCST → CMS-485 → F-11018 PA",
    badge: "End-to-End Intake & PA",
    intent: "prior_auth",
  },
  {
    title: "RN ADL/MOTs Scoring → SHA-256 Seal → F-11133 → ForwardHealth Transfer",
    badge: "End-to-End PCST Transfer",
    intent: "pcst_workflow",
  },
  {
    title: "Auto-Fill DHS PDF → Live Signature Pad → SHA-256 Seal → DQA Binder",
    badge: "End-to-End Forms & e-Sign",
    intent: "autofill_forms",
  },
  {
    title: "EVV Geofence Shift → Sandata Sync → 837P Scrub → Submit Claim",
    badge: "End-to-End EVV to Billing",
    intent: "evv_dispatch",
  },
];

export default function GenerativeCanvas({
  actionHandlers,
  externalTrigger,
}: GenerativeCanvasProps) {
  const {
    setActiveView,
    saveArtifact,
    loadDashboard,
    pushToast,
  } = useAgencyStore();

  const [surface, setSurface] = useState<GeneratedSurface | null>(null);
  const [history, setHistory] = useState<GeneratedSurface[]>([]);
  const [generating, setGenerating] = useState(false);

  const generate = useCallback(
    async (intent: string, params?: Record<string, any>, pushHistory = true) => {
      // Handle navigation intents directly
      if (intent.startsWith("navigate_")) {
        const map: Record<string, AgencyView> = {
          navigate_calendar: "calendar",
          navigate_billing: "billing",
          navigate_audit: "audit",
          navigate_ehr: "ehr",
          navigate_pcw: "pcw-crm",
        };
        const target = map[intent];
        if (target) {
          setActiveView(target);
          return;
        }
      }

      setGenerating(true);
      try {
        // Execute live PA step mutation then regenerate updated PA UI!
        if (intent === "pa_advance_step" && params?.client_id && params?.step_key) {
          const res = await api.advancePAStep({
            client_id: String(params.client_id),
            step_key: String(params.step_key),
          });
          pushToast(res.action_message, "success");
          void loadDashboard();
          const next = await api.generateUI({
            intent: "prior_auth",
            client_id: String(params.client_id),
          });
          setSurface((prev) => {
            if (prev && pushHistory) setHistory((h) => [...h.slice(-6), prev]);
            return next;
          });
          return;
        }

        // Execute live PCST F-11133 generation then regenerate PCST UI
        if (intent === "pcst_generate" && params?.client_id) {
          const res = await api.generatePcst({
            client_id: String(params.client_id),
            screener_name: "Rachel Vance, RN",
          });
          pushToast(
            `Generated PCST ${res.screen_id}: ${res.total_weekly_hours}h/wk (${res.total_weekly_units} units) · Seal ${res.sha256_seal.slice(0, 12)}`,
            "success",
          );
          void loadDashboard();
          const next = await api.generateUI({
            intent: "pcst_workflow",
            client_id: String(params.client_id),
          });
          setSurface(next);
          return;
        }

        // Execute ForwardHealth PCST transfer then regenerate PCST UI
        if (intent === "pcst_transfer" && params?.screen_id) {
          const res = await api.transferPcst(String(params.screen_id));
          pushToast(
            `Transferred PCST to ${res.portal} · Confirmation ${res.state_confirmation_number} (${res.units_authorized} units)`,
            "success",
          );
          void loadDashboard();
          const next = await api.generateUI({
            intent: "pcst_workflow",
            client_id: params.client_id ? String(params.client_id) : undefined,
          });
          setSurface(next);
          return;
        }

        // If auto-filling a form before opening PDF signer, call autofill first
        if (intent === "pdf_sign" && params?.form_number && !params?.document_id) {
          try {
            const filled = await api.autofillForm({
              form_number: String(params.form_number),
              client_id: params.client_id ? String(params.client_id) : undefined,
            });
            params = {
              ...params,
              document_id: filled.id,
              pdf_url: filled.id
                ? `/api/forms/${filled.id}/pdf`
                : `/api/forms/template/${params.form_number}/pdf`,
            };
          } catch {
            // Fall back to template PDF if autofill endpoint doesn't require DB record
          }
        }

        const next = await api.generateUI({
          intent,
          client_id: params?.client_id ? String(params.client_id) : undefined,
          form_number: params?.form_number ? String(params.form_number) : undefined,
          params,
        });
        setSurface((prev) => {
          if (prev && pushHistory && prev.intent !== next.intent) {
            setHistory((h) => [...h.slice(-6), prev]);
          }
          return next;
        });
      } catch (err) {
        pushToast(
          `Could not generate OpenUI view: ${err instanceof Error ? err.message : String(err)}`,
          "error",
        );
      } finally {
        setGenerating(false);
      }
    },
    [setActiveView, loadDashboard, pushToast],
  );

  useEffect(() => {
    void generate("overview", undefined, false);
  }, [generate]);

  useEffect(() => {
    if (externalTrigger) {
      void generate(externalTrigger.intent, externalTrigger.params, true);
    }
  }, [externalTrigger, generate]);

  const handleBack = () => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setSurface(prev);
      return h.slice(0, -1);
    });
  };

  const handleOptionClick = (opt: SuggestedOption) => {
    void generate(opt.intent, opt.params, true);
  };

  return (
    <section className="space-y-4 rounded-2xl bg-zinc-900/90 p-4 lg:p-5">
      {/* End-to-End Reimagined Workflow Launchers */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {E2E_WORKFLOWS.map((wf) => (
          <button
            key={wf.intent}
            type="button"
            onClick={() => void generate(wf.intent)}
            className={`group flex flex-col justify-between rounded-xl p-3 text-left transition ${
              surface?.intent === wf.intent
                ? "bg-[#00364b] ring-1 ring-[#00bbff]"
                : "bg-zinc-800/90 hover:bg-zinc-800"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#00bbff]">
                {wf.badge}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-[#00bbff]" />
            </div>
            <p className="mt-1.5 text-xs font-medium leading-snug text-zinc-200">
              {wf.title}
            </p>
          </button>
        ))}
      </div>

      {/* Single generative-surface selector (the left rail remains the only nav) */}
      <div className="flex flex-wrap items-center gap-3 border-y border-[#3e4850] py-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#88929b]">
          Generative surface
        </span>
        <select
          aria-label="Generative surface"
          value={surface?.intent ?? "overview"}
          onChange={(e) => void generate(e.target.value)}
          className="border border-[#3e4850] bg-[#0b0e12] px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#e1e2e8] outline-none focus:border-[#7bd0ff]"
        >
          {OPTION_PILLS.map((pill) => (
            <option key={pill.intent} value={pill.intent}>
              {pill.label}
            </option>
          ))}
        </select>
        <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
          {OPTION_PILLS.length} clinical surfaces · single nav
        </span>
      </div>

      {/* Generative Stage Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-3">
        <div className="flex items-center gap-2.5">
          {history.length > 0 && (
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  generating ? "animate-ping bg-[#00bbff]" : "bg-[#00bbff]"
                }`}
              />
              <h2 className="text-sm font-semibold text-zinc-100">
                {generating
                  ? "Generating live OpenUI surface..."
                  : surface?.title ?? "Generative Agency Canvas"}
              </h2>
            </div>
            {surface?.subtitle && !generating && (
              <p className="mt-0.5 text-xs text-zinc-400">{surface.subtitle}</p>
            )}
          </div>
        </div>
        <span className="rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
          GAIA OpenUI · Select an option to update this view
        </span>
      </div>

      {/* Dynamically Generated OpenUI Output */}
      {surface && (surface.dsl?.trim() ? (
        <OpenUIRenderer
          code={surface.dsl}
          isStreaming={generating}
          actionHandlers={actionHandlers}
          onSaveArtifact={(code) =>
            void saveArtifact(surface.title, code, `Generated: ${surface.intent}`)
          }
        />
      ) : (
        <div className="mt-3 flex flex-col items-center justify-center gap-1.5 border border-dashed border-[#3e4850] px-4 py-10 text-center">
          <p className="text-sm font-medium text-zinc-300">
            {generating ? "Generating live OpenUI surface..." : "No surface returned for this workspace."}
          </p>
          <p className="text-xs text-zinc-500">
            Pick a clinical surface above or click a workflow card to generate one.
          </p>
        </div>
      ))}

      {/* Contextual Next-Step Option Cards (Clicking any card generates the next UI!) */}
      {surface && (surface.suggested_options?.length ?? 0) > 0 && (
        <div className="border-t border-zinc-800 pt-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Click an option to generate next UI step
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {surface.suggested_options.map((opt, idx) => (
              <button
                key={`${opt.intent}-${opt.label}-${idx}`}
                type="button"
                disabled={generating}
                onClick={() => handleOptionClick(opt)}
                className={`group flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition disabled:opacity-50 ${
                  opt.accent
                    ? "bg-[#00bbff] text-black hover:bg-[#33c9ff]"
                    : "bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{opt.label}</p>
                  {opt.description && (
                    <p
                      className={`mt-0.5 truncate text-[11px] ${
                        opt.accent ? "text-black/75" : "text-zinc-400"
                      }`}
                    >
                      {opt.description}
                    </p>
                  )}
                </div>
                <ArrowRight
                  className={`h-4 w-4 shrink-0 transition group-hover:translate-x-0.5 ${
                    opt.accent ? "text-black" : "text-[#00bbff]"
                  }`}
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
