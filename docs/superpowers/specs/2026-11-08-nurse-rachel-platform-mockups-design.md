# Nurse Rachel Platform — Four-App Mockups & Backend Wiring

**Design spec**
**Date:** 2026-11-08
**Author:** Xibalba (Claude Code session)
**Repo:** `~/Projects/nurse-rachel` (separate product; not governed by the `xb-wt` worktree workflow — work happens on `main`, no commit without explicit request)
**Status:** Approved, then amended during build (see Amendment A). As-built.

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
`.../{ehr,crm,rag,integrations}/…`, `apps/agency/hermes_agency/tools/agency_tools.py`,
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
- **Agent plane:** Nurse Rachel as the Hermes agency agent (`hermes_agency`), bounded by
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
