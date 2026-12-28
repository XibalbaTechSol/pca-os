# PCA OS (Nurse Rachel): Enterprise Personal Care Agency Operating System
## System Specification (v2.0)

**Document Version:** 2.1.0-PROD-SPEC  
**Repository Anchor:** `pca-os`  
**Ecosystem Role:** Healthcare Enterprise Operating System governed by Integrity Protocol and Xibalba Shield  
**Target Domain:** Licensed Personal Care Agencies (PCAs) & Home Health Providers (21st Century Cures Act § 12006, Wisconsin Admin. Code § DHS 105.17 & 107.112, Sandata Alternate EVV v3.4)

---

## 1. System Architecture & Dual-Engine Topology

PCA OS operates as an offline-resilient, modular, dual-engine enterprise operating system for Medicaid Long-Term Care (LTC) programs (Wisconsin Family Care, IRIS, Title XIX / T19, and MAPP):

```text
+---------------------------------------------------------------------------------+
|                                 PCA OS Fleet                                    |
|   +-------------------------------------+  +--------------------------------+   |
|   | Agency Web (apps/agency-os)        |  | Kiosk / Field (apps/client-web) |   |
|   | React 18 / Vite / Tailwind         |  | React 18 / Vite                 |   |
|   +-------------------------------------+  +--------------------------------+   |
|   | Nurse Rachel harness               |  | Nurse Rachel harness           |   |
|   | Local Shield enforcer (per device) |  | Local Shield enforcer (kiosk)   |   |
+----------------------------------------+----------------------------------------+
                                         |
                                         v
+---------------------------------------------------------------------------------+
|                      Shared Cloud Services (Render)                             |
|   pca-os FastAPI (clinical, admin, billing, EVV, EHR, CRM, comms, PDF/RAG)       |
|   Shield cloud (SharedCloud)  ·  Integrity BCC middleware  ·  Oracle + OPA      |
|   Super-Cortex memory engine  ·  Auth0 (identity broker)                        |
+----------------------------------------+----------------------------------------+
                                         |
                                         v
+---------------------------------------------------------------------------------+
|                          Persistence & Evidence                                 |
|   MongoDB Atlas: users, sessions, clinical collections, audit log, agent memory  |
|   SQLite working store + continuous Atlas mirror + encrypted Cortex snapshots    |
|   Hash-chained audit ledger · Ed25519 agent identity · BCC receipts              |
|   Shared ontology (xibalba-ontology v0.8.0): Agent(=Subject) → Identity → Principal       |
|   → AgentInstance → FleetMembership, validated by SHACL gates                    |
+---------------------------------------------------------------------------------+
```

---

## 2. Regulatory Compliance & Statutory Enforcement

PCA OS enforces mandatory compliance controls directly into code execution paths:

1. **21st Century Cures Act § 12006 (42 U.S.C. § 1396b(l)):**
   - Automatically captures all six statutory elements: Service Type (`T1019-U1`), Recipient 10-digit Medicaid ID, Date, Location, Worker ID, and Clock In/Out timestamps.
   - Calculates 15-minute billable units under the federal 8-minute rounding rule.
   - Generates deterministic 837P claim-matching keys (`CLM_...`).

2. **Wisconsin Admin. Code § DHS 105.17:**
   - 60-Day Registered Nurse Supervisory Clock: Automatically tracks and alerts upcoming supervisory deadlines, crediting secure telehealth encounters.
   - PCST Form F-11133 prior authorization tracking and physician signature verification.

3. **Hospital Stay ADT Sentinel (False Claims Act Prevention):**
   - Ingests HL7/FHIR `ADT^A01` hospital admission alerts and immediately freezes scheduled EVV visits to eliminate duplicate claims and billing fraud.

4. **Closed-Loop Safety Governor (AIS Feedback):**
   - Agent autonomy is throttled by real-time Agent Integrity Scores.
   - Instant hard block and score slashing on any unauthorized diagnostic or prescription attempts.

---

## 3. Persistence, Identity & Security Architecture

### 3.1 Persistence
- **MongoDB Atlas is the system of record.** `pca_os_clinical` holds agency users, audit logs, clinical collections and Nurse Rachel agent memory; the Agent Engine memory/store databases hold the four MongoDB-aligned memory types (semantic, episodic, procedural, taxonomic) plus short-term memory.
- **SQLite is the working store.** Every clinical table is continuously mirrored into Atlas with per-table state, deletion propagation and a guarded restore endpoint (`/api/system/mongo-mirror`, `/api/system/mongo-restore`).
- **Super-Cortex** keeps its SQLite engine file on the Render disk and persists encrypted GridFS snapshots plus a MongoDB mirror of its managed control plane.
- **No Supabase or Postgres** is part of the runtime.

### 3.2 Identity and authorization
- Auth0 is the only identity broker (PKCE, nonce, signed state). Roles: `ADMIN`, `RN_SUPERVISOR`, `BILLING`, `PCW`, `CLIENT_FAMILY`.
- The first identity bootstraps `ADMIN`; all others default to `PCW`; callers can never select a role.
- One central policy table authorizes every `/api` request after authentication. The family role is deny-by-default and client-scoped.
- Sessions are HttpOnly cookies with `jti` revocation, CSRF protection for cookie mutations, and per-IP/identity rate limits.

### 3.3 Agent harness and Shield
- `clinical_core.agent.harness` is the single Nurse Rachel runtime: Shield policy gate → Super-Cortex recall → model backend → Integrity BCC commitment.
- Shield evaluates the signed Wisconsin Medicaid policy pack in-process on the device (`DedicatedLocal`) and uses the shared Shield cloud (`SharedCloud`) as fallback.
- Integrity commits are Ed25519-signed with RFC 8785 canonical JSON. An unreachable middleware never yields an authorized decision: signed intents queue and replay verbatim.

### 3.4 Shared ontology
- pca-os projects into `xibalba-ontology` v0.8.0: an `Agent` *is* its `Subject`, rotating `Identity` credential, tenant `FleetMembership` (the only tenancy relation), authority `Principal`, running `AgentInstance`. (Git pin `v0.8.0`/`abc9605` and the vendored Docker wheel are the same rev — see `vendor/wheels/README.md`.)
- Validated gates include `clinical-encounter`, `memory-record`, `memory-share`, `otel-span`, `fleet-projection`, `scope-identity`, `namespace-scope`, `action-proposal`, `authority-grant` and `agent-registration`.
- BCC means **Bounded Context Constraints**, the pre-effect gate; the signed span/receipt chain is lineage.

### 3.5 External integrations (summary)

Most external surfaces are portal-, EDI-, or vendor-gated — there is no single
integration API. The full evidence matrix (2026-11-09 research, mostly PARTIAL
verification) is archived at
`docs/archive/2026-12/superpowers/specs/2026-11-09-external-api-access-matrix.md`;
confirm load-bearing details against primary sources before building to it.
Load-bearing corrections from that research:

- **PCST (F-11133): no API exists.** Generate/pre-fill the form for ForwardHealth
  secure Provider Portal upload (tenant portal account); do not design a "transmit" path.
- **ForwardHealth PA:** electronic 278 EDI path has existed since 2012 (companion
  guide P-00293); 270/271 eligibility and 837P billing run through trading-partner
  enrollment (Form F-13043) or a clearinghouse — WI clearinghouse support is an
  open owner decision, not a researched fact.
- **Sandata Alt-EVV:** vendor certification cannot start cold — a real pilot agency
  must sponsor first (agency applies naming Nurse Rachel; ~3 months first-time
  certification). REST JSON API (Basic auth + Account header), UAT credentials
  issued during implementation.
- **HR/payroll:** E-Verify is optional in Wisconsin (no private-employer mandate);
  SSA EWR web service is closed to new users (BSO file upload instead); IRS 1099
  via IRIS A2A (TCC + ATS testing), payroll returns via MeF reporting-agent rules
  (Form 8655 per client).

### 3.5 Security controls
- AES-256-GCM field encryption for PHI at rest (HKDF from `PCA_PHI_KEY`), fail-closed in production.
- Hash-chained, tamper-evident audit log with a verification endpoint; full SHA-256 seals on signed documents.
- Audit actor is the authenticated session identity, never a client-supplied header.

### 3.6 Deployment
- Render hosts the API + agency SPA (`personal-care-agency-os`), the static design reference (`pca-os-ui`), the kiosk site, Shield, Cortex, BCC middleware and the oracle/OPA services. MongoDB Atlas is external.
- Non-PyPI dependencies are installed from pinned wheels in `vendor/wheels/`; see `render.yaml` and `.env.production.example`.
