# Unified Implementation Plan: Personal Care Agency OS & ABA Matrix Parity

**Document Version:** 1.0.0  
**Date:** 2026-11-10  
**Author:** Xibalba (COO/CTO & Quantitative Systems Architect)  
**Target System:** Personal Care Agency OS (`~/Projects/personal-care-agency-os`)  
**Design Reference:** Stitch Project [6919755352952531799](https://stitch.withgoogle.com/projects/6919755352952531799) (*Clinical Precision Matrix*, 123 screens)  
**Domain Parity:** ABA Matrix (587 scraped articles & screenshots across 14 operational domains)  

---

## 1. Executive Summary & Architectural Vision

This plan merges three major engineering workstreams into a single, cohesive, production-grade clinical practice management and electronic health records platform:

1. **The Personal Care Agency OS Core:**
   - Multi-port decoupled architecture (Ports 7000–7005).
   - Real, verified public-data and vendor integrations:
     - OIG LEIE & SAM.gov composite exclusion screening (`/api/leie/sync`, `/api/exclusions/check`).
     - NLM Clinical Tables ICD-10 search API (free/keyless).
     - US Census Bureau geocoding engine for verified Sandata lat/long coords.
     - CMS NPPES NPI Registry lookup.
     - WI DSPS live licensure verification and verification log.
     - SRFax HIPAA-compliant cloud fax client (`srfax_client.py`).
     - Claim.md real X12 270/271 eligibility & 837P claims transport (`claim_md_client.py`).
     - Sandata Alt-EVV v2.6 REST client (`sandata_client.py`) with Haversine geofence calculations.
     - Wisconsin ForwardHealth PCST (Personal Care Screening Tool) & Prior Auth Studio.
     - Dedicated Nurse Rachel AI assistant (custom harness with profile isolation).
   - FastAPI backend (`clinical-core`) with SQLite database (`data/clinical_core.db`).

2. **ABA Matrix 100% Feature Parity Scope:**
   - Multi-provider scheduling with automated drive time & mileage buffers.
   - Clinical Assessments & 60-Day Reassessments Studio with Short Term Objectives (STO) goal banks.
   - Clinical data collection with session progress note plagiarism / similarity audits.
   - BACB / Wisconsin DHS 105.17 supervision monitoring calculator & QA audit checklists.
   - Split-rate payroll calculation (Direct care, drive time, mileage at standard rates, overtime 1.5x).
   - EDI 837P transmission, 835 ERA posting, Day-61 recoupment watch, and manual claim reconciliation.

3. **Stitch 123-Screen Design System ("Clinical Precision Matrix"):**
   - High-fidelity visual tokens: Rubik headings, Inter body typography, slate canvas (`#F8FAFC`), medical precision blue (`#0080FF`), trust navy (`#0B3160`), clinical emerald (`#10B981`), dark slate sidebar (`#0F172A`).
   - Standardized component patterns: fixed left navigation rail, persistent top utility bar, slide-over inspection drawers (480px width), kanban dispatch boards, and modal workflows.
   - Responsive multi-device support: Agency Desktop Cloud OS (1280px+), RN Field Companion, PCW Field Portal, and Guardian / Family Portal.

---

## 2. Stitch Screen Catalog & Parity Mapping Matrix

The 123 screens from Stitch Project `6919755352952531799` are mapped across 8 core operational subsystems:

| Subsystem | Stitch Screen Count | Key Screen References | Parity & Module Target |
|---|---|---|---|
| **1. Calendar & Visit Oversight** | 20 screens | `07e43e4971df4ec8873d7544bd6ca889`, `08817b1cc983498bb4d9dd62c52c550f`, `5b1ac21c673f47d49d3f4a7d6166cb13`, `d3bbc1bca39b40949b16b904585fbcdb` | `calendar.js`: Day/Week/Month/Agenda views, automatic driving time buffers, visit inspection drawer, cancellation reason codes. |
| **2. Client Dossiers & Medical EHR** | 24 screens | `2aaa275641d241bb9229501bd87552c8`, `566b9ddadd1e46e7bd6a87387567e06e`, `ae0e3c583c6245e0bb9c9e715fb891fe`, `159cd09e9cf14a1589a6df9965bdaac7` | `ehr.js`: Searchable patient roster, face sheets, problem list, 38 compliance documents, cryptographic vault receipts. |
| **3. Assessments & Clinical Protocols** | 14 screens | `2f7d0d2afd164f7d862f13fdf9e59d3a`, `68cb572898c748fb9a755103505b3fd7`, `2faad2f856ca49b68e1d9f79f7e6c240`, `211f4a0437b5457388fe6f5c6259e3a8` | `assessments.js`: Clinical evaluation wizard, Short Term Objectives (STO), goal banks, mastery criteria, 60-day reassessment countdown. |
| **4. Supervision & QA Compliance** | 6 screens | `163da03d51d64802a52b5ce42fc7b39b`, `5607d50baab94bfb8884c0152878c20d`, `eb24960f28164fe3bd51b90056d5b3c5` | `supervision-qa.js`: BACB 5% ratio calculator, WI DHS 105.17 RN supervision tracker, note similarity & plagiarism audit drawer. |
| **5. Revenue Cycle, 837P & Prior Auth** | 25 screens | `0a973168452f4848aafb1a694347e2b8`, `0977d4c8ee314c788eb7512f2c17719c`, `f155dd63f4c644c4b88cc929e54274ea`, `85df8e6a9a154387ae9294a97e91d033` | `billing.js`: Real Claim.md 837P transmission, 835 ERA posting, EDI 270/271 real-time verification, Day-61 recoupment watch. |
| **6. Payroll & Timesheet Engine** | 4 screens | `b030fb98166d449bbaaadac496ae8ce0`, `213b2979877d4de08dbc5c15306b7da7`, `8ca0464062a54cafbed5a46f40c7fabe` | `payroll.js`: Timesheet batch approvals from verified EVV visits, split rates (care, drive, mileage $0.67/mi), overtime 1.5x engine. |
| **7. Incident Reporting & eMAR** | 7 screens | `3f33e4aa1daf4384970dd1e4b5270ca2`, `05c004c86d9c4ef08c2b10f39c31bf9b`, `30362f9a30284e4a8b9c4436cb5095e3` | `incident-reporting.js` & `emar.js`: Incident intake & regulatory filing wizard, medication administration record master registry. |
| **8. Multi-Branch Governance & Portals** | 23 screens | `85e7b4793de142b78322ae72a004755d`, `c9aaefb55b4947b880c6c17ba4c6fed4`, `4ac0cbfef3e04d098bc89795881026a0`, `37400e79b3e847509fad738088cf32b8` | `telemetry.js`, `desktop-os.html`, `mobile-companion.html`: Regional branch selector, telemetry dashboard, caregiver field clock-in. |

---

## 3. Design Tokens & Visual Hierarchy Harmonization

The design tokens extracted from Stitch project `6919755352952531799` are unified directly into `prototypes/shared/tokens.css`:

```css
:root {
  /* Surface & Canvas System */
  --color-surface: #ffffff;
  --color-surface-slate: #f8fafc;
  --color-surface-muted: #f1f5f9;
  --color-sidebar-navy: #1e293b;
  --color-sidebar-surface: #0f172a;

  /* Brand & Interactive Colors */
  --color-primary: #0080ff;              /* Medical Precision Blue */
  --color-primary-container: #0072e4;
  --color-secondary: #0b3160;            /* Trust Navy */
  --color-tertiary: #10b981;             /* Clinical Emerald */
  
  /* Status & Diagnostic Semantic Tokens */
  --color-status-success: #10b981;
  --color-status-warning: #f59e0b;
  --color-status-alert: #ef4444;
  --color-status-info: #0080ff;
  
  /* Badge Background & Text Pairs */
  --badge-teal-bg: #e6fbf5;  --badge-teal-text: #047857;
  --badge-amber-bg: #fef3c7; --badge-amber-text: #b45309;
  --badge-red-bg: #fee2e2;   --badge-red-text: #b91c1c;
  --badge-blue-bg: #e8f2fd;  --badge-blue-text: #0080ff;

  /* Typography Scale */
  --font-family-headline: 'Rubik', sans-serif;
  --font-family-body: 'Inter', system-ui, -apple-system, sans-serif;
}
```

---

## 4. Execution Roadmap & Staged Milestones

### Phase 1: Local Asset & Screen Catalog Extraction (Immediate)
- Download key Stitch screen HTML files using StitchMCP `download_file`.
- Archive and index the downloaded templates into `prototypes/stitch-screens/`.
- Ensure high-fidelity layout components (slide-over drawers, modals, kanban boards) are directly referenced.

### Phase 2: Design Token & CSS Harmonization (Immediate)
- Update `prototypes/shared/tokens.css` with the complete Stitch *Clinical Precision Matrix* token palette.
- Harmonize `prototypes/DESIGN.md` to reflect the unified branding.
- Apply Rubik headline font and Inter body font styling globally across `desktop-os.html` and `mobile-companion.html`.

### Phase 3: Module Suite & Parity Gallery Integration (Immediate)
- Fully wire the newly created parity modules into `prototypes/shared/modules/index.js`:
  - `calendar.js` (Multi-provider Calendar & Visit Oversight)
  - `assessments.js` (Assessments & Protocols Studio)
  - `data-collection.js` (Clinical Data Collection & Observations)
  - `graphs.js` (Clinical Graphs & Progress Analytics)
  - `supervision-qa.js` (Supervision Monitoring & QA Center)
  - `payroll.js` (Payroll & Split-Rate Timesheets)
  - `abamatrix-parity.js` (Interactive Reference Gallery with 587 screenshots)
- Add incident reporting (`incident-reporting.js`) and eMAR (`emar.js`) modules.
- Ensure all modules render smoothly with zero JavaScript console errors.

### Phase 4: Backend API Extensions in `clinical-core` (Immediate)
- In `packages/clinical-core/clinical_core/api/routers/`:
  - Extend `ehr.py` with endpoints for assessments, targets, and medications.
  - Add calendar session endpoints in `calendar.py` or `ehr.py`.
  - Add QA supervision endpoints for compliance ratio queries.
  - Add payroll timesheet calculation endpoints.

### Phase 5: Multi-Port Server & Companion App Deployment (Immediate)
- Update `prototypes/serve-apps.mjs` to mount:
  - Port 7000: Platform Hub (`index.html`)
  - Port 7001: Agency Desktop Cloud OS (`desktop-os.html`)
  - Port 7002: RN Field Companion (`rn-mobile.html`)
  - Port 7003: PCW Field & Job Portal (`pcw-mobile.html`)
  - Port 7004: Client & Family Care Portal (`client-mobile.html`)
  - Dedicated route `/mobile` & `/companion`: `mobile-companion.html`
  - Port 7005: FastAPI clinical-core backend proxy
- Run `node prototypes/serve-apps.mjs` in background.

### Phase 6: Automated Multi-Port Validation & Quality Gate (Immediate)
- Execute `node prototypes/validate-ports.mjs`.
- Verify 100% pass rate across all ports (HTTP 200 OK, single top/bottom nav invariant, zero console crashes).
- Verify that every module in `desktop-os.html` renders interactive UI content without stubs or missing references.
