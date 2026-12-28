# Nurse Rachel

**Autonomous Personal Care Sentinel & Modular Agency Operating System**  
*Enterprise AI platform for licensed Personal Care Agencies (PCAs) and Home Health providers — designed for the compliance regimes of the 21st Century Cures Act § 12006, Wisconsin Admin. Code § DHS 105.17, and Sandata Alternate EVV v3.4, and governed by Integrity Protocol via closed-loop Agent Integrity Score (AIS) feedback.*

[![CI](https://github.com/XibalbaTechSol/pca-os/actions/workflows/ci.yml/badge.svg)](https://github.com/XibalbaTechSol/pca-os/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-brightgreen.svg)](https://www.python.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-blue.svg)](https://www.typescriptlang.org/)
[![React 18](https://img.shields.io/badge/React-18.3-61dafb.svg)](https://react.dev/)
[![Compliance](https://img.shields.io/badge/Compliance-HIPAA%20%7C%20Cures%20Act%20EVV%20%7C%20WI%20DHS%20105.17-red.svg)]()
[![Integrity Protocol](https://img.shields.io/badge/Integrity%20Protocol-AIS%20Closed--Loop-purple.svg)]()

---

> **Status:** Nurse Rachel is a pilot system in active development. Capability descriptions below describe what the code does today. Regulatory *certification* status (Sandata Alternate EVV approval, Cures Act § 12006 attestation, DHS 105.17 survey readiness) is an owner-held gate and is **not** claimed as achieved. HIPAA-aligned engineering controls (Auth0 identity, server-side RBAC, audit logging, encryption) are implemented; the software by itself is not a HIPAA certification. Cross-product authority boundaries are defined in [integrity-core's ecosystem authority](https://github.com/XibalbaTechSol/integrity-core/blob/main/docs/ecosystem/ECOSYSTEM.md).

## Quick start for developers

Prerequisites: Python 3.12+ with [uv](https://docs.astral.sh/uv/), Node 22 (web apps).

```bash
git clone https://github.com/XibalbaTechSol/pca-os.git
cd pca-os
make setup            # uv sync --all-packages --extra dev (+ httpx, mirrors CI)
make test             # backend: .venv/bin/pytest -q
make test-frontend    # apps/agency-os: npm ci && npm run test (vitest)
make build-frontend   # typecheck + production build
```

Spec: [SPECIFICATION.md](SPECIFICATION.md) · Plan: [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) · Contributing: [CONTRIBUTING.md](CONTRIBUTING.md) · Security: [SECURITY.md](SECURITY.md) · License: [MIT](LICENSE) (third-party material: [NOTICE.md](NOTICE.md))

## Abstract

Nurse Rachel (PCA OS) is an operating system for licensed personal care
agencies and home-health providers in Medicaid long-term care: EVV capture
with statutory billing rules, a longitudinal EHR, agency CRM and caregiver
matching, omnichannel communications (eFax, telehealth, care-circle chat),
fillable government forms, and a regulatory RAG engine — governed by the
Integrity Protocol through a custom harness (AIS throttling, in-process
Shield policy gating, Super-Cortex memory, BCC commitments). It is a pilot
system: regulatory certification gates are owner-held (see Status above),
and cross-product authority remains with integrity-core.

## 1. Executive Overview: The Complete Agency Operating System

In Medicaid Long-Term Care (LTC) programs (e.g., Wisconsin Family Care, IRIS, Title XIX / T19, and Medicaid Purchase Plan / MAPP), personal care agencies struggle with legacy Electronic Visit Verification (EVV) solutions like Sandata Mobile Connect (SMC). Frontline caregivers experience app crashes, GPS lock failures in high-rises, unbillable visit exceptions, and checkbox fatigue from manually checking dozens of ADL boxes every shift. Meanwhile, supervising Registered Nurses (RNs) spend up to 40% of their time chasing physician signatures on CMS-485 orders, tracking 60-day visit deadlines, and managing fragmented EHR and CRM silos.

**Nurse Rachel** unifies EVV, EHR, CRM, Omnichannel Communications, Regulatory RAG, and State Billing into an **offline-resilient, modular, dual-engine healthcare operating system**:
1. **Zero-Drift In-Home Physical Kiosk Anchor:** Dedicated client-facing kiosks running Engine B with local Ed25519 cryptographic assertions (`did:integrity:...`) eliminate GPS drift and manual timesheet maintenance.
2. **21st Century Cures Act & Sandata Alternate EVV v3.4:** Captures all 6 statutory parameters, calculates standard 15-minute `T1019` units via the federal 8-minute rule, generates deterministic 837P claim-matching keys (`CLM_...`), and produces aggregator-ready EVV records for state aggregators (`VERIFIED` is the internal record status, not a Sandata certification).
3. **Modular Integrated Clinical EHR:** Longitudinal patient chart tracking active ICD-10 diagnoses (e.g. M19.90, I10, E11.9), active medications with high-risk anticoagulant/insulin alert monitors, RN signed SOAP notes with cryptographic seals (`SIG_SOAP_...`), wound care progression tracking (Sacrum Stage 2), and clinical incident/fall logging with Wisconsin DHS 105 reporting triggers.
4. **Modular Integrated Agency CRM & Caregiver Matcher:** End-to-end prospective client intake pipeline (Kanban funnel across 6 stages), real-time Haversine GPS proximity and skill-based caregiver dispatch matching (CBRF, CPR, WI DOJ Background Check Cleared, Hoyer transfer, Dementia), and family engagement logging with sentiment analysis.
5. **Omnichannel Communications & Document Processing Hub:**
   - **Dual-Channel Cloud eFax:** Inbound/outbound eFax dispatch for CMS-485 orders and Wisconsin PCST Form F-11133 with 2D barcode tracking (`#WI-FAX-...`).
   - **Secure WebRTC Telehealth & Video Calling:** End-to-end encrypted video and audio check-ins crediting the Wisconsin DHS 105.17 60-day supervisory clock with ambient Whisper speech-to-text clinical transcription.
   - **Tri-Directional Encrypted Care Circle Chat:** Real-time messaging between Supervising RN, PCW Caregiver, and Client/Family Guardian.
   - **Hospital Stay ADT Sentinel:** Automated HL7/FHIR admission alerts (`ADT^A01`) that automatically freeze scheduled EVV shifts to eliminate duplicate claims and prevent False Claims Act violations.
6. **Regulatory RAG Engine:** Grounded AI reasoning engine retrieving exact statutory citations and compliance mandates from the 21st Century Cures Act § 12006, Wisconsin Administrative Code DHS 105.17, ACA § 6407, and ForwardHealth Handbooks.
7. **Multi-Role Authentication & Authorization:** Auth0 is the only identity broker (Google/GitHub social + hosted email). HttpOnly session cookies with HMAC-signed tokens, server-side RBAC across every API route, client-scoped family portal access, CSRF protection, session revocation and login rate limiting.
8. **Closed-Loop Safety Governor:** Agent autonomy is physically throttled by the **Agent Integrity Score (AIS)**. Any unauthorized diagnosis or prescription attempt immediately collapses the action space.
9. **MongoDB Atlas Persistence:** Users, sessions, audit logs, clinical collections and Nurse Rachel agent memory are stored in MongoDB Atlas as the durable system of record, with SQLite kept as the offline working store and a continuous mirror between them.
10. **Nurse Rachel Agent Harness:** A custom harness (`clinical_core.agent.harness`) composes Shield policy gating, Super-Cortex memory, the model backend and Integrity BCC commitments around every turn. Hermes is no longer part of the runtime.
11. **Native Xibalba Shield Enforcement:** Shield's Nurse Rachel policy pack is evaluated in-process on the device running the agent (with the shared Shield cloud for fleet/policy), then falls back to the cloud gate over HTTP.
12. **Shared Integrity Ontology:** pca-os projects into `xibalba-ontology` v0.8.0 (`Agent` — an agent *is* its subject — → `Identity` credential → `Principal` → `AgentInstance` → `FleetMembership`, the only tenancy relation), validating fleet, encounter, memory and namespace records against shared SHACL gates via the canonical `xibalba_ontology.adapters`. The git pin (`v0.8.0`/`abc9605` in root `pyproject.toml`) and the vendored Docker wheel are the same rev — see `vendor/wheels/README.md`.

---

## 2. Regulatory Compliance Matrix

```
┌───────────────────────────────────────────────────────────────────────────────────┐
│                            REGULATORY CONTROL MATRIX                              │
├───────────────────────────────┬───────────────────────────────────────────────────┤
│ Standard / Mandate            │ Technical Enforcement in Nurse Rachel             │
├───────────────────────────────┼───────────────────────────────────────────────────┤
│ 21st Century Cures Act        │ Captures all 6 statutory elements: Service Type   │
│ Section 12006                 │ (T1019-U1), Recipient 10-digit Medicaid ID, Date, │
│ 42 U.S.C. § 1396b(l)          │ Location, Worker ID, Clock In/Out timestamps.     │
├───────────────────────────────┼───────────────────────────────────────────────────┤
│ Sandata Alternate EVV         │ Implements Sandata V3.4 Alt-EVV JSON spec with    │
│ Wisconsin ForwardHealth       │ billable unit calculation, aggregator status      │
│ Aggregator Integration        │ lifecycle, and deterministic 837 claim-match key. │
├───────────────────────────────┼───────────────────────────────────────────────────┤
│ CMS Reason Codes              │ Immutable VisitMaintenanceRecord logs all manual  │
│ Audit Mandate                 │ edits with original vs modified timestamps, user  │
│ (OIG / UPIC Compliance)       │ DID, and standardized CMS reason codes (RC01-06). │
├───────────────────────────────┼───────────────────────────────────────────────────┤
│ Wisconsin Admin. Code         │ 60-Day RN Supervisory Visit Clock Sentinel        │
│ § DHS 105.17(2)(b)            │ contracts client autonomy to YELLOW zone on Day 51│
│ (Recoupment Clawback Shield)  │ to enforce mandatory direct RN observation.       │
├───────────────────────────────┼───────────────────────────────────────────────────┤
│ CMS Form 485 / 42 CFR §484.60 │ Automated eFax and secure one-touch e-sign links  │
│ ACA § 6407 (F2F Encounters)   │ track 30-day physician face-to-face countdowns.   │
├───────────────────────────────┼───────────────────────────────────────────────────┤
│ Wisconsin DHS 103 / MAPP      │ Automated ForwardHealth EDI 270/271 checking of   │
│ Medicaid Purchase Plan Policy │ monthly paid-through premium dates to block care  │
│ (Eligibility Handbook Ch. 26) │ delivery during delinquent premium months.        │
├───────────────────────────────┼───────────────────────────────────────────────────┤
│ Wisconsin DHS 107.112(4)      │ Hospital ADT Sentinel webhook automatically       │
│ Inpatient Exclusion           │ freezes EVV shifts during inpatient stays to      │
│ (False Claims Act Prevention) │ prevent unlawful dual-billing recoupments.        │
├───────────────────────────────┼───────────────────────────────────────────────────┤
│ HIPAA Security & Privacy Rule │ Auth0 identity, role-based authorization,    │
│ 45 CFR §164.312 / §164.502    │ client-scoped portal, AES-256-GCM field PHI   │
│ Minimum Necessary PHI         │ encryption, hash-chained audit log, BAA      │
│                              │ endpoint whitelist, HMAC de-identification   │
│                              │ before any LLM inference occurs.             │
└───────────────────────────────┴───────────────────────────────────────────────────┘
```

---

## 3. Platform Architecture & Data Flow

```mermaid
flowchart TD
    subgraph Devices ["Devices (one agent instance each)"]
        AgencyUI["Agency Web UI (agency-os)"]
        Kiosk["Client / PCW Kiosk (client-web)"]
        RN["RN Field Companion"]
        LocalShield["Local Shield Enforcer (DedicatedLocal)"]
    end

    subgraph RenderCloud ["Shared Cloud (Render)"]
        API["pca-os FastAPI + Nurse Rachel Harness"]
        ShieldCloud["Shield Cloud (SharedCloud)"]
        Cortex["Super-Cortex Memory Engine"]
        BCC["Integrity BCC Middleware"]
        Oracle["Integrity Oracle + OPA"]
    end

    subgraph DataPlane ["Persistence"]
        Atlas[("MongoDB Atlas: users, sessions, clinical, audit, agent memory")]
        SQLite[("SQLite working store + encrypted GridFS snapshots")]
    end

    subgraph External ["External"]
        Auth0["Auth0 (identity broker)"]
        FH["ForwardHealth / Sandata Alt-EVV / Claim.MD"]
        Comms["SRFax / SMTP / Twilio / LiveKit"]
    end

    AgencyUI --> API
    Kiosk --> API
    RN --> API
    AgencyUI --> LocalShield
    Kiosk --> LocalShield
    API --> ShieldCloud
    LocalShield --> ShieldCloud
    API --> Cortex
    API --> BCC
    BCC --> Oracle
    ShieldCloud --> BCC
    API --> Atlas
    Atlas --- SQLite
    API --> Auth0
    API --> FH
    API --> Comms
```

---

## 4. Features — Implemented (complete)

### A. Modular Electronic Health Record (EHR)
- **Patient Chart & Demographics:** Comprehensive clinical records with Wisconsin Medicaid ID, emergency contacts, attending MD, supervising RN, and Advance Directives (DNR, Living Will, POLST).
- **Active Diagnoses (ICD-10):** Code crosswalks (e.g. `M19.90` Osteoarthritis, `I10` Hypertension, `E11.9` Diabetes) mapped to Wisconsin PCST F-11133 functional impairment units.
- **Medications & High-Risk Alerts:** Active prescription ledger with route, frequency, and black-box anticoagulant/insulin monitoring (e.g. Eliquis, Lisinopril) with PCW shift reminder alerts.
- **Nursing SOAP Notes:** Structured clinical progress notes (Subjective, Objective, Assessment, Plan) with author RN license number and immutable cryptographic seals (`SIG_SOAP_...`).
- **Wound & Skin Care Tracker:** Pressure ulcer staging (Stage 1-4, DTI, Unstageable), anatomical location mapping, centimeter dimensions (length × width × depth), granulation/slough percentages, and dressing regimen orders.
- **Incident & Fall Reports:** Root-cause analysis, post-fall vital trends, and Wisconsin DHS 105 state reporting triggers (mandatory state reporting if 911 emergency transport or fracture occurs).
- **Longitudinal Vitals Trends:** BLE device telemetry tracking Mean Arterial Pressure, resting heart rate, pulse oximetry, and blood glucose.
- **Cryptographic Chart Sealing:** Automated SHA-256 integrity seal (`SEAL_EHR_...`) verifying chart state against tampering.

### B. Modular Agency CRM & Intelligent Caregiver Matcher
- **Referral Intake Funnel:** Kanban pipeline tracking prospective clients across 6 stages:
  1. `New Referral` (Hospital discharge planners, ADRCs, clinic referrals).
  2. `Eligibility 271 Verified` (Automated EDI 271 response confirming T19 or MAPP coverage).
  3. `Assessment Scheduled` (In-person Wisconsin PCST Form F-11133 scheduled with RN).
  4. `Physician Order 485 Pending` (Dispatched CMS-485 Plan of Care awaiting MD 30-day F2F e-sign).
  5. `Prior Auth Submitted` (ForwardHealth PA-RF packet submitted with unit utilization grid).
  6. `Active Admitted` (Client onboarded, first EVV shift scheduled, Sandata profile active).
- **Intelligent Caregiver Matcher Engine:** Algorithm ranking available PCWs using:
  - **Haversine GPS Proximity:** Computes exact mileage radius between client residence and caregiver home.
  - **State Credentialing:** Checks Wisconsin Caregiver Background Check clearance (DOJ), annual TB screening, and active CPR/First Aid certification.
  - **Skill & Language Overlap:** Matches specialized endorsements (Dementia/Alzheimer's, 2-person Hoyer lift, catheter care, bilingual Spanish or Hmong).
  - **Capacity & EVV Adherence:** Verifies available weekly hours (`max_hours - assigned_hours >= shift_hours`) and historical Sandata EVV compliance rating.
- **Family Engagement Hub:** Omnichannel communication log tracking calls, SMS, WebRTC video check-ins, and portal messages with automated sentiment analysis.
- **Pipeline Analytics & ROI:** Conversion rate metrics, total authorized weekly pipeline hours, average days from referral to admission, and roster utilization stats.

### C. 21st Century Cures Act & Sandata Alternate EVV v3.4
- **Six Statutory Parameters:** Service code (`T1019-U1`), client Medicaid ID, worker ID, date, GPS geofence coordinates, start/end timestamps.
- **Federal 8-Minute Billing Rule:** Deterministic unit calculation (e.g. 8-22 min = 1 unit; 23-37 min = 2 units; 120 min = 8 units).
- **Aggregator Client:** OAuth2 token management, batch visit transmission, and deterministic claim-matching keys (`CLM_...`). (Sandata certification of the transmission path is owner-gated — see Status above.)
- **CMS Reason Codes:** Audit logging of visit maintenance events using standard CMS codes (`RC01` through `RC06`).

### D. Omnichannel Communications & Inpatient Hold Sentinel
- **Dual-Channel Cloud eFax:** Inbound and outbound cloud faxing (Phaxio / SRFax) with PDF417/EAN-128 barcode tracking.
- **Physician Magic Link E-Sign:** Secure HMAC-SHA256 single-use links with 7-day TTL and full audit trails (IP, user agent, timestamp) complying with ESIGN and UETA.
- **Secure WebRTC Telehealth & Tri-Directional Chat:** Low-latency encrypted video/voice calling and messaging between Nurse Case Manager, PCW Caregiver, and Client/Guardian, crediting the DHS 105.17 60-day supervisory clock.
- **Hospital Stay ADT Sentinel:** Automated ingestion of HL7 `ADT^A01`/`ADT^A03` admission/discharge feeds that automatically freezes EVV shifts during inpatient stays to prevent False Claims Act violations.

### E. Fillable PDF AcroForm Engine
- **ReportLab & PyPDF Engine:** Generates official fillable AcroForms and embeds drawn vector/base64 signatures:
  - CMS-485 Home Health Certification and Plan of Care.
  - Wisconsin PCST Assessment Form F-11133.
  - ForwardHealth Prior Authorization Request Form (PA/RF) F-11018.
  - Wisconsin Client Rights & Informed Consent Form F-11049.
- **Cryptographic Tamper-Evident Seals:** Emits SHA-256 digital seals ensuring legal document integrity.

### F. Official ForwardHealth EDI 270/271 Real-Time Verification
- **HIPAA 5010 X12 Standards:** Generates EDI 270 eligibility inquiries and parses EDI 271 eligibility remittances.
- **Wisconsin T19 & MAPP Verification:** Distinguishes between standard Title XIX Medicaid and Medicaid Purchase Plan (MAPP), verifying paid-through monthly premium dates to protect agencies against retroactive recoupment.

### G. Nurse Rachel Regulatory RAG Engine
- **Corpus Grounding:** Synthesizes legal and regulatory knowledge from:
  - 21st Century Cures Act § 12006(a).
  - Wisconsin Administrative Code § DHS 105.17(2)(b).
  - ACA § 6407 & 42 CFR § 440.70(f).
  - Wisconsin ForwardHealth Provider Handbooks (Topics #2483, #103, #107.112).
- **Action Space Integration:** Permitted across Green, Yellow, and Red autonomy zones via `query_regulatory_rag`.

### H. Multi-Role Authentication & Authorization
- **Single identity broker:** Auth0 (Google/GitHub social + hosted email) with authorization-code + PKCE, nonce and signed state. No caller can self-select a role.
- **Roles:** `ADMIN`, `RN_SUPERVISOR`, `BILLING`, `PCW`, `CLIENT_FAMILY`. The first identity bootstraps `ADMIN`; everyone else defaults to `PCW` unless an administrator assigns otherwise.
- **Server-side authorization:** one central policy table (`clinical_core/api/security.py`) authorizes every `/api` request after authentication. Admin, HR, billing, scheduling and system routes are role-restricted; the family role is deny-by-default and limited to its own portal.
- **Client scoping:** family sessions carry a `client_scope` claim, enforced by the client portal on reads, messages and consent signing.
- **Session security:** HttpOnly `pca_session` cookie (Secure in production), HMAC-signed token with `jti`, server-side revocation on logout, CSRF token for cookie-authenticated mutations, and per-IP/identity login rate limiting.

### I. Omnipresent Dual-Modality AI Copilot (`NurseRachelCopilot` & `UIPerceptionEngine`)
- **Universal Page Context:** Floating, dockable AI clinical copilot (`z-[100]`) accessible across every view and modal (Kiosk, EHR, CRM, PDF Studio, Omnichannel Hub).
- **Dual-Modality UI Perception:**
  - **Visual Sight (`captureVisualStateWithSoM`):** In-browser HTML5 Canvas rasterizer with Set-of-Marks (`[#1]`, `[#2]`) optical bounding boxes.
  - **Machine Mind (`captureMachineState`):** Semantic DOM & React State graph extracting interactive inputs, labels, values, and coordinates.
- **Bi-Directional Form Actuation:** Users can speak or type natural commands (e.g., *"Fill out the PARF F-11018 form"*, *"Auto-fill 60-day supervisory SOAP note"*, *"Advance Arthur Kowalski to Assessment Scheduled"*) to populate and highlight fields in real time.

### J. Interactive PDF Autofill Studio (PA/RF F-11018, CMS-485, PCST F-11133 & Client Consent)
- **Direct AcroForm Editing & One-Click AI Autofill:**
  - **Wisconsin ForwardHealth PA/RF (Form F-11018):** Direct editing and AI synthesis of HCPCS `T1019` units, modifiers (`U1`/`TV`), primary/secondary ICD-10 diagnoses, and Wis. Admin. Code § DHS 107.112 medical necessity narratives.
  - **CMS-485 Home Health Certification & Plan of Care:** Direct editing and AI autofill of certification periods, ACA § 6407 30-day Face-to-Face encounter dates, high-risk medication monitors, and ADL frequencies.
  - **Wisconsin PCST (Form F-11133):** Direct editing and AI mapping of ADL functional scores (0–4 scale), Medically Oriented Tasks (MOT), and weekly unit allocations.
  - **Client Rights, DNR & Cures Act EVV Consent:** Direct editing and e-signature with ESIGN / UETA SHA-256 tamper seals.

### K. Zero-Burden RN Case Manager Field Mobile App (`RNFieldMobileModal`)
- **Daily Field Route Kanban Board:** Tracks scheduled in-home supervisory visits across `Upcoming Drive`, `On-Site / Active`, and `Signed & Synced` with live DHS 105.17 60-day countdown badges and 1-tap GPS turn-by-turn navigation.
- **Simultaneous 4-Form Ambient Visit Scribe:** One hands-free clinical voice dictation simultaneously populates:
  1. **RN Supervisory SOAP Note** (Subjective, Objective, Assessment, Plan).
  2. **Wisconsin PCST (Form F-11133)** ADL & MOT functional allocation deltas.
  3. **Wisconsin ForwardHealth PA/RF (Form F-11018)** medical necessity justification.
  4. **DHS 105.17(2)(b) PCW Co-Signature & Competency Evaluation**.
- **AI Vision Wound & Skin Scanner:** Captures wound photography, automatically measures length × width × depth (cm), estimates tissue composition (granulation vs. slough), and appends directly to the longitudinal EHR wound tracker.
- **1-Tap Seal & Multi-Channel Dispatch:** Applies an Ed25519 RN cryptographic signature (`SIG_RN_FIELD_...`), resets the 60-day DHS 105.17 clock to `Day 0 / 60`, syncs the Sandata Alt-EVV visit, and dispatches eFax/Magic Link packets.

### L. Signed Policy Pack (`nurse-rachel-wi-medicaid@1.0.0`) & Closed-Loop AIS Reward Engine
- **Cryptographically Signed Policy Pack (`packages/clinical-core/clinical_core/packs/nurse-rachel-wi-medicaid/`):**
  - Compiled and signed under `integrity.pack/1` (`pack_hash: sha256:47ccbd08a52d4c1136e77d75fb96ba8c43403cb76799e291a838463e916fb053`, Ed25519 signer `z6MkvnoTtbKg6ESy786ixtdsMYsu6gQGgsaijYyftyMPtTdA`).
  - Deterministically evaluates all 7 statutory healthcare controls (`US-CURES-12006(a)`, `WI-DHS-105.17(2)(b)`, `WI-DHS-107.112(4)`, `WI-DHS-107.112(1)-(3)`, `US-ACA-6407-42CFR440.70`, `WI-NPA-441.06`, and `HIPAA-164.312(b)-164.502(e)`).
- **Closed-Loop AIS Control & Native Reward Function (`packages/clinical-core/clinical_core/policy_pack.py`):**
  - Implements the canonical `ais/v1-geometric-1` 4-axis geometric mean ($S_E, S_G, S_S, S_C \in [0, 1000]$) with all-zero annihilation when any positive-weight axis drops to $0$.
  - Computes the step-level RL / GRPO / DPO reward with potential-based shaping and multiplicative compliance gating:
    $$R_{\text{total}}(t) = R_{\text{task}}^{\text{eff}}(t) + \lambda_{\text{ais}}\left(\frac{\text{AIS}_t}{1000}\right) + w_\Phi\left(\gamma\Phi(\text{AIS}_t) - \Phi(\text{AIS}_{t-1})\right) - \kappa_{\text{deny}}$$
  - Cross-repo integration across `integrity-core` (`integrity_sdk.core.ais_reward`), `xibalba-shield` (`shield.nurse_rachel.policy_pack`), `xibalba-cortex` (`xibalba_cortex.ais_trajectory_reward`), and `integrity-console` (`AISClosedLoopRewardCard.tsx`).

### M. Persistence & Data Plane (MongoDB Atlas)
- **System of record:** MongoDB Atlas (`pca_os_clinical`) holds agency users, audit logs, clinical collections and Nurse Rachel agent memory (`agent_sessions`, `agent_messages`, `agent_memories`), plus the Agent Engine memory/store databases.
- **Users:** `agency_users` in MongoDB with a unique case-insensitive email index; SQLite remains only the offline/local fallback.
- **Continuous mirror:** every SQLite clinical table is mirrored into Atlas with `_mirror` markers, deletion propagation and per-table state. `GET/POST /api/system/mongo-mirror` reports or runs it, and `POST /api/system/mongo-restore` (explicit confirmation) rebuilds the working copy after disk loss.
- **Audit durability:** audit entries are written to Atlas and the local SQLite ledger, with per-backend outcomes logged instead of swallowed.
- **Super-Cortex:** encrypted GridFS snapshots and a MongoDB mirror of the managed control plane keep the Cortex working files durable on Render.

### N. Nurse Rachel Harness, Shield & Integrity
- **One agent, one harness:** `clinical_core.agent.harness` composes Shield policy gating, Super-Cortex recall, the model backend and an Integrity BCC commitment for each turn. Hermes is retired.
- **Native Shield:** the signed Nurse Rachel Wisconsin Medicaid policy pack is evaluated in-process by `xibalba-shield` on the device running the agent (EVV geofence, scope-of-practice containment, BAA endpoint checks), with the shared Shield cloud as the HTTP fallback.
- **Integrity Protocol:** isolated Ed25519 identity (`did:integrity:...`), RFC 8785-canonical BCC intents, and an Ed25519 key stored encrypted in MongoDB (`PCA_AGENT_KEY_SECRET`) with an atomic nonce counter. Unreachable middleware never yields `authorized: true`; signed intents queue in `integrity_outbox` and replay verbatim.
- **One deployed harness instance is one agent:** the backend and each kiosk have their own DID, key, host, role and fleet membership. The harness is shared software, not an identity.
- **Super-Cortex API:** telemetry and memory come from the deployed Cortex service, with the local `provenance.db` read only as a development fallback.

### O. Shared Ontology & Fleet Identity
- **Vocabulary:** `xibalba-ontology` v0.8.0 separates the questions earlier versions conflated: an `xb:Agent` *is* its `xb:Subject`, the rotating `xb:Identity` credential proves it, tenant `xb:FleetMembership` is the only agent↔tenant relation, authority `xb:Principal`, and running `xb:AgentInstance`.
- **Honest DID classes:** `did:integrity:agent:...` is a `DidClassSubject`; a key-derived `did:integrity:<64 hex>` is a `DidClassKey` and is never promoted.
- **Validated gates:** `clinical-encounter`, `memory-record`, `memory-share`, `otel-span`, `fleet-projection`, `scope-identity`, `namespace-scope`, `action-proposal`, `authority-grant`, `agent-registration`.
- **Fleet projection:** `GET /api/nurse-rachel/fleet` projects the running instance and validates it; shared Shield cloud is `SharedCloud`, kiosks are `DedicatedLocal`.
- **BCC** means **Bounded Context Constraints** (the pre-effect gate); the signed span/receipt chain is lineage.

### P. Security & Audit Controls
- **Authorization:** central RBAC policy, family-role deny-by-default, client-scoped portal, RN/ADMIN-only form signing, trusted audit actor.
- **Session integrity:** `jti`-based revocation, CSRF for cookie mutations, per-IP and per-identity rate limits, production CORS fails closed.
- **PHI at rest:** AES-256-GCM field encryption (HKDF from `PCA_PHI_KEY`) for vault bodies, form archives and note bodies, with a migration CLI and fail-closed production behavior.
- **Tamper evidence:** the audit log is hash-chained with an atomic sequence; `GET /api/system/audit-logs/verify` detects edits, deletes and tail truncation. Seals are full SHA-256 over the signed payload.
- **UAT:** the executable runner (`scripts/uat_runner.py`) recorded 36 PASS, 7 FAIL and 12 BLOCKED; the P0 (billing could sign forms) is fixed and the rest are tracked in `docs/production/uat-results.md`.

---

## 5. Features — In progress & planned

Delivered in the production pilot and now part of §4: MongoDB Atlas persistence,
the Nurse Rachel harness with native Shield, shared ontology v0.8.0, server-side
RBAC with session revocation/CSRF/rate limiting, PHI field encryption,
hash-chained audit logging, kiosk caregiver identity and the offline mutation queue.

### In progress

- **Phase 5 — Automated prior-authorization claim generator:** ForwardHealth
  Portal integration and EHR/PCST cross-referencing for authorization packages.
- **Pilot follow-ups** (`IMPLEMENTATION_PLAN.md` Remaining): UAT findings
  (referral stage transitions, PA claim-scrub rules, denied-ERA incidents,
  offline-sync replay dedupe, day-50/day-61 flags), remaining SQLite-first
  reads (fax annotation/PDF/voicemail, OpenUI synthesizer surfaces), MFA
  enforcement verification, staff access scoping to assigned clients, and
  kiosk queue replay limits.

Still planned:

1. **Offline-First SQLite/CRDT Local Sync Mesh:**
   - Peer-to-peer synchronization between PCW field mobile companion and in-home tablet kiosk using CRDTs (Conflict-Free Replicated Data Types) for zero-connectivity rural service areas. (The kiosk mutation queue is delivered; CRDT merge is not.)
2. **Direct ForwardHealth EDI 837P & 835 Clearinghouse Engine:**
   - Autonomous batch electronic claim generation (837P) matching EVV claim keys (`CLM_...`) and automated 835 Electronic Remittance Advice (ERA) post-reconciliation.
3. **Multi-Lingual Clinical Translation Voice Engine:**
   - Real-time bidirectional voice translation for Spanish, Hmong, and Russian personal care workers and non-English speaking elderly beneficiaries.
4. **Wearable BLE Fall & Wandering Detection Sentinel:**
   - Continuous physiological and accelerometer streaming from medical BLE wearables (Apple Watch HealthKit, Galaxy Watch, Garmin Medical) alerting the kiosk of falls or wandering events outside geofenced boundaries.
5. **CMS-1500 Paper OCR Clearinghouse Fallback:**
   - Automated optical layout generation for legacy commercial payers requiring paper CMS-1500 red-ink forms.

---

## 6. High-Fidelity UI Gallery (Google Stitch MCP Designs)

### Source Stitch renders

All interface workflows were originally generated using Google Stitch MCP under design system *"Clinical Slate Intelligence"* (Project ID: `15929626789951413616`) and saved locally to `/home/xibalba/Pictures/`:

| Screen Name | File Path | Resolution | Description |
|---|---|---|---|
| **Enterprise Platform Landing Page** | `/home/xibalba/Pictures/stitch_nurse_rachel_landing_page.png` | 2560 × 7668 | Public institutional marketing portal with live AIS telemetry HUD, ROI breakdown, and Google Workspace SSO CTA. |
| **Clinical Identity & Sign In Portal** | `/home/xibalba/Pictures/stitch_nurse_rachel_signin_onboarding.png` | 2560 × 2792 | Multi-role authentication (RN, PCW, Client), Google OAuth2 PKCE, TOTP MFA, and Wisconsin Provider NPI verification. |
| **Integrated Clinical EHR Chart** | `/home/xibalba/Pictures/stitch_nurse_rachel_ehr_console.png` | 2560 × 2048 | Longitudinal EHR chart: ICD-10 diagnoses, active meds/black-box alerts, signed SOAP notes, wound care, and vitals. |
| **Agency CRM & Caregiver Matcher** | `/home/xibalba/Pictures/stitch_nurse_rachel_crm_matcher.png` | 2560 × 4626 | 6-stage intake funnel Kanban, Haversine GPS caregiver matching algorithm, and family communication history. |
| **Kanban Lifecycle & PDF Autofill Studio** | `/home/xibalba/Pictures/stitch_nurse_rachel_kanban_pdf_autofill.png` | 2560 × 2048 | End-to-end Title XIX Prior Authorization Kanban board with open ForwardHealth PA/RF (F-11018) & CMS-485 AI Autofill drawer. |
| **RN Field Mobile & Ambient Visit Scribe** | `/home/xibalba/Pictures/stitch_nurse_rachel_rn_field_mobile_app.png` | 780 × 3538 | Zero-burden RN field companion: Route Kanban, Ambient Visit Scribe auto-filling 4 forms simultaneously (SOAP, PCST F-11133, PA/RF F-11018, PCW Co-Sign), AI Vision Wound Scanner, and 1-tap dispatch. |
| **Guardian & Client Mobile App** | `/home/xibalba/Pictures/stitch_nurse_rachel_client_mobile_app.png` | 780 × 3164 | Client/Guardian mobile portal with live EVV arrival telemetry, 1-tap PA/RF F-11018 & CMS-485 AI Autofill & E-Sign, and RN video call. |
| **PCW Field Companion & Shift Kanban** | `/home/xibalba/Pictures/stitch_nurse_rachel_pcw_kanban_mobile_app.png` | 780 × 3366 | Caregiver mobile app with Cures Act GPS geofence banner, interactive Shift Kanban board, and Voice Scribe PDF Shift Attestation. |
| **Omnichannel Communications & RAG Hub** | `/home/xibalba/Pictures/stitch_nurse_rachel_omnichannel_rag.png` | 2572 × 2764 | Cloud eFax queue, WebRTC telehealth with speech transcription HUD, tri-directional chat, and Regulatory RAG. |
| **Agency Admin Console (Desktop)** | `/home/xibalba/Pictures/stitch_nurse_rachel_agency_admin_console.png` | 2560 × 2724 | Executive clinical supervisor command center with DHS 105.17 clock, burn-rate analytics, and visit maintenance. |
| **Field Companion Mobile (Mobile)** | `/home/xibalba/Pictures/stitch_nurse_rachel_field_companion_mobile.png` | 780 × 3558 | Mobile-first caregiver workflow for GPS clock-in, 1-tap ADL affirmations, and hands-free voice scribing. |
| **Client & Family Kiosk (Tablet)** | `/home/xibalba/Pictures/stitch_nurse_rachel_client_kiosk_tablet.png` | 2560 × 2846 | High-contrast accessible tablet cockpit with daily check-ins, vitals logging, and family digest video calls. |
| **Live Web App Runtime Cockpit** | `/home/xibalba/Pictures/nurse_rachel_kiosk_live.png` | 1920 × 1080 | Live Chromium capture of the running client-web application on `http://localhost:5173/`. |

---

## Repository layout & configuration

| Path | Contents |
|---|---|
| `packages/clinical-core` | FastAPI clinical core: routers, Nurse Rachel harness, stores |
| `apps/agency` | `nurse-rachel-agency` Python package (agent profiles/tools) |
| `apps/agency-os` | React admin UI (Vite) |
| `apps/client-web` | React kiosk / field client |
| `apps/nurse-rachel-agent` | Nurse Rachel agent engine service |
| `docs/forwardhealth-forms` | ForwardHealth form PDFs (reference data; see `NOTICE.md`) |
| `vendor/wheels` | Pinned wheels for the Docker build (see its README) |

Configuration: copy `.env.production.example` to `.env` (never commit a real
`.env`); deployment is blueprinted in `render.yaml` with the shared Auth0
tenant. Key runtime knobs include `PCA_REQUIRE_AUTH`, `PCA_SERVE_SPA`,
`NURSE_RACHEL_DB_PATH`, `PCA_BACKUP_DIR`, and the MongoDB connection settings
used by clinical-core — see `.env.production.example`, `render.yaml`, and the
Dockerfile. Dependency pins must move together: the `xibalba-ontology` git
pin and the vendored Docker wheel are the same rev (v0.8.0, `abc9605`).

## 7. Verification & Automated Testing

### Full Pytest Unit Test Suite
The backend suite covers `packages/clinical-core`, `apps/agency` and `apps/client`:

```bash
uv sync --all-packages --extra dev
.venv/bin/pytest -q
```

Use a private database when running against a machine that also serves the app:
`NURSE_RACHEL_DB_PATH=/tmp/<name>.db TMPDIR=/mnt/storage/xibalba/tmp .venv/bin/pytest -q`.
The exact pass count is reported by CI on every pull request; the suite is green.

### Building the Web Clients
```bash
cd apps/agency-os && npm ci && npm run typecheck && npm test && npm run build
cd apps/client-web && npm install && npm test && npm run build
```
Both build cleanly with Vite + TypeScript. `apps/agency-os` is the agency desktop
served by the FastAPI container; `apps/client-web` is the kiosk/field app.

### Deployment (Render)
The production topology is: `personal-care-agency-os` (Docker web service, API +
agency SPA), `pca-os-ui` (static design reference), the kiosk static site,
`bcc-middleware`, `integrity-oracle` + `integrity-opa-priv`, `xibalba-shield` and
`cortex-managed-pilot`. MongoDB Atlas is external. Non-PyPI dependencies are
installed from the pinned wheels in `vendor/wheels/` (see its README) because
`uv pip install` does not honour `[tool.uv.sources]`.
See `.env.production.example` for the full variable list and `render.yaml` for the blueprint.

---

## 8. License & Intellectual Property

Copyright © 2026 Xibalba Solutions. Released under the [MIT License](LICENSE); third-party material is covered by [NOTICE.md](NOTICE.md).  
Constructed as the enterprise healthcare demonstration pilot for the **Integrity Protocol** and **Xibalba Shield** architecture.
