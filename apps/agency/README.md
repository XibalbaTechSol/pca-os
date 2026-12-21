# Nurse Rachel Agency Command

**Agency-side Nurse Rachel harness for personal care agency clinical staff**

---

## Overview

`apps/agency` is the agency-side package in the pca-os monorepo. It runs the
**Nurse Rachel** agent through the custom harness
(`clinical_core.agent.harness`) together with the agency domain tools. The
in-home client kiosk lives in `apps/client` and `apps/client-web`.

The harness is reachable through the agency web app (`apps/agency-os`) and the
FastAPI API. Hermes is retired: there is no separate profile, CLI or gateway.

---

## Administrative Capabilities

1. **Fleet Triage Monitoring:** Fetches escalations and telemetry receipts from
   client kiosks (`apps/client`).
2. **Supervising RN Co-Signing:** Reviews draft notes from degraded (Yellow
   Zone) client sessions and issues signed supervisor co-signatures to
   re-elevate the client agent's AIS back to Green.
3. **Medicaid Long-Term Care Compliance:** Tracks authorized vs. utilized ADL
   hours to prevent Wisconsin DHS 105.17 / 107.112 claim denials and audit
   findings.
4. **Hardened Profile:** Shell, arbitrary Python execution and web scraping are
   not exposed to the reasoning model. Only vetted clinical administration
   tools are available.

---

## Runtime Configuration

| Concern | Setting |
|---|---|
| Harness | `clinical_core.agent.harness` (Shield → Super-Cortex → model → Integrity) |
| Model backend | `AGENT_STACK_URL` (Nurse Rachel Agent Engine) or `NURSE_RACHEL_MODEL_URL` |
| Policy gate | native `xibalba-shield` pack, or `SHIELD_URL` for the shared cloud |
| Memory | `SUPER_CORTEX_URL` |
| Integrity | `INTEGRITY_BCC_URL` |
| Persistence | `MONGODB_URI` (system of record); SQLite working store |

Every layer degrades honestly: an unreachable service reports its status and
never fabricates a reply, a permit or an authorized decision.

---

## Tests

```bash
NURSE_RACHEL_DB_PATH=/tmp/agency.db .venv/bin/pytest -q apps/agency/tests
```
