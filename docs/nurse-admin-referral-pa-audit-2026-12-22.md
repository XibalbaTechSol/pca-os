# Nurse-administrator audit — Referrals & Prior Auth (2026-12-22)
Lens: owner-operator RN running daily intake. WI DHS 105.17 / ForwardHealth PA.

## Fixed in this PR
1. **Dangerous pre-filled defaults removed** — referral DOB/phone/address/ICD/referrer/physician/emergency contact and IA ADL scores, vitals, meds, hazards were pre-populated with plausible fake data; one missed field = false clinical record / wrong PA. Now blank; F2F defaults "Not verified", intake cannot clear on assumed F2F.
2. **Referral validation + duplicate guard** — DOB required, a reachable phone required, MID/NPI must be 10 digits if entered, duplicate by MID or name+DOB warns and opens existing. Form resets after create (was retaining = duplicate-submit risk).
3. **Aging SLA** — referrals ≥3d amber, ≥7d red on cards; banner counts aging referrals and opens oldest first.
4. **IA completeness** — clinical narrative + safety hazards had state but *no input fields*; added. IA cannot complete without diagnosis, narrative, and scored hours >0.
5. **PA queue** — compile/approved KPI filters both filtered to same set (bug) fixed; search added; oldest-first sort; per-card blockers (eligibility/F2F/ROI/hours/RN) and drawer submission-readiness checklist.

## Prioritized backlog (not in PR)
P1: PA submitted/denied/appeal stages + PA number, submitted date, decision due, denial reason — today PA ends at compile/approved, no denial workflow.
P1: Owner + next-action due date per referral; task list "my follow-ups today" (call referrer, chase ROI/F2F signature).
P1: Referral source intake channels: fax/portal import, discharge date, requested start date, payer/MCO (My Choice/Inclusa/IRIS) vs FFS routing.
P2: Eligibility re-check date + coverage span; warn when 271 older than 30d at PA submit.
P2: Physician signature chase: CMS-485 sent/signed dates, days outstanding, fax-back tracking.
P2: Capacity check before admit: PCW availability by geography/hours vs requested schedule; decline/lost-reason stage for conversion reporting.
P2: Contact attempts log (date/method/outcome) — DHS surveyors ask how family/referrer were engaged.
P3: Conversion funnel + time-in-stage report by referral source; RN caseload balancing on assignment.
P3: Document checklist per referral with upload slots (discharge summary, med list, F2F note) tied to Drive folder.
