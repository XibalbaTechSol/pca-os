# Nurse Rachel Platform — Four-App Mockups & Backend Wiring

**Design spec**
**Date:** 2026-11-08
**Author:** Xibalba (Claude Code session)
**Repo:** `~/Projects/nurse-rachel` (separate product; not governed by the `xb-wt` worktree workflow — work happens on `main`, no commit without explicit request)
**Status:** Approved, then amended during build (see Amendment A). As-built.

---

## Amendment D — Registry-driven Agency Desktop OS, module suite & nav refinement (2026-11-08, as-built)

The Agency Desktop (port 7001) was rebuilt from the Amendment-B iframe/workspace viewer
(`shared/os-workspaces.js`, 8 grouped domains over the 41 Agency Stitch mocks) into a
**registry-driven single-shell operating system** (`prototypes/desktop-os.html`). This
amendment is authoritative for the Agency Desktop where it conflicts with Amendment B.

1. **Module registry architecture (`shared/modules/index.js` + `shared/modules/*.js`)** —
   the shell builds its entire left rail and stage from one exported `AGENCY_MODULES` array
   (`getModule(idOrTabId)` resolver). Each module is a self-contained
   `{id, tabId, label, shortLabel, icon, badge, category, render(container, ctx)}` record in
   its own file. **17 modules** across three categories:
   - *Clinical & Care (7):* Referrals & Prior Auth, Care Maximizer & PDF Auto-Fill, Clinical
     EHR Chart, Client CRM & Care Team, Document Vault, ROI & E-Signatures, Contacts Directory.
   - *Communications (5):* eFax Center, HIPAA Email, Voice & Voicemail, Video Calls,
     Messaging & SMS.
   - *Operations & Compliance (5):* LTC Claims Billing, Sandata EVV & GPS, Caregiver
     Background, HR & Credentialing, Governance & DHS RAG.
   State persists through `shared/os-state.js` (`getOSState`/`updateOSState`; `localStorage`
   key `nr_cloud_os_state_v4` — mutate a snapshot, then copy it back inside `updateOSState`).
   (commit `9378aac`.)

2. **Standard list / directory views** (user-requested "client list for EHR, Contacts for
   CRM") — the EHR module (`shared/modules/ehr.js`) opens on a **searchable patient roster**
   (name, DOB, MID, program, primary Dx, PCW, status chip + count filters) and drills into the
   existing chart; a dedicated **Contacts Directory** (`shared/modules/contacts.js`) provides a
   searchable care-team directory with category filters and inline add-contact. (commit `db50603`.)

3. **Email + secure-comms modules** — HIPAA Email plus the Voice / Video / Messaging
   secure-comms set are first-class registry modules (previously absent).

4. **HR & Security expansion (`shared/modules/hr-security.js`)** — WI DOJ Caregiver Background
   Check (F-82064), USCIS I-9 / IRS W-2 vault, a computed credential-expiration tracker
   (≤90-day due-soon, seeded non-vacuously), an Ed25519 workforce device-identity card, and an
   inline onboarding checklist (no `prompt`/`alert`). (commit `8c489c5`.)

5. **LTC Claims Billing — working EDI flow (`shared/modules/billing.js`)** — the revenue-cycle
   screen now runs the 837P → 999 → Day-61 loop as a client-side **UI simulation** (no
   backend): *Generate 837P* transmits "Ready to Transmit" claims to "999 Pending", *Fetch
   999* acknowledges them to "999 Accepted", a **Day-61 Recoupment Watch** card lists claims
   aging ≥50 days with a *Rescue & Resubmit* action, and a session EDI transmission log records
   each step. All metrics are derived, not hardcoded; the old `alert()` stubs are gone. This is
   the front-end counterpart of the `integrations/forwardhealth_edi.py` **SIM** row in the gap
   matrix. (commit `49381f8`.)

6. **Text-overflow elimination** — a repo-wide headless-CDP overflow audit found 84
   overflowing elements (flex/grid `min-width:auto`; plus long labels trapped inside Nord's
   *closed* shadow DOM, unreachable by CSS). Fixed content-level in `shared/shell.css`
   (`min-width:0` flex children, a `.chip` wrapping class replacing long
   `nord-badge`/`nord-button` sentences, `minmax(0,1fr)` grids) → **0 overflow** verified at
   1280×900.

7. **Navigation rail — profile dock as sole bottom anchor** — the left rail is a flex column
   of `brand → .rail-scroll (module nav + collapsible "Switch app" <details>) → .rail-user`.
   The user profile dock (avatar initials, name, chevron → Settings / Switch account / Theme /
   Lock & Sign-out flyout) is the single pinned element at the very bottom; the app-switcher
   moved into the scroll region. Icon-collapsed rail (Ctrl+B) forces the switcher open so app
   icons stay visible. The obsolete top-bar `.sso-pill` CSS was removed. (commits `d3868fd`,
   `5d1244d`.)

**Verification (headless Chrome CDP + Node):** `validate-ports.mjs` 6/6; the billing EDI flow
asserted 5/5 (837P→999→rescue state transitions + log growth) with no console errors and no
blocking dialogs; expanded and collapsed rails and the billing initial/after states
screenshotted.

---

## Amendment C — Multi-Port Decoupling & Mobile Single-Nav Architecture (2026-11-08)

Eliminated duplicate / stacked navigation bars in mobile views and decoupled the monolithic viewer into dedicated, individually served applications running on independent ports:

1. **Elimination of Double Nav Bars in Mobile (`shared/navbars.js`, `app.html`, `shell.css`)**:
   - Guarded `mountStandaloneHeroNav()` with `if (window.self !== window.top) return;` to completely prevent redundant nav bar injection when hero screens or mocks are loaded inside iframes or host containers.
   - For all mobile applications (`rn`, `pcw`, `client`), suppressed duplicate top tab strips (`.spec-nav-row2`, `.nr-spec-top-tabs`), ensuring navigation tabs exist exclusively in the **single Sticky Bottom Navigation Bar** (`.mobile-bottom-bar`).
   - Cleaned the Mobile Top App Bar to only display the application branding, status badge, and SSO profile avatar.
   - Added responsive rules in `shell.css` / `app.html` to automatically hide desktop rails and redundant chrome on mobile viewports (<820px).

2. **Dedicated Applications Running on Independent Ports (`prototypes/serve-apps.mjs`, `validate-ports.mjs`)**:
   - **Port 7001 — Agency Desktop Cloud OS (`desktop-os.html`)**: Pure desktop operating system for Nurse Case Managers, agency operators, billers, and HR. Full-screen layout with left navigation rail across the 8 core operational domains, persistent Integrity-HIPAA agent strip with simulated BCC receipts (UI-only — the prototype has no backend; see the backend gap matrix), and zero mobile phone emulation.
   - **Port 7002 — RN Field Companion Mobile App (`rn-mobile.html`)**: Single-focus mobile application for Registered Nurses. Single Top App Bar + single Sticky Bottom Navigation Bar across Route & Map, Visits & 60d (PCST F-11133), 4-in-1 Ambient Scribe & Wound CDS, Client Contact & eFax, and SSO/Mocks.
   - **Port 7003 — PCW Field & Job Portal Mobile App (`pcw-mobile.html`)**: Single-focus mobile application for Personal Care Workers. Single Top App Bar with offline SQLite queue indicator + single Sticky Bottom Navigation Bar across EVV & Shift (Sandata GPS/BLE fix, 8-min T1019 rounding), AI ADL Tasks (Rachel-Micro 1.8B natural variance notes), Academy & Quizzes, HR/I-9/W-2 & Pay, and Comms.
   - **Port 7004 — Client & Family Care Portal Mobile App (`client-mobile.html`)**: Single-focus mobile/kiosk application for Clients & Guardians. Single Top App Bar with 1-Tap Emergency / Call Nurse button + single Sticky Bottom Navigation Bar across Care Portal Home, Nurse Rachel Clinical Avatar, Plan & Sign (E-sign PA-RF / CMS-485), Call & Chat, and Updates (Hospital/LTC ADT hold).
   - **Port 7000 — Platform Hub (`index.html`)**: Central overview and launcher linking directly to all four applications running on their respective ports.

3. **Automated Validation Suite (`prototypes/validate-ports.mjs`)**:
   - Verifies HTTP 200 OK, payload integrity, single-nav bar invariant (exactly 1 top bar and 1 bottom bar in mobile apps), absence of desktop chrome in mobile apps, absence of mobile frames in Desktop OS, and correct static asset delivery across all 5 ports. All 6 validation checks pass 100%.

---

## Amendment B — Complete Agency Cloud Operating System (2026-11-08)

Expanded the platform from a static iframe viewer into a **Complete Unified Agency Cloud Operating System** (`prototypes/index.html`, `prototypes/app.html`, `prototypes/shared/{manifest,os-state,navbars,os-workspaces,app,shell}.js/css`):

1. **Spec-Defined Navigation Bars Across All 4 Apps & Every Mobile App (`shared/manifest.js`, `shared/navbars.js`)**:
   - **Agency Desktop Cloud OS (`agency`)**: Spec-defined `TopNavBar` + grouped Left Navigation Rail across 8 core operational domains (`Command Hub & Modular Grid`, `Nurse Rachel Agent & DHS RAG`, `LTC ForwardHealth & Claims`, `Sandata EVV Live & Payroll`, `Clinical EHR & e-MAR`, `CRM, Intake & Matcher`, `Authorizations & PDF Studio`, `HR, Credentialing & Security`), organizing all **41 Agency Stitch mocks** plus live interactive OS workspaces.
   - **RN Field Companion Mobile App (`rn`)**: Spec-defined Mobile `TopAppBar` + Sticky 5-tab `BottomNavBar` (`Route & Map`, `Visits & 60d`, `AI Scribe 4-in-1`, `Client Contact`, `SSO & Screens`), organizing all **10 RN Stitch mocks** plus digitized assessment/renewal workflows.
   - **PCW Field & Job Portal Mobile App (`pcw`)**: Spec-defined Mobile `TopAppBar` + Sticky 5-tab `BottomNavBar` (`EVV & Shift`, `AI ADL Tasks`, `Academy & Quizzes`, `HR, I-9, W-2 & Pay`, `Comms & SSO`), organizing all **9 PCW Stitch mocks** plus the on-device local agent and HR/training portal.
   - **Client & Family Care Portal App (`client`)**: Spec-defined Mobile/Kiosk `TopAppBar` + Sticky 5-tab `BottomNavBar` (`Care Portal`, `Nurse Rachel Avatar`, `Plan & Sign`, `Call & Chat`, `Updates & SSO`), organizing all **11 Client Stitch mocks** plus the clinical avatar and hospital/LTC reporter.
   - Standalone Nord hero pages (`prototypes/heroes/*.html`) also auto-mount their owning app's Spec-Defined Nav Bar (`mountStandaloneHeroNav()`).
2. **Per-App SSO, Google OAuth, Sign In & Create Account (`openAppSSOModal` in `shared/navbars.js`)**:
   - Every app contains its own tailored SSO & Onboarding flow supporting **Google OAuth 2.0 PKCE**, Enterprise SAML / Mobile OTP / ForwardHealth 10-digit MID, Email/Password + TOTP MFA sign-in, and **Create Account** with automatic Ed25519 DID keypair provisioning (`did:integrity:...`).
3. **Configurable & Modular Agency Desktop + Proprietary Nurse Rachel Agent Harness + DHS/ForwardHealth RAG (`shared/os-workspaces.js`)**:
   - Nurse Case Managers and office staff can switch role presets and toggle/resize modular desktop pods.
   - Includes the **Nurse Rachel Agent Harness** (`nurse-rachel-harness`) with HMAC-SHA256 PHI de-identification, BAA mTLS pinning, closed-loop AIS Governor (`Green/Yellow/Red`), `<1ms` JEV Confinement Gate, Hard OPA Deny rules, and signed BCC receipts.
   - Interactive **Nurse Rachel Regulatory RAG** grounded in Wis. Admin. Code §§ DHS 105.17, DHS 107.112, DHS 103 (MAPP), 21st Century Cures Act § 12006, and ForwardHealth Provider Handbooks.
4. **Digitized RN Visit Ecosystem**:
   - Handles Initial Bedside Assessments (`WI PCST F-11133`), 60-Day Supervisory Visits (`DHS 105.17`), Yearly Renewals (`F-00366 / PA-RF F-11018`), 4-Forms-in-1 Whisper Ambient Scribe, AI Vision Wound CDS, and all nurse-client contacts.
5. **PCW On-Device Local Agent (`Rachel-Micro 1.8B`), Sandata Painpoint Resolution & Complete Job Portal**:
   - Addresses all 5 major Sandata Mobile Connect painpoints (GPS high-rise drift >50ft via Kiosk BLE fusion + IVR fallback, dead-zone offline SQLCipher queue, checkbox fatigue / cloned-note recoupment audits, 8-minute T1019 rounding & midnight split-shift, and fragmented HR apps).
   - **On-Device Local Agent (`Rachel-Micro 1.8B · 380 MB RAM`)** asks the PCW targeted questions to check off Care Plan ADLs and generate **natural clinical variance** for stress-free DHS/OIG audits.
   - Includes **Education Videos & Interactive Graded Quizzes**, **Form I-9, W-2/W-4, RealID OCR Identity Verification, WI DOJ Caregiver Background Check (F-82064), Itemized Payroll Checkstubs**, and encrypted **PCW ↔ Client** / **PCW ↔ Office** messaging.
6. **Client & Family Portal with Nurse Rachel Professional Clinical Avatar**:
   - Features a **Professional Clinical RN Avatar** (`renderNurseRachelAvatarSVG`) that explains the client's Care Plan in plain English, manages **Appointments & Notifications**, enables **1-Tap Video Session or Voice Call Requests with a Nurse**, provides **Electronic Document Signing** (PA-RF F-11018, CMS-485, Client Rights F-11049), and allows logging **Hospital Visits or Long-Term Care (LTC) Enrollment** updates (automatically triggering the Agency ADT Hold Sentinel).

---

## Amendment A — as-built pivot (2026-11-08)

During execution the user redirected the approach. This amendment is authoritative
where it conflicts with the sections below; the original text is kept for history.

**What changed:** instead of *rebuilding ~20 flagship screens in Nord from scratch*
(original §2/§4/§6), the platform **preserves all 71 Stitch `code.html` mocks verbatim**
as screen content, framed per device inside a **Nord-built platform shell**
(`prototypes/app.html`: overview + app-switcher + per-app nav + Rachel strip + light/dark),
**plus** a growing set of **Nord-native "hero" screens** (currently 13) that demonstrate the
uniform Nord direction. Rationale: keep the Stitch fidelity, surface all 71 screens, and
apply Nord to the connective platform tissue + the hero screens. Cost accepted: inside each
preserved mock the look is Stitch teal, not Nord-uniform; the heroes offset this.

**As-built structure:** `prototypes/{index.html, app.html, check.sh, consistency-check.mjs,
shared/*, mocks/<71 screens>/, heroes/<13>.html}`. The four apps and their screen lists live
in `shared/manifest.js`; `hero:` on a manifest entry swaps in a Nord hero. Nord CDN served
via `shared/nord-boot.js` (SRI omitted — the docs-published hashes did not match the served
bytes and blocked loading). Backend half delivered as `backend-gap-matrix.md`.

**Still true from the original:** Nordhealth Nord is the design system (§3, versions intact);
one shared fixture is the spine (§5); the backend gap-matrix method (§7) is unchanged.

---

## 1. Purpose & intent

Assemble the 71 Google Stitch mock screens in this repo into **four coherent, navigable app
mockups** that together read as one platform a personal-care agency would pay for, then
define the backend that would wire them up.

The four surfaces:

1. **Agency web console** — desktop operations, revenue cycle, compliance.
2. **RN nurse mobile field app** — supervising-nurse in-home companion.
3. **PCW EVV / field app** — hourly personal-care-worker handheld.
4. **Client / guardian app** — care recipient, family, legal guardian (phone + in-home kiosk).

The through-line is **Nurse Rachel**, the AI agent that collapses administrative burden:
every screen shows, in a small persistent strip, what Rachel just automated (eligibility
check, SOAP draft, claim packet, geofence catch). That narrative — not the screen count —
is the product.

**Success looks like:** a person can open the platform overview, click into each of the
four apps, walk the flagship flows, and see the *same* patient/visit/claim move across all
four surfaces — proving it's one platform, not four demos. And a reader can see from the
backend section exactly what already exists versus what must be built to make it real.

### Decisions already locked (from brainstorm)

- **Design system:** Nordhealth **Nord Design System** (`@nordhealth/*`), not the Stitch
  teal systems, not the Nord arctic palette.
- **Deliverable form:** static navigable prototype (clickable HTML, shared shell,
  visual-only, no network).
- **Scope:** flagship set per app (~20 screens), high polish + full navigation.

## 2. Scope & non-goals

**In scope**
- ~20 flagship screens rebuilt in Nord across the four apps + a platform overview page.
- One shared fixture dataset driving all four apps.
- A thin custom token layer for the few things Nord lacks (AI/Rachel violet badge,
  compliance-clock color scale, EVV GPS pulse).
- A backend design: a screen → capability → *exists / stub / missing* gap matrix built
  from reading actual function bodies, plus the target architecture it feeds.

**Non-goals**
- No live backend, auth, or network calls in the prototype.
- No port of the Stitch Tailwind/teal classes — Nord owns the visual system.
- Not all 71 screens. Remaining screens stay in the zips; the overview page may link the
  raw Stitch renders as an appendix gallery, but they are not rebuilt.
- No changes to the existing Python backend or `apps/client-web` React app in this phase.
  The gap matrix *reports* on them; it does not modify them.
- No deployment, no commit, no push unless explicitly requested.

## 3. Design system — Nord

Load Nord from CDN with pinned, SRI-verified versions (confirmed against nordhealth.design):

| Package | Version | URL |
|---|---|---|
| `@nordhealth/css` | `5.3.2` | `https://nordcdn.net/ds/css/5.3.2/nord.min.css` |
| `@nordhealth/components` (ESM) | `5.5.2` | `https://nordcdn.net/ds/components/5.5.2/index.js` |
| `@nordhealth/themes` | `10.0.6` | `https://nordcdn.net/ds/themes/10.0.6/nord.css` (+ `nord-dark.css`) |
| `@nordhealth/fonts` | `3.0.5` | `https://nordcdn.net/ds/fonts/3.0.5/fonts.css` |

**Portability note:** `nordcdn.net` is not on the claude.ai Artifact allowlist. If this
prototype is ever published as a shareable Artifact, the same files are served from
`cdn.jsdelivr.net/npm/@nordhealth/css@5.3.2/...` etc. The prototype will centralize the CDN
base in one `shared/nord.css`/`shared/head.html`-style include so the swap is one edit.
Default build targets `nordcdn.net` for local viewing.

**Components used** (confirmed to exist under these exact tag names):
- Shell/layout: `nord-layout`, `nord-navigation`, `nord-header`, `nord-top-bar`,
  `nord-drawer`, `nord-aside`, `nord-stack`, `nord-card`, `nord-divider`, `nord-scroll-area`.
- Content: `nord-button`, `nord-badge`, `nord-banner`, `nord-table`, `nord-input`,
  `nord-select`, `nord-modal`, `nord-tab`, `nord-tooltip`, `nord-avatar`, `nord-icon`,
  `nord-progress-bar`, `nord-spinner`.

**Icons:** Nord ships its own icon set referenced by name via `nord-icon name="…"`. The
Stitch screens use Material Symbols; the build maintains a small **Material Symbols → Nord
icon-name mapping** in `shared/icons.js`. Where Nord has no equivalent (e.g. a specific
clinical glyph), fall back to an inline SVG styled to match surrounding text — never a
second icon font.

**Custom token layer** (`shared/tokens.css`), added *on top of* Nord tokens, scoped to not
fight them:
- `--rachel-ai` violet accent + `.badge-ai` (the "AI-synthesized / Rachel did this" badge).
- Compliance-clock scale: `--clock-ok` (emerald, >48h) → `--clock-warn` (amber, <48h) →
  `--clock-crit` (crimson, <12h).
- EVV GPS proximity pulse (pill + pulsing radial dot).
Everything else — color, type, spacing, elevation, radius — comes from Nord. The Nord accent
is overridden once, centrally, if the agency brand needs it (documented in `tokens.css`).

**Theme:** Nord Light default; `nord-dark.css` wired behind a toggle in the overview page so
reviewers can see both. Mobile apps default light; the emergency/kiosk states use Nord's
high-contrast treatment.

## 4. The four apps & flagship screens

Flagship screens chosen by tracing the **revenue / compliance loop** so every step is
visible in at least one app, with three "Rachel catches it" moments (bold) as narrative
anchors. Each maps to an existing Stitch screen folder (source of layout/content only).

### 4.1 Agency web console (desktop — `nord-layout` + `nord-navigation` sidebar)
1. **Admin console hub** — census (142 clients), overdue 60-day RN clocks, PA burn, claim
   packets. *(src: `nurse_rachel_agency_admin_console`)*
2. **Referral intake + 271 eligibility** — intake pipeline, X12 270/271 clearance.
   *(src: `referral_intake_271_eligibility_clearance_pipeline`)*
3. **Caregiver matcher & proximity dispatch** — geo-matching PCWs to clients.
   *(src: `caregiver_matcher_matrix_proximity_dispatch`)*
4. **Executive revenue cycle (Title XIX)** — clean-claim rate, T1019 utilization, AR aging.
   *(src: `nurse_rachel_executive_financial_oversight_title_xix_revenue_cycle_console`)*
5. **ForwardHealth 837P batch + 999 ack** — EDI batch generation + MMIS acknowledgment.
   *(src: `forwardhealth_837p_professional_claim_batch_generation` + `forwardhealth_999_functional_ack_mmis_transmission`)*
6. **Day-61 recert lockout + emergency waiver** *(Rachel catches it)* — $2,856 recoupment
   risk, emergency telehealth waiver, route intercept. *(src: `day_61_recertification_recoupment_lockout_emergency_waiver_console`)*

### 4.2 RN nurse mobile field app (phone frame)
7. **Route & visit dispatch** — turn-by-turn, multi-client agenda. *(src: `nurse_rachel_rn_mobile_route_visit_dispatch`)*
8. **Ambient scribe → SOAP** — Whisper transcription → auto SOAP, one-tap Ed25519 seal.
   *(src: `nurse_rachel_rn_field_visit_ambient_scribe_companion`)*
9. **60-day supervisory / PCW competency** — statutory checklist + e-sign-off.
   *(src: `nurse_rachel_rn_mobile_60_day_visit_companion`)*
10. **Wound CDS exception modal** *(Rachel catches it)* — Stage 2→3 deterioration, revoke
    PCW dressing delegation under DHS 105.17. *(src: `nurse_rachel_rn_mobile_ambient_ai_wound_cds_exception_modal`)*

### 4.3 PCW EVV / field app (phone frame)
11. **Active visit** — GPS geofence verify, T1019 8-min rounding, ADL checkboxes.
    *(src: `nurse_rachel_field_companion_mobile`)*
12. **Shift kanban** — task timing, voice ADL narrative, client signature seal.
    *(src: `nurse_rachel_pcw_field_companion_shift_kanban`)*
13. **Sandata geofence-deviation exception** *(Rachel catches it)* — >50 ft drift, GPS radar,
    IVR fallback. *(src: `nurse_rachel_pcw_mobile_sandata_evv_geofence_deviation_exception`)*
14. **Shift history / attestation + payroll** — verified clock stamps, billable units, wages.
    *(src: `pcw_shift_history_attestation_ledger` + `nurse_rachel_mobile_title_xix_pcw_payroll`)*

### 4.4 Client / guardian app (phone + kiosk)
15. **Guardian portal home** — live PCW arrival, shift duration, daily vitals, pending forms.
    *(src: `nurse_rachel_guardian_client_mobile_portal`)*
16. **Family kiosk** — large-touch ADL, care-circle, voice companion. *(src: `nurse_rachel_client_family_kiosk`)*
17. **Emergency 911 rapid-RN dispatch** *(Rachel catches it)* — 45s CAD countdown, WebRTC
    supervisor link, lockbox PIN, DNR/anticoagulant alert. *(src: `nurse_rachel_client_kiosk_emergency_911_rapid_rn_dispatch_state`)*
18. **Digital signatures & consents** — annual Title XIX rights, cryptographic stylus pad.
    *(src: `client_guardian_digital_signatures_consents`)*
19. **Secure care-circle comms** — family/care-team chat, translation, HIPAA audit.
    *(src: `nurse_rachel_secure_care_circle_mobile_companion`)*

### 4.5 Platform overview (`prototypes/index.html`)
20. Landing page: the one-platform frame — four app tiles, the Rachel value narrative, a
    light/dark toggle, a link to the backend architecture doc, and an appendix link to the
    raw Stitch gallery for the non-flagship screens.

## 5. Shared fixture dataset (the spine)

One `shared/fixtures.js` holds the entities, extracted from the Stitch HTML so names and
numbers match the mocks:

- **Clients:** Eleanor Jenkins, Arthur Kowalski (40 h/wk high-acuity), + a handful to fill
  the 142-census rollup.
- **PCWs & RNs:** named caregivers with proximity, credentials, competency status.
- **Visits:** each visit carries EVV state (clock-in/out, geofence, T1019 units), ADLs,
  and links to its client + worker.
- **Authorizations:** PA-RF F-11018 / CMS-485 with expiry clocks (drives the day-61 lockout
  and the 14-day amber advisories).
- **Claims:** 837P line items, 999 ack status, AR aging; the $2,856 recoupment case.
- **Agency rollups:** census, clean-claim rate, PA burn, overdue 60-day clocks.

**Invariant:** a change of state in the fixture (e.g. a geofence deviation on Arthur's
10:00 visit) is the *same record* the PCW app flags, the RN app sees, the agency console
counts, and the client app surfaces. This shared object graph is also the first draft of the
backend data model (§7).

## 6. Prototype architecture

```
prototypes/
  index.html                  platform overview + light/dark toggle + links
  shared/
    head.html / nord.css      centralized Nord CDN includes (one-edit jsDelivr swap)
    tokens.css                custom layer: Rachel-violet, compliance clock, EVV pulse
    shell.css                 desktop console chrome + phone-frame chrome
    icons.js                  Material Symbols -> Nord icon-name map (+ SVG fallbacks)
    fixtures.js               the shared dataset (§5)
    app.js                    nav routing, modal wiring, countdown clocks, Rachel strip
  agency/   6 desktop screens
  rn/       4 mobile screens
  pcw/      4 mobile screens
  client/   5 mobile + kiosk screens
```

- **Desktop** screens use `nord-layout` with a `nord-navigation` rail; content in
  `nord-card`/`nord-table`/`nord-stack`.
- **Mobile** screens render inside a CSS **phone frame** on wide viewports and go full-bleed
  under ~480px, so the same file demos on a laptop and a real phone. Kiosk screens use a
  wider tablet frame.
- **Navigation** is hash-based (`#/agency/revenue`), no build step, no server — open
  `index.html` in a browser. `app.js` highlights nav state and wires the inter-app jumps
  (e.g. "view this visit in the agency console").
- **Rachel strip:** a shared component on every screen stating the automated action and
  linking to the evidence (mock BCC receipt), reinforcing the Integrity/Shield story.
- **States:** the three exception screens are reachable both directly (nav) and via a
  triggered modal from their "happy path" parent, so reviewers see cause → catch.

## 7. Backend half — method then target

### 7.1 Method: the gap matrix (built during implementation, not assumed)
Produce `docs/.../backend-gap-matrix.md`: for each flagship screen, list the capabilities it
implies and classify each **exists / stub / missing** by **reading the function body**, not
the name (per the "capability claims need payload evidence" standard — a capable-sounding
stub has misled before). Sources to read:
`packages/clinical-core/clinical_core/{models,policy_pack,pdf_engine}.py`,
`.../{ehr,crm,rag,integrations}/…`, `apps/agency/nurse_rachel_agency/tools/agency_tools.py`,
`apps/client/nurse_rachel_client/{agent,executor,vault,governor}.py`, and
`~/Projects/xibalba-shield/shield/nurse_rachel`.

### 7.2 What already exists (surface survey — to be verified by the matrix)
The repo already carries real modules the mockups surface rather than invent: EHR
(`ehr_service`, 1101-LOC `models`), CRM + caregiver matcher, Sandata Alt-EVV connector,
ForwardHealth **270/271** real-time eligibility and **837P/999** EDI, dual-channel fax,
magic-link e-sign, ADT inpatient sentinel, regulatory RAG, a fillable-PDF AcroForm engine,
a signed `nurse-rachel-wi-medicaid@1.0.0` policy pack with the closed-loop AIS governor, and
the on-device client (`governor`/`executor`/`vault`). The matrix confirms which are
production-real vs. demo stubs.

### 7.3 Target architecture the matrix feeds into
- **Multi-tenant API** (FastAPI) over the existing `clinical-core` models + Postgres,
  exposing the object graph of §5 to all four clients.
- **Identity/session:** per the Cortex production memory — federated identity,
  tenant-bound membership, short-lived scoped sessions, rotation/revocation, audited
  issuance (the pilot's operator bearer tokens are not sufficient for production).
- **Integration adapters:** Sandata EVV, ForwardHealth 837P/999 + 270/271, eFax, e-sign —
  existing connectors promoted behind the API.
- **Agent plane:** Nurse Rachel as the agency agent (`nurse_rachel_agency`), bounded by
  the Shield governor + signed policy pack, emitting Integrity BCC receipts (the Rachel
  strip's "evidence" link).
- **On-device/offline:** the PCW offline cache + the client kiosk run the local Shield
  confinement gate; sync reconciles to the API.

Each flagship screen gets a one-line "wired by" note mapping it to the API surface +
adapter, so the mockup doubles as an API contract sketch.

## 8. Build conventions

- Each screen is a standalone HTML file that includes the shared head, tokens, and `app.js`.
- Content density follows the Stitch source (clinical high-density), re-expressed in Nord
  spacing — do not shrink Nord components below their accessible minimums.
- Accessibility: Nord components are WCAG-oriented out of the box; keep their labels/roles,
  keyboard order, and don't suppress focus rings. Emergency/kiosk states use high-contrast.
- No Tailwind, no Material Symbols font, no Geist/Inter/JetBrains config carried over —
  Nord's type and tokens only, plus the §3 custom layer.

## 9. Acceptance criteria (definition of done)

1. `prototypes/index.html` opens with no server and links all four apps + backend doc.
2. All ~20 flagship screens render in Nord (no residual Stitch teal/Tailwind classes),
   light and dark both legible, mobile screens usable in-frame and full-bleed.
3. The shared fixture makes one visit/claim visibly consistent across ≥3 apps.
4. The three exception screens are reachable from their happy-path parents.
5. The Rachel strip appears on every screen with a plausible automated-action + evidence link.
6. `backend-gap-matrix.md` classifies every flagship capability exists/stub/missing from
   read function bodies, and the target architecture names the API surface per screen.
7. Nothing committed/pushed/deployed; existing backend and `client-web` unmodified.

## 10. Risks & open questions

- **Nord icon coverage** for niche clinical glyphs — mitigated by the SVG fallback; the
  mapping may leave a few approximations, flagged in `icons.js`.
- **Fidelity vs. Nord idiom:** some Stitch layouts are denser than Nord's defaults;
  where they conflict, Nord idiom wins (per the locked decision) and the screen is noted.
- **Backend truth:** the matrix may downgrade some README "implemented & verified" claims to
  stub once bodies are read; that's the point, and will be reported plainly.
- **Open:** should the overview page's appendix actually embed the 51 non-flagship Stitch
  renders, or just link the zip folders? (Default: link, to keep the prototype light.)
