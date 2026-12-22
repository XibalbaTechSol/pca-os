# PCA OS UI wording & typography audit — 2026-12-22

## Principle
Short, descriptive nav (≤2 words where possible); full name in tooltip/widget/page
context. Technical surfaces stay technical: 837P/835, 270/271, T1019, PCST
(F-11133), CARC/RARC, EDI segments, IDs — never dumbed down.

## Nav renames (label → full name preserved)
Sections: Clinical & Care→Care, Communications→Messages,
Operations & Compliance→Operations.
Referral & Intake→Referrals · Prior Authorization→Prior Auth ·
60-Day Recerts & Supervisory→60-Day Recerts · ForwardHealth Eligibility→
Eligibility · Care Maximizer & 271→Care Maximizer · Client Roster→Clients ·
Care Plans & e-MAR→Care Plans · Nurse Rachel AI→Nurse Rachel ·
PCW Workforce CRM→PCW Workforce · Contacts Directory→Contacts ·
Nurse Visits Calendar→RN Calendar · Shift Scheduler & Payroll→Scheduling ·
Sandata EVV Console→EVV · Client & Field Portals→Portals ·
Agency Email→Email · HIPAA Fax Center→Fax · Agency VoIP Phone→Phone ·
Interoffice Team Chat→Team Chat · Agency Dashboard→Dashboard ·
Generative UI Studio→Generative UI · Integrity Protocol Pilot→Integrity Pilot ·
Cortex Telemetry→Cortex · 837P Billing & Claims→837P Billing ·
Incidents & Grievances→Incidents · Audit & DQA Compliance→Audit & DQA ·
Exclusions, RN & ROI→Compliance · Release of Information→Release of Info ·
e-Signature & PDFs→e-Sign & PDFs · System Admin & Logs→System Admin ·
Saved Artifacts→Artifacts · OpenUI Playground→Playground.
Kept as-is (already short/technical): PA Copilot, PCST (F-11133),
Submitted PAs, NPI Registry, ForwardHealth Forms, Forms Studio, Drive.

Dashboard cards: Generative OpenUI Stage→OpenUI, Auto-Fill Forms & Medical
Records→Auto-Fill & Records, Referrals & New Clients→Referrals,
Email & Fax Communications→Email & Fax, Recent EVV Exceptions→EVV Exceptions,
Prior Authorizations→Prior Auth, e-Signature Queue→e-Sign Queue,
"Module · X" widget prefix dropped (full module name instead).

## Overflow
Sidebar 264→232px (short labels make room); nav buttons min-w-0 + truncate +
left-align; tooltip shows full name; brand/dock already truncate;
"Switch App · Agency Desktop"→"Agency Desktop".
Remaining risk (not in this change): long table cells / drawer facts in
individual modules — audit per-module when touched; rule is truncate in
lists, wrap in detail, mono for IDs/codes, never shrink technical terms.

## Font (Settings, gear in sidebar dock)
Five options, persisted per device (localStorage `pca-font`):
Inter (default — dense UI, tabular figures), Public Sans (USWDS),
Source Sans 3, IBM Plex Sans, Atkinson Hyperlegible (max clarity).
Loaded via Google Fonts; system-ui fallback offline. Mono unchanged.

## Consistency rules going forward
1. Nav ≤2 words; full name in `full` field (navModules.ts is source of truth).
2. Page headers may use the full technical name; cards/buttons short verbs.
3. Status pills: plain state first (Paid/Denied/Hold), code second (CO-97).
4. One demo/mock banner per module; no per-row badges.
5. Numbers tabular; IDs/codes/EDI monospace; dates "Dec 22, 2026".
