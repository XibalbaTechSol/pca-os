// Single source of truth for client milestone dates: intake, IA/PCST, F2F,
// CMS-485, PA submitted/approved/expiry, and 60-day recert cycles.
// Used by the 60-Day module, the client chart timeline, and (via the same
// dates) the calendar 60-day layer — so every surface shows identical dates.
// Real recorded fields win; missing dates are seeded deterministically from
// the F2F anchor and labeled "seeded" — never presented as recorded fact.
export type Row = Record<string, any>;
export type Mile = { label: string; date: Date | null; seeded?: boolean; detail?: string; kind: "intake"|"ia"|"f2f"|"cms485"|"pa"|"cycle"|"expiry" };
export const DAY = 86400000;
export const parseD = (v: any): Date | null => { if (!v) return null; const t = Date.parse(String(v)); return Number.isNaN(t) ? null : new Date(t); };
export const addD = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
export const fmtD = (d: Date | null) => d ? d.toISOString().slice(0, 10) : "—";
export const daysTo = (d: Date | null) => d ? Math.ceil((d.getTime() - Date.now()) / DAY) : null;
export function ordinal(n: number) { return n + (["th","st","nd","rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] ?? "th"); }
export const refForClient = (refs: Row[], c: Row) =>
  refs.find(r => r.client_id === c.id) ?? refs.find(r => (r.name ?? "") === (c.name ?? c.full_name));

export function buildClientTimeline(c: Row, ref: Row | undefined) {
  const f2f = parseD(c.f2f_date);
  const anchor = f2f ?? parseD(c.created_at) ?? new Date();
  const stage = String(ref?.stage ?? "");
  const paApprovedReal = stage === "pa_approved";
  const intake = parseD(c.intake_date ?? ref?.intake_date ?? ref?.created_at) ?? addD(anchor, -21);
  const ia = parseD(c.initial_assessment_date ?? ref?.initial_assessment_date) ?? addD(anchor, -14);
  const cms = parseD(c.cms485_signed_date ?? c.cms_485_signed_date) ?? addD(anchor, 7);
  const paSub = parseD(c.pa_submitted_date ?? ref?.pa_submitted_date) ?? addD(anchor, 10);
  const paApp = parseD(c.pa_approved_date ?? ref?.pa_approved_date) ?? addD(anchor, 17);
  const paExpiry = parseD(c.pa_expiry_date ?? c.pa_expires_at ?? ref?.pa_expiry_date) ?? addD(paApp, 182);
  const explicitDue = parseD(c.next_60_day_due ?? c.sixty_day_due ?? c.recert_due_date ?? c.next_supervisory_visit ?? c.supervisory_due_date);
  const cycles: Mile[] = [];
  let n = 1, d = addD(paApp, 60);
  while (d.getTime() < Date.now() - 400 * DAY && n < 20) { d = addD(d, 60); n++; }
  for (let i = 0; i < 4; i++) {
    const cd = addD(d, i * 60);
    cycles.push({ label: `${ordinal(n + i)} 60-day recert / RN supervisory`, date: i === 0 && explicitDue ? explicitDue : cd, seeded: !(i === 0 && explicitDue), kind: "cycle",
      detail: cd.getTime() < Date.now() ? "Window passed — confirm visit documented" : "RN supervisory visit + recert readiness" });
  }
  const nextCycle = cycles.find(m => m.date && m.date.getTime() >= Date.now() - DAY) ?? cycles[cycles.length - 1];
  const miles: Mile[] = ([
    { label: "Referral / intake", date: intake, seeded: !parseD(c.intake_date ?? ref?.intake_date ?? ref?.created_at), kind: "intake", detail: c.referral_source ?? ref?.referral_source ? String(c.referral_source ?? ref?.referral_source) : undefined },
    { label: "Initial assessment (IA / PCST)", date: ia, seeded: !parseD(c.initial_assessment_date ?? ref?.initial_assessment_date), kind: "ia", detail: ref?.initial_assessment_date && !String(ref.initial_assessment_date).match(/^\d{4}/) ? String(ref.initial_assessment_date) : undefined },
    { label: "Face-to-face encounter", date: f2f ?? anchor, seeded: !f2f, kind: "f2f", detail: c.f2f_status ? String(c.f2f_status) : undefined },
    { label: "CMS-485 signed", date: cms, seeded: !parseD(c.cms485_signed_date ?? c.cms_485_signed_date), kind: "cms485", detail: "Plan of care certification" },
    { label: "PA submitted", date: paSub, seeded: !parseD(c.pa_submitted_date ?? ref?.pa_submitted_date), kind: "pa", detail: ref?.pa_number ? String(ref.pa_number) : undefined },
    { label: paApprovedReal ? "PA approved" : "PA approval (projected)", date: paApp, seeded: !parseD(c.pa_approved_date ?? ref?.pa_approved_date), kind: "pa", detail: ref?.pa_number ? String(ref.pa_number) : "No PA number on referral yet" },
    ...cycles,
    { label: "PA expires — renewal packet due before", date: paExpiry, seeded: !parseD(c.pa_expiry_date ?? c.pa_expires_at ?? ref?.pa_expiry_date), kind: "expiry", detail: "Start renewal ~30 days ahead" },
  ] as Mile[]).sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0));
  return { miles, nextCycle, paExpiry, paApprovedReal, stage };
}
