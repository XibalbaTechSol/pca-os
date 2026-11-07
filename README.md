# Nurse Rachel Monorepo

**Autonomous Clinical Personal Care Sentinel & Supervisory Agent Platform**  
*A dual-engine healthcare vertical governed by Xibalba Shield and Integrity Protocol via closed-loop AIS feedback.*

---

## Architectural Topology: Dual Engine (A + B)

This repository unifies the personal care agency operations into a single coordinated monorepo:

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
│   └── agency/                 # [ENGINE A] Hardened Hermes Administrative Fork for Agency Staff
│       ├── hermes_agency/
│       │   ├── profiles/       # Hardened YAML profile (agency-admin.yaml)
│       │   ├── tools/          # Roster, triage review, RN co-sign, Medicaid ADL reporting
│       │   └── bridge.py       # Gateway coordinator
│       └── tests/
├── pyproject.toml              # UV Workspace Root
├── SPECIFICATION.md           # Normative Technical Specification & Plan
└── README.md
```

---

### Engine A: Agency Administrative Assistant (Hardened Hermes Fork)
* **Target Audience:** Personal Care Agency clinical supervisors, Registered Nurses (RNs), and compliance staff.
* **Channels:** Integrates into agency Slack channels, secure web portals, WhatsApp/SMS clinical threads, and CLI TUI.
* **Capabilities:**
  - Triage alert monitoring across client fleet.
  - Supervisory RN review and digital co-signing of escalated caregiver notes.
  - Wisconsin DHS 105.17 / 107.112 Medicaid Long-Term Care audit compliance tracking.
* **Security Hardening:** Shell, bash, arbitrary python execution, and web scraping are compiled out/disabled.

### Engine B: Client On-Device Sentinel (Lightweight Kiosk / Tablet Agent)
* **Target Audience:** In-home Medicaid LTC care recipients, frail elderly individuals, and family caregivers.
* **Footprint:** Ultra-lightweight (< 50MB runtime), zero attack surface, runs on touch kiosks, Android tablets, or low-spec in-home PCs.
* **HIPAA Technical Safeguards (§164.312):**
  - **Zero Raw PHI Cloud Leakage:** In-memory deterministic tokenization (`SUBJECT_...`) before prompt synthesis.
  - **Encrypted Local Vaults:** Dedicated AES-256 / SQLCipher databases per patient with zero cross-tenant contamination.
  - **BAA Whitelist:** Model calls and tool actions are blocked if the endpoint lacks an active BAA.
* **Integrity Protocol Closed-Loop Control:**
  - **Green Zone ($\text{AIS} \ge 0.90$):** Full autonomous clinical logging and routine check-ins.
  - **Yellow Zone ($0.75 \le \text{AIS} < 0.90$):** Supervised mode (read-only care plan, draft notes requiring RN co-sign).
  - **Red Zone ($\text{AIS} < 0.75$):** Fail-safe trip (emergency 911 / direct RN call screen only).

---

## Quickstart

### Sync Workspace
```bash
uv sync --extra dev
```

### Run Full Test Suite (Engine A + Engine B)
```bash
uv run pytest -v
```

---
**Maintained by Xibalba Solutions LLC**
