import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  FileText,
  LayoutGrid,
  List,
  Milestone,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  SlideOverDrawer,
  StatusPill,
} from "@/components/ui/ClinicalStates";
import { api } from "@/lib/api";
import { buildClientTimeline as buildTimeline, daysTo, fmtD, parseD, refForClient } from "@/lib/clientTimeline";
import { useAgencyStore, type AgencyView } from "@/store/agencyStore";

type Row = Record<string, any>;
const card = "pca-surface rounded-2xl p-4 text-left transition-all hover:-translate-y-0.5";
const btn = "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors hover:bg-[var(--pca-hover)]";
const btnStyle = { backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" };

function Shell({ eyebrow, title, sub, children }: any) {
  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-5 lg:p-8">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: "var(--pca-accent)" }}>
          {eyebrow}
        </span>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-tight" style={{ color: "var(--pca-ink)" }}>
          {title}
        </h1>
        <p className="mt-1 text-[13px]" style={{ color: "var(--pca-muted)" }}>
          {sub}
        </p>
      </div>
      {children}
    </div>
  );
}

function Facts({ row }: { row: Row }) {
  const entries = Object.entries(row)
    .filter(([k, v]) => v !== null && v !== undefined && v !== "" && typeof v !== "object" && k !== "x12_271_raw")
    .slice(0, 28);
  const show = (k: string, v: any) =>
    k === "medicaid_id"
      ? maskMid(v)
      : k.endsWith("_at")
        ? fmtChicago(v)
        : ["stage", "pa_status", "f2f_status", "roi_status"].includes(k)
          ? humanize(v)
          : String(v);
  return (
    <dl className="space-y-2">
      {entries.map(([k, v]) => (
        <div
          key={k}
          className="flex justify-between gap-4 border-b pb-2 text-xs"
          style={{ borderColor: "var(--pca-border)" }}
        >
          <dt style={{ color: "var(--pca-subtle)" }}>{PA_LABELS[k] ?? humanize(k)}</dt>
          <dd className="text-right font-medium" style={{ color: "var(--pca-ink)" }}>{show(k, v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function NavButtons({ items }: { items: Array<[AgencyView, string]> }) {
  const setActiveView = useAgencyStore((s) => s.setActiveView);
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {items.map(([v, l]) => (
        <button key={v} type="button" className={btn} style={btnStyle} onClick={() => setActiveView(v)}>
          {l}
          <ArrowRight className="h-3.5 w-3.5" style={{ color: "var(--pca-accent)" }} />
        </button>
      ))}
    </div>
  );
}

const humanize = (v: any) => (!v ? "Not recorded" : String(v).replaceAll("_", " ").replace(/\b\w/g, (c: string) => c.toUpperCase()));
const maskMid = (mid: any) => {
  const d = String(mid ?? "").replace(/\D/g, "");
  return d.length >= 4 ? `•••${d.slice(-4)}` : "—";
};
const fmtChicago = (iso: any) => {
  if (!iso) return "—";
  const t = Date.parse(iso);
  return Number.isNaN(t)
    ? String(iso)
    : new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Chicago",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }).format(new Date(t));
};
const daysUntil = (iso: any) => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : Math.ceil((t - Date.now()) / 86400000);
};
const PA_LABELS: Record<string, string> = {
  pa_number: "Authorization #",
  pa_status: "PA status",
  pa_submitted_date: "Submitted",
  pa_approved_date: "Approved",
  pa_effective_date: "Effective",
  pa_expiry_date: "Expires",
  pa_approved_units: "Approved units/wk",
  pa_approved_hours: "Approved hrs/wk",
  medicaid_id: "Medicaid ID",
  insurance_271_status: "Eligibility (271)",
  f2f_status: "Face-to-face",
  roi_status: "Release of information",
  weekly_hours: "Assessed hrs/wk",
  weekly_units: "Assessed units/wk",
  assigned_rn: "Assigned RN",
  created_at: "Received",
  stage: "Stage",
};

async function fetchRows(url: string, key: string): Promise<Row[]> {
  if (url === "/api/referrals") {
    const d = await api.listReferrals();
    return d.referrals ?? [];
  }
  if (url === "/api/ehr/clients") {
    const d = await api.getEhrClients();
    return d.clients ?? [];
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  const d = await r.json();
  return Array.isArray(d) ? d : (d[key] ?? d.items ?? []);
}

export function PriorAuthorizationView() {
  const [rows, setRows] = useState<Row[]>([]);
  const [sel, setSel] = useState<Row | null>(null);
  const [filter, setFilter] = useState("needs");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("expiry");
  const [paForm, setPaForm] = useState<Row>({});
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  const load = () => {
    setLoading(true);
    fetchRows("/api/referrals", "referrals")
      .then((r) => {
        setRows(r);
        setErr("");
      })
      .catch((e) => setErr(String(e)))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (sel) {
      setPaForm({
        pa_number: sel.pa_number ?? "",
        pa_status: sel.pa_status ?? "",
        pa_submitted_date: sel.pa_submitted_date ?? "",
        pa_approved_date: sel.pa_approved_date ?? "",
        pa_effective_date: sel.pa_effective_date ?? "",
        pa_expiry_date: sel.pa_expiry_date ?? "",
        pa_approved_units: sel.pa_approved_units ?? "",
        pa_approved_hours: sel.pa_approved_hours ?? "",
      });
    }
    setSaveMsg("");
  }, [sel?.id]);

  const expiryDays = (r: Row) => daysUntil(r.pa_expiry_date);
  const needsAction = (r: Row) =>
    r.stage === "pa_compile" ||
    (r.stage === "pa_approved" && (!r.pa_number || !r.pa_expiry_date || !r.pa_approved_units || (expiryDays(r) ?? 999) <= 45));

  const shown = useMemo(() => {
    let out = rows.filter(
      (r) =>
        (filter === "all" ? true : filter === "needs" ? needsAction(r) : r.stage === filter) &&
        (!q || [r.name, r.medicaid_id, r.pa_number, r.assigned_rn].filter(Boolean).some((v) => String(v).toLowerCase().includes(q.toLowerCase()))),
    );
    out = [...out].sort((a, b) =>
      sort === "name"
        ? String(a.name ?? "").localeCompare(String(b.name ?? ""))
        : sort === "oldest"
          ? String(a.created_at ?? "").localeCompare(String(b.created_at ?? ""))
          : (expiryDays(a) ?? 9999) - (expiryDays(b) ?? 9999),
    );
    return out;
  }, [rows, filter, q, sort]);

  const counts = {
    needs: rows.filter(needsAction).length,
    compile: rows.filter((r) => r.stage === "pa_compile").length,
    approved: rows.filter((r) => r.stage === "pa_approved").length,
    total: rows.length,
  };
  const other = counts.total - counts.compile - counts.approved;

  const savePa = async () => {
    if (!sel) return;
    setSaving(true);
    setSaveMsg("");
    const payload: Row = {};
    for (const [k, v] of Object.entries(paForm)) {
      if (v !== "" && v !== null) payload[k] = k === "pa_approved_units" || k === "pa_approved_hours" ? Number(v) : v;
    }
    try {
      const r = await fetch(`/api/referrals/${encodeURIComponent(sel.id)}/pa-record`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(typeof d?.detail === "string" ? d.detail : `HTTP ${r.status}`);
      setSel(d.referral);
      setSaveMsg("PA record saved.");
      load();
    } catch (e: any) {
      setSaveMsg(`Could not save: ${e?.message ?? e}`);
    } finally {
      setSaving(false);
    }
  };

  const expiryBadge = (r: Row) => {
    const d = expiryDays(r);
    if (r.stage !== "pa_approved") return null;
    if (!r.pa_expiry_date) return <StatusPill tone="warning">Expiry not recorded</StatusPill>;
    if (d !== null && d < 0) return <StatusPill tone="danger">PA expired {-d}d ago</StatusPill>;
    if (d !== null && d <= 45) return <StatusPill tone="warning">Expires in {d}d</StatusPill>;
    return <StatusPill tone="success">Expires {r.pa_expiry_date}</StatusPill>;
  };

  return (
    <Shell
      eyebrow="Prior Authorization"
      title="Prior Authorization Queue"
      sub="ForwardHealth PA compile, submission readiness, and approval tracking."
    >
      {err && <ErrorBanner message={`Could not load referrals: ${err}`} onRetry={load} busy={loading} />}
      {loading && rows.length === 0 ? (
        <LoadingSkeleton variant="cards" count={4} />
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-4">
          {[
            ["Needs action", counts.needs, "needs"],
            ["PA compile", counts.compile, "pa_compile"],
            ["PA approved", counts.approved, "pa_approved"],
            ["All referrals", counts.total, "all"],
          ].map(([l, v, f]: any) => (
            <button
              key={l}
              type="button"
              className={card}
              style={filter === f ? { borderColor: "var(--pca-accent)", boxShadow: "0 0 0 2px var(--pca-accent-soft)" } : undefined}
              onClick={() => setFilter(f)}
            >
              <div className="text-xs font-medium" style={{ color: "var(--pca-subtle)" }}>{l}</div>
              <div className="mt-1 text-3xl font-semibold tabular-nums" style={{ color: "var(--pca-ink)" }}>{v}</div>
              <div className="mt-1 text-[11px] font-semibold" style={{ color: "var(--pca-accent)" }}>Filter queue →</div>
            </button>
          ))}
        </div>
      )}

      <p className="text-[11px]" style={{ color: "var(--pca-subtle)" }}>
        Count check: {counts.compile} compiling + {counts.approved} approved + {other} earlier in pipeline = {counts.total} total.
      </p>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: "var(--pca-subtle)" }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, MID, auth #, RN" className="pca-input !w-60 !pl-9" />
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className="pca-input !w-auto">
          <option value="expiry">PA expiry soonest</option>
          <option value="oldest">Oldest referral</option>
          <option value="name">Name</option>
        </select>
        <button type="button" className={btn} style={btnStyle} onClick={load}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
        <NavButtons items={[["pa-copilot", "PA Copilot"], ["forms", "Forms & PA packet"], ["referral-intake", "Referral & Intake"], ["pcst", "PCST scoring"]]} />
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
          PA Queue ({shown.length} of {rows.length})
        </h2>
        {!loading && shown.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="h-5 w-5" />}
            title="Nothing needs PA action right now"
            description="Switch to All referrals or clear your search filter."
          />
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((r) => (
              <button key={r.id} type="button" className={card} onClick={() => setSel(r)}>
                <div className="flex justify-between gap-2">
                  <span className="font-semibold" style={{ color: "var(--pca-ink)" }}>{r.name ?? "Unnamed referral"}</span>
                  <StatusPill tone="warning">{humanize(r.stage)}</StatusPill>
                </div>
                <p className="mt-1 text-[11px]" style={{ color: "var(--pca-subtle)" }}>
                  MID {maskMid(r.medicaid_id)} · Received {fmtChicago(r.created_at)}
                </p>
                <p className="mt-2 text-xs" style={{ color: "var(--pca-muted)" }}>
                  {r.pa_approved_units
                    ? `Approved ${r.pa_approved_units} units/wk${r.pa_approved_hours ? ` (${r.pa_approved_hours} hrs)` : ""}`
                    : r.weekly_hours
                      ? `Assessed ${r.weekly_hours} hrs/wk · ${r.weekly_units ?? "—"} T1019 units`
                      : "Hours/units not scored yet"}{" "}
                  · RN {r.assigned_rn ?? "unassigned"}
                </p>
                <p className="mt-1 text-[11px]" style={{ color: "var(--pca-subtle)" }}>
                  Auth #: {r.pa_number ?? "not recorded"} · 271: {humanize(r.insurance_271_status)} · F2F: {humanize(r.f2f_status)}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">{expiryBadge(r)}</div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold" style={{ color: "var(--pca-accent)" }}>
                  Open PA drawer <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <SlideOverDrawer
        open={Boolean(sel)}
        onClose={() => setSel(null)}
        eyebrow="Prior Authorization Record"
        title={sel?.name ?? "Prior authorization"}
        subtitle={sel ? `MID ${maskMid(sel.medicaid_id)} · Stage: ${humanize(sel.stage)}` : undefined}
        size="md"
        badge={sel ? expiryBadge(sel) : undefined}
        footer={
          sel && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void savePa()}
              className="rounded-full px-5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              {saving ? "Saving…" : "Save PA Record"}
            </button>
          )
        }
      >
        {sel && (
          <div className="space-y-5">
            <div>
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--pca-subtle)" }}>
                Authorization Details
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                {([
                  ["pa_number", "Authorization #", "text"],
                  ["pa_status", "PA status", "text"],
                  ["pa_submitted_date", "Submitted", "date"],
                  ["pa_approved_date", "Approved", "date"],
                  ["pa_effective_date", "Effective", "date"],
                  ["pa_expiry_date", "Expires", "date"],
                  ["pa_approved_units", "Approved units/wk", "number"],
                  ["pa_approved_hours", "Approved hrs/wk", "number"],
                ] as const).map(([k, l, t]) => (
                  <label key={k} className="block">
                    <span className="mb-1 block text-[11px] font-medium" style={{ color: "var(--pca-muted)" }}>{l}</span>
                    <input
                      type={t}
                      value={paForm[k] ?? ""}
                      onChange={(e) => setPaForm({ ...paForm, [k]: e.target.value })}
                      className="pca-input"
                    />
                  </label>
                ))}
              </div>
              {saveMsg && (
                <p role="status" className="mt-2.5 text-xs font-medium" style={{ color: "var(--pca-teal)" }}>
                  {saveMsg}
                </p>
              )}
            </div>
            <div>
              <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--pca-subtle)" }}>
                Referral Facts
              </h3>
              <Facts row={sel} />
            </div>
            <NavButtons items={[["pa-copilot", "Draft with PA Copilot"], ["forms", "Forms & PA"], ["pcst", "Review PCST"], ["referral-intake", "Intake"]]} />
          </div>
        )}
      </SlideOverDrawer>
    </Shell>
  );
}

export function SixtyDayView() {
  const setActiveView = useAgencyStore((s) => s.setActiveView);
  const [clients, setClients] = useState<Row[]>([]);
  const [refs, setRefs] = useState<Row[]>([]);
  const [sel, setSel] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [rescueOpen, setRescueOpen] = useState(false);
  const [view, setView] = useState<"cards" | "list" | "timeline">(() => {
    try {
      return (localStorage.getItem("pca-60day-view") as any) || "cards";
    } catch {
      return "cards";
    }
  });
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");

  const load = () => {
    setLoading(true);
    setErr("");
    Promise.all([
      fetchRows("/api/ehr/clients", "clients"),
      fetchRows("/api/referrals", "referrals"),
    ])
      .then(([c, r]) => {
        setClients(c);
        setRefs(r);
      })
      .catch((e) => setErr(String(e)))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("pca-60day-view", view);
    } catch { /* ignore */ }
  }, [view]);

  const refFor = (c: Row) => refForClient(refs, c);
  const enriched = useMemo(
    () =>
      clients
        .map((c) => ({ c, ref: refFor(c), t: buildTimeline(c, refFor(c)) }))
        .sort((a, b) => (a.t.nextCycle.date?.getTime() ?? 0) - (b.t.nextCycle.date?.getTime() ?? 0)),
    [clients, refs],
  );
  const bucket = (e: (typeof enriched)[number]) => {
    const d = daysTo(e.t.nextCycle.date);
    return d !== null && d < 0 ? "overdue" : d !== null && d <= 14 ? "due14" : "upcoming";
  };
  const paSoon = (e: (typeof enriched)[number]) => {
    const d = daysTo(e.t.paExpiry);
    return d !== null && d <= 45;
  };
  const lockoutRisk = enriched.filter((e) => {
    const d = daysTo(e.t.nextCycle.date);
    return d !== null && d <= 7;
  });

  const counts = {
    all: enriched.length,
    overdue: enriched.filter((e) => bucket(e) === "overdue").length,
    due14: enriched.filter((e) => bucket(e) === "due14").length,
    pa: enriched.filter(paSoon).length,
  };
  const shown = enriched.filter(
    (e) =>
      (filter === "all" || (filter === "pa" ? paSoon(e) : bucket(e) === filter)) &&
      (!q || JSON.stringify(e.c).toLowerCase().includes(q.toLowerCase())),
  );
  const toneColor = (d: number | null) =>
    d === null ? "var(--pca-muted)" : d < 0 ? "var(--pca-danger)" : d <= 14 ? "var(--pca-warning)" : "var(--pca-success)";
  const dueLabel = (e: (typeof enriched)[number]) => {
    const d = daysTo(e.t.nextCycle.date);
    return `${e.t.nextCycle.label.split(" recert")[0]} due ${fmtD(e.t.nextCycle.date)}${d === null ? "" : d < 0 ? ` · ${-d}d overdue` : ` · ${d}d left`}`;
  };

  return (
    <Shell
      eyebrow="DHS 105.17"
      title="60-Day Recerts & Supervisory Visits"
      sub="Every client clock in one timeline: intake → IA → CMS-485 → PA → 60-day cycles → PA expiry."
    >
      {err && <ErrorBanner message={`Could not load clients: ${err}`} onRetry={load} busy={loading} />}

      {/* Day-61 Recoupment Lockout Rescue Banner */}
      {lockoutRisk.length > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
          style={{
            backgroundColor: "var(--pca-danger-soft)",
            borderColor: "rgba(220,38,38,0.28)",
          }}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" style={{ color: "var(--pca-danger)" }} />
            <div>
              <p className="text-sm font-semibold" style={{ color: "var(--pca-danger)" }}>
                Day-61 Recoupment Lockout Watch — {lockoutRisk.length} client{lockoutRisk.length === 1 ? "" : "s"} overdue or ≤7 days
              </p>
              <p className="mt-0.5 text-xs" style={{ color: "var(--pca-muted)" }}>
                Open the rescue drawer to prioritize RN supervisory encounters and protect billing eligibility.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRescueOpen(true)}
            className="rounded-full px-4 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--pca-danger)" }}
          >
            Open Rescue Queue
          </button>
        </div>
      )}

      {loading && clients.length === 0 ? (
        <LoadingSkeleton variant="cards" count={4} />
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-4">
          {[
            ["All clients", counts.all, "all"],
            ["Overdue", counts.overdue, "overdue"],
            ["Due ≤14 days", counts.due14, "due14"],
            ["PA expiring ≤45d", counts.pa, "pa"],
          ].map(([l, v, f]: any) => (
            <button
              key={l}
              type="button"
              className={card}
              style={filter === f ? { borderColor: "var(--pca-accent)", boxShadow: "0 0 0 2px var(--pca-accent-soft)" } : undefined}
              onClick={() => setFilter(f)}
            >
              <div className="text-xs font-medium" style={{ color: "var(--pca-subtle)" }}>{l}</div>
              <div className="mt-1 text-3xl font-semibold tabular-nums" style={{ color: "var(--pca-ink)" }}>{v}</div>
              <div className="mt-1 text-[11px] font-semibold" style={{ color: "var(--pca-accent)" }}>Filter →</div>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <div
          className="inline-flex rounded-full border p-1"
          style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
        >
          {([
            ["cards", "Cards", LayoutGrid],
            ["list", "List", List],
            ["timeline", "Timeline", Milestone],
          ] as const).map(([v, label, Icon]) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all"
              style={
                view === v
                  ? { backgroundColor: "var(--pca-surface)", color: "var(--pca-ink)", boxShadow: "var(--pca-shadow-sm)" }
                  : { color: "var(--pca-muted)" }
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: "var(--pca-subtle)" }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client / RN / payer" className="pca-input !w-56 !pl-9" />
        </div>
        <button type="button" className={btn} style={btnStyle} onClick={load}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
        <NavButtons items={[["calendar", "RN Calendar"], ["assessments", "Assessments"], ["ehr", "Clients"], ["submitted-pas", "Submitted PAs"]]} />
      </div>

      {!loading && shown.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-5 w-5" />}
          title="No clients match this filter"
          description="Try switching back to All clients or clearing your search."
        />
      ) : view === "cards" ? (
        <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((e) => {
            const d = daysTo(e.t.nextCycle.date);
            const pd = daysTo(e.t.paExpiry);
            return (
              <button key={e.c.id} type="button" className={card} onClick={() => setSel(e.c)}>
                <div className="flex justify-between gap-2">
                  <span className="font-semibold" style={{ color: "var(--pca-ink)" }}>{e.c.name ?? e.c.full_name}</span>
                  <CalendarClock className="h-4 w-4 shrink-0" style={{ color: "var(--pca-accent)" }} />
                </div>
                <p className="mt-2 text-xs font-semibold" style={{ color: toneColor(d) }}>
                  {dueLabel(e)}
                  {e.t.nextCycle.seeded && (
                    <span className="ml-1.5 rounded-full px-1.5 py-0.5 text-[9px] uppercase" style={{ backgroundColor: "var(--pca-warning-soft)", color: "var(--pca-warning)" }}>
                      seeded
                    </span>
                  )}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: "var(--pca-inset)" }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, Math.max(4, 100 - ((d ?? 60) / 60) * 100))}%`,
                      backgroundColor: toneColor(d),
                    }}
                  />
                </div>
                <p className="mt-2 text-xs" style={{ color: "var(--pca-muted)" }}>
                  PA expires {fmtD(e.t.paExpiry)}{pd !== null ? ` · ${pd < 0 ? `${-pd}d ago` : `${pd}d left`}` : ""}
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold" style={{ color: "var(--pca-accent)" }}>
                  Client timeline <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      ) : view === "list" ? (
        <div className="pca-surface overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b" style={{ borderColor: "var(--pca-border)", backgroundColor: "var(--pca-inset)", color: "var(--pca-subtle)" }}>
              <tr>
                {["Client", "Next 60-day", "Days", "PA expires", "PA days", "RN", "Payer", ""].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--pca-border)" }}>
              {shown.map((e) => {
                const d = daysTo(e.t.nextCycle.date);
                const pd = daysTo(e.t.paExpiry);
                return (
                  <tr
                    key={e.c.id}
                    tabIndex={0}
                    onClick={() => setSel(e.c)}
                    onKeyDown={(ev) => ev.key === "Enter" && setSel(e.c)}
                    className="cursor-pointer transition-colors hover:bg-[var(--pca-hover)]"
                  >
                    <td className="px-4 py-3 font-semibold" style={{ color: "var(--pca-ink)" }}>{e.c.name ?? e.c.full_name}</td>
                    <td className="px-4 py-3" style={{ color: "var(--pca-muted)" }}>{fmtD(e.t.nextCycle.date)}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums" style={{ color: toneColor(d) }}>{d === null ? "—" : d < 0 ? `${-d} overdue` : d}</td>
                    <td className="px-4 py-3" style={{ color: "var(--pca-muted)" }}>{fmtD(e.t.paExpiry)}</td>
                    <td className="px-4 py-3 font-medium tabular-nums" style={{ color: toneColor(pd) }}>{pd === null ? "—" : pd < 0 ? `${-pd} ago` : pd}</td>
                    <td className="px-4 py-3" style={{ color: "var(--pca-muted)" }}>{e.c.assigned_rn ?? "—"}</td>
                    <td className="max-w-[180px] truncate px-4 py-3" style={{ color: "var(--pca-muted)" }}>{e.c.payer_name ?? "—"}</td>
                    <td className="px-4 py-3 font-semibold" style={{ color: "var(--pca-accent)" }}>Timeline →</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((e) => {
            const start = e.t.miles[0]?.date?.getTime() ?? Date.now();
            const end = e.t.paExpiry.getTime();
            const pos = (d: Date | null) => (d ? Math.min(100, Math.max(0, ((d.getTime() - start) / Math.max(1, end - start)) * 100)) : 0);
            return (
              <button key={e.c.id} type="button" className={`${card} w-full`} onClick={() => setSel(e.c)}>
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-semibold" style={{ color: "var(--pca-ink)" }}>{e.c.name ?? e.c.full_name}</span>
                  <span className="text-xs font-semibold" style={{ color: toneColor(daysTo(e.t.nextCycle.date)) }}>
                    {dueLabel(e)} · PA expires {fmtD(e.t.paExpiry)}
                  </span>
                </div>
                <div className="relative mx-2 mb-1 mt-6 h-1.5 rounded-full" style={{ backgroundColor: "var(--pca-inset)" }}>
                  <div className="absolute -top-1 h-3.5 w-0.5 rounded-full" style={{ left: `${pos(new Date())}%`, backgroundColor: "var(--pca-ink)" }} title="Today" />
                  {e.t.miles.map((m, i) => (
                    <span
                      key={i}
                      title={`${m.label} · ${fmtD(m.date)}${m.seeded ? " (seeded)" : ""}`}
                      className="absolute -top-[4px] h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2"
                      style={{
                        left: `${pos(m.date)}%`,
                        borderColor: "var(--pca-surface)",
                        backgroundColor:
                          m.kind === "expiry"
                            ? "var(--pca-danger)"
                            : m.kind === "cycle"
                              ? "var(--pca-warning)"
                              : m.date && m.date.getTime() < Date.now()
                                ? "var(--pca-success)"
                                : "var(--pca-subtle)",
                      }}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-[10px]" style={{ color: "var(--pca-subtle)" }}>
                  <span>Intake {fmtD(e.t.miles[0]?.date ?? null)}</span>
                  <span>Today</span>
                  <span>PA expiry {fmtD(e.t.paExpiry)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Client Timeline Slide-Out Drawer */}
      <SlideOverDrawer
        open={Boolean(sel)}
        onClose={() => setSel(null)}
        eyebrow="60-Day Client Timeline"
        title={sel?.name ?? sel?.full_name ?? "Client"}
        subtitle="Milestone history from intake to PA expiry"
        size="md"
      >
        {sel && (() => {
          const e = enriched.find((x) => x.c.id === sel.id);
          if (!e) return null;
          return (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}>
                  <div style={{ color: "var(--pca-subtle)" }}>Next 60-day</div>
                  <div className="mt-1 font-semibold" style={{ color: toneColor(daysTo(e.t.nextCycle.date)) }}>{fmtD(e.t.nextCycle.date)}</div>
                </div>
                <div className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}>
                  <div style={{ color: "var(--pca-subtle)" }}>PA expires</div>
                  <div className="mt-1 font-semibold" style={{ color: toneColor(daysTo(e.t.paExpiry)) }}>{fmtD(e.t.paExpiry)}</div>
                </div>
              </div>
              <ol className="relative space-y-4 border-l pl-5" style={{ borderColor: "var(--pca-border-strong)" }}>
                {e.t.miles.map((m, i) => {
                  const past = m.date && m.date.getTime() < Date.now();
                  return (
                    <li key={i} className="relative">
                      <span className="absolute -left-[27px] top-0.5 rounded-full" style={{ backgroundColor: "var(--pca-surface)" }}>
                        {past ? (
                          <CheckCircle2 className="h-4 w-4" style={{ color: "var(--pca-success)" }} />
                        ) : (
                          <Circle className="h-4 w-4" style={{ color: m.kind === "expiry" ? "var(--pca-danger)" : "var(--pca-warning)" }} />
                        )}
                      </span>
                      <div className="text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
                        {m.label}
                        {m.seeded && (
                          <span className="ml-2 rounded-full px-1.5 py-0.5 text-[9px] uppercase" style={{ backgroundColor: "var(--pca-warning-soft)", color: "var(--pca-warning)" }}>
                            seeded
                          </span>
                        )}
                      </div>
                      <div className="text-xs" style={{ color: "var(--pca-muted)" }}>
                        {fmtD(m.date)}{m.detail ? ` · ${m.detail}` : ""}
                      </div>
                    </li>
                  );
                })}
              </ol>
              <p className="text-[11px] leading-relaxed" style={{ color: "var(--pca-subtle)" }}>
                Seeded milestones derive from F2F date ({fmtD(parseD(sel.f2f_date))}) until actual dates are recorded.
              </p>
              <NavButtons items={[["calendar", "Schedule RN visit"], ["assessments", "Assessments"], ["ehr", "Client chart"], ["submitted-pas", "Submitted PAs"], ["pcst", "PCST"]]} />
            </div>
          );
        })()}
      </SlideOverDrawer>

      {/* Day-61 Recoupment Lockout Rescue Slide-Out Drawer */}
      <SlideOverDrawer
        open={rescueOpen}
        onClose={() => setRescueOpen(false)}
        eyebrow="Day-61 Recoupment Lockout Rescue"
        title="Immediate Supervisory Priorities"
        subtitle="Clients who are overdue or within 7 days of the 60-day DHS 105.17 mark."
        badge={<StatusPill tone="danger" dot>{lockoutRisk.length} at risk</StatusPill>}
        size="md"
      >
        <div className="space-y-3">
          {lockoutRisk.map((e) => {
            const d = daysTo(e.t.nextCycle.date);
            return (
              <div key={e.c.id} className="rounded-2xl border p-4" style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>{e.c.name ?? e.c.full_name}</p>
                    <p className="mt-0.5 text-xs" style={{ color: "var(--pca-muted)" }}>
                      Due {fmtD(e.t.nextCycle.date)} · RN {e.c.assigned_rn ?? "unassigned"}
                    </p>
                  </div>
                  <StatusPill tone={d !== null && d < 0 ? "danger" : "warning"}>
                    {d !== null && d < 0 ? `${-d}d overdue` : `${d}d left`}
                  </StatusPill>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => { setRescueOpen(false); setActiveView("calendar"); }}
                    className="rounded-full px-3 py-1.5 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: "var(--pca-accent)" }}
                  >
                    Schedule RN Visit
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRescueOpen(false); setActiveView("assessments"); }}
                    className="rounded-full border px-3 py-1.5 text-[11px] font-semibold"
                    style={btnStyle}
                  >
                    Open Assessment
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </SlideOverDrawer>
    </Shell>
  );
}

export function ModuleIntro() {
  return (
    <div className="mx-auto max-w-[1440px] px-5 pt-5 lg:px-8">
      <span className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: "var(--pca-accent)" }}>
        PCST · Form F-11133
      </span>
      <h1 className="mt-0.5 flex items-center gap-2 text-2xl font-semibold tracking-tight" style={{ color: "var(--pca-ink)" }}>
        <FileText className="h-5 w-5" style={{ color: "var(--pca-accent)" }} />
        Personal Care Screening Tool (PCST)
      </h1>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--pca-muted)" }}>
        <ShieldCheck className="h-3.5 w-3.5" style={{ color: "var(--pca-teal)" }} />
        <span>ADL scoring → T1019 hours/units → CMS-485, PCST &amp; PA/RF auto-fill.</span>
        <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--pca-accent)" }} />
        <span>Use PA Copilot for justification drafting.</span>
      </p>
    </div>
  );
}
