# Nurse Rachel Platform Mockups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **AS-BUILT NOTE (2026-11-08):** This plan was executed with a mid-build pivot (see the
> design spec's "Amendment A"). The tasks below describe the pre-pivot "rebuild ~20 screens
> in Nord" approach; the shipped build instead **preserves all 71 Stitch mocks in a Nord
> shell + 13 Nord hero screens**. Mapping: Task 1 (shared foundation) shipped as-written and
> became the shell; Tasks 2–5 (per-app rebuilds) became `app.html` + `manifest.js` + the
> `heroes/` set; Task 6 (consistency) shipped as `consistency-check.mjs`; Task 7 (gap matrix)
> shipped as-written. Full rationale and rulings in
> `.superpowers/sdd/2026-11-08-nurse-rachel-platform-mockups/progress.md`.
>
> **Later expansion (see spec Amendments B & C):** the hero set grew to 18, and the
> single monolithic `app.html` viewer was decoupled into four independently-served
> applications on dedicated ports (`desktop-os.html` :7001, `rn-mobile.html` :7002,
> `pcw-mobile.html` :7003, `client-mobile.html` :7004, hub `index.html` :7000) via
> `prototypes/serve-apps.mjs`, with per-app spec-defined nav bars, SSO sign-in mocks,
> and a Nurse Rachel clinical avatar. Single-nav structure is asserted by
> `prototypes/validate-ports.mjs` (counts exactly one top/bottom bar per mobile app).

**Goal:** Build a static, navigable, visual-only prototype of the Nurse Rachel platform — four apps (Agency web, RN mobile, PCW EVV, Client/guardian) rebuilt in the Nordhealth Nord design system from the existing Stitch mocks, plus a backend gap-matrix doc.

**Architecture:** Plain HTML per screen, no build step, no server. One shared foundation (`prototypes/shared/`) provides the Nord CDN includes, a custom token layer, a shared fixture dataset, hash-based navigation, and a reusable "Rachel strip". Each app is a folder of screens that consume the shared fixture so one visit/claim stays consistent across apps. Verification is scriptable: a `check.sh` greps each built screen for required Nord components + bound fixture data and forbids residual Stitch Tailwind/Material-Symbols; app-level checks use a headless browser screenshot.

**Tech Stack:** HTML5, Nord `@nordhealth/css@5.3.2`, `@nordhealth/components@5.5.2` (ESM), `@nordhealth/themes@10.0.6`, `@nordhealth/fonts@3.0.5` via `nordcdn.net`; vanilla ES modules (`fixtures.js`, `app.js`, `icons.js`); Bash + grep for checks; `mcp__claude-in-chrome` for screenshots.

**Spec:** `docs/superpowers/specs/2026-11-08-nurse-rachel-platform-mockups-design.md`

## Global Constraints

- Work on `main` in `~/Projects/nurse-rachel`. Do NOT modify the existing Python backend or `apps/client-web`. Do NOT commit/push/deploy unless the human explicitly asks. (Commit steps below stage files and write a message but are gated on that standing permission — if commits are not authorized, do the `git add` dry-run and skip `git commit`, noting it.)
- Nord CDN versions are exact and SRI-pinned: css `5.3.2`, components `5.5.2`, themes `10.0.6`, fonts `3.0.5`. The CDN base lives in ONE include file so a jsDelivr swap (`cdn.jsdelivr.net/npm/@nordhealth/<pkg>@<ver>/...`) is a single edit.
- Visual system is Nord ONLY. Forbidden in any rebuilt screen: `cdn.tailwindcss.com`, `tailwind.config`, `Material+Symbols`, `material-symbols-outlined`, and the Stitch teal hexes (`#0D9488`, `#0F766E`, `#00685f`). Allowed custom tokens: `--rachel-ai` violet, compliance-clock scale, EVV pulse — defined once in `shared/tokens.css`.
- Flagship scope only: 19 app screens + 1 overview = 20. Do not rebuild the other 51 Stitch screens.
- Fixture names/numbers must match the Stitch sources: Eleanor Jenkins, Arthur Kowalski (40h/wk), 142-client census, $2,856 day-61 recoupment.
- Every screen carries the Rachel strip (automated action + mock-evidence link).
- Mobile screens render in a phone frame ≥480px and full-bleed below; kiosk uses a tablet frame.

## Review Focus

Input/condition classes the spec implies but that no single screen's happy path exercises — each gets a check in the owning task:
- **Dark theme legibility** — every screen must stay legible under `nord-dark.css`, not just light. (Check in Task 1's toggle + each app task's screenshot taken in both themes.)
- **Full-bleed mobile (<480px)** — phone-frame screens must not overflow or clip when the frame is removed. (Check in Tasks 3–5 via a narrow-viewport screenshot.)
- **Cross-app fixture drift** — the same visit/claim id rendered in ≥3 apps must show identical client name + state; a hand-edited duplicate value is the likely bug. (Check in Task 6.)
- **Exception reachability** — each of the 3 "Rachel catches it" states must be reachable from its happy-path parent, not only by direct URL. (Check in the owning app task.)
- **Missing-icon fallback** — a Material Symbol with no Nord equivalent must render the SVG fallback, not an empty box or tofu. (Check in Task 1's `icons.js` + grep in each task.)

---

### Task 1: Shared foundation + platform overview

**Files:**
- Create: `prototypes/shared/head.html` (Nord CDN includes, single CDN-base source of truth)
- Create: `prototypes/shared/tokens.css` (custom layer: `--rachel-ai`, compliance clock, EVV pulse)
- Create: `prototypes/shared/shell.css` (desktop console chrome + phone/tablet frames)
- Create: `prototypes/shared/icons.js` (Material Symbols → Nord icon-name map + SVG fallbacks)
- Create: `prototypes/shared/fixtures.js` (shared dataset — see Interfaces)
- Create: `prototypes/shared/app.js` (hash nav, theme toggle, Rachel strip component, countdown clocks, modal wiring)
- Create: `prototypes/index.html` (overview: 4 app tiles, Rachel narrative, light/dark toggle, link to spec + gap matrix, appendix link to raw Stitch zips)
- Create: `prototypes/check.sh` (per-file verification: required/forbidden patterns)
- Test: `prototypes/check.sh` is the test harness for all later tasks.

**Interfaces:**
- Produces `fixtures.js` ESM exports (names/types later tasks bind to; values from spec §5):
  - `clients: {id, name, dob, acuity, census_bucket}[]` incl. `{id:"c-ellie", name:"Eleanor Jenkins"}`, `{id:"c-arthur", name:"Arthur Kowalski", acuity:"high", weeklyHours:40}`
  - `workers: {id, name, role:"PCW"|"RN", proximityMi, credentialStatus, competencyStatus}[]`
  - `visits: {id, clientId, workerId, start, end, evv:{clockIn,clockOut,geofenceFt,t1019Units}, adls:string[], status}[]` — incl. `v-arthur-1000` with a geofence deviation
  - `authorizations: {id, clientId, form:"PA-RF F-11018"|"CMS-485", expires, daysLeft}[]` — incl. the day-61 case
  - `claims: {id, clientId, lines, total, p837Status, ack999, arAgeDays}[]` — incl. the `$2,856` recoupment case
  - `agency: {census:142, cleanClaimRate, paBurn, overdue60dClocks}`
- Produces `app.js` ESM exports: `mountShell(opts)`, `rachelStrip({did, action, evidenceHref})`, `startClock(el, hoursLeft)`, `openModal(id)`, `applyTheme(name)`.
- Produces `icons.js` export: `icon(name) -> string` (Nord name or inline SVG).
- Produces `check.sh` usage: `./prototypes/check.sh <file.html> --requires "nord-card,Eleanor" --app agency` → exit 0 pass / non-0 with the first failing assertion.

- [ ] **Step 1: Write the failing check** — create `check.sh` that, given a file, greps for each `--requires` token (must be present) and the Global-Constraints forbidden patterns (must be absent), printing the first failure and exiting non-zero. Then run it against a non-existent `prototypes/index.html`.

Run: `./prototypes/check.sh prototypes/index.html --requires "nord-button"`
Expected: FAIL ("file not found").

- [ ] **Step 2: Build `head.html`** with the four pinned Nord `<link>`/`<script type=module>` tags (SRI + crossorigin), the theme stylesheet link with `id="nord-theme"`, and a one-comment note on the jsDelivr swap. CDN base defined once.

- [ ] **Step 3: Build `tokens.css`, `shell.css`** — custom tokens scoped under `:root` without overriding Nord core tokens; phone frame (`.frame-phone`, 390×844 shell), tablet frame (`.frame-tablet`), desktop console chrome. Dark-mode-safe (use Nord semantic tokens for surfaces, not hardcoded light hexes).

- [ ] **Step 4: Build `fixtures.js`, `icons.js`, `app.js`** per the Interfaces block. `rachelStrip` renders a `nord-banner`/`nord-stack` with a violet `.badge-ai`, the action text, and an evidence link. `applyTheme` swaps the `#nord-theme` href between `nord.css`/`nord-dark.css`.

- [ ] **Step 5: Build `index.html`** — includes `head.html`; four `nord-card` app tiles linking to each app's first screen; a `nord-toggle`/`nord-button` light/dark switch calling `applyTheme`; links to the spec and (future) gap-matrix doc; an appendix line linking the Stitch zip folders.

- [ ] **Step 6: Run checks + screenshot both themes**

Run: `./prototypes/check.sh prototypes/index.html --requires "nord-card,nord-button,Rachel"`
Expected: PASS.
Then screenshot `index.html` in light and dark via `mcp__claude-in-chrome` (file:// URL); confirm Nord loads (styled components, not bare HTML) and both themes are legible.

- [ ] **Step 7: Commit** (if authorized)

```bash
git add prototypes/shared prototypes/index.html prototypes/check.sh
git commit -m "feat(mockups): shared Nord foundation, fixtures, and platform overview"
```

---

### Task 2: Agency web console (6 desktop screens)

**Files:**
- Create: `prototypes/agency/{console,referral-271,matcher,revenue,claims-837p-999,day61-lockout}.html`
- Test: `prototypes/check.sh` per screen.

**Interfaces:**
- Consumes `fixtures.js`, `app.js` (`mountShell` with a desktop `nord-layout`+`nord-navigation` rail shared across the 6 screens), `icons.js`.
- Produces the agency nav target ids used by `index.html` and cross-links (`#/agency/console`, …).

- [ ] **Step 1: Write the failing checks** — one `check.sh` invocation per screen with its `--requires` tokens: `console` → `nord-layout,nord-navigation,142`; `referral-271` → `271,Eligibility`; `matcher` → `Arthur Kowalski,proximity`; `revenue` → `T1019,clean`; `claims-837p-999` → `837P,999`; `day61-lockout` → `2,856,waiver`. Run all; expect FAIL (files absent).

- [ ] **Step 2: Build the 6 screens** from their Stitch sources (spec §4.1), each: shared desktop shell, content in `nord-card`/`nord-table`/`nord-stack`/`nord-badge`/`nord-banner`, bound to fixture entities, Rachel strip on top. `day61-lockout` opens as a `nord-modal` reachable from `console` (overdue-clock row) AND by direct nav. `claims-837p-999` folds both Stitch sources into one screen with a `nord-tab` per EDI stage.

- [ ] **Step 3: Run checks** — all 6 `check.sh` invocations from Step 1.
Expected: PASS.

- [ ] **Step 4: Screenshot** the console + day61-lockout (light+dark) via chrome; confirm the lockout is reachable from the console row click and shows `$2,856`.

- [ ] **Step 5: Commit** (if authorized) — `feat(mockups): agency web console (6 screens)`

---

### Task 3: RN nurse mobile field app (4 screens)

**Files:**
- Create: `prototypes/rn/{dispatch,scribe-soap,supervisory-60d,wound-cds}.html`
- Test: `prototypes/check.sh` per screen.

**Interfaces:**
- Consumes `fixtures.js`, `app.js` (`mountShell` with `.frame-phone`), `icons.js`.
- `wound-cds.html` is a `nord-modal` state reachable from `supervisory-60d` (the wound row) and by direct nav.

- [ ] **Step 1: Write failing checks** — `dispatch` → `Arthur Kowalski,route`; `scribe-soap` → `SOAP,Ed25519`; `supervisory-60d` → `competency,60`; `wound-cds` → `Stage,delegation`. Run; expect FAIL.

- [ ] **Step 2: Build the 4 screens** (spec §4.2) in the phone frame, Nord components, fixture-bound, Rachel strip. Wire `wound-cds` modal trigger from `supervisory-60d`.

- [ ] **Step 3: Run checks.** Expected: PASS.

- [ ] **Step 4: Screenshot** `dispatch` in-frame and at <480px full-bleed (light+dark); confirm no overflow/clip and the wound modal opens from its parent.

- [ ] **Step 5: Commit** (if authorized) — `feat(mockups): RN mobile field app (4 screens)`

---

### Task 4: PCW EVV / field app (4 screens)

**Files:**
- Create: `prototypes/pcw/{active-visit,kanban,geofence-exception,history-payroll}.html`
- Test: `prototypes/check.sh` per screen.

**Interfaces:**
- Consumes `fixtures.js` (esp. `visits` `v-arthur-1000` with the geofence deviation), `app.js` (`.frame-phone`, `startClock` for T1019 rounding), `icons.js`.
- `geofence-exception.html` is reachable from `active-visit` when the geofence drifts, and by direct nav.

- [ ] **Step 1: Write failing checks** — `active-visit` → `geofence,T1019`; `kanban` → `signature,ADL`; `geofence-exception` → `50,Sandata`; `history-payroll` → `units,wage`. Run; expect FAIL.

- [ ] **Step 2: Build the 4 screens** (spec §4.3). `active-visit` uses the EVV pulse token + `startClock` for the 8-minute rounding. `history-payroll` folds shift-history + payroll via `nord-tab`. Wire the geofence-exception trigger from `active-visit`.

- [ ] **Step 3: Run checks.** Expected: PASS.

- [ ] **Step 4: Screenshot** `active-visit` + `geofence-exception` (in-frame, and full-bleed <480px, light+dark); confirm the exception fires from the parent and shows the >50 ft drift.

- [ ] **Step 5: Commit** (if authorized) — `feat(mockups): PCW EVV field app (4 screens)`

---

### Task 5: Client / guardian app (5 screens)

**Files:**
- Create: `prototypes/client/{portal,kiosk,emergency-911,consents,care-circle}.html`
- Test: `prototypes/check.sh` per screen.

**Interfaces:**
- Consumes `fixtures.js` (the same `visits`/`authorizations` the other apps use — this is where cross-app consistency is most visible), `app.js` (`.frame-phone` for portal/emergency/consents/care-circle, `.frame-tablet` for kiosk), `icons.js`.
- `emergency-911.html` is reachable from `kiosk` (fall takeover) and by direct nav; uses `startClock` for the 45s CAD countdown + high-contrast treatment.

- [ ] **Step 1: Write failing checks** — `portal` → `Eleanor Jenkins,vitals`; `kiosk` → `ADL,Care Circle`; `emergency-911` → `911,countdown`; `consents` → `Title XIX,signature`; `care-circle` → `translation,HIPAA`. Run; expect FAIL.

- [ ] **Step 2: Build the 5 screens** (spec §4.4), fixture-bound, Rachel strip. Wire the emergency-911 trigger from the kiosk.

- [ ] **Step 3: Run checks.** Expected: PASS.

- [ ] **Step 4: Screenshot** `portal`, `kiosk`, `emergency-911` (light+dark; mobile full-bleed for portal); confirm the 45s countdown renders and emergency is reachable from kiosk.

- [ ] **Step 5: Commit** (if authorized) — `feat(mockups): client/guardian app (5 screens)`

---

### Task 6: Cross-app consistency + overview wiring

**Files:**
- Modify: `prototypes/index.html` (finalize tile links + add "view this visit across apps" demo entry)
- Create: `prototypes/consistency-check.mjs` (asserts fixture-derived values are identical across the screens that render them)

**Interfaces:**
- Consumes all app screens + `fixtures.js`.

- [ ] **Step 1: Write the failing consistency check** — `consistency-check.mjs` reads the HTML of the screens that render `v-arthur-1000` (PCW `active-visit`, RN `dispatch`, agency `console`/`matcher`, client `portal`) and asserts each contains the fixture's canonical client name + visit status string; fails if any screen hardcodes a drifted value. Run; expect FAIL until screens exist/align.

Run: `node prototypes/consistency-check.mjs`
Expected: FAIL (drift or missing).

- [ ] **Step 2: Reconcile** any screen that hardcoded a value instead of the fixture's canonical string; re-point to the fixture value.

- [ ] **Step 3: Finalize `index.html`** cross-app jump entry so a reviewer can follow one visit through all four apps.

- [ ] **Step 4: Run** `node prototypes/consistency-check.mjs` + `./prototypes/check.sh prototypes/index.html --requires "nord-card"`.
Expected: PASS.

- [ ] **Step 5: Full-walk screenshot** — via chrome, open `index.html` and click through one screen per app to confirm navigation works end to end.

- [ ] **Step 6: Commit** (if authorized) — `feat(mockups): cross-app fixture consistency + overview wiring`

---

### Task 7: Backend gap matrix

**Files:**
- Create: `docs/superpowers/specs/2026-11-08-backend-gap-matrix.md`
- Modify: `prototypes/index.html` (activate the gap-matrix link)

**Interfaces:** none produced (terminal doc deliverable).

- [ ] **Step 1: Read function bodies** (not names) in the sources listed in spec §7.1: `clinical-core/{models,policy_pack,pdf_engine}.py`, `.../{ehr,crm,rag,integrations}/*`, `nurse_rachel_agency/tools/agency_tools.py`, `apps/client/nurse_rachel_client/{agent,executor,vault,governor}.py`, and `~/Projects/xibalba-shield/shield/nurse_rachel`.

- [ ] **Step 2: Write the matrix** — one row per flagship screen's implied capabilities, classified **exists / stub / missing** with the file:line evidence that justifies the classification. Downgrade any README "implemented & verified" claim the body doesn't support, and say so.

- [ ] **Step 3: Write the target architecture section** — multi-tenant FastAPI over `clinical-core` models + Postgres; federated identity/session (per Cortex production memory); integration adapters (Sandata, 837P/999, 270/271, eFax, e-sign); agent plane (Nurse Rachel harness + Shield governor + signed policy pack + BCC receipts); offline/on-device sync. Add a one-line "wired by" note per flagship screen mapping it to an API surface + adapter.

- [ ] **Step 4: Verify evidence** — spot-check 5 "exists" rows by re-opening the cited file:line and confirming the body does what the row claims (per the capability-claims-need-payload-evidence standard).

- [ ] **Step 5: Activate the link** in `index.html` and commit (if authorized) — `docs(mockups): backend gap matrix + target architecture`

---

## Self-Review

1. **Spec coverage:** §1–2 intent → Task 1 overview + Rachel strip. §3 Nord/tokens → Task 1 `head/tokens/shell/icons`. §4.1–4.4 screens → Tasks 2–5. §4.5 overview → Task 1/6. §5 fixture → Task 1 `fixtures.js`, consumed by all. §6 architecture/nav → Task 1 + 6. §7 backend → Task 7. §8 conventions → Global Constraints + `check.sh`. §9 acceptance → distributed across task checks (1→1,2; 2→check.sh no-teal; 3→Task 6; 4→exception triggers in 3/4/5; 5→Rachel strip Task 1; 6→Task 7; 7→Global Constraints no-commit). §10 open question (gallery link) → Task 1 Step 5 default (link). Covered.
2. **Step scan:** screen-build steps name source, components, fixture binding, and the check tokens — the HTML body is the implementer's; no step transcribes markup. OK.
3. **Type consistency:** `fixtures.js` export names/ids (`v-arthur-1000`, `c-arthur`, `$2,856`) are reused verbatim in Tasks 2–6; `app.js` (`mountShell`, `rachelStrip`, `startClock`, `applyTheme`, `openModal`) and `icon()` used consistently. OK.
4. **Review Focus:** dark theme (Tasks 1–5 screenshots), full-bleed (3–5), fixture drift (6), exception reachability (2–5), icon fallback (1 + greps). Each mapped to an owning task.
5. **Proportion:** plan specifies decisions (files, fixture schema, components, check tokens, states) not markup; no screen HTML is transcribed. Proportionate to a 20-screen prototype.
