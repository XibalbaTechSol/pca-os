# PCA OS (Nurse Rachel) Implementation Plan & Roadmap

## Overview

This document tracks completed milestones and upcoming development phases for **PCA OS (Nurse Rachel)** (`pca-os`), consolidating pilot specifications and production engineering roadmaps into a single source of truth.

---

## Completed Milestones

### Phase 1: Clinical Core & Sandata Alternate EVV v3.4 [MERGED]
- [x] Implemented statutory 6-parameter Cures Act EVV capture with 15-minute `T1019` unit calculations (federal 8-minute rule).
- [x] Deterministic 837P claim-matching key generation (`CLM_...`) and state aggregator verification pipeline.
- [x] Zero-drift in-home physical kiosk anchor running local Ed25519 cryptographic assertions (`did:integrity:...`).

### Phase 2: Integrated EHR & Agency CRM [MERGED]
- [x] Longitudinal clinical chart: ICD-10 diagnosis tracking (M19.90, I10, E11.9), high-risk medication monitors (anticoagulants/insulin), and cryptographically signed RN SOAP notes (`SIG_SOAP_...`).
- [x] Caregiver dispatch and matchmaking: Real-time Haversine GPS proximity and skill matching (CBRF, CPR, WI DOJ Background Check Cleared, Hoyer transfer).
- [x] 6-stage prospective client intake Kanban pipeline.

### Phase 3: Omnichannel Communications & Regulatory RAG [MERGED]
- [x] Dual-channel cloud eFax for CMS-485 orders and Wisconsin PCST Form F-11133 with 2D barcode tracking (`#WI-FAX-...`).
- [x] End-to-end encrypted WebRTC telehealth check-ins crediting the Wisconsin DHS 105.17 60-day supervisory clock with Whisper speech-to-text.
- [x] Hospital Stay ADT Sentinel: HL7/FHIR `ADT^A01` admission alerts freezing conflicting EVV shifts.
- [x] ForwardHealth Handbook and Wisconsin Admin. Code regulatory RAG engine.

### Phase 4: Dynamic Control Governance [MERGED]
- [x] Closed-loop AIS feedback governor enforcing dynamic action-space contraction across Green, Yellow, and Red zones.
- [x] Hard OPA boundary denial on diagnostic or prescription actions.

---

## Active & Upcoming Roadmap

### Phase 5: Automated Prior Authorization (PA) Claim Generator [IN PROGRESS]
- [ ] Automated completion of Wisconsin Medicaid Prior Authorization attachments (ForwardHealth Portal integration).
- [ ] Cross-referencing clinical EHR assessments with PCST tool score calculations for automated authorization packages.

### Phase 6: Multi-Agency Tenant Federation & White-Label Deployments [PLANNED]
- [ ] Enterprise white-label deployment scaffolding for licensed agency partners (Heritage Health Services LLC).
- [ ] Federated cloud audit exports with verified Integrity Protocol Merkle attestations for state surveyors.

---

## Production Pilot Hardening [MERGED]

Delivered after Phase 4 (see README §4 M-P, SPECIFICATION §3):

- **MongoDB Atlas as system of record:** agency users, durable audit logs, continuous SQLite mirror with deletion propagation and a guarded restore endpoint; Agent Engine memory and managed Cortex control data mirrored too.
- **Nurse Rachel harness:** custom harness composing Shield → Super-Cortex → model backend → Integrity BCC; Hermes removed from the runtime.
- **Native Shield:** pinned `xibalba-shield`/`integrity-sdk` wheels evaluated in-process against the signed policy pack, with the shared Shield cloud as fallback.
- **Shared ontology v0.7:** Subject/Identity/Principal/AgentInstance/FleetMembership projection with `scope-identity`, `namespace-scope`, `fleet-projection`, `clinical-encounter` and `memory-record` gates.
- **Durable agent key custody:** Ed25519 key encrypted in MongoDB (`PCA_AGENT_KEY_SECRET`) with an atomic nonce counter; production fails closed rather than losing its identity on restart.
- **Authorization:** central RBAC policy, client-scoped family portal, no self-selected roles, RN/ADMIN-only form signing.
- **Session security:** `jti` revocation, CSRF, login rate limiting, production CORS fails closed.
- **PHI at rest and audit integrity:** AES-256-GCM field encryption, hash-chained audit log with verification, full SHA-256 seals.
- **Kiosk:** caregiver identity from the session and a FIFO offline mutation queue with idempotency keys.
- **Ops:** restore drill, failure-injection tests, surveyor export, executable UAT runner, HIPAA/RBAC review.

## Remaining / Follow-ups

- **UAT findings** (`docs/production/uat-results.md`): invalid referral stage transitions, PA rule missing from claim scrub, incomplete claim scrub checks, denied ERA not creating an incident, offline-sync replay without dedupe, static RN QA checklist, and day-50/day-61 flag endpoints.
- **Partial Mongo reads:** fax annotation/PDF/voicemail, OpenUI dashboard/workspace/chat synthesizer, and a few HR/vault folder reads remain SQLite-first.
- **Identity follow-ups:** MFA enforcement is delegated to Auth0 and unverified in-repo; staff access is not yet limited to assigned clients.
- **Kiosk:** queued EVV clock-ins cannot return a shift id after replay; queued PHI in localStorage is not encrypted at rest.
- **UAT sign-off:** Heritage Health Services has not signed off; the checklist and results are ready for them.
- **Backend gap matrix:** the 2026-11-08 target-architecture analysis
  (`docs/archive/2026-12/superpowers/specs/2026-11-08-backend-gap-matrix.md`) is
  superseded by Production Pilot Hardening above; its build order is delivered.
- **External API decisions (owner calls, from the archived 2026-11-09 matrix §5):**
  clearinghouse vs direct ForwardHealth EDI; e-sign vendor that will sign a BAA;
  Direct-messaging HISP selection; Sandata pilot-agency sponsorship application
  (next concrete action per the matrix); verifying the DHS Caregiver Misconduct
  Registry search endpoint with DHS before automating against it. Summaries and
  corrections are in `SPECIFICATION.md` §3.5.
