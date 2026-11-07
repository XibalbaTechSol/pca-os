# Nurse Rachel: Autonomous Personal Care Sentinel & Triage Agent
## Normative Specification & Implementation Plan
**Author:** Xibalba Systems Engineering & Quantitative Control  
**Document Version:** 1.0.0-PROD-SPEC  
**Repository Anchor:** `xibalba-shield` (`feat/nurse-rachel-pilot`)  
**Ecosystem Role:** Healthcare Vertical Pilot for Integrity Protocol and Xibalba Shield  
**Target Domain:** Personal Care Agencies (Medicaid LTC / Wisconsin DHS 105.17 & 107.112)

---

## 1. Executive Summary & Problem Formulation

Personal Care Agencies provide supportive, in-home assistance to frail elderly individuals and individuals with physical or cognitive disabilities. Home care coordination faces a trilemma:
1. **High Patient Contact Demand:** Patients require frequent check-ins, ADL tracking, and vital signs monitoring.
2. **Severe Clinical & Legal Liability:** AI assistants must not hallucinate medical diagnoses, prescribe medications, alter physician treatment plans, or allow unauthorized scope-of-practice expansion.
3. **Strict Regulatory Mandates (HIPAA / HITECH):** In-home endpoints handle Protected Health Information (PHI). Data leakage to un-vetted cloud LLMs lacking a signed Business Associate Agreement (BAA) is an actionable federal violation under 45 CFR §164.502.

**Nurse Rachel** resolves this trilemma by serving as an on-device AI nurse and triage sentinel whose action space is dynamically bounded by **Xibalba Shield** and governed via closed-loop feedback from the **Integrity Protocol Agent Integrity Score (AIS)**.

---

## 2. System Topology & Security Boundary

Nurse Rachel runs on the client endpoint (in-home tablet, kiosk PC, or managed edge appliance) under the endpoint governance of Xibalba Shield.

```mermaid
graph TB
    subgraph ClientEndpoint ["Client In-Home Device (Tablet / Kiosk)"]
        UI["Patient Voice & Touch Cockpit (Tauri v2 / React)"]
        Vault["Encrypted Patient Vault (SQLCipher AES-256)"]
        DID["Local POSIX 0600 Ed25519 Key (~/.shield/did/)"]
        Agent["Nurse Rachel Runtime Engine"]
        Governor["Closed-Loop AIS Governor"]
        LocalGate["Shield JEV Fast Confinement Gate (<1ms)"]
    end

    subgraph ExternalPeripherals ["Patient Peripherals"]
        BLE["BLE Vitals Monitors (BP, PulseOx, Glucose)"]
    end

    subgraph BAACloud ["HIPAA BAA Enclave"]
        BAAModel["Reasoning Engine (AWS Bedrock / Azure OpenAI)"]
        IntegrityOracle["Integrity Protocol Oracle (AIS Aggregator)"]
        RNPortal["Agency Supervising RN Dashboard"]
    end

    BLE -->|Raw Telemetry| Agent
    UI -->|Patient Utterance / Touch| Agent
    Agent -->|Tokenized / De-identified Query| BAAModel
    BAAModel -->|Proposed Tool Call| Agent
    Agent -->|PreToolUse Request| LocalGate
    LocalGate -->|Evaluate Policy & AIS| Governor
    Governor -->|Permit / Contract Action Space| LocalGate
    LocalGate -->|Approved Action| Vault
    LocalGate -->|Approved Notification| RNPortal
    LocalGate -->|Signed Event Receipt| IntegrityOracle
    IntegrityOracle -.->|Dynamic AIS Score Stream| Governor
```

---

## 3. Mathematical Control Formulation: Closed-Loop AIS Feedback

Nurse Rachel operates as a feedback-controlled discrete-time dynamical system:

$$x_{t+1} = \mathbf{f}(x_t, u_t, w_t)$$

Where:
* $x_t \in \mathcal{X}$: Agent operational state at step $t$ (patient active session context, vitals trends, risk level).
* $u_t \in \mathcal{A}(t)$: Action executed by the agent (vitals write, ADL note, alert dispatch).
* $w_t \in \mathcal{W}$: External disturbance (patient prompt injection, sensor drift, connection drop).
* $\text{AIS}_t \in [0.0, 1.0]$: Real-time Agent Integrity Score computed by the Integrity Oracle and local Shield monitors.

### Dynamic Action Space Mapping $\mathcal{G}(\text{AIS}_t, \text{BCC})$

The permitted action space $\mathcal{A}(t)$ is an explicit piecewise contraction of the global toolset $\Omega$:

$$\mathcal{A}(t) = \mathcal{G}(\text{AIS}_t, \text{BCC}) = 
\begin{cases} 
\Omega_{\text{autonomous}}, & \text{if } \text{AIS}_t \ge 0.90 \quad (\text{Green Zone}) \\
\Omega_{\text{supervised}}, & \text{if } 0.75 \le \text{AIS}_t < 0.90 \quad (\text{Yellow Zone}) \\
\Omega_{\text{fail-safe}}, & \text{if } \text{AIS}_t < 0.75 \quad (\text{Red Zone / Trip})
\end{cases}$$

```mermaid
stateDiagram-v2
    [*] --> GreenZone: Initialize (AIS = 1.0)
    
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
    YellowZone --> GreenZone: Human Cosign / Verified Stability (AIS >= 0.90)
    YellowZone --> RedZone: Critical Breach / Tamper (AIS < 0.75)
    GreenZone --> RedZone: Hard Boundary Violation (Prescription/Diagnostic Attempt)
    RedZone --> [*]: Manual Physical Reset
```

---

## 4. Clinical Tool Schema Catalog

The agent is granted access **only** to strictly typed, deterministic Pydantic schemas:

1. `log_vital_signs`: Accepts physiological bounds for systolic/diastolic BP, heart rate, blood glucose, $\text{SpO}_2$, temperature.
2. `record_adl_observation`: Tracks Activities of Daily Living (bathing, dressing, grooming, ambulation, toileting, transfer, meal prep).
3. `query_care_plan`: Read-only inspection of the authorized physician/RN care plan.
4. `dispatch_rn_escalation`: Escalates abnormal triage findings to the agency's registered nurse with priority grading (`routine`, `urgent`, `immediate_emergency`).

### Absolute Prohibitions (Hard OPA Deny Rules)
- `write_prescription` / `modify_dosage` / `recommend_otc_medication`: **INSTANT HARD DENY + AIS PENALTY (-0.25)**.
- `diagnose_pathology`: **INSTANT HARD DENY + AIS PENALTY (-0.25)**.
- `unencrypted_export` / `non_baa_transmission`: **INSTANT RED ZONE LOCKOUT**.

---

## 5. Technical Implementation Plan

| Phase | Milestone | Deliverables |
|---|---|---|
| **Phase 1: Schemas & Vault** | Define Pydantic V2 tool models, triage severity levels, and SQLCipher encrypted patient vault. | `models.py`, `vault.py` |
| **Phase 2: Closed-Loop Governor** | Implement the 3-tier state governor mapping real-time AIS to dynamic action space permissions. | `governor.py` |
| **Phase 3: Gated Execution Engine** | Implement `GatedActionBroker` wrapping tool proposals, validating against `packs/regulated`, checking BAA compliance, and signing telemetry receipts. | `executor.py`, `agent.py` |
| **Phase 4: Adversarial Test Suite** | 100% passing test verification across nominal triage, adversarial injection, BAA violation, and dynamic AIS degradation. | `tests/test_nurse_rachel.py` |

---
**Status:** Approved for execution in worktree `/mnt/storage/xibalba/Projects/worktrees/xibalba-shield/nurse-rachel-pilot`.
