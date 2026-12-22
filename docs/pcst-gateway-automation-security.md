# PCST Gateway + Playwright Assist — Security Review

Date: 2026-12-22. Scope: PCST module iframe of the Wisconsin Human
Services System Gateway and Playwright interaction with it.

## Verified official endpoints

- Human Services System Gateway (production):
  `https://hssgateway.dhs.wisconsin.gov/` — lists FSIA, PPS, WAMS, WISA.
  Checked 2026-12-22: HTTP 200, no `X-Frame-Options` /
  `frame-ancestors` header on the gateway landing page, so the iframe is
  expected to render. WAMS sign-in pages may still refuse framing; the
  link-out is always visible as fallback.
- FSIA (PCST generation/release): `https://fsia.wisconsin.gov/`
  (ForwardHealth F-11133A). WAMS sign-in required; only an authorized
  LTC FS screener or agency-designated RN may complete the PCST.

## Threats considered

1. **Credential theft / session hijack.** A server-side Playwright holding
   a WAMS session (cookies / `storage_state`) is credential-equivalent:
   anyone with that state acts as the screener in a state PHI system.
   Rejected. No credentials, cookies, or storage state ever reach the
   PCA OS server, chat, or the plan file.
2. **Unauthorized practice / false attestation.** Auto-submitting or
   releasing a screen would attest clinical findings without the
   screener's review. Rejected: automation stops before submit/release;
   the final click is always the screener's.
3. **PHI exposure.** The automation plan contains prepared screen values.
   It is generated only for an authenticated PCA OS user (existing
   `/api/pcst` auth + audit middleware), downloaded to the workstation,
   and must be treated as a chart document and deleted after release.
4. **Clickjacking / framing.** Iframe is the official state origin over
   HTTPS with `referrerPolicy` set; PCA OS cannot read cross-origin frame
   contents (same-origin policy), so the custom interface cannot scrape
   the signed-in session. That is a feature, not a limitation to bypass.
5. **Selector drift / wrong-field fills.** State pages change. The
   companion fills by accessible label only after per-field operator
   confirmation, refuses submit/release/certify/sign/delete labels, and
   verifies the current host is a `*.wisconsin.gov` host before filling.
6. **Fabricated confirmation.** The previous
   `POST /api/pcst/{id}/transfer` simulated a transfer and invented a
   state confirmation number. Removed: it now returns 409
   `NOT_TRANSFERRED`. Real confirmations are recorded only after the
   screener releases in FSIA.

## Design

- **Iframe tab:** official gateway embedded; FSIA and gateway link-outs;
  blank-frame detection with fallback.
- **Automation Assist tab:** pick a locally prepared screen, generate a
  credential-free plan (`POST /api/pcst/{id}/automation-plan`), download
  it, run `tools/pcst_gateway_assist.py` locally. Headed browser,
  persistent profile on the workstation only, manual WAMS sign-in,
  per-field confirmation, no auto-submit.
- **Server status:** `GET /api/pcst/gateway/status` reports server
  Playwright as `disabled_by_design` so the UI never implies the server
  holds a state session.

## Residual risks / operator duties

- Workstation profile dir (`~/.pca-pcst-profile`) holds the WAMS session
  cookies; protect it with disk encryption and OS account controls.
- Delete plan JSON files after release; they contain PHI.
- State terms of use govern automation of FSIA; the companion assists a
  signed-in authorized screener and does not bypass access controls,
  CAPTCHA, or MFA. If DHS prohibits automated entry, use the iframe /
  link-out manually — the plan still serves as a checklist.
