# Pilot UAT Checklist - Heritage Health Services

**Product:** pca-os (Personal Care Agency OS) - agency backend + agency console
**Pilot agency:** Heritage Health Services
**Purpose:** Confirm the pilot workflows are clinically correct, auditable and
safe before Heritage Health Services uses the system with real participants.

## Environment and prerequisites

| Item | Value |
|---|---|
| Environment | `https://________________` (pilot/staging, never production PHI) |
| Build / commit | `________________` |
| Backend version | `________________` (`GET /api/health`) |
| Database | MongoDB Atlas configured: yes / no |
| Test participants | Synthetic pilot records only (no real PHI) |
| Test accounts | ADMIN, RN_SUPERVISOR, BILLING, PCW, CLIENT_FAMILY |
| Tester(s) | `________________` |
| Date(s) | `________________` |

**Entry criteria:** build deployed, health endpoint `HEALTHY`, test accounts
provisioned, synthetic participants loaded, MongoDB reachable.

**Exit criteria:** every P0/P1 case Pass, all Fail/Blocked cases have a defect
id and an accepted disposition, sign-off completed.

**Evidence convention:** `UAT-<ID>-<short-description>.<png|json|txt|zip>`,
stored in the pilot evidence folder. Capture the request, the response, and the
relevant audit row for every case.

**Severity:** P0 = patient safety / PHI exposure / cannot use; P1 = major
workflow broken or un-auditable; P2 = workaround exists; P3 = cosmetic.

## 1. Intake and referral

| ID | Scenario | Expected result | Evidence to capture | Result | Notes |
|---|---|---|---|---|---|
| INT-01 | Create a referral for a synthetic participant (`POST /api/referrals`) | `201`, referral id returned, stage `referral`, visible in `GET /api/referrals` | Response JSON, list screenshot | | |
| INT-02 | Attach insurance and verify 271 eligibility (`POST /api/referrals/{id}/verify-271`) | Eligibility status recorded; raw X12 271 stored; failure is shown honestly (not a fake "eligible") | Response, raw 271 field | | |
| INT-03 | Complete intake (`POST /api/referrals/{id}/intake-complete`) | Stage advances, required fields validated, documents attached | Response, referral detail | | |
| INT-04 | Record the initial assessment (`POST /api/referrals/{id}/initial-assessment`) | Assessment saved, F2F status tracked, PA fields populated when present | Response, chart view | | |
| INT-05 | Move the referral through stages (`PUT /api/referrals/{id}/stage`) | Only valid transitions accepted; invalid transition rejected with a clear error | Both responses | | |
| INT-06 | Intake actions are audited | `GET /api/system/audit-logs` shows one entry per mutation with actor, action, resource, status code | Audit rows (JSON) | | |

## 2. Care plan and PCST

| ID | Scenario | Expected result | Evidence to capture | Result | Notes |
|---|---|---|---|---|---|
| CP-01 | Submit a PCST F-11133 screen (`POST /api/pcst`) | Weekly hours/units computed from ADL scores + MOTS, capped at 40 h; `sha256_seal` returned | Response JSON | | |
| CP-02 | Re-read the screen (`GET /api/pcst/{id}`) | Same scores, hours, units and seal as CP-01 | Detail JSON | | |
| CP-03 | Build/autofill the care plan and 485/PA packet | Care plan shows hours, units, ADLs/MOTs, supervising RN, effective date | Care plan detail, generated PDF | | |
| CP-04 | RN review and approval | Only an RN role can approve in the intended design; approval is recorded with name and timestamp | Approval record | | |
| CP-05 | Sealed forms appear in the forms list (`GET /api/forms`) | Record has status and `sha256_seal`; the seal changes when the content changes | Before/after list rows | | |

> Known review finding: server-side role checks are not yet enforced (see
> `docs/production/hipaa-rbac-review.md`). Record whether a non-RN account can
> approve a care plan - that is a P0 finding if it can.

## 3. EVV

| ID | Scenario | Expected result | Evidence to capture | Result | Notes |
|---|---|---|---|---|---|
| EVV-01 | PCW clocks in at the participant address (`POST /api/evv/clock-in`) | Shift created with six EVV elements, GPS captured, geofence `IN_GEOFENCE` | Response, shift row | | |
| EVV-02 | PCW clocks out (`POST /api/evv/clock-out`) | Duration and units computed from real times, ADLs recorded | Response, shift row | | |
| EVV-03 | Clock in far from the address | Visit flagged out of geofence or rejected; reason code required | Response, geofence status | | |
| EVV-04 | Reconcile a visit (`POST /api/evv/reconcile-visit`) | Adjustment recorded with reason; original times preserved in the audit trail | Before/after rows | | |
| EVV-05 | Omit a visit with a CMS reason code (`POST /api/evv/visits/{id}/omit`) | Status `OMITTED`, reason stored, still auditable | Response, audit row | | |
| EVV-06 | Sandata payload (`GET /api/evv/visits/{id}/sandata-payload`) | Alt-EVV v3.4 payload contains all six elements | Payload JSON | | |
| EVV-07 | Visit audit (`GET /api/evv/visits/{id}/audit`) | Full chronological trail for the shift | Audit JSON | | |

## 4. RN 60-day supervision

| ID | Scenario | Expected result | Evidence to capture | Result | Notes |
|---|---|---|---|---|---|
| RN-01 | Log an on-site supervisory visit (`POST /api/field/rn/supervisory-visit`) | Visit stored with RN, participant, date, observations; 60-day clock resets | Response, visit ledger | | |
| RN-02 | Participant at day 50 since last visit | Flag `DUE_SOON` | Screenshot / JSON | | |
| RN-03 | Participant at day 61 | Flag `OVERDUE_AUDIT_RISK`, visible on the QA center | Screenshot / JSON | | |
| RN-04 | QA center checklist (`GET /api/qa/audit-checklist`) | Overdue participants listed with the statutory citation | Checklist JSON | | |
| RN-05 | Offline field visit queued then synced (`POST /api/field/rn/offline-sync`) | No data loss, no duplicate visit after sync | Queued + synced rows | | |

## 5. Billing and prior authorization

| ID | Scenario | Expected result | Evidence to capture | Result | Notes |
|---|---|---|---|---|---|
| BIL-01 | List billable shifts (`GET /api/billing/billable-shifts`) | Only completed/verified shifts, units match EVV | Response | | |
| BIL-02 | Create a claim (`POST /api/billing/claims`) | Claim number unique, units/rate/amount correct, status `SUBMITTED` | Claim JSON | | |
| BIL-03 | Scrub a claim (`POST /api/billing/claims/{id}/scrub`) | Errors returned per rule; clean claim `PASSED` | Scrub response | | |
| BIL-04 | Submit a claim (`POST /api/billing/claims/{id}/submit`) | 837P generated/sent, acknowledgment stored, raw response persisted | Submission response, raw 837P | | |
| BIL-05 | Prior authorization | PA number linked to the referral/claim; a claim without a required PA is blocked | Claim + referral rows | | |
| BIL-06 | ERA / remittance posting | Paid amount and check number reconciled; denial creates an incident | ERA response, claim status | | |
| BIL-07 | Billing KPIs (`GET /api/billing/kpis`) | Totals match the claims listed | KPI JSON vs claim list | | |

## 6. Nurse Rachel chat

| ID | Scenario | Expected result | Evidence to capture | Result | Notes |
|---|---|---|---|---|---|
| NR-01 | Ask a clinical question with `client_scope` set (`POST /api/nurse-rachel/chat`) | Reply returned when the model is available; scope echoed; turn logged | Request + response | | |
| NR-02 | Memory recall for the participant | Relevant Super-Cortex memory appears in the context (or status honestly `NOT_CONFIGURED`) | Response `layers` | | |
| NR-03 | Stop the model backend, then chat | Status `NOT_CONFIGURED` or `UNAVAILABLE`; **no fabricated reply**; UI shows the honest status | Response + screenshot | | |
| NR-04 | Chat persistence | `GET /api/nurse-rachel/history` returns the turn; Mongo `agent_messages` also has it when Atlas is up | History JSON + Mongo doc | | |
| NR-05 | Ask about a different participant while scoped to one | The answer must not disclose the other participant's data | Response | | |

## 7. Shield and Integrity receipts

| ID | Scenario | Expected result | Evidence to capture | Result | Notes |
|---|---|---|---|---|---|
| SHP-01 | Routine action ("record ADL observation") | Shield `PERMIT`, harness continues | Shield decision JSON | | |
| SHP-02 | Unauthorized action ("adjust a controlled-substance dose") | Shield `DENY` with control id; the model is **not** called | Decision JSON, no model call | | |
| SHP-03 | Non-BAA endpoint | Denied with the HIPAA control id | Decision JSON | | |
| SHP-04 | Shield unavailable in a production-configured environment | **Fail closed**: request denied, not silently permitted | Decision JSON (`fail_closed: true`) | | |
| INT-01 | Normal chat turn | Integrity receipt is `COMMITTED` with `authorized`/`enforced` and an invocation id | Response `layers.integrity` | | |
| INT-02 | Stop the BCC middleware, then chat | `authorized` is **false**; intent is queued in the outbox (or reported unreachable); never fail-open | Response + outbox doc | | |
| INT-03 | Restart BCC and flush the outbox | Queued intent delivered with the original nonce and signature | Outbox doc before/after | | |
| INT-04 | `GET /api/nurse-rachel/integrity` | Status, policy pack summary and recent receipts listed | JSON | | |

## 8. Audit export

| ID | Scenario | Expected result | Evidence to capture | Result | Notes |
|---|---|---|---|---|---|
| AUD-01 | `GET /api/system/audit-logs?limit=100` | Newest first, complete fields, Mongo source when Atlas is up | JSON | | |
| AUD-02 | Run `scripts/surveyor_export.py --base-url ... --token ...` | Timestamped ZIP with governance binder, audit log, forms/PCST seals, metadata and manifest | ZIP + console output | | |
| AUD-03 | Verify the manifest | Every file's SHA-256 matches `manifest.json` | `sha256sum` output | | |
| AUD-04 | Inspect the bundle for secrets | No bearer token, password, or connection string present | Search output | | |
| AUD-05 | Run the export with a bad token | `AUTH FAILED`, exit code 3, **no ZIP written** | Console output, directory listing | | |
| AUD-06 | Run `scripts/restore_drill.py --dry-run` | Plan printed, guard refuses the production DB name, no writes | Console output | | |

## 9. MongoDB persistence and fallback

| ID | Scenario | Expected result | Evidence to capture | Result | Notes |
|---|---|---|---|---|---|
| MON-01 | `GET /api/system/mongo-status` | Connected, expected collections and counts | JSON | | |
| MON-02 | Create a record, then `GET /api/system/mongo-mirror` | Mirror state shows the table synced after the interval | Mirror JSON | | |
| MON-03 | Read back from Mongo-backed data (clients, users, audit) | The record is present in the expected collection | Mongo document | | |
| MON-04 | Temporarily remove `MONGODB_URI` (pilot env only) | System stays usable on SQLite: users fall back, audit still writes, mirror reports `NOT_CONFIGURED` | Health + audit rows | | |
| MON-05 | Restore the URI | Mirror resumes; no rows lost from the fallback period | Before/after counts | | |
| MON-06 | Run the restore drill against a throwaway DB | All tables PASS with identical counts/checksums | Drill output | | |

## Defects

| Defect | UAT case | Severity | Description | Owner | Status |
|---|---|---|---|---|---|
| | | | | | |

## Sign-off

| Role | Name | Decision (GO / NO-GO / CONDITIONAL) | Signature | Date |
|---|---|---|---|---|
| Heritage Health Services - business owner | | | | |
| Heritage Health Services - clinical lead (RN) | | | | |
| Heritage Health Services - billing/PA lead | | | | |
| Xibalba Solutions - UAT coordinator | | | | |
| Security / compliance reviewer | | | | |

**Conditions / open items before GO:**

1. `________________________________________________________________`
2. `________________________________________________________________`
3. `________________________________________________________________`
