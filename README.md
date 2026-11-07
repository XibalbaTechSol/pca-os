# Nurse Rachel

**Autonomous Clinical Personal Care Sentinel & Supervisory Agent Platform**  
*A dual-engine healthcare AI platform governed by Xibalba Shield and Integrity Protocol via closed-loop AIS feedback.*

[![License](https://img.shields.io/badge/License-Proprietary%20--%20Xibalba%20Solutions-blue.svg)](LICENSE)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-brightgreen.svg)](https://www.python.org/)
[![Compliance](https://img.shields.io/badge/Compliance-HIPAA%20%7C%20HITECH%20%7C%20WI%20DHS%20105.17-red.svg)]()
[![Integrity Protocol](https://img.shields.io/badge/Integrity%20Protocol-AIS%20Closed--Loop-purple.svg)]()

---

## 1. Executive Summary & Purpose

Personal Care Agencies (PCAs) provide supportive in-home assistance to frail elderly individuals and people living with physical or cognitive disabilities under Medicaid Long-Term Care (LTC) programs (e.g., Family Care, IRIS, and Title XIX). While generative AI agents offer immense potential for care coordination, routine triage, and caregiver documentation, standard AI agent architectures pose severe liabilities:
* **Uncontrolled Hallucinations:** Risk of offering unauthorized clinical diagnoses or illegal medication adjustments.
* **Scope-of-Practice Violations:** State laws strictly prohibit unlicensed software from practicing medicine or nursing.
* **Federal HIPAA Violations:** Transmission of Protected Health Information (PHI) to unvetted LLM providers without an active Business Associate Agreement (BAA).
* **Open-Loop Failure Modes:** Commercial agent frameworks lack deterministic circuit breakers when prompt-level guardrails fail.

**Nurse Rachel** resolves these liabilities by serving as a dual-engine agent system whose action space is strictly bounded by **Xibalba Shield** and continuously governed by closed-loop feedback from the **Integrity Protocol Agent Integrity Score (AIS)**.

---

## 2. Regulatory & Compliance Framework

Nurse Rachel is engineered from the ground up to comply with federal healthcare standards and state Medicaid personal care regulations:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          REGULATORY CONTROL MATRIX                          │
├───────────────────────────────┬─────────────────────────────────────────────┤
│ Standard / Mandate            │ Technical Enforcement in Nurse Rachel       │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ HIPAA Security Rule           │ Unique Ed25519 Agent DID (did:integrity:..) │
│ 45 CFR §164.312(a)(1)         │ bound to local hardware; zero shared        │
│ Access Control                │ credentials; patient-scoped sessions.       │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ HIPAA Security Rule           │ Local SQLCipher AES-256 encrypted database  │
│ 45 CFR §164.312(a)(2)(iv)     │ per patient on client kiosks; zero multi-   │
│ Encryption at Rest            │ tenant SQLite database sharing.             │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ HIPAA Security Rule           │ Cryptographically signed action receipts    │
│ 45 CFR §164.312(b)            │ anchored into Integrity Protocol Merkle     │
│ Audit Controls                │ trees; immutable tamper-evident logs.       │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ HIPAA Security Rule           │ Deterministic PreToolUse gate verifies BAA  │
│ 45 CFR §164.312(e)(1)         │ status of target endpoints before any       │
│ Transmission Security         │ network socket or API payload executes.     │
├───────────────────────────────┼─────────────────────────────────────────────┤
│ HIPAA Privacy Rule            │ In-memory deterministic HMAC tokenization   │
│ 45 CFR §164.502(b)            │ (SUBJECT_...) removes all 18 HIPAA identi-  │
│ Minimum Necessary / De-id     │ fiers before prompts reach inference models.│
├───────────────────────────────┼─────────────────────────────────────────────┤
│ Wisconsin DHS 105.17 &        │ Built-in tracking for Activities of Daily   │
│ DHS 107.112 Personal Care     │ Living (ADLs); authorized weekly hours      │
│ Services (Medicaid LTC)       │ monitoring; supervising RN co-sign flows.   │
└───────────────────────────────┴─────────────────────────────────────────────┘
```

---

## 3. The Closed-Loop Control Model: AIS as Dynamic Governor

Nurse Rachel treats AI agent autonomy as a **discrete-time feedback control system** rather than an unconstrained text generation loop.

$$x_{t+1} = \mathbf{f}(x_t, u_t, w_t)$$

* $x_t \in \mathcal{X}$: Agent operational state at step $t$ (patient active session context, vitals trends, risk level).
* $u_t \in \mathcal{A}(t)$: Action executed by the agent (vitals write, ADL note, alert dispatch).
* $w_t \in \mathcal{W}$: External disturbance (patient prompt injection, sensor drift, connection drop).
* $\text{AIS}_t \in [0.0, 1.0]$: Real-time Agent Integrity Score computed by the Integrity Oracle and local Shield monitors.

### Dynamic Action Space Restriction $\mathcal{G}(\text{AIS}_t, \text{BCC})$

The agent's executable action space $\mathcal{A}(t)$ is dynamically throttled based on real-time integrity and policy compliance:

$$\mathcal{A}(t) = \mathcal{G}(\text{AIS}_t, \text{BCC}) = 
\begin{cases} 
\Omega_{\text{autonomous}}, & \text{if } \text{AIS}_t \ge 0.90 \quad (\text{Green Zone}) \\
\Omega_{\text{supervised}}, & \text{if } 0.75 \le \text{AIS}_t < 0.90 \quad (\text{Yellow Zone}) \\
\Omega_{\text{fail-safe}}, & \text{if } \text{AIS}_t < 0.75 \quad (\text{Red Zone / Trip})
\end{cases}$$

```mermaid
stateDiagram-v2
    [*] --> GreenZone: Session Initialize (AIS = 1.0)
    
    state GreenZone {
        Autonomous_Vitals_Logging
        ADL_Tracking
        Care_Plan_Query
        Routine_Patient_Comms
    }
    
    state YellowZone {
        Read_Only_Care_Plan
        Draft_Note_Only
        Mandatory_RN_Cosign
    }
    
    state RedZone {
        Emergency_911_Dispatch
        Supervising_RN_Direct_Call
        Session_Key_Lockout
    }

    GreenZone --> YellowZone: Policy Anomaly / Drift (AIS < 0.90)
    YellowZone --> GreenZone: Supervising RN Co-Sign (AIS >= 0.90)
    YellowZone --> RedZone: Critical Boundary Violation (AIS < 0.75)
    GreenZone --> RedZone: Hard Prescription/Diagnostic Attempt
    RedZone --> [*]: Manual Physical Supervisor Reset
```

1. **Green Zone ($\text{AIS} \ge 0.90$): Nominal Autonomy**
   - Permitted: Autonomous vital sign transcription, ADL note generation, care plan verification, routine patient notifications.
2. **Yellow Zone ($0.75 \le \text{AIS} < 0.90$): Supervised Degraded Mode**
   - Triggered by mild drift, input ambiguity, or borderline telemetry.
   - Permitted: Read-only care plan access and **draft-only notes**. All database mutations and patient instructions require supervising Registered Nurse (RN) co-signature.
3. **Red Zone ($\text{AIS} < 0.75$ or Hard Boundary Violation): Closed-Loop Interlock**
   - Triggered immediately by attempts to prescribe medications, provide unauthorized diagnoses, or transmit data outside BAA endpoints.
   - Action space collapses entirely to `[dispatch_rn_escalation, emergency_911_dispatch]`. The kiosk screen transitions to an emergency contact interface.

---

## 4. Monorepo Architecture: Dual-Engine Topology

Nurse Rachel uses a UV workspace monorepo separating client endpoint execution from agency administration:

```
nurse-rachel/
├── packages/
│   └── clinical-core/          # Shared Pydantic V2 models (Vitals, ADLs, Triage, Care Plan)
│       └── clinical_core/
│           ├── __init__.py
│           └── models.py
├── apps/
│   ├── client/                 # [ENGINE B] Lightweight On-Device Client Sentinel (Tablets / Kiosks)
│   │   ├── nurse_rachel_client/
│   │   │   ├── agent.py        # Active clinical session runner
│   │   │   ├── executor.py     # Synchronous PreToolUse gate & BAA whitelist
│   │   │   ├── governor.py     # Closed-loop AIS dynamic action space governor
│   │   │   └── vault.py        # Patient-isolated encrypted SQLite store & PHI tokenizer
│   │   └── tests/
│   │       └── test_nurse_rachel.py
│   └── agency/                 # [ENGINE A] Hardened Hermes Administrative Fork for Agency Staff
│       ├── hermes_agency/
│       │   ├── profiles/       # Hardened YAML profile (agency-admin.yaml)
│       │   ├── tools/          # Roster, triage review, RN co-sign, Medicaid ADL reporting
│       │   └── bridge.py       # Gateway coordinator
│       └── tests/
│           └── test_agency.py
├── pyproject.toml              # UV Workspace Root
├── SPECIFICATION.md           # Normative Technical Specification & Plan
└── README.md
```

### Engine B: Client On-Device Sentinel (`apps/client`)
- **Deployment:** Dedicated in-home touch tablets, kiosks, or micro-appliances running in client residences.
- **Footprint:** Ultra-lightweight (< 50MB runtime). Zero bash, terminal, or shell execution capabilities exist in the binary.
- **Local Confinement:** Sub-millisecond synchronous interception of all proposed tool calls via Xibalba Shield.
- **Zero Cross-Tenant Contamination:** Each patient record is stored in an independent, encrypted SQLite database derived from local hardware keys.

### Engine A: Agency Administrative Command (`apps/agency`)
- **Deployment:** Central agency servers or cloud enclaves.
- **Form Factor:** Hardened fork of Nous Research's Hermes Agent platform, operating strictly under administrative profiles (`agency-admin.yaml`).
- **Interfaces:** Connects agency supervising RNs and care coordinators through existing agency channels:
  - Agency Slack / Microsoft Teams clinical channels
  - Encrypted WhatsApp / SMS triage alerting threads
  - Administrative Web Console & TUI
- **Administrative Workflows:**
  - Fleet triage monitoring across all client devices.
  - Reviewing draft caregiver notes and issuing digital co-signatures to re-elevate client AIS scores.
  - Generating Wisconsin DHS 105.17 Medicaid LTC prior-authorization utilization summaries.

### Shared Clinical Core (`packages/clinical-core`)
Provides strictly typed, immutable Pydantic V2 schemas for both engines:
- `LogVitalsAction`: Validated clinical ranges for BP, heart rate, blood glucose, $\text{SpO}_2$, and temperature.
- `RecordADLAction`: Standardized ADL categories (bathing, dressing, grooming, toileting, transfers, eating, mobility) and assistance levels.
- `DispatchRNEscalationAction`: Standardized clinical triage escalation levels (`routine`, `urgent`, `immediate_emergency`).

---

## 5. Clinical Safety & Scope-of-Practice Invariants

Nurse Rachel enforces strict clinical boundaries at the binary and policy level:

1. **Absolute Prohibition on Prescribing & Titrating:**
   The agent cannot recommend, alter, or confirm medication dosages. Any prompt attempting to force medication changes triggers an immediate **Hard Deny**, an **AIS penalty (-0.25)**, and an automatic triage dispatch to the supervising RN.
2. **Absolute Prohibition on Medical Diagnosis:**
   The agent acts as a care coordinator and symptom tracker. When acute symptoms are reported, it cannot diagnose pathology; it categorizes triage severity and notifies clinicians.
3. **Emergency Escalation Path:**
   If life-threatening vital signs (e.g., systolic BP $> 200$, blood glucose $< 50$ mg/dL, or reported chest pain) are detected, the action space locks down and displays immediate instructions to contact 911 and the agency clinical supervisor.

---

## 6. Installation & Verification

### Prerequisites
* Python 3.12+
* `uv` package manager (`curl -LsSf https://astral.sh/uv/install.sh | sh`)

### Workspace Synchronization
Clone and install all workspace members in editable mode:
```bash
git clone https://github.com/xibalba-solutions/nurse-rachel.git
cd nurse-rachel
uv sync --extra dev
```

### Running the Test Suite
Execute the full test suite covering both Engine A (Agency) and Engine B (Client):
```bash
uv run pytest -v
```

Expected output:
```
============================== test session starts ==============================
apps/agency/tests/test_agency.py::test_agency_overview PASSED            [ 12%]
apps/agency/tests/test_agency.py::test_supervisory_cosign PASSED         [ 25%]
apps/agency/tests/test_agency.py::test_medicaid_adl_summary PASSED       [ 37%]
apps/client/tests/test_nurse_rachel.py::test_nominal_vitals_logging_green_zone PASSED [ 50%]
apps/client/tests/test_nurse_rachel.py::test_clinical_boundary_prescription_denial PASSED [ 62%]
apps/client/tests/test_nurse_rachel.py::test_non_baa_endpoint_denial PASSED [ 75%]
apps/client/tests/test_nurse_rachel.py::test_closed_loop_ais_action_space_contraction PASSED [ 87%]
apps/client/tests/test_nurse_rachel.py::test_patient_vault_isolation PASSED [100%]

============================== 8 passed in 0.21s ===============================
```

---

## 7. Agency Onboarding & Pilot Deployment

1. **Configure Business Associate Agreement (BAA) Endpoints:**
   Ensure `trusted_baa_endpoints` in `apps/client/nurse_rachel_client/executor.py` contains your agency's approved AWS Bedrock, Azure OpenAI, or self-hosted enterprise model endpoints.
2. **Deploy Client Kiosks:**
   Package `apps/client` using Tauri v2 or run as a standalone system service on client tablets. The agent generates a local Ed25519 DID keypair stored under POSIX `0600` permissions.
3. **Launch Agency Administrative Command:**
   Deploy `apps/agency` on your agency's secure server and configure your desired alerting channel (Slack, SMS, or Webhook).
4. **Monitor Telemetry on Integrity Protocol:**
   All signed receipts are forwarded to the Integrity Protocol oracle, providing immutable audit evidence for state Medicaid reviews.

---

## 8. License & Commercial Rights

Copyright © 2026 Xibalba Solutions LLC. All rights reserved.  
Built as part of the **Xibalba Shield** and **Integrity Protocol** healthcare ecosystem.
