import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Plus,
  RefreshCw,
  Search,
  Target,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  ModalDialog,
  PageHeader,
  SlideOverDrawer,
  StatusPill,
} from "@/components/ui/ClinicalStates";
import { api } from "@/lib/api";
import { useAgencyStore } from "@/store/agencyStore";

interface GoalItem {
  id?: string;
  domain: string;
  objective: string;
  baseline_pct: number;
  current_pct: number;
  target_pct: number;
  status: string;
}

interface AssessmentItem {
  id: string;
  client_id: string;
  client_name: string;
  type: string;
  assessor_name: string;
  date_conducted: string;
  next_due_date: string;
  days_remaining: number;
  is_overdue: boolean;
  status: string;
  goals?: GoalItem[];
}

interface GoalBankItem {
  id: string;
  category: string;
  title: string;
  description: string;
  suggested_mastery_pct: number;
}

export default function AssessmentsView() {
  const { dashboard, openClientEhr, pushToast } = useAgencyStore();
  const [tab, setTab] = useState<"assessments" | "goals">("assessments");
  const [assessments, setAssessments] = useState<AssessmentItem[]>([]);
  const [goalBanks, setGoalBanks] = useState<GoalBankItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  // Slide-over drawer for inspecting an assessment & its goals
  const [selected, setSelected] = useState<AssessmentItem | null>(null);

  // Modal pop-up for creating a new clinical assessment
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    client_id: "c-arthur",
    client_name: "Arthur Kowalski",
    assessment_type: "Comprehensive Clinical Reassessment (60-Day)",
    assessor_name: "Rachel Vance, RN",
    date_conducted: new Date().toISOString().slice(0, 10),
  });
  const [draftGoals, setDraftGoals] = useState<GoalItem[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [asmRes, gbRes] = await Promise.all([
        api.listAssessments(),
        api.listGoalBanks(),
      ]);
      setAssessments((asmRes.assessments ?? []) as AssessmentItem[]);
      setGoalBanks((gbRes.goal_banks ?? []) as GoalBankItem[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const categories = useMemo(
    () => ["ALL", ...Array.from(new Set(goalBanks.map((g) => g.category)))],
    [goalBanks],
  );

  const filteredAssessments = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return assessments;
    return assessments.filter(
      (a) =>
        a.client_name.toLowerCase().includes(q) ||
        a.type.toLowerCase().includes(q) ||
        a.assessor_name.toLowerCase().includes(q),
    );
  }, [assessments, query]);

  const filteredGoals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return goalBanks.filter(
      (g) =>
        (categoryFilter === "ALL" || g.category === categoryFilter) &&
        (!q ||
          g.title.toLowerCase().includes(q) ||
          g.description.toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q)),
    );
  }, [goalBanks, categoryFilter, query]);

  const overdueCount = assessments.filter((a) => a.is_overdue).length;
  const activeClocks = assessments.filter((a) => a.days_remaining > 0 && !a.is_overdue).length;

  function addGoalFromBank(g: GoalBankItem) {
    setDraftGoals((prev) => [
      ...prev,
      {
        id: `draft-${Date.now()}-${prev.length}`,
        domain: g.category,
        objective: `${g.title}: ${g.description}`,
        baseline_pct: 25,
        current_pct: 25,
        target_pct: g.suggested_mastery_pct,
        status: "IN_PROGRESS",
      },
    ]);
    pushToast(`Added "${g.title}" to new assessment draft`, "info");
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!form.client_name.trim()) return;
    setSaving(true);
    try {
      const res = await api.createAssessment({
        client_id: form.client_id,
        client_name: form.client_name.trim(),
        assessment_type: form.assessment_type,
        assessor_name: form.assessor_name,
        date_conducted: form.date_conducted,
        goals: draftGoals,
      });
      pushToast(res.message || "Clinical assessment created.", "success");
      setCreateOpen(false);
      setDraftGoals([]);
      await loadAll();
    } catch (err) {
      pushToast(`Could not create assessment: ${err instanceof Error ? err.message : String(err)}`, "error");
    } finally {
      setSaving(false);
    }
  }

  const clientOptions = dashboard?.new_clients ?? [];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 p-5 lg:p-8">
      <PageHeader
        eyebrow="Clinical Assessments · Goal Banks"
        title="Assessments & 60-Day Reassessments"
        subtitle="Track comprehensive RN evaluations, standardized Short Term Objectives (STOs), and 60-day review clocks."
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors hover:bg-[var(--pca-hover)]"
              style={{
                backgroundColor: "var(--pca-surface)",
                borderColor: "var(--pca-border-strong)",
                color: "var(--pca-ink)",
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              <Plus className="h-3.5 w-3.5" />
              New Assessment
            </button>
          </>
        }
      />

      {error && <ErrorBanner message={`Failed to load assessments: ${error}`} onRetry={() => void loadAll()} busy={loading} />}

      {/* KPI Strip */}
      {loading && assessments.length === 0 ? (
        <LoadingSkeleton variant="cards" count={4} />
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: "Total Assessments", value: assessments.length, sub: "Recorded evaluations", icon: ClipboardList, tone: "info" as const },
            { label: "Active 60-Day Clocks", value: activeClocks, sub: "Within statutory window", icon: CalendarClock, tone: "success" as const },
            { label: "Overdue Reviews", value: overdueCount, sub: overdueCount ? "Immediate RN action" : "All on schedule", icon: Target, tone: overdueCount ? ("danger" as const) : ("neutral" as const) },
            { label: "Goal Bank Protocols", value: goalBanks.length, sub: "Standardized STO library", icon: BookOpen, tone: "info" as const },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="pca-surface rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium" style={{ color: "var(--pca-subtle)" }}>
                    {k.label}
                  </span>
                  <Icon className="h-4 w-4" style={{ color: "var(--pca-accent)" }} />
                </div>
                <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight" style={{ color: "var(--pca-ink)" }}>
                  {k.value}
                </p>
                <div className="mt-1.5">
                  <StatusPill tone={k.tone}>{k.sub}</StatusPill>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          className="inline-flex items-center rounded-full border p-1"
          style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "assessments"}
            onClick={() => setTab("assessments")}
            className="rounded-full px-4 py-1.5 text-xs font-semibold transition-all"
            style={
              tab === "assessments"
                ? { backgroundColor: "var(--pca-surface)", color: "var(--pca-ink)", boxShadow: "var(--pca-shadow-sm)" }
                : { color: "var(--pca-muted)" }
            }
          >
            Assessments ({assessments.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "goals"}
            onClick={() => setTab("goals")}
            className="rounded-full px-4 py-1.5 text-xs font-semibold transition-all"
            style={
              tab === "goals"
                ? { backgroundColor: "var(--pca-surface)", color: "var(--pca-ink)", boxShadow: "var(--pca-shadow-sm)" }
                : { color: "var(--pca-muted)" }
            }
          >
            Goal Bank Library ({goalBanks.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === "goals" && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter goal bank category"
              className="pca-input !w-auto"
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c === "ALL" ? "All categories" : c}</option>
              ))}
            </select>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: "var(--pca-subtle)" }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === "assessments" ? "Search client, type, RN…" : "Search goal protocols…"}
              className="pca-input !pl-9 sm:!w-64"
            />
          </div>
        </div>
      </div>

      {/* Main content */}
      {loading && assessments.length === 0 ? (
        <LoadingSkeleton variant="table" count={4} />
      ) : tab === "assessments" ? (
        filteredAssessments.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No assessments found"
            description="Adjust your search filter or create a new 60-day clinical assessment."
            action={
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="rounded-full px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: "var(--pca-accent)" }}
              >
                New Assessment
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredAssessments.map((asm) => {
              const goals = asm.goals ?? [];
              const avgPct = goals.length
                ? Math.round(goals.reduce((s, g) => s + (g.current_pct || 0), 0) / goals.length)
                : 0;
              return (
                <button
                  key={asm.id}
                  type="button"
                  onClick={() => setSelected(asm)}
                  className="pca-surface group flex flex-col rounded-2xl p-5 text-left transition-all hover:-translate-y-0.5"
                >
                  <div className="flex w-full items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium" style={{ color: "var(--pca-subtle)" }}>
                        {asm.id.toUpperCase()} · {asm.assessor_name}
                      </p>
                      <h3 className="mt-0.5 truncate text-base font-semibold" style={{ color: "var(--pca-ink)" }}>
                        {asm.client_name}
                      </h3>
                      <p className="mt-0.5 truncate text-xs" style={{ color: "var(--pca-muted)" }}>
                        {asm.type}
                      </p>
                    </div>
                    <StatusPill tone={asm.is_overdue ? "danger" : asm.status === "APPROVED" ? "success" : "info"} dot>
                      {asm.is_overdue ? "Overdue" : asm.status}
                    </StatusPill>
                  </div>

                  <div className="mt-4 grid w-full grid-cols-3 gap-2 rounded-xl p-3 text-xs" style={{ backgroundColor: "var(--pca-inset)" }}>
                    <div>
                      <span className="block text-[10px]" style={{ color: "var(--pca-subtle)" }}>Conducted</span>
                      <span className="font-mono font-medium" style={{ color: "var(--pca-ink)" }}>{asm.date_conducted}</span>
                    </div>
                    <div>
                      <span className="block text-[10px]" style={{ color: "var(--pca-subtle)" }}>Next Due</span>
                      <span className="font-mono font-medium" style={{ color: "var(--pca-ink)" }}>{asm.next_due_date}</span>
                    </div>
                    <div>
                      <span className="block text-[10px]" style={{ color: "var(--pca-subtle)" }}>Clock</span>
                      <span
                        className="font-mono font-semibold tabular-nums"
                        style={{ color: asm.is_overdue ? "var(--pca-danger)" : "var(--pca-teal)" }}
                      >
                        {asm.days_remaining}d left
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 w-full">
                    <div className="flex items-center justify-between text-xs">
                      <span style={{ color: "var(--pca-muted)" }}>{goals.length} Short Term Objective{goals.length === 1 ? "" : "s"}</span>
                      <span className="font-mono font-semibold tabular-nums" style={{ color: "var(--pca-ink)" }}>
                        {avgPct}% avg progress
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full" style={{ backgroundColor: "var(--pca-inset)" }}>
                      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, avgPct)}%`, backgroundColor: "var(--pca-teal)" }} />
                    </div>
                  </div>

                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold" style={{ color: "var(--pca-accent)" }}>
                    Open assessment drawer
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              );
            })}
          </div>
        )
      ) : filteredGoals.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No goal bank protocols match"
          description="Try clearing the search query or selecting a different category."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredGoals.map((g) => (
            <div key={g.id} className="pca-surface flex flex-col rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <StatusPill tone="info">{g.category}</StatusPill>
                <span className="font-mono text-[11px] font-semibold tabular-nums" style={{ color: "var(--pca-teal)" }}>
                  Target {g.suggested_mastery_pct}%
                </span>
              </div>
              <h3 className="mt-3 text-sm font-semibold" style={{ color: "var(--pca-ink)" }}>
                {g.title}
              </h3>
              <p className="mt-1.5 flex-1 text-xs leading-relaxed" style={{ color: "var(--pca-muted)" }}>
                {g.description}
              </p>
              <button
                type="button"
                onClick={() => {
                  addGoalFromBank(g);
                  setCreateOpen(true);
                }}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-full border py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--pca-hover)]"
                style={{ borderColor: "var(--pca-border-strong)", color: "var(--pca-accent)" }}
              >
                <Plus className="h-3.5 w-3.5" />
                Use in New Assessment
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Slide-Out Drawer: Assessment Detail & Goal Progress */}
      <SlideOverDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        eyebrow="Clinical Assessment"
        title={selected?.client_name ?? ""}
        subtitle={selected?.type}
        size="lg"
        badge={
          selected && (
            <StatusPill tone={selected.is_overdue ? "danger" : selected.status === "APPROVED" ? "success" : "info"} dot>
              {selected.status}
            </StatusPill>
          )
        }
        footer={
          selected && (
            <>
              <button
                type="button"
                onClick={() => {
                  const id = selected.client_id;
                  setSelected(null);
                  openClientEhr(id);
                }}
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white"
                style={{ backgroundColor: "var(--pca-accent)" }}
              >
                Open Client EHR
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          )
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Assessor", value: selected.assessor_name },
                { label: "Conducted", value: selected.date_conducted },
                { label: "Next 60-Day Due", value: selected.next_due_date },
                { label: "Days Remaining", value: `${selected.days_remaining}d` },
              ].map((cell) => (
                <div
                  key={cell.label}
                  className="rounded-xl border p-3"
                  style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}
                >
                  <p className="text-[10px] font-medium uppercase tracking-wider" style={{ color: "var(--pca-subtle)" }}>
                    {cell.label}
                  </p>
                  <p className="mt-1 truncate text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>
                    {cell.value}
                  </p>
                </div>
              ))}
            </div>

            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--pca-subtle)" }}>
                Short Term Objectives ({(selected.goals ?? []).length})
              </h3>
              {(selected.goals ?? []).length === 0 ? (
                <EmptyState
                  icon={<Target className="h-4 w-4" />}
                  title="No goals attached"
                  description="Attach protocols from the Goal Bank when recording future reassessments."
                />
              ) : (
                <div className="space-y-3">
                  {(selected.goals ?? []).map((g, i) => (
                    <div
                      key={g.id ?? i}
                      className="rounded-2xl border p-4"
                      style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border)" }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>
                          {g.domain}
                        </p>
                        <StatusPill tone={g.status === "MASTERED" ? "success" : "info"}>
                          {g.status === "MASTERED" && <CheckCircle2 className="h-3 w-3" />}
                          {g.status}
                        </StatusPill>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--pca-muted)" }}>
                        {g.objective}
                      </p>
                      <div className="mt-3 flex items-center gap-3 text-[11px] font-mono tabular-nums">
                        <span style={{ color: "var(--pca-subtle)" }}>Base {g.baseline_pct}%</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: "var(--pca-inset)" }}>
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, g.current_pct)}%`,
                              backgroundColor: g.status === "MASTERED" ? "var(--pca-success)" : "var(--pca-accent)",
                            }}
                          />
                        </div>
                        <span className="font-semibold" style={{ color: "var(--pca-ink)" }}>
                          {g.current_pct}% / {g.target_pct}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Window Pop-Up: Create New Assessment */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        eyebrow="New Evaluation"
        title="Record Clinical Assessment"
        subtitle="Automatically schedules the next 60-day DHS reassessment deadline."
        icon={<ClipboardList className="h-4 w-4" />}
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-full border px-4 py-2 text-xs font-medium transition-colors hover:bg-[var(--pca-hover)]"
              style={{ borderColor: "var(--pca-border-strong)", color: "var(--pca-ink)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="new-assessment-form"
              disabled={saving}
              className="rounded-full px-5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: "var(--pca-accent)" }}
            >
              {saving ? "Saving…" : "Save Assessment"}
            </button>
          </>
        }
      >
        <form id="new-assessment-form" onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: "var(--pca-muted)" }}>
                Client
              </label>
              {clientOptions.length > 0 ? (
                <select
                  className="pca-input"
                  value={form.client_id}
                  onChange={(e) => {
                    const hit = clientOptions.find((c) => c.id === e.target.value);
                    setForm((f) => ({
                      ...f,
                      client_id: e.target.value,
                      client_name: hit?.name ?? f.client_name,
                    }));
                  }}
                >
                  {clientOptions.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  className="pca-input"
                  value={form.client_name}
                  onChange={(e) => setForm((f) => ({ ...f, client_name: e.target.value }))}
                  required
                />
              )}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: "var(--pca-muted)" }}>
                Date Conducted
              </label>
              <input
                type="date"
                className="pca-input"
                value={form.date_conducted}
                onChange={(e) => setForm((f) => ({ ...f, date_conducted: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: "var(--pca-muted)" }}>
                Assessment Type
              </label>
              <select
                className="pca-input"
                value={form.assessment_type}
                onChange={(e) => setForm((f) => ({ ...f, assessment_type: e.target.value }))}
              >
                <option>Comprehensive Clinical Reassessment (60-Day)</option>
                <option>Wisconsin Title XIX Initial Bedside PCST (F-11133)</option>
                <option>Post-Discharge 30-Day Re-Evaluation</option>
                <option>Annual Plan of Care Review</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: "var(--pca-muted)" }}>
                Assessing RN
              </label>
              <input
                className="pca-input"
                value={form.assessor_name}
                onChange={(e) => setForm((f) => ({ ...f, assessor_name: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="rounded-2xl border p-4" style={{ backgroundColor: "var(--pca-inset)", borderColor: "var(--pca-border)" }}>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold" style={{ color: "var(--pca-ink)" }}>
                Attached Short Term Objectives ({draftGoals.length})
              </p>
              <span className="text-[11px]" style={{ color: "var(--pca-subtle)" }}>
                Quick-add from Goal Bank
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {goalBanks.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => addGoalFromBank(g)}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--pca-hover)]"
                  style={{
                    backgroundColor: "var(--pca-surface)",
                    borderColor: "var(--pca-border)",
                    color: "var(--pca-ink)",
                  }}
                >
                  <Plus className="h-3 w-3" style={{ color: "var(--pca-accent)" }} />
                  {g.title}
                </button>
              ))}
            </div>
            {draftGoals.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {draftGoals.map((dg, idx) => (
                  <li
                    key={dg.id ?? idx}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                    style={{ backgroundColor: "var(--pca-surface)", borderColor: "var(--pca-border)" }}
                  >
                    <span className="truncate" style={{ color: "var(--pca-ink)" }}>{dg.objective}</span>
                    <button
                      type="button"
                      onClick={() => setDraftGoals((prev) => prev.filter((_, i) => i !== idx))}
                      className="shrink-0 text-[11px] font-medium"
                      style={{ color: "var(--pca-danger)" }}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
