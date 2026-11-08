# Nurse Rachel — Backend Gap Matrix & Target Architecture

**Date:** 2026-11-08 · **Companion to:** the four-app mockups
**Method:** classifications below come from reading **function bodies**, not names
(per the "capability claims need payload evidence" standard). File:line evidence is cited.

Legend — **EXISTS**: real logic, runs deterministically. **SIM**: real schemas/logic
but the external effect is simulated in-process (no live network/persistence).
**MISSING**: no implementation.

---

## 1. What the code actually does today

| Capability | Status | Evidence (file:line) | What's real vs. not |
|---|---|---|---|
| Closed-loop **AIS governor** (Green/Yellow/Red action-space, DHS 105.17 60-day clock) | **EXISTS** | `apps/client/nurse_rachel_client/governor.py:16-99` | Real thresholds 0.90/0.75, `ZONE_PERMISSIONS`, `is_action_permitted`, supervisory-window expiry. Genuine control logic. |
| Gated tool execution + signed receipts | **EXISTS** | `apps/client/nurse_rachel_client/executor.py` (727 LOC) | Broker wraps tool proposals against the governor + policy pack. |
| Encrypted patient vault (SQLCipher) | **EXISTS** | `apps/client/nurse_rachel_client/vault.py` (281 LOC) | AES-256 vault surface. |
| Signed WI-Medicaid **policy pack** + AIS reward | **EXISTS** | `packages/clinical-core/clinical_core/policy_pack.py` (250 LOC); tests `apps/agency/tests/test_policy_pack_and_ais_reward.py` | Deny rules (prescription/diagnosis) + reward engine, test-covered. |
| **ForwardHealth 270/271** eligibility | **SIM** | `integrations/forwardhealth_edi.py:89` (`to_x12_5010_payload` real), `:125 parse_mock_response`, `:146 verify_insurance` returns a report from `member_id` heuristics | X12 270 build + report schema real; **271 response is fabricated**, no clearinghouse call. |
| **Sandata Alt-EVV v3.4** transmit | **SIM** | `integrations/sandata_connector.py:45 authenticate`, `:54 transmit_visit_batch` | Builds confirmation numbers locally; `status="ACCEPTED"` hardcoded. **No HTTP to Sandata.** |
| **837P / 999** EDI claims | **SIM/PARTIAL** | `integrations/forwardhealth_edi.py`; agency tools | Claim/ack modeled; batch transmission + real 999 ingestion not wired. |
| Dual-channel **eFax** (CMS-485) | **SIM** | `integrations/dual_channel_fax.py:41,63` | Dispatch/inbound return constructed dicts; no fax vendor. |
| **Magic-link e-sign** | **EXISTS (HMAC)** | `integrations/magic_link_esign.py:35,49` | Real HMAC token gen/validate; delivery channel not wired. |
| **HL7 ADT** inpatient sentinel | **EXISTS (logic)** | `integrations/adt_sentinel.py:29-52` | Real A01/A03 routing logic; needs a live HL7 feed. |
| **PDF AcroForm** autofill (PA-RF F-11018, CMS-485, PCST F-11133) | **EXISTS** | `clinical_core/pdf_engine.py` (355 LOC) | Fillable-form engine. |
| EHR service + models | **EXISTS** | `clinical_core/ehr/{ehr_service.py:150, models.py:165}`, `models.py` (1101 LOC) | Chart/vitals/problem-list models. |
| CRM + caregiver matcher | **EXISTS (logic)** | `clinical_core/crm/{crm_service.py:205, models.py:126}` | Proximity/match logic; not multi-tenant-bound. |
| Regulatory **RAG** copilot | **EXISTS** | `clinical_core/rag/regulatory_rag.py:188` | Retrieval over WI reg corpus. |
| Ambient scribe / wound OCR | **SIM** | `models.py:734` ("Simulate or execute… OCR"); `agency_tools.py:602` `IMAGE_DATA_BASE64_SIMULATED` | Pipeline shape present; vision/transcription not executed. |
| Hermes **Nurse Rachel** agent (agency) | **EXISTS (orchestration)** | `apps/agency/hermes_agency/{bridge.py:37, tools/agency_tools.py:907 LOC}` | Tool orchestration over the above modules. |
| **Multi-tenant HTTP API** serving the 4 apps | **MISSING** | — | No FastAPI/service layer exposing the object graph to clients. |
| **Identity / auth / session** | **MISSING** | — | No federated identity, tenant membership, scoped sessions, rotation/revocation. The per-app sign-in screens (Google Workspace / Okta-SAML / ForwardHealth / passkey SSO in each app's `ssoSpec`) are UI-only mocks — no OAuth/OIDC flow, no token exchange. |
| **Persistence** (Postgres) beyond the on-device vault | **MISSING** | — | Services operate on in-memory models; no shared DB. |
| Real-time / push / offline sync | **MISSING** | — | PCW offline cache + kiosk sync are mocked in UI only. |

> **Prototype note (2026-11-08):** the Agency Desktop mock
> (`prototypes/shared/modules/billing.js`) now surfaces the **837P → 999 → Day-61** loop
> interactively — Generate 837P, Fetch 999, and a Day-61 *Rescue & Resubmit* with a session
> EDI log. It is the front-end counterpart of the **SIM** row above and adds **no** backend
> transport (no clearinghouse call, no persistence); classifications in the table are unchanged.

**Headline:** the *clinical and governance core is real* (governor, policy pack, vault,
PDF engine, EHR/CRM/RAG logic, EDI/X12 builders). What's missing to turn the four
mockups into a product is the **integration transport** (real Sandata/ForwardHealth/eFax
connectivity), a **multi-tenant API + Postgres**, and **identity/session**. Several README
"implemented & verified" items are more precisely **simulated transport over real schemas** —
flagged **SIM** above.

## 2. Target architecture to wire up the four apps

```
 4 clients (Agency web · RN mobile · PCW EVV · Client/guardian)
        │  HTTPS / JSON  (+ WebRTC for telehealth/emergency)
        ▼
 ┌─────────────────────── Nurse Rachel API (FastAPI, multi-tenant) ───────────────────────┐
 │  AuthN/Z: federated identity, tenant-bound membership, short-lived scoped sessions,     │
 │           rotation + revocation, audited issuance        [MISSING — build]              │
 │  Domain services over clinical-core models  [EXISTS: EHR/CRM/RAG/PDF/policy — promote]  │
 │  Agent plane: Hermes "Nurse Rachel" + Shield governor + signed policy pack              │
 │               → Integrity BCC receipts (the "View evidence" link)   [EXISTS — bind]     │
 └───────┬───────────────┬───────────────┬───────────────┬───────────────┬────────────────┘
         │ Postgres       │ Sandata EVV   │ ForwardHealth │ eFax vendor   │ Vision/ASR
         │ [MISSING]      │ 270/271·837P/999·Alt-EVV  [SIM→real]          │ [SIM→real]
         ▼                ▼ (adapters already shaped in clinical-core/integrations)
   shared object graph  ── the mockups' fixtures.js IS the first-draft schema ──
```

### Build order (each item independently shippable)
1. **Postgres + domain persistence** behind the existing `clinical-core` models (the
   `fixtures.js` object graph — clients, workers, visits, authorizations, claims — is the
   migration's first draft).
2. **FastAPI multi-tenant API** exposing that graph; one resource group per app.
3. **Identity/session** (federated, tenant-bound, scoped, rotating) — replaces the pilot's
   operator bearer tokens.
4. **Promote integration adapters SIM→real**: Sandata Alt-EVV, ForwardHealth 270/271 +
   837P/999, eFax — swap the simulated bodies for live clients behind the same schemas.
5. **Agent plane binding**: run Nurse Rachel (Hermes) through the Shield governor + signed
   policy pack, emitting Integrity BCC receipts that back every "Rachel did X" strip.
6. **Vision/ASR**: wire real ambient scribe (Whisper) + wound OCR behind the existing pipeline shape.
7. **Offline/edge sync** for the PCW cache and client kiosk against the API.

### Screen → API surface ("wired by")
| App | Flagship screen | Wired by |
|---|---|---|
| Agency | Admin console | `GET /agency/overview` (census/clocks/claims rollup) |
| Agency | Referral + 271 | `POST /eligibility/verify` → ForwardHealth 270/271 adapter |
| Agency | Caregiver matcher | `GET /match?clientId` → CRM matcher service |
| Agency | Revenue cycle / 837P-999 | `POST /claims/batch`, `GET /claims/{id}/ack` → EDI adapter |
| Agency | Day-61 lockout | `GET /authorizations?expiring` + `POST /waiver` (agent-initiated) |
| RN | Route dispatch | `GET /rn/route?date` |
| RN | Ambient scribe → SOAP | `POST /notes/transcribe` + `POST /notes/{id}/seal` (Ed25519) |
| RN | Wound CDS exception | `POST /cds/wound` → governor revokes PCW delegation |
| PCW | Active visit (EVV) | `POST /evv/clock`, `POST /evv/geofence` → Sandata adapter |
| PCW | Geofence exception | `POST /evv/exception` (IVR fallback) |
| PCW | Shift history / payroll | `GET /pcw/shifts`, `GET /pcw/payroll` |
| Client | Guardian portal | `GET /client/{id}/today` (arrival, vitals, pending forms) |
| Client | Emergency 911 | `POST /emergency/dispatch` + WebRTC signaling |
| Client | Consents / e-sign | `POST /consents/{id}/sign` → magic-link HMAC (exists) |

### Non-negotiable guardrails (already real — keep in the path)
- Hard OPA deny: `write_prescription` / `diagnose_pathology` → instant deny + AIS −0.25.
- Non-BAA transmission → Red-zone lockout.
- All PHI-bearing effects pass the Shield governor before execution.
