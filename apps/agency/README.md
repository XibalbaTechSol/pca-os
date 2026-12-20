# Nurse Rachel Agency Command (Option A)

**Nurse Rachel Administrative Harness for Personal Care Agency Clinical Staff**

---

## Overview

While `apps/client` runs on patient kiosks/tablets in the home, `apps/agency` is the agency back-office assistant running on agency infrastructure.

It runs the **Nurse Rachel** agent on a custom harness (Integrity Core, Super-Cortex, and Xibalba Shield) that clinical supervisors and Registered Nurses (RNs) can talk to via:
- Agency Slack channels
- Secure administrative web portals
- WhatsApp/SMS clinical alert threads
- Administrative CLI / TUI

---

## Administrative Capabilities

1. **Fleet Triage Monitoring:** Fetches escalations and telemetry receipts from client kiosks (`apps/client`).
2. **Supervising RN Co-Signing:** Reviews draft notes from degraded (Yellow Zone) client sessions and issues signed supervisor co-signatures to re-elevate the client agent's AIS back to Green.
3. **Medicaid Long-Term Care Compliance:** Tracks authorized vs. utilized ADL hours to prevent Wisconsin DHS 105.17 / 107.112 claim denials and audit findings.
4. **Hardened Profile:** Shell, bash, arbitrary python execution, and web scraping are strictly disabled. Only vetted clinical administration tools are exposed to the reasoning model.
