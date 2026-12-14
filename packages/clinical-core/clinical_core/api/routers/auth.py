"""Authentication, RBAC, Auth0 (shared xibalba-auth0) & HIPAA Session Management Router.

Matches the Render-hosted Xibalba Shield, Super-Cortex & Integrity Console
authentication architecture: Auth0 is the ONLY identity broker (shared
xibalba-auth0 package, same tenant/credentials everywhere) using
authorization-code + PKCE; HttpOnly session cookie (`pca_session`) +
Bearer token dual support; role-based access control (ADMIN,
RN_SUPERVISOR, BILLING, PCW).
"""

import base64
import datetime
import hashlib
import hmac
import json
import logging
import os
import secrets
import smtplib
import sqlite3
import ssl
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from xibalba_auth0 import Auth0Error, Auth0Verifier

from clinical_core.db.database import get_db

router = APIRouter(prefix="/api/auth", tags=["Authentication & RBAC"])

logger = logging.getLogger("clinical_core.auth")

AUTH_SECRET = os.environ.get("PCA_AUTH_SECRET", "")
_SECRET_FROM_ENV = bool(AUTH_SECRET)
if not AUTH_SECRET:
    # Per-process fallback (state/session tokens are short-lived): strictly
    # better than a known hard-coded secret. Multi-instance deployments must
    # set PCA_AUTH_SECRET -- otherwise a token signed by one worker fails
    # verification in another.
    AUTH_SECRET = secrets.token_hex(32)
    print("WARNING: PCA_AUTH_SECRET unset; using per-process auth secret", flush=True)

#: Short, non-reversible digest of the signing secret. Two workers disagreeing
#: on this value is the signature of the "cookie set, /me 401" failure mode.
SECRET_FINGERPRINT = hashlib.sha256(AUTH_SECRET.encode("utf-8")).hexdigest()[:8]
logger.info(
    "auth secret fingerprint=%s from_env=%s", SECRET_FINGERPRINT, _SECRET_FROM_ENV
)
TOKEN_TTL_SECONDS = 8 * 3600
SESSION_COOKIE_NAME = "pca_session"
SUPPORTED_OAUTH_PROVIDERS = ("google", "github", "auth0")
_VALID_ROLES = ("ADMIN", "RN_SUPERVISOR", "BILLING", "PCW", "CLIENT_FAMILY")


def _auth0_domain() -> str:
    raw = os.environ.get("AUTH0_DOMAIN", DEFAULT_AUTH0_DOMAIN)
    return raw.strip().removeprefix("https://").removeprefix("http://").rstrip("/")


def _auth0_client_id() -> str:
    return os.environ.get("AUTH0_CLIENT_ID", DEFAULT_AUTH0_CLIENT_ID).strip()


def _hash_password(password: str, salt: str) -> str:
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return dk.hex()


def _sign_token(payload: Dict[str, Any]) -> str:
    body = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("utf-8")
    sig = hmac.new(AUTH_SECRET.encode("utf-8"), body.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{body}.{sig}"


def _verify_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        body, sig = token.split(".", 1)
        expected = hmac.new(AUTH_SECRET.encode("utf-8"), body.encode("utf-8"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        data = json.loads(base64.urlsafe_b64decode(body.encode("utf-8")).decode("utf-8"))
        if data.get("exp", 0) < int(datetime.datetime.now(datetime.timezone.utc).timestamp()):
            return None
        return data
    except Exception:
        return None


def _origin(request: Request) -> str:
    """Public origin of this deployment, honouring the TLS-terminating proxy.

    Render terminates TLS in front of the app, so ``request.url.scheme`` is
    ``http`` while the browser used ``https``. Authorize and callback must
    derive the redirect URI identically or Auth0 rejects the code exchange
    with a redirect_uri mismatch.
    """
    scheme = request.headers.get("x-forwarded-proto") or request.url.scheme
    host = request.headers.get("host") or request.url.netloc
    return f"{scheme}://{host}"


def _set_session_cookie(
    response: Response,
    token: str,
    *,
    secure: Optional[bool] = None,
    samesite: Optional[str] = None,
) -> None:
    """Set the HttpOnly session cookie.

    Same-origin deployments keep ``SameSite=Lax`` (the Auth0 callback is a
    top-level navigation, so the cookie is still set). Cross-origin frontends
    set ``PCA_COOKIE_SAMESITE=none``, which forces ``Secure``.
    """
    if samesite is None:
        samesite = (os.environ.get("PCA_COOKIE_SAMESITE") or "lax").strip().lower()
    if samesite not in ("lax", "strict", "none"):
        samesite = "lax"
    if samesite == "none":
        secure = True
    elif secure is None:
        secure = os.environ.get("PCA_ENV", "development").lower() == "production"

    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=TOKEN_TTL_SECONDS,
        httponly=True,
        samesite=samesite,
        secure=bool(secure),
        path="/",
    )


def _clear_session_cookie(response: Response) -> None:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")


ROLE_PERMISSIONS: Dict[str, List[str]] = {
    "ADMIN": ["*"],
    "RN_SUPERVISOR": [
        "dashboard",
        "ehr",
        "calendar",
        "pcw-crm",
        "contacts",
        "npi",
        "email",
        "fax",
        "voip",
        "interoffice",
        "files",
        "forms",
        "esign",
        "evv",
        "compliance",
        "care-maximizer",
        "portals",
        "clinical",
        "workflows",
        "referral-intake",
        "pa-copilot",
        "chat",
        "scheduling",
        "incidents",
        "integrity-pilot",
        "cortex-telemetry",
        "generative-ui",
    ],
    "BILLING": [
        "dashboard",
        "billing",
        "care-maximizer",
        "evv",
        "files",
        "forms",
        "interoffice",
        "email",
        "fax",
        "pa-copilot",
        "scheduling",
        "incidents",
    ],
    "PCW": ["dashboard", "evv", "interoffice", "portals", "files", "scheduling"],
}


def _ensure_auth_tables(cur: sqlite3.Cursor) -> None:
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS agency_users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            role TEXT NOT NULL,
            password_salt TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            mfa_enabled INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'ACTIVE',
            last_login_at TEXT,
            created_at TEXT NOT NULL
        )
        """
    )
def _issue_session_response(
    user_row: Dict[str, Any],
    response: Response,
    db: sqlite3.Connection,
    *,
    secure: Optional[bool] = None,
) -> Dict[str, Any]:
    now_dt = datetime.datetime.now(datetime.timezone.utc)
    exp = int(now_dt.timestamp()) + TOKEN_TTL_SECONDS
    token = _sign_token(
        {
            "sub": user_row["id"],
            "email": user_row["email"],
            "name": user_row["name"],
            "role": user_row["role"],
            "exp": exp,
        }
    )
    db.execute("UPDATE agency_users SET last_login_at = ? WHERE id = ?", (now_dt.isoformat(), user_row["id"]))
    db.commit()
    _set_session_cookie(response, token, secure=secure)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": TOKEN_TTL_SECONDS,
        "session_expires_at": datetime.datetime.fromtimestamp(exp, tz=datetime.timezone.utc).isoformat(),
        "user": {
            "id": user_row["id"],
            "email": user_row["email"],
            "name": user_row["name"],
            "role": user_row["role"],
            "permissions": ROLE_PERMISSIONS.get(user_row["role"], ["dashboard"]),
        },
    }


def _find_or_create_oauth_user(
    email: str, display_name: str, db: sqlite3.Connection, role: Optional[str] = None
) -> Dict[str, Any]:
    cur = db.cursor()
    _ensure_auth_tables(cur)
    cur.execute("SELECT * FROM agency_users WHERE LOWER(email) = ?", (email,))
    row = cur.fetchone()
    if row:
        return dict(row)
    cur.execute("SELECT COUNT(*) FROM agency_users")
    user_count = cur.fetchone()[0]
    if user_count == 0:
        assigned_role = "ADMIN"  # bootstrap: first Auth0 identity administers the agency
    elif role in _VALID_ROLES:
        assigned_role = role
    else:
        assigned_role = "PCW"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    uid = f"usr-oauth-{uuid.uuid4().hex[:8]}"
    salt = uuid.uuid4().hex[:16]
    rand_pwd = uuid.uuid4().hex
    cur.execute(
        """
        INSERT OR IGNORE INTO agency_users
        (id, email, name, role, password_salt, password_hash, mfa_enabled, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, 'ACTIVE', ?)
        """,
        (uid, email, display_name, assigned_role, salt, _hash_password(rand_pwd, salt), now),
    )
    db.commit()
    cur.execute("SELECT * FROM agency_users WHERE LOWER(email) = ?", (email,))
    return dict(cur.fetchone())


def _auth0_verifier() -> Auth0Verifier:
    return Auth0Verifier(
        os.environ.get("AUTH0_DOMAIN") or None,
        client_id=os.environ.get("AUTH0_CLIENT_ID") or None,
        audience=os.environ.get("AUTH0_AUDIENCE") or None,
    )


@router.get("/providers")
def auth_providers():
    """Auth0 is the only identity broker (Google/GitHub social + hosted email)."""
    return {
        "google": True,
        "github": True,
        "auth0": True,
    }


def _pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(48)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


@router.get("/oauth/{provider}/authorize")
def oauth_authorize(
    provider: str,
    request: Request,
    redirect_to: Optional[str] = Query(default=None),
    role: Optional[str] = Query(default=None),
):
    """Redirect to Auth0 Universal Login (authorization-code + PKCE)."""
    prov = provider.strip().lower()
    if prov not in SUPPORTED_OAUTH_PROVIDERS:
        raise HTTPException(status_code=400, detail=f"Unsupported OAuth provider: {provider}")
    origin = _origin(request)
    callback_uri = f"{origin}/api/auth/oauth/callback"
    # Post-login landing: same-origin or relative only.
    raw_next = (redirect_to or "/").strip()
    parsed_next = urllib.parse.urlparse(raw_next)
    origin_netloc = urllib.parse.urlparse(origin).netloc
    if parsed_next.netloc and parsed_next.netloc != origin_netloc:
        next_url = "/"
    elif parsed_next.path:
        next_url = parsed_next.path + (f"?{parsed_next.query}" if parsed_next.query else "")
    else:
        next_url = "/"
    assigned_role = role if role in _VALID_ROLES else "PCW"
    code_verifier, code_challenge = _pkce_pair()
    nonce = secrets.token_hex(16)
    state = _sign_token({
        "sub": "auth0-flow",
        "purpose": "oauth_flow",
        "nonce": nonce,
        "code_verifier": code_verifier,
        "provider": prov,
        "role": assigned_role,
        "next": next_url,
        "exp": int(datetime.datetime.now(datetime.timezone.utc).timestamp()) + 600,
    })
    try:
        auth_url = _auth0_verifier().get_authorization_url(
            prov, redirect_to=callback_uri, nonce=nonce, state=state,
            code_challenge=code_challenge,
        )
    except Auth0Error as exc:
        raise HTTPException(status_code=503, detail=f"Auth0 is not configured: {exc}") from exc
    return RedirectResponse(url=auth_url, status_code=302)


@router.get("/oauth/callback")
def oauth_callback(
    request: Request,
    code: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    error: Optional[str] = Query(default=None),
    db: sqlite3.Connection = Depends(get_db),
):
    """Exchange the Auth0 code, mint the PCA session, land post-login."""
    flow = _verify_token(state or "")
    next_url = "/"
    if flow and flow.get("purpose") == "oauth_flow":
        next_url = str(flow.get("next") or "/")
    separator = "&" if "?" in next_url else "?"
    if error or not code or not flow or flow.get("purpose") != "oauth_flow":
        logger.warning(
            "auth0 callback rejected: error=%s has_code=%s state_ok=%s",
            error or "-",
            bool(code),
            bool(flow),
        )
        return RedirectResponse(url=f"{next_url}{separator}auth0_error=login_failed", status_code=302)
    try:
        claims = _auth0_verifier().exchange_code(
            code,
            redirect_uri=f"{_origin(request)}/api/auth/oauth/callback",
            code_verifier=str(flow.get("code_verifier") or ""),
            expected_nonce=str(flow.get("nonce") or ""),
        )
    except Auth0Error as exc:
        logger.warning("auth0 code exchange failed: %s", exc)
        return RedirectResponse(url=f"{next_url}{separator}auth0_error=login_failed", status_code=302)
    email = str(claims.get("email") or "").strip().lower()
    sub = str(claims.get("sub") or "").strip()
    if not email and sub:
        email = f"{sub.replace('|', '.')}@auth0.local"
    if not email or not sub:
        logger.warning("auth0 claims missing identity: sub_present=%s email_present=%s", bool(sub), bool(email))
        return RedirectResponse(url=f"{next_url}{separator}auth0_error=login_failed", status_code=302)
    meta = claims.get("user_metadata") or {}
    display_name = str(
        claims.get("name") or claims.get("nickname")
        or meta.get("full_name") or meta.get("name")
        or email.split("@")[0]
    ).strip()
    user_row = _find_or_create_oauth_user(email, display_name, db, role=str(flow.get("role") or "") or None)
    response = RedirectResponse(url=f"{next_url}{separator}auth0=complete", status_code=302)
    _issue_session_response(
        user_row,
        response,
        db,
        secure=_origin(request).startswith("https"),
    )
    logger.info(
        "auth0 login complete sub=%s role=%s secret=%s",
        sub,
        user_row.get("role"),
        SECRET_FINGERPRINT,
    )
    return response


class ContactPayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=3, max_length=254)
    organization: Optional[str] = Field(default="", max_length=160)
    message: str = Field(..., min_length=1, max_length=5000)
    website: Optional[str] = Field(default="")  # honeypot


@router.post("/contact")
def contact_form(payload: ContactPayload):
    """Landing-page contact form: relay to the shared inbox via Gmail SMTP.

    Uses the one shared Gmail credential (GMAIL_SMTP_* env, same mailbox on
    every Render service). Delivery failure is reported honestly (503)
    rather than pretending the inquiry was received.
    """
    if payload.website:
        return {"ok": True, "message": "Your inquiry has been received."}
    if "@" not in payload.email:
        raise HTTPException(status_code=400, detail="valid email is required")
    host = os.environ.get("GMAIL_SMTP_HOST", "smtp.gmail.com").strip()
    username = os.environ.get("GMAIL_SMTP_USERNAME", "").strip()
    password = os.environ.get("GMAIL_SMTP_PASSWORD", "")
    sender = os.environ.get("GMAIL_SMTP_FROM", username).strip()
    inbox = os.environ.get("CONTACT_INBOX", "jacob@xibalbasolutions.com").strip()
    if not username or not password or not sender:
        raise HTTPException(status_code=503, detail="contact delivery is not configured")
    try:
        port = int(os.environ.get("GMAIL_SMTP_PORT", "587"))
    except ValueError:
        raise HTTPException(status_code=503, detail="contact delivery is not configured")
    from email.message import EmailMessage

    msg = EmailMessage()
    msg["From"] = sender
    msg["To"] = inbox
    msg["Reply-To"] = payload.email
    msg["Subject"] = f"PCA OS contact inquiry from {payload.name}"
    msg.set_content(
        f"Name: {payload.name}\nEmail: {payload.email}\nOrganization: {payload.organization or '-'}\n\n{payload.message}\n"
    )
    try:
        context = ssl.create_default_context()
        with smtplib.SMTP(host, port, timeout=15) as client:
            client.ehlo()
            client.starttls(context=context)
            client.ehlo()
            client.login(username, password)
            client.send_message(msg)
    except (OSError, smtplib.SMTPException) as exc:
        raise HTTPException(status_code=503, detail="contact delivery failed") from exc
    return {"ok": True, "message": "Your inquiry has been received."}


@router.post("/logout")
def logout(response: Response):
    """Clear the HttpOnly session cookie."""
    _clear_session_cookie(response)
    return {"status": "SIGNED_OUT"}


@router.get("/me")
def get_me(
    authorization: Optional[str] = Header(default=None),
    pca_session: Optional[str] = Cookie(default=None),
):
    """Resolve the caller's session.

    The HttpOnly cookie wins over a Bearer header: the SPA keeps a stale token
    in localStorage after a tenant or secret change, and a stale Bearer must
    never shadow a valid cookie (that was the "sign-in completed, /me 401"
    failure mode).
    """
    candidates: List[tuple[str, str]] = []
    if pca_session:
        candidates.append(("cookie", pca_session.strip()))
    if authorization and authorization.lower().startswith("bearer "):
        candidates.append(("bearer", authorization.split(" ", 1)[1].strip()))

    if not candidates:
        raise HTTPException(status_code=401, detail="Not authenticated")

    for source, token in candidates:
        claims = _verify_token(token)
        if claims:
            return {
                "id": claims["sub"],
                "email": claims["email"],
                "name": claims["name"],
                "role": claims["role"],
                "permissions": ROLE_PERMISSIONS.get(claims["role"], ["dashboard"]),
            }

    logger.warning(
        "session rejected: sources=%s secret=%s from_env=%s",
        ",".join(source for source, _ in candidates),
        SECRET_FINGERPRINT,
        _SECRET_FROM_ENV,
    )
    raise HTTPException(status_code=401, detail="Invalid or expired session token")


@router.get("/users")
def list_users(db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_auth_tables(cur)
    db.commit()
    cur.execute(
        "SELECT id, email, name, role, mfa_enabled, status, last_login_at, created_at FROM agency_users ORDER BY role ASC, name ASC"
    )
    return {"users": [dict(r) for r in cur.fetchall()]}


