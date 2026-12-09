# PCA OS (Nurse Rachel): Enterprise Personal Care Agency Operating System
## System Specification (v2.0)

**Document Version:** 2.0.0-PROD-SPEC  
**Repository Anchor:** `personal-care-agency-os`  
**Ecosystem Role:** Healthcare Enterprise Operating System governed by Integrity Protocol and Xibalba Shield  
**Target Domain:** Licensed Personal Care Agencies (PCAs) & Home Health Providers (21st Century Cures Act § 12006, Wisconsin Admin. Code § DHS 105.17 & 107.112, Sandata Alternate EVV v3.4)

---

## 1. System Architecture & Dual-Engine Topology

PCA OS operates as an offline-resilient, modular, dual-engine enterprise operating system for Medicaid Long-Term Care (LTC) programs (Wisconsin Family Care, IRIS, Title XIX / T19, and MAPP):

```text
+---------------------------------------------------------------------------------+
|                                 PCA OS Fleet                                    |
|   +-------------------------------------+  +--------------------------------+   |
|   | Engine A: Agency Web Management     |  | Engine B: In-Home Kiosk Anchor |   |
|   | (Next.js 14 / React 18 / Tailwind)  |  | (Offline-First POSIX / SQLite) |   |
|   +-------------------------------------+  +--------------------------------+   |
+----------------------------------------+----------------------------------------+
                                         |
                                         v
+---------------------------------------------------------------------------------+
|                           Clinical Core & Services                              |
|   +-------------------------+  +----------------------+  +------------------+   |
|   | Sandata Alt-EVV v3.4    |  | Clinical EHR Engine  |  | CRM & Dispatch   |   |
|   | (Cures Act 6 elements)  |  | (ICD-10, SOAP notes) |  | (Haversine GPS)  |   |
|   +-------------------------+  +----------------------+  +------------------+   |
|   +-------------------------+  +----------------------+  +------------------+   |
|   | Dual-Channel Cloud eFax |  | WebRTC Telehealth    |  | Regulatory RAG   |   |
|   | (CMS-485 / PCST Form)   |  | (Supervisory 60-day) |  | (ForwardHealth)  |   |
|   +-------------------------+  +----------------------+  +------------------+   |
+----------------------------------------+----------------------------------------+
                                         |
                                         v
+---------------------------------------------------------------------------------+
|                    Governance & Dynamic Constraint Plane                        |
|   - Closed-Loop AIS Feedback: Dynamic Toolset Contraction (Green/Yellow/Red)   |
|   - Invariant I₁ Session-Key Custody & RFC 8785 BCC Commitments                 |
|   - Cryptographic Patient Vault (SQLCipher AES-256)                             |
|   - Sandata Aggregator Transmissions with Deterministic 837P Claim Match Keys   |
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
