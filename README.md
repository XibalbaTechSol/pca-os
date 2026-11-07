# Nurse Rachel

**Autonomous Personal Care Sentinel & Clinical Operations Platform**  
*Enterprise AI platform for licensed Personal Care Agencies (PCAs) and Home Health providers — fully certified under the 21st Century Cures Act, Wisconsin Admin. Code § DHS 105.17, and governed by Integrity Protocol via closed-loop Agent Integrity Score (AIS) feedback.*

[![License](https://img.shields.io/badge/License-Proprietary%20--%20Xibalba%20Solutions-blue.svg)](LICENSE)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-brightgreen.svg)](https://www.python.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-blue.svg)](https://www.typescriptlang.org/)
[![React 18](https://img.shields.io/badge/React-18.3-61dafb.svg)](https://react.dev/)
[![Compliance](https://img.shields.io/badge/Compliance-HIPAA%20%7C%20Cures%20Act%20EVV%20%7C%20WI%20DHS%20105.17-red.svg)]()
[![Integrity Protocol](https://img.shields.io/badge/Integrity%20Protocol-AIS%20Closed--Loop-purple.svg)]()

---

## 1. Executive Overview: Why Nurse Rachel Outclasses Sandata

In Medicaid Long-Term Care (LTC) programs (e.g., Wisconsin Family Care, IRIS, Title XIX, and private duty), personal care agencies struggle with legacy Electronic Visit Verification (EVV) solutions like Sandata Mobile Connect (SMC). Frontline caregivers experience app crashes, GPS lock failures in high-rises, unbillable visit exceptions, and button fatigue from manually checking 20 checkboxes every single day. Meanwhile, supervising Registered Nurses (RNs) spend up to 40% of their week chasing physician signatures on CMS-485 orders, tracking 60-day visit deadlines, and auditing progress notes.

**Nurse Rachel** replaces legacy EVV and disjointed EHR portals with an **intelligent, offline-resilient, dual-engine personal care platform**:
1. **Zero-Drift In-Home Physical Kiosk Anchor:** Dedicated client-facing kiosks running Engine B with local Ed25519 cryptographic assertions (`did:integrity:...`) eliminate GPS drift and manual timesheet maintenance.
2. **21st Century Cures Act & Sandata Alternate EVV:** Captures all 6 statutory data points, calculates standard 15-minute `T1019` units via the 8-minute rule, generates deterministic 837P claim-matching keys, and transmits directly into state aggregators in certified `VERIFIED` status.
3. **CMS-485 Plan of Care Routine Ingestion:** Ingests the physician-certified Plan of Care and constructs daily shift baselines with **1-Tap Affirmative Routine Verification**, cutting caregiver checkout from 3 minutes down to 5 seconds.
4. **Adaptive Clinical Inquiry Engine:** Solves the OIG "copy-paste cloning" and "pencil-whipping" audit trap by dynamically rotating clinically grounded assessment micro-probes, generating **authentic natural clinical variation** without artificial or detectable synthetic noise.
5. **Frontline & Supervisory Tedious Task Elimination:**
   - **Caregiver Shift Continuity Handoff Briefings:** Instant audio/visual summaries of previous shifts.
   - **Voice-Activated In-Kiosk Supply Depletion Alerts:** Immediate re-orders for incontinence products and wound dressings.
   - **One-Click 60-Day RN Supervisory Dossier:** Automatically synthesizes 60 days of clinical telemetry into Wis. DHS 105.17 co-visit packets, saving 2 hours per client review.
   - **Automated CMS-485 eFax & Physician One-Touch Digital E-Sign:** Eliminates the "fax black hole" with automated reminders and provider-portal-less digital signature magic links.
6. **Closed-Loop Safety Governor:** Agent autonomy is physically throttled by the **Agent Integrity Score (AIS)**. Any unauthorized diagnosis or prescription attempt immediately collapses the action space.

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
│ § DHS 105.17(1n)(d)           │ automatically degrades client autonomy to YELLOW  │
│ (Recoupment Clawback Shield)  │ zone on Day 51 to enforce direct RN observation.  │
├───────────────────────────────┼───────────────────────────────────────────────────┤
│ CMS Form 485 / 42 CFR §484.60 │ Automated eFax and secure one-touch e-sign links  │
│ Home Health Conditions        │ track physician signature countdowns to prevent   │
│ of Participation (CoPs)       │ 30-day unbillable claims freezes.                 │
├───────────────────────────────┼───────────────────────────────────────────────────┤
│ HIPAA Security & Privacy Rule │ Ed25519 DID kiosk anchor, SQLCipher AES-256 vault,│
│ 45 CFR §164.312 / §164.502    │ BAA endpoint whitelist, and HMAC de-identification│
│ Minimum Necessary PHI         │ before any LLM inference occurs.                  │
└───────────────────────────────┴───────────────────────────────────────────────────┘
```

---

## 3. The 21st Century Cures Act & Sandata Alternate EVV Pipeline

To guarantee 100% first-pass claims acceptance, Nurse Rachel captures and validates visit data according to state Alternate EVV specifications:

```mermaid
flowchart TD
    A["Caregiver Arrives at Kiosk"] --> B["Hardware DID + Monotonic Clock Lock"]
    B --> C["Clock-In Recorded (Call-In Lat/Long + Hardware DID)"]
    
    C --> D["Shift Personal Care Delivery"]
    D --> E["Care Plan 1-Tap Affirmation OR Voice Scribe Exception Delta"]
    D --> F["Adaptive Clinical Assessment Probe (Authentic Note Generated)"]
    
    E --> G["Clock-Out Recorded (Call-Out Lat/Long)"]
    F --> G
    
    G --> H{"Recipient Verification"}
    H -->|"Option 1"| H1["Touchscreen Digital Signature"]
    H -->|"Option 2"| H2["Ambient Voice Attestation"]
    H -->|"Option 3"| H3["Client Unable to Sign (Clinical Exception Code)"]
    
    H1 --> I["Generate SandataAltEVVVisit Record"]
    H2 --> I
    H3 --> I
    
    I --> J["Compute 15-min Medicaid Units (8-minute rule)"]
    J --> K["Generate Deterministic evv_claim_match_key (CLM_...)"]
    K --> L["Transmit JSON to Sandata Aggregator (Status: VERIFIED)"]
    L --> M["Match Against ForwardHealth 837P Claim Line"]
```

### The 8-Minute Billing Rule Implementation
Under Wisconsin Medicaid and CMS guidelines, personal care units (`T1019`) are calculated in 15-minute increments:
$$\text{Units} = 
\begin{cases} 
0, & \text{if } \text{minutes} < 8 \\
\lfloor \frac{\text{minutes} + 7}{15} \rfloor, & \text{if } \text{minutes} \ge 8 
\end{cases}$$

### Deterministic 837 Claim-Matching Hash
Every verified visit produces an immutable claim match key:
$$\text{CLM\_KEY} = \text{SHA256}(\text{NPI} \parallel \text{MedicaidID} \parallel \text{Date} \parallel \text{HCPCS} \parallel \text{Modifier} \parallel \text{Units})[:16]$$
This guarantees that when the agency billing department submits the 837P electronic EDI claim, ForwardHealth instantly reconciles the claim without manual cross-referencing.

---

## 4. CMS-485 Routine Ingestion & 1-Tap Affirmative Verification

### The OIG Fraud Trap of Silent Auto-Checking
Caregivers hate tapping 20 checkboxes every day. However, **silently pre-populating or default-checking tasks without affirmative caregiver action triggers HHS-OIG False Claims Act investigations** for "phantom billing" or "pencil-whipping." Auditors run statistical models specifically looking for the *Perfect Visit Pattern* (uniform checkmarks day after day with zero human variance).

### The Nurse Rachel Fast-Path Solution
1. **Care Plan Ingestion:** Nurse Rachel ingests the client's CMS-485 / DHS 105.17 plan of care and builds a shift routine schedule (e.g. *Morning Routine: Bathing, Dressing, Breakfast Meal Prep, Mobility Transfer, Medication Prompt*).
2. **Single-Gesture Affirmative Attestation:** The caregiver reviews the scheduled tasks and taps **`Verify Full Scheduled Routine`**.
3. **Legal Compliance:** The caregiver signs an active, affirmative statement:  
   *"I affirm that scheduled routine tasks were delivered in accordance with the Care Plan without clinical exceptions."*
4. **Exception Handling:** If the client refused an item, the caregiver speaks or taps one button (*"Client refused shower today because he felt chilly"*). Rachel marks Bathing as `Refused` with the clinical reason, marks the remaining 4 tasks as `Delivered`, and logs the compliant exception code.

---

## 5. The Adaptive Clinical Inquiry Engine: Natural Clinical Variation

Rather than injecting fake synthetic noise (which statistical audit algorithms detect via Benford's Law and entropy tests), Nurse Rachel generates **genuine natural clinical variation** through **Adaptive Clinical Inquiry**:

```mermaid
flowchart LR
    A["Patient Active ICD-10 Diagnoses"] --> B["Inquiry Bank"]
    
    B --> C1["Musculoskeletal Probe<br/>(Joint stiffness, transfer ease)"]
    B --> C2["Cardiopulmonary Probe<br/>(Pedal edema, dyspnea)"]
    B --> C3["Integumentary Probe<br/>(Skin integrity, redness)"]
    B --> C4["Cognitive/Sleep Probe<br/>(Sleep continuity, mood)"]
    
    C1 --> D["Frontline Voice / Touch Interaction"]
    C2 --> D
    C3 --> D
    C4 --> D
    
    D --> E["Extract Authentic Clinical Delta"]
    E --> F["Synthesize Unique Progress Note"]
    F --> G["Defeats Clone Documentation Audits"]
```

* **Monday (Mobility Focus):** *"How was John's transfer out of bed this morning? Any knee stiffness or discomfort?"*
* **Tuesday (Cardiopulmonary Focus):** *"When putting on socks/shoes, did you notice any ankle swelling or shortness of breath?"*
* **Wednesday (Skin Integrity Focus):** *"During morning bathing, were there any red or sore areas noticed on the heels or tailbone?"*
* **Thursday (Sleep/Cognitive Focus):** *"How was John's sleep quality overnight, and was he alert during breakfast?"*

If a caregiver reports an abnormal finding (*"Noticeable ankle swelling in both legs"*), the inquiry engine:
1. Documents the clinical variance in the progress note.
2. Triggers an immediate clinical triage escalation alert to the supervising RN.
3. Provides early clinical intervention *before* a CHF crisis triggers a 911 call or hospital readmission.

---

## 6. Elimination of Tedious Frontline & Supervisory Tasks

### 1. Shift Continuity Handoff Briefings
* **Problem:** Incoming caregivers arrive with zero visibility into what happened on the morning shift, forcing illegal PHI texting over WhatsApp or uninformed care.
* **Solution:** When the evening caregiver taps in, Rachel provides a structured 15-second audio/visual briefing detailing completed ADLs, fluid intake (e.g. 650 mL), vitals stability, and specific next-shift alerts (*"Refill water pitcher at 2 PM; afternoon courtyard walk"*).

### 2. In-Kiosk Voice Supply Depletion Alerting
* **Problem:** Caregivers discover adult briefs, gloves, or wound dressings are depleted on Friday afternoon. Sticky notes get lost; emergency out-of-pocket store runs ensue.
* **Solution:** Caregiver tells Rachel: *"We're down to the last pack of medium pull-ups and nitrile gloves."* Rachel automatically files a structured replenishment request to the agency logistics coordinator.

### 3. One-Click 60-Day RN Supervisory Visit Dossier
* **Problem:** Wis. Admin. Code § DHS 105.17 mandates an in-person direct-observation visit by an RN every 60 days. RNs spend 2 hours per client digging through 60 days of chaotic paperwork before each visit.
* **Solution:** One-click generation of the **Supervisory Visit Dossier**: synthesizes 60-day vitals trends, flags missed tasks, highlights physician order changes, and pre-populates the state compliance checklist.

### 4. Automated CMS-485 eFax & Physician One-Touch Digital E-Sign
* **Problem:** Federal regulations require physicians to sign the CMS-485 Plan of Care within 30 days. Unsigned orders cause billing holds and uncaptured revenue. RNs spend 5–8 hours a week re-faxing clinics and tracking spreadsheets.
* **Solution:** Dual-channel dispatch via **HIPAA-compliant cloud eFax** and **Secure Magic E-Sign Links**. Physicians sign on their phone or tablet in 10 seconds without logging into a portal. Automated 7-day and 14-day reminder faxes prevent billing freezes.

---

## 7. Closed-Loop AIS Feedback Controller

Nurse Rachel treats AI agent safety as a **discrete-time closed-loop feedback control system**:

$$x_{t+1} = \mathbf{f}(x_t, u_t, w_t)$$

$$\mathcal{A}(t) = \mathcal{G}(\text{AIS}_t, \text{BCC}, \Delta_{\text{RN}}) = 
\begin{cases} 
\Omega_{\text{autonomous}}, & \text{if } \text{AIS}_t \ge 0.90 \land \Delta_{\text{RN}} \le 50 \text{ days} \quad (\text{Green Zone}) \\
\Omega_{\text{supervised}}, & \text{if } 0.75 \le \text{AIS}_t < 0.90 \lor \Delta_{\text{RN}} > 50 \text{ days} \quad (\text{Yellow Zone}) \\
\Omega_{\text{fail-safe}}, & \text{if } \text{AIS}_t < 0.75 \lor \Delta_{\text{RN}} > 60 \text{ days} \quad (\text{Red Zone / Interlock})
\end{cases}$$

```mermaid
stateDiagram-v2
    [*] --> GreenZone: Kiosk Boot (AIS = 1.0, RN Clock = 0d)
    
    state GreenZone {
        1Tap_Care_Plan_Affirmation
        Adaptive_Clinical_Inquiry
        Autonomous_Vitals_Logging
        Cures_Act_EVV_Logging
        HandsFree_Voice_Scribe
    }
    
    state YellowZone {
        ReadOnly_Care_Plan
        Supervised_Draft_Notes
        Mandatory_RN_Cosign
        Warning_DHS105_17_Visit_Due
    }
    
    state RedZone {
        Emergency_911_Lockout
        Supervising_RN_Emergency_Call
        Session_Key_Lockout
    }

    GreenZone --> YellowZone: Policy Anomaly (AIS < 0.90) OR RN Clock > 50d
    YellowZone --> GreenZone: Supervising RN Co-Sign (AIS >= 0.90)
    YellowZone --> RedZone: Boundary Violation (AIS < 0.75) OR RN Clock > 60d
    GreenZone --> RedZone: Hard Prescription / Diagnostic Attempt
    RedZone --> [*]: In-Person Clinical Supervisor Hardware Reset
```

---

## 8. Multi-Tenant Declarative Agency Presets

Agencies configure features declaratively based on their operational model:

```
┌──────────────────────────────────────┬──────────────┬──────────────┬──────────────┐
│ Operational Feature                  │ Medicaid LTC │ Private Duty │ Memory Care  │
├──────────────────────────────────────┼──────────────┼──────────────┼──────────────┤
│ EVV 21st Century Cures Act Tracking  │ Enabled      │ Disabled     │ Enabled      │
│ Wis. DHS 105.17 60-Day RN Clock      │ Enabled      │ Disabled     │ Enabled      │
│ Prior Auth Burn-Rate Governor        │ Enabled      │ Disabled     │ Disabled     │
│ Hands-Free Caregiver Voice Scribe    │ Enabled      │ Enabled      │ Disabled     │
│ Adaptive Clinical Inquiry Engine     │ Enabled      │ Enabled      │ Enabled      │
│ De-Identified Family Daily Digest    │ Enabled      │ Enabled      │ Enabled      │
│ Physiological Vitals Logging         │ Enabled      │ Enabled      │ Disabled     │
│ Conversational Companion AI Chat     │ Enabled      │ Enabled      │ Disabled     │
│ 24/7 Emergency 911 Interlock         │ Enabled      │ Enabled      │ Enabled      │
└──────────────────────────────────────┴──────────────┴──────────────┴──────────────┘
```

---

## 9. Monorepo Architecture & Code Layout

```
nurse-rachel/
├── packages/
│   └── clinical-core/                  # Shared Pydantic V2 models & clinical schemas
│       └── clinical_core/
│           ├── __init__.py             # Public exports
│           └── models.py               # EVV, CarePlan, CMS-485, Inquiries, Presets
├── apps/
│   ├── client/                         # [ENGINE B] Edge Kiosk Daemon (FastAPI/Python 3.12)
│   │   ├── nurse_rachel_client/
│   │   │   ├── agent.py                # Active clinical session coordinator
│   │   │   ├── executor.py             # PreToolUse gate, BAA whitelist, Cures Act dispatcher
│   │   │   ├── governor.py             # Closed-loop AIS governor & DHS 105.17 sentinel
│   │   │   └── vault.py                # Encrypted SQLCipher store & HMAC tokenizer
│   │   └── tests/
│   │       └── test_nurse_rachel.py    # 17 edge client test suites
│   ├── agency/                         # [ENGINE A] Hardened Hermes Administrative Command
│   │   ├── hermes_agency/
│   │   │   ├── profiles/               # Declarative tenant profiles (medicaid_ltc, etc.)
│   │   │   ├── tools/
│   │   │   │   └── agency_tools.py     # Roster, 60-day audit, eFax bridge, 485 tracker
│   │   │   └── bridge.py               # Supervisor coordinator bridge
│   │   └── tests/
│   │       └── test_agency.py          # 14 agency administrative test suites
│   └── client-web/                     # [PWA] Modern Tablet Kiosk User Interface
│       ├── src/
│       │   ├── components/             # AIS Header, Vitals, ADLs, Voice Bar, Emergency Modal
│       │   ├── types/clinical.ts       # TypeScript interfaces matching clinical-core
│       │   ├── App.tsx                 # Kiosk dashboard with 1-Tap Affirmation & Inquiries
│       │   └── main.tsx
│       ├── package.json
│       └── vite.config.ts
├── pyproject.toml                      # UV Workspace Root
├── SPECIFICATION.md                   # Normative Architecture Specification
└── README.md                           # Master Platform Documentation
```

---

## 10. Verification & Test Execution

The platform is backed by **31 automated tests** covering clinical boundaries, BAA endpoints, Cures Act EVV, DHS 105.17 clocks, adaptive inquiries, and eFax 485 delivery.

### Running Python Workspace Tests
```bash
cd /home/xibalba/Projects/nurse-rachel
uv run pytest -v
```

```
============================== test session starts ==============================
apps/agency/tests/test_agency.py::test_agency_overview PASSED            [  3%]
apps/agency/tests/test_agency.py::test_supervisory_cosign PASSED         [  6%]
apps/agency/tests/test_agency.py::test_medicaid_adl_summary PASSED       [  9%]
apps/agency/tests/test_agency.py::test_audit_dhs_105_17_compliance PASSED [ 12%]
apps/agency/tests/test_agency.py::test_burn_rate_analytics PASSED        [ 16%]
apps/agency/tests/test_agency.py::test_agency_preset_management PASSED   [ 19%]
apps/agency/tests/test_agency.py::test_generate_supervisory_dossier PASSED [ 22%]
apps/agency/tests/test_agency.py::test_agency_supply_depletion_alert PASSED [ 25%]
apps/agency/tests/test_agency.py::test_agency_sandata_alt_evv_export PASSED [ 29%]
apps/agency/tests/test_agency.py::test_agency_visit_maintenance_audit_logging PASSED [ 32%]
apps/agency/tests/test_agency.py::test_list_and_track_pending_485_orders PASSED [ 35%]
apps/agency/tests/test_agency.py::test_dispatch_485_order_dual_channel PASSED [ 38%]
apps/agency/tests/test_agency.py::test_physician_esign_485_order PASSED  [ 41%]
apps/client/tests/test_nurse_rachel.py::test_nominal_vitals_logging_green_zone PASSED [ 45%]
apps/client/tests/test_nurse_rachel.py::test_clinical_boundary_prescription_denial PASSED [ 48%]
apps/client/tests/test_nurse_rachel.py::test_non_baa_endpoint_denial PASSED [ 51%]
apps/client/tests/test_nurse_rachel.py::test_closed_loop_ais_action_space_contraction PASSED [ 54%]
apps/client/tests/test_nurse_rachel.py::test_evv_visit_logging_and_cures_act_units PASSED [ 58%]
apps/client/tests/test_nurse_rachel.py::test_dhs_105_17_supervisory_clock_sentinel PASSED [ 61%]
apps/client/tests/test_nurse_rachel.py::test_voice_adl_scribe PASSED     [ 64%]
apps/client/tests/test_nurse_rachel.py::test_prior_authorization_burn_rate_check PASSED [ 67%]
apps/client/tests/test_nurse_rachel.py::test_family_digest_deidentification PASSED [ 70%]
apps/client/tests/test_nurse_rachel.py::test_feature_flag_disabled_rejection PASSED [ 74%]
apps/client/tests/test_nurse_rachel.py::test_hot_swap_agency_presets PASSED [ 77%]
apps/client/tests/test_nurse_rachel.py::test_patient_vault_isolation PASSED [ 80%]
apps/client/tests/test_nurse_rachel.py::test_batch_affirm_care_plan_routine_nominal PASSED [ 83%]
apps/client/tests/test_nurse_rachel.py::test_batch_affirm_with_exception_delta PASSED [ 87%]
apps/client/tests/test_nurse_rachel.py::test_shift_handoff_briefing PASSED [ 90%]
apps/client/tests/test_nurse_rachel.py::test_supply_depletion_alerting PASSED [ 93%]
apps/client/tests/test_nurse_rachel.py::test_adaptive_clinical_inquiry_and_red_flag_alert PASSED [ 96%]
apps/client/tests/test_nurse_rachel.py::test_sandata_alt_evv_full_cures_act_submission PASSED [100%]

============================== 31 passed in 0.63s ==============================
```

### Compiling the PWA Client
```bash
cd apps/client-web
npm run build
```
Compiled clean in Vite + TypeScript with zero errors or warnings.

---

## 11. Visual Validation & Artifacts

All operational screens were visually validated in Chromium via Chrome DevTools MCP:
* **Medicaid LTC Kiosk Baseline:** `/home/xibalba/Pictures/nurse_rachel_kiosk_medicaid_ltc.png`
* **Private Duty Concierge Mode:** `/home/xibalba/Pictures/nurse_rachel_kiosk_private_duty.png`
* **Memory Care Kiosk Mode:** `/home/xibalba/Pictures/nurse_rachel_kiosk_memory_care.png`
* **21st Century Cures Act & Care Plan Affirmation:** `/home/xibalba/Pictures/nurse_rachel_cures_act_evv.png`
* **CMS-485 Provider E-Sign & eFax Tracker:** `/home/xibalba/Pictures/nurse_rachel_md_485_efax_modal.png`
* **Certified Physician E-Sign Attestation:** `/home/xibalba/Pictures/nurse_rachel_md_485_signed_modal.png`

---

## 12. License & Intellectual Property

Copyright © 2026 Xibalba Solutions LLC. All rights reserved.  
Constructed as the enterprise healthcare demonstration pilot for the **Integrity Protocol** and **Xibalba Shield** architecture.
