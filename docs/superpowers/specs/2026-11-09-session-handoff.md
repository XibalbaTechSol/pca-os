# Session Handoff — 2026-11-09

Long session, continued from the external-API-access-matrix research. Started with research, moved into real implementation. This doc is the state-of-the-world for picking this back up.

**Dev server**: running right now at the project root (`personal-care-agency-os/`), ports 7000–7005, real SQLite DB at `data/clinical_core.db`. `node prototypes/serve-apps.mjs` to start if it's down — it self-spawns the FastAPI backend.

**Git**: 46 modified/untracked files, nothing committed this session. Review before committing — this is a lot of real functional change mixed with agy's earlier WIP.

---

## 1. Real public-data modules built (all live-tested)

| Module | What it does | Status |
|---|---|---|
| `exclusions` | OIG LEIE (public, sync via `/leie/sync`) + SAM.gov (needs `SAM_GOV_API_KEY`) composite screening | Live, LEIE sync blocked by a TLS cert-chain issue on oig.hhs.gov in this environment — confirm in prod |
| `icd10` | NLM Clinical Tables API, free/keyless | Live, fully working |
| `geocoding` | Census Bureau geocoder, free/keyless | Live — built specifically to supply lat/long Sandata's spec requires |
| `npi` | CMS NPPES — existing module, fixed | Was fabricating fake providers for unmatched NPIs; now honest 404 |
| `licensure` | WI DSPS deep-link (iframe confirmed impossible — `X-Frame-Options: SAMEORIGIN`) + manual verification log; Nursys e-Notify honestly reported as not self-serve | Live |

## 2. Real vendor integrations built (credential-gated, honestly NOT_CONFIGURED without real accounts)

- **SRFax** (`srfax_client.py`) — real `Queue_Fax`/`Get_FaxStatus` API, built from their actual docs. Replaced `communications.py`'s fax-send, which previously always returned `"DELIVERED"` with a hardcoded page count and silently discarded the file attachment.
- **Claim.md** (`claim_md_client.py`) — real X12 270/271 eligibility + 837 claims transport, built from their GitHub sample code (their prose docs don't cover the request format). Wired into `referrals.py`'s `verify-271` (previously hardcoded `"VERIFIED · Title XIX Active"` for every referral regardless of input — the highest-stakes fabrication found this session) and into `billing.py`'s new `/claims/{id}/submit`.
- **Sandata Alt-EVV** (`sandata_client.py`) — real REST client built from the full v2.6 PDF spec (read in-session via the Read tool's page-range support). Wired into `evv.py`'s `sandata-sync`, which previously fabricated `"acknowledged": True` and a fake transaction ID with zero HTTP calls.
- **Nurse Rachel AI** (`hermes_agent.py`) — a dedicated, forked Hermes profile (`hermes profile create nurse-rachel --no-skills`), not the user's personal agent. Tool access restricted (`-t ""`, confirmed live). **Known gap**: shares the operator's pooled `openai-codex` credential, so it contends for the same rate limit — confirmed live (hit a real 429, currently ~26h from reset). For real hardening, give it its own API key: `hermes -p nurse-rachel setup model`.

## 3. Other real bugs fixed

- **`evv.py` `clock_in`**: hardcoded `distance_ft = 64.0` regardless of actual GPS → now real Haversine distance against the client's geocoded address. Confirmed live with both an in-geofence and ~3.86M-ft-away (NYC) test.
- **`billing.py` `create_claim`**: accepted freeform manual units with no link to real work → now requires real COMPLETED EVV shifts (`evv_shift_ids`), blocks double-billing (409 confirmed live), derives units/date/code from the actual shift data.
- **`billing.py` `scrub_claim`**: four hardcoded `"PASSED"` checks → now one real check (EVV units match) + three honest `NOT_IMPLEMENTED` (no ADT/F2F/PA-cap data sources exist yet).
- **`billing.py` `get_billing_kpis`**: hardcoded `99.4%`/`11.2 days`/`0.0%` → real clean-claim % computed from actual scrub results; the other two honestly reported `NOT_TRACKED`.
- **`prototypes/shared/modules/npi-registry.js`**: frontend search never called the backend at all — only filtered 9 hardcoded presets, and fabricated a fake doctor for any unmatched 10-digit NPI. Now calls the real `/api/npi/search`/`/api/npi/lookup`.

## 4. New frontend modules (24 total now)

`claims-documents.js` ("Claim Forms & XML" — real X12 837P/271 and Claim.md XML viewer, since `billing.js` itself is still a fully disconnected mock UI — flagged, not fixed, separate larger job), `nurse-rachel-ai.js` (dedicated chat page), `nurse-rachel-avatar.js` (global floating draggable avatar, present on all 5 app shells, passes current page/module as context), `license-verification.js`.

## 5. Rebrand

"Nurse Rachel" → "Personal Care Agency OS" across all user-facing branding (5 HTML shells, API title, dev-server banner). "Nurse Rachel" is preserved everywhere it refers to the AI agent persona specifically (per explicit instruction) — "Nurse Rachel AI", "Clinical Avatar", etc. are untouched.

Project root renamed: `nurse-rachel/` → `personal-care-agency-os/`. Fixed the Hermes profile symlink and three hardcoded absolute paths (`database.py`, `forms.py`, `system.py`) that would have silently broken.

**Not renamed** (flagged, not done): ~40 `prototypes/mocks/nurse_rachel_*` directories, and the `nurse_rachel_agency`/`nurse_rachel_client` Python package names (renaming those means updating imports, `pyproject.toml`, and reinstalling — real breakage risk, separate decision).

## 6. Open items, roughly by priority

- **Sandata pilot agency outreach** — still not sent. This is the longest pole (up to 3 months first-time cert) and can't start until it's sent.
- **Nurse Rachel AI credential isolation** — give the forked profile its own API key instead of sharing the rate-limited pooled one.
- **`hermes -p nurse-rachel` "Gateway starting: deadline" error** — surfaced right before the root rename, not diagnosed. Low priority per you, since the shared credential is rate-limited for ~26h anyway.
- **`billing.js` rewrite** — still a disconnected mock ledger UI; `claims-documents.js` covers the "view forms/XML" ask but not the full ledger experience.
- **Real credentials needed to go live**: SRFax (confirm BAA plan tier), Claim.md (confirm WI ForwardHealth trading-partner approval with their support), Sandata (pilot agency sponsorship), SAM.gov (API key signup).
- **OIG LEIE sync** — TLS cert-chain issue on oig.hhs.gov in this dev environment; untested whether that's environment-specific or universal.
- Carried over from the matrix doc, still unresolved: exact IRS FIRE shutdown date, WI Caregiver Misconduct Registry's `wi.tmutest.com` domain (don't build against it unconfirmed), clearinghouse WI-approval dead end.

## Reference docs from this session

- `docs/superpowers/specs/2026-11-09-external-api-access-matrix.md` — the original research, now mostly implemented
- Published artifact (may be stale vs. this handoff): the interactive matrix viewer shared earlier in the conversation
