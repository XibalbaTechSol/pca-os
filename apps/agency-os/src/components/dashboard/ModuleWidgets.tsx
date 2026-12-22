import { ArrowRight } from "lucide-react";
import type { DashboardWidgetDef } from "@/components/dashboard/DashboardGrid";
import type { DashboardSnapshot } from "@/lib/api";
import { NAV_MODULES } from "@/lib/navModules";
import type { AgencyView } from "@/store/agencyStore";

interface ModuleStatus {
  /** Big live count/status shown on the card. */
  value: string;
  /** Plain-language explanation of the value. */
  detail: string;
  tone?: "teal" | "amber" | "red" | "blue";
}

const money = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

/**
 * Live status per module, derived only from the dashboard snapshot the
 * backend already returns. Modules without snapshot data say so plainly
 * ("Open module") instead of inventing a count.
 */
function moduleStatus(
  id: AgencyView,
  dashboard: DashboardSnapshot | null,
  artifactsCount: number,
): ModuleStatus {
  if (!dashboard) return { value: "—", detail: "Loading live status…" };
  const k = dashboard.kpis;
  const evvExceptions = dashboard.evv_shifts.filter(
    (s) =>
      (Array.isArray(s.exceptions) && s.exceptions.length > 0) ||
      s.sandata_visit_status === "EXCEPTION" ||
      String(s.geofence_status ?? "").startsWith("OUT_OF_GEOFENCE"),
  ).length;
  const overdueRecerts = dashboard.sixty_day_recerts.filter(
    (r) => r.urgency === "OVERDUE",
  ).length;
  const paidClaims = dashboard.claims.filter(
    (c) => Number(c.paid_amount ?? c.amount_paid ?? 0) > 0,
  ).length;

  switch (id) {
    case "dashboard":
      return { value: "Live", detail: "You are here · operations overview", tone: "teal" };
    case "referral-intake":
      return {
        value: String(k.referrals_open_count),
        detail: `open referrals · ${dashboard.referrals.length} in pipeline`,
        tone: k.referrals_open_count > 0 ? "blue" : "teal",
      };
    case "prior-auth":
      return {
        value: String(k.prior_auths_pending),
        detail: `pending · ${k.prior_auths_total} prior auths total`,
        tone: k.prior_auths_pending > 0 ? "amber" : "teal",
      };
    case "pa-copilot":
      return {
        value: String(k.prior_auths_pending),
        detail: "PAs in compile queue to work with Copilot",
        tone: "blue",
      };
    case "sixty-day":
      return {
        value: String(k.sixty_day_due_soon),
        detail:
          overdueRecerts > 0
            ? `due soon · ${overdueRecerts} overdue of ${k.sixty_day_total}`
            : `due soon of ${k.sixty_day_total} recerts`,
        tone: overdueRecerts > 0 ? "red" : k.sixty_day_due_soon > 0 ? "amber" : "teal",
      };
    case "pcst":
      return {
        value: String(k.new_clients_count),
        detail: "new clients needing assessment / PCST scoring",
        tone: "blue",
      };
    case "forwardhealth-eligibility":
      return {
        value: String(k.referrals_open_count),
        detail: "open referrals to run 270/271 eligibility on",
        tone: "blue",
      };
    case "submitted-pas":
      return {
        value: String(k.prior_auths_total),
        detail: `submitted PAs · ${k.prior_auths_pending} pending`,
        tone: k.prior_auths_pending > 0 ? "amber" : "teal",
      };
    case "care-maximizer":
      return {
        value: String(k.new_clients_count),
        detail: "clients to check hours & eligibility against",
        tone: "blue",
      };
    case "ehr":
      return {
        value: String(k.new_clients_count),
        detail: "new clients on the roster",
        tone: "teal",
      };
    case "clinical":
      return {
        value: String(k.rn_visits_total),
        detail: `RN visits · ${k.sixty_day_total} care-plan recert clocks`,
        tone: "blue",
      };
    case "chat":
      return { value: "Rachel", detail: "Ask Nurse Rachel AI", tone: "teal" };
    case "pcw-crm":
      return {
        value: String(k.staff_count),
        detail: "personal care workers on roster",
        tone: "teal",
      };
    case "contacts":
      return {
        value: String(dashboard.payers.length),
        detail: "payer / program contacts on file",
        tone: "blue",
      };
    case "calendar":
      return {
        value: String(k.rn_visits_due_soon),
        detail: `RN visits due soon of ${k.rn_visits_total}`,
        tone: k.rn_visits_due_soon > 0 ? "amber" : "teal",
      };
    case "scheduling":
      return {
        value: String(k.evv_shifts_count),
        detail: "shifts in EVV / scheduling feed",
        tone: "blue",
      };
    case "evv":
      return {
        value: `${k.evv_compliance_pct}%`,
        detail:
          evvExceptions > 0
            ? `EVV compliance · ${evvExceptions} exceptions to resolve`
            : "EVV compliance · no exceptions in feed",
        tone: evvExceptions > 0 ? "amber" : "teal",
      };
    case "portals":
      return {
        value: String(k.new_clients_count + k.staff_count),
        detail: "clients + field staff with portal access",
        tone: "blue",
      };
    case "email":
      return { value: String(k.emails_count), detail: "emails in agency log", tone: "blue" };
    case "fax":
      return { value: String(k.faxes_count), detail: "faxes in HIPAA fax log", tone: "blue" };
    case "billing":
      return {
        value: String(k.claims_total_count),
        detail: `claims · ${money(k.claims_total_billed)} billed · ${paidClaims} paid · 835 ERA inside`,
        tone: "teal",
      };
    case "incidents-grievances":
      return {
        value: String(k.open_deficiencies),
        detail: "open compliance deficiencies · incidents & grievances inside",
        tone: k.open_deficiencies > 0 ? "amber" : "teal",
      };
    case "audit":
      return {
        value: `${k.dqa_compliance_score}%`,
        detail:
          k.open_deficiencies > 0
            ? `audit readiness · ${k.open_deficiencies} open deficiencies`
            : "audit readiness · no open deficiencies",
        tone: k.open_deficiencies > 0 ? "amber" : "teal",
      };
    case "compliance":
      return {
        value: `${k.clearances_cleared}/${dashboard.clearances.length}`,
        detail: "exclusion clearances cleared",
        tone:
          dashboard.clearances.length > k.clearances_cleared ? "amber" : "teal",
      };
    case "fh-forms":
    case "forms":
      return {
        value: String(dashboard.fillable_forms.length),
        detail: "fillable ForwardHealth form templates",
        tone: "blue",
      };
    case "release-of-information":
      return {
        value: String(k.medical_records_pending_count),
        detail: "medical-record / ROI requests pending",
        tone: k.medical_records_pending_count > 0 ? "amber" : "teal",
      };
    case "esign":
      return {
        value: String(k.esign_pending_count),
        detail: "documents awaiting e-signature",
        tone: k.esign_pending_count > 0 ? "amber" : "teal",
      };
    case "files":
      return {
        value: String(dashboard.esign_queue.length),
        detail: "documents in client & PCW files queue",
        tone: "blue",
      };
    case "cortex-telemetry":
      return {
        value: String(dashboard.recent_activity.length),
        detail: "recent activity events in snapshot",
        tone: "blue",
      };
    case "artifacts":
      return {
        value: String(artifactsCount),
        detail: "saved artifacts",
        tone: "blue",
      };
    case "system-admin":
      return {
        value: "Live",
        detail: `snapshot ${new Date(dashboard.generated_at).toLocaleTimeString()}`,
        tone: "teal",
      };
    default:
      return { value: "Open", detail: "Open module" };
  }
}

const TONE_CLASS: Record<NonNullable<ModuleStatus["tone"]>, string> = {
  teal: "text-[#4fdbc8]",
  amber: "text-[#e0b252]",
  red: "text-[#ffb4ab]",
  blue: "text-[#7bd0ff]",
};

/**
 * One configurable dashboard widget per nav module, derived from
 * NAV_MODULES so new modules get a widget automatically. Widgets plug
 * into DashboardGrid (movable / resizable / show-hide, persisted).
 * Clicking a card navigates to that module.
 */
export function buildModuleWidgets({
  dashboard,
  artifactsCount,
  onNavigate,
}: {
  dashboard: DashboardSnapshot | null;
  artifactsCount: number;
  onNavigate: (view: AgencyView) => void;
}): DashboardWidgetDef[] {
  return NAV_MODULES.map((mod) => {
    const status = moduleStatus(mod.id, dashboard, artifactsCount);
    const Icon = mod.icon;
    return {
      id: `module-${mod.id}`,
      title: `Module · ${mod.label}`,
      defaultW: 3,
      minW: 2,
      content: (
        <button
          type="button"
          onClick={() => onNavigate(mod.id)}
          aria-label={`Open ${mod.label}`}
          className="flex h-full w-full flex-col border border-[#3e4850] bg-[#1d2024] p-4 text-left transition hover:border-[#4fdbc8]/60 hover:bg-[#22262c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7bd0ff]"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <Icon className="h-4 w-4 shrink-0 text-[#4fdbc8]" />
              <span className="truncate text-[13px] font-semibold text-[#e1e2e8]">
                {mod.label}
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#88929b]" />
          </span>
          <span
            className={`mt-3 font-mono text-2xl font-semibold tabular-nums ${TONE_CLASS[status.tone ?? "blue"]}`}
          >
            {status.value}
          </span>
          <span className="mt-1 text-xs leading-snug text-[#bec8d2]">
            {status.detail}
          </span>
          <span className="mt-auto pt-3 font-mono text-[10px] uppercase tracking-wider text-[#88929b]">
            {mod.section}
          </span>
        </button>
      ),
    };
  });
}
