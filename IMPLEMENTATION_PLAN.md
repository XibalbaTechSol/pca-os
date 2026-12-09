# PCA OS (Nurse Rachel) Implementation Plan & Roadmap

## Overview

This document tracks completed milestones and upcoming development phases for **PCA OS (Nurse Rachel)** (`personal-care-agency-os`), consolidating pilot specifications and production engineering roadmaps into a single source of truth.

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
