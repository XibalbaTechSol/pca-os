# HIPAA / RBAC Security Review

**Scope:** pca-os agency backend (`packages/clinical-core`) authentication,
authorization, audit, session handling and client-portal isolation.
**Method:** static review of the worktree at `production-pilot`; no code was
modified. Runtime configuration was checked against `docker-compose.prod.yml`.
**Status legend:** **PASS** = control is implemented and evidenced;
**GAP** = control is missing or bypassable; **PARTIAL** = present but not
fail-safe; **UNVERIFIED** = cannot be proven from the repository alone
(deployment/provider configuration).

> This is a security review, not a HIPAA certification. A risk assessment and
> the Atlas/Render/Auth0 BAAs must still be verified outside the codebase.

## Summary

| Status | Count |
|---|---|
| PASS | 9 |
| GAP | 18 |
| PARTIAL | 1 |
| UNVERIFIED | 2 |

The authentication foundation is sound (Auth0 + PKCE, HMAC session, HttpOnly
cookie, production secret enforcement). The **authorization layer is not
enforced**: the middleware authenticates a caller but no router checks role or
client scope. Client-portal isolation relies only on the caller supplying a
`client_id`.

## Remediation status (updated after the production pilot)

Fixed in code:

- **A11 role self-selection:** the `role` query parameter is gone; roles are assigned server-side only.
- **B1 authorization:** one central policy table now authorizes every `/api` route.
- **B3 client isolation:** portal reads, messages and consent signing enforce the session's `client_scope`.
- **B5 user directory:** `/api/auth/users` is ADMIN-only through the central policy.
- **B8 CORS:** production fails closed instead of `*` with credentials.
- **C2 audit identity:** the authenticated session identity is the actor; `X-Agency-Actor` is ignored when authenticated.
- **C3 PHI coverage:** the audit prefix list now covers PCST, forms, Nurse Rachel, agents, supervision, assessments, field, calendar and OpenUI.
- **A6 session revocation:** tokens carry `jti`; logout revokes them server-side.
- **A7 CSRF:** cookie-authenticated mutations require a session-bound token.
- **A8 rate limiting:** per-IP OAuth limits and per-identity failed-login lockout.
- **C5 audit tamper evidence:** hash-chained ledger with `/api/system/audit-logs/verify`.
- **D5 seals:** PCST, form and vault seals are full SHA-256.
- **B2:** `CLIENT_FAMILY` has an explicit permission map.
- **CP-04 (UAT):** signing/sealing a form now requires `ADMIN` or `RN_SUPERVISOR`.

Partially fixed or still open:

- **D1 PHI at rest:** AES-256-GCM field crypto covers vault bodies and form archives; note-body read paths are not yet wired, so the note migration must not run yet.
- **A10 first-user ADMIN bootstrap:** unchanged by design; agency provisioning should replace it.
- **B4 staff client scoping:** staff can still read any client; only the family role is scoped.
- **A9 MFA:** delegated to Auth0 and unverified in-repo.
- **D4 backups:** still plaintext SQLite copies.
- **B6 public metadata:** `/api/health` still exposes database counts.
- **D6 Atlas key management:** provider configuration, not verifiable from the repo.

## Controls

| # | Control | Evidence | Status |
|---|---|---|---|
| A1 | Production refuses a default/short HMAC secret | `server.py:66-69`; `auth.py:40-48` | PASS |
| A2 | Auth0 authorization-code + PKCE + nonce + signed state | `auth.py:268-318`, `auth.py:330-352`, `auth.py:82-93` | PASS |
| A3 | Post-login redirect cannot leave the origin (open-redirect) | `auth.py:288-297` | PASS |
| A4 | Session token is HMAC-signed and expires (8 h) | `auth.py:56`, `auth.py:76-93` (expiry `89-90`) | PASS |
| A5 | Session cookie is HttpOnly, SameSite, Secure in production | `auth.py:109-139` (flags `122-138`) | PASS |
| A6 | Session can be revoked server-side / logout invalidates token | `auth.py:437-441` only clears the cookie; token is stateless `auth.py:76-93` | GAP |
| A7 | CSRF protection for cookie-authenticated mutations | No CSRF token anywhere; cookie auth in `server.py:136-144`; `SameSite=None` supported `auth.py:122-129` | GAP |
| A8 | Rate limiting / account lockout on auth flows | No matches for rate/lockout in `auth.py`; `oauth_authorize` `auth.py:275-318` | GAP |
| A9 | MFA is enforced | `mfa_enabled` column defaults 1 (`user_store.py:30`) but is never checked in `auth.py`; Auth0 may enforce it externally | UNVERIFIED |
| A10 | First identity cannot silently become ADMIN | `user_store.py:111-112` | GAP |
| A11 | Role cannot be self-selected during login | `role` query accepted `auth.py:280`, signed into state `auth.py:298-310`, applied `auth.py:366`; `ADMIN` is a valid role `auth.py:59`, `user_store.py:113-114` | GAP |
| B1 | Role-based authorization enforced on every route | Middleware only authenticates and sets `request.state.auth_user` (`server.py:133-144`); no router reads it (grep: zero uses); routers depend only on `get_db` (e.g. `ehr.py:345`, `billing.py:56`) | GAP |
| B2 | Permission map covers every role | `ROLE_PERMISSIONS` `auth.py:146-192`; `CLIENT_FAMILY` is valid (`auth.py:59`) but absent from the map; defaults to `["dashboard"]` (`auth.py:231`, `auth.py:473`) | GAP |
| B3 | Client/family portal is isolated to the authenticated client | `client_portal.py:29-46` (arbitrary `client_id`), `49-72`, `75-100`; token carries no client scope (`auth.py:208-216`) | GAP |
| B4 | Staff access is limited to assigned clients | No client scoping; e.g. `ehr.py:345` accepts any `client_id` | GAP |
| B5 | User directory is admin-only | `auth.py:485-489` has no role guard | GAP |
| B6 | Public path allowlist is minimal and justified | `server.py:110-121` (includes `/api/system/mongo-status`; ROI e-sign verify/sign are token-based) | GAP |
| B7 | Auth is required in the production deployment | `server.py:128-131` defaults to required only in production; `docker-compose.prod.yml:11-12` sets `PCA_REQUIRE_AUTH=true` | PASS |
| B8 | CORS is restricted in production | `server.py:99-107` defaults to `*` with credentials; no `PCA_CORS_ORIGINS` in `docker-compose.prod.yml` | GAP |
| C1 | Mutating actions and PHI reads are audited | `server.py:168-219` (`should_log` `176-182`) | PASS |
| C2 | Audit actor is the authenticated identity, not a client header | `server.py:185` uses `X-Agency-Actor`; `request.state.auth_user` (`server.py:144`) is ignored | GAP |
| C3 | PHI read prefixes cover every PHI router | `server.py:155-165` omits `/api/pcst`, `/api/forms`, `/api/nurse-rachel`, `/api/agents`, `/api/supervision`, `/api/assessments`, `/api/field-rn`, `/api/field-pcw`, `/api/calendar` (routers `pcst.py:13`, `forms.py:64`, ...) | GAP |
| C4 | Audit writes are durable and failures are not silent | `audit_store.py:31-63`; request continues on failure `server.py:209-217` | PARTIAL |
| C5 | Audit log is tamper-evident / append-only | No hash chain; `audit_logs` is a normal writable table (`database.py:277-286`); integrity audit swallows errors (`integrity_client.py:258-285`) | GAP |
| D1 | PHI encrypted at rest | Vault stores base64 file bodies in SQLite `database.py:174-187`; Render disk volume `docker-compose.prod.yml:14`; no application encryption | GAP |
| D2 | PHI encrypted in transit with HSTS and security headers | `server.py:146-152` | PASS |
| D3 | Secrets are never logged | `mongodb.py:296-352`; `integrity_client.py:1-6` | PASS |
| D4 | Backups are protected and encrypted | `system.py:192-212` copies plaintext SQLite to a local directory; no role guard | GAP |
| D5 | Seals bind the full signed content | PCST seal truncated to 20 hex chars over metadata only `pcst.py:78-79`; form seal truncated `forms.py:1265-1266`; vault `file_hash` truncated to 16 `forms.py:1303` | GAP |
| D6 | Atlas encryption / key management | Depends on Atlas cluster configuration, not visible in the repo | UNVERIFIED |

## Prioritized gaps

### P0 - must close before any PHI pilot

1. **No server-side authorization (B1).** Any authenticated user - including a
   PCW or a client-family login - can call every clinical, billing, HR and
   admin route. The middleware verifies the token but nothing consumes
   `request.state.auth_user`.
2. **No client isolation in the client portal (B3).** `GET
   /api/client/portal-view/{client_id}` returns the full client record,
   medications, vitals and recent visits for any id. A family login can read
   another client's PHI by changing the id.
3. **Self-selected ADMIN role at login (A11).** The `role` query parameter is
   trusted and signed into the OAuth state; a new identity can request
   `role=ADMIN`. Combined with B1 this is full administrative access.
4. **PHI unencrypted at rest (D1).** The SQLite file and vault blobs sit in
   plaintext on the Render disk.

### P1 - close before production go-live

5. **Audit identity is spoofable (C2).** `X-Agency-Actor` is client-supplied;
   audit entries can be attributed to another user.
6. **Incomplete PHI audit coverage (C3).** PCST, forms, Nurse Rachel chat,
   supervision and field endpoints are not in `PHI_READ_PREFIXES`.
7. **No audit tamper evidence (C5).** Logs can be edited/deleted and the
   integrity audit path silently swallows write errors.
8. **Session revocation and logout (A6).** Cleared cookies leave valid bearer
   tokens for up to 8 hours.
9. **CSRF exposure (A7).** With `SameSite=None` (cross-origin frontend) there is
   no CSRF token on mutating requests.
10. **First-user ADMIN bootstrap (A10).** A fresh deployment trusts whoever
    completes the first login.
11. **User directory open to any authenticated caller (B5).**
12. **CORS wildcard with credentials (B8).**
13. **Unencrypted backups (D4).**

### P2 - hardening

14. **No rate limiting / lockout (A8).**
15. **Weak/truncated seals (D5).** A 20-hex-character seal is 80 bits and does
    not cover the signed payload; the vault hash is 16 hex characters.
16. **MFA enforcement unproven (A9).**
17. **Public infrastructure metadata (B6).** `/api/system/mongo-status` and
    `/api/health` expose database/cluster counts without authentication.
18. **`CLIENT_FAMILY` has no permission entry (B2).**

## Recommended remediation direction (no code changed)

- Add a FastAPI dependency that reads `request.state.auth_user` and enforces a
  role/permission per router, then attach it to every router (including the
  admin-only user directory).
- Bind a `client_id` (or family scope) into the session claims and enforce it
  in the client portal and in every client-scoped read.
- Remove `role` from the authorize query; assign roles only through an
  authenticated admin action.
- Use the session identity as the audit actor, expand the PHI prefix list to
  every PHI router, and chain/hash audit entries.
- Add server-side session revocation (jti deny-list) and CSRF tokens (or
  strictly avoid `SameSite=None`).
- Encrypt the SQLite file/vault blobs at rest or rely on a documented
  encrypted volume, and encrypt backups.
