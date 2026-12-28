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
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from xibalba_auth0 import DEFAULT_AUTH0_CLIENT_ID, DEFAULT_AUTH0_DOMAIN, Auth0Error, Auth0Verifier

from clinical_core.db import mongodb as _mongo
from clinical_core.db.database import get_connection, get_db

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
CSRF_COOKIE_NAME = "pca_csrf"
CSRF_HEADER_NAME = "X-CSRF-Token"
SUPPORTED_OAUTH_PROVIDERS = ("google", "github", "auth0")
_VALID_ROLES = ("ADMIN", "RN_SUPERVISOR", "BILLING", "PCW", "CLIENT_FAMILY")

#: Methods that do not change server state and therefore need no CSRF proof.
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS", "TRACE"})

#: Auth flows are exempt from CSRF: they are the bootstrap (there is no session
#: yet) and the Auth0 callback is a top-level navigation from the identity
#: provider, not a cookie-authenticated API mutation.
CSRF_EXEMPT_PREFIXES = ("/api/auth/oauth/",)

# Server-side collections. Mongo is used when reachable; SQLite is the local
# fallback so a single instance stays correct without Atlas.
REVOKED_SESSIONS_COLLECTION = "revoked_sessions"
RATE_LIMIT_COLLECTION = "auth_rate_limits"
LOGIN_FAILURES_COLLECTION = "auth_login_failures"
_REVOKED_SESSIONS_TABLE = "revoked_sessions"

_ttl_indexes_ready: set[str] = set()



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


def _verify_token(token: str, *, check_revoked: bool = True) -> Optional[Dict[str, Any]]:
    try:
        body, sig = token.split(".", 1)
        expected = hmac.new(AUTH_SECRET.encode("utf-8"), body.encode("utf-8"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        data = json.loads(base64.urlsafe_b64decode(body.encode("utf-8")).decode("utf-8"))
        if data.get("exp", 0) < int(datetime.datetime.now(datetime.timezone.utc).timestamp()):
            return None
        if check_revoked and data.get("jti") and is_session_revoked(str(data["jti"])):
            return None
        return data
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Session revocation (jti deny-list)
# ---------------------------------------------------------------------------

def _now_ts() -> int:
    return int(datetime.datetime.now(datetime.timezone.utc).timestamp())


def _utc_from_ts(ts: int) -> datetime.datetime:
    return datetime.datetime.fromtimestamp(int(ts), tz=datetime.timezone.utc)


def _mongo_collection(name: str):
    """Return a Mongo collection when Atlas is configured/reachable, else None."""
    try:
        if not _mongo.is_mongo_available():
            return None
        db = _mongo.get_mongo_db()
        if db is None:
            return None
        return db[name]
    except Exception as exc:  # noqa: BLE001 - fall back to SQLite, never fail auth
        logger.warning("mongo auth store unavailable (%s): %s", name, exc)
        return None


def _ensure_ttl_index(collection, name: str) -> None:
    """Create the TTL index that expires auth docs (idempotent, once per process)."""
    if name in _ttl_indexes_ready:
        return
    try:
        collection.create_index("expires_at", expireAfterSeconds=0, name=f"{name}_ttl")
        _ttl_indexes_ready.add(name)
    except Exception as exc:  # noqa: BLE001
        logger.warning("could not ensure TTL index on %s: %s", name, exc)


def _ensure_revocation_table(conn: sqlite3.Connection) -> None:
    conn.execute(
        f"CREATE TABLE IF NOT EXISTS {_REVOKED_SESSIONS_TABLE} ("
        "jti TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, revoked_at INTEGER NOT NULL)"
    )
    conn.execute(
        f"CREATE INDEX IF NOT EXISTS idx_{_REVOKED_SESSIONS_TABLE}_expires "
        f"ON {_REVOKED_SESSIONS_TABLE}(expires_at)"
    )


def revoke_session(jti: str, expires_at: Optional[int] = None) -> bool:
    """Revoke one session jti until its natural expiry.

    Writes to MongoDB (with a TTL index) when Atlas is reachable and always to
    the local SQLite fallback so a single instance keeps enforcing revocation
    if Atlas becomes unreachable.
    """
    jti = str(jti or "").strip()
    if not jti:
        return False
    exp = int(expires_at or (_now_ts() + TOKEN_TTL_SECONDS))
    now = _now_ts()
    stored = False

    collection = _mongo_collection(REVOKED_SESSIONS_COLLECTION)
    if collection is not None:
        try:
            _ensure_ttl_index(collection, REVOKED_SESSIONS_COLLECTION)
            collection.update_one(
                {"_id": jti},
                {"$set": {"expires_at": _utc_from_ts(exp), "revoked_at": _utc_from_ts(now)}},
                upsert=True,
            )
            stored = True
        except Exception as exc:  # noqa: BLE001
            logger.warning("mongo session revocation failed, using sqlite: %s", exc)

    try:
        conn = get_connection()
        try:
            _ensure_revocation_table(conn)
            conn.execute(
                f"INSERT OR REPLACE INTO {_REVOKED_SESSIONS_TABLE} (jti, expires_at, revoked_at) VALUES (?, ?, ?)",
                (jti, exp, now),
            )
            conn.commit()
            stored = True
        finally:
            conn.close()
    except Exception as exc:  # noqa: BLE001
        logger.warning("sqlite session revocation failed: %s", exc)

    return stored


def is_session_revoked(jti: str) -> bool:
    """True when ``jti`` is on the deny-list in Mongo or the SQLite fallback."""
    jti = str(jti or "").strip()
    if not jti:
        return False
    now = _now_ts()

    collection = _mongo_collection(REVOKED_SESSIONS_COLLECTION)
    if collection is not None:
        try:
            if collection.find_one({"_id": jti}, {"_id": 1}) is not None:
                return True
        except Exception as exc:  # noqa: BLE001
            logger.warning("mongo session revocation lookup failed: %s", exc)

    try:
        conn = get_connection()
        try:
            _ensure_revocation_table(conn)
            row = conn.execute(
                f"SELECT 1 FROM {_REVOKED_SESSIONS_TABLE} WHERE jti = ? AND expires_at > ?",
                (jti, now),
            ).fetchone()
            if row is not None:
                return True
            conn.execute(f"DELETE FROM {_REVOKED_SESSIONS_TABLE} WHERE expires_at <= ?", (now,))
            conn.commit()
        finally:
            conn.close()
    except Exception as exc:  # noqa: BLE001
        logger.warning("sqlite session revocation lookup failed: %s", exc)
    return False


# ---------------------------------------------------------------------------
# CSRF (session-bound HMAC token)
# ---------------------------------------------------------------------------

def _csrf_binding(claims: Dict[str, Any]) -> str:
    jti = str(claims.get("jti") or "").strip()
    if jti:
        return f"jti:{jti}"
    # Legacy tokens minted before jti existed: bind to identity + expiry.
    return f"sub:{claims.get('sub', '')}:exp:{claims.get('exp', 0)}"


def _csrf_token_for_claims(claims: Dict[str, Any]) -> str:
    """HMAC of the session binding. Only the holder of the token can derive it."""
    return hmac.new(
        AUTH_SECRET.encode("utf-8"),
        f"csrf:{_csrf_binding(claims)}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def validate_csrf(claims: Dict[str, Any], provided: str) -> bool:
    provided = (provided or "").strip()
    if not provided:
        return False
    return hmac.compare_digest(provided, _csrf_token_for_claims(claims))


def is_csrf_exempt(path: str) -> bool:
    return any(path.startswith(prefix) for prefix in CSRF_EXEMPT_PREFIXES)


# ---------------------------------------------------------------------------
# Rate limiting (fixed window, per IP) & login lockout (per identity)
# ---------------------------------------------------------------------------

_RATE_LIMIT_MEMORY: Dict[str, int] = {}
_RATE_LIMIT_LOCK = threading.Lock()
_LOGIN_FAILURE_MEMORY: Dict[str, Tuple[int, int]] = {}
_LOGIN_FAILURE_LOCK = threading.Lock()


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, str(default)))
    except (TypeError, ValueError):
        return default


def _window_start(window_seconds: int) -> int:
    window_seconds = max(1, int(window_seconds))
    return (int(time.time()) // window_seconds) * window_seconds


def _rate_limit_memory(key: str, limit: int, window_seconds: int, window_start: int) -> Tuple[bool, int]:
    with _RATE_LIMIT_LOCK:
        count = _RATE_LIMIT_MEMORY.get(key, 0) + 1
        _RATE_LIMIT_MEMORY[key] = count
        if len(_RATE_LIMIT_MEMORY) > 4096:
            current = str(window_start)
            stale = [k for k in _RATE_LIMIT_MEMORY if f":{current}" not in k]
            for k in stale:
                _RATE_LIMIT_MEMORY.pop(k, None)
    retry_after = max(1, window_start + window_seconds - int(time.time()))
    return count <= limit, retry_after


def _rate_limit_mongo(collection, key: str, limit: int, window_seconds: int, window_start: int) -> Tuple[bool, int]:
    _ensure_ttl_index(collection, RATE_LIMIT_COLLECTION)
    doc = collection.find_one_and_update(
        {"_id": key},
        {
            "$inc": {"count": 1},
            "$setOnInsert": {"expires_at": _utc_from_ts(window_start + window_seconds)},
        },
        upsert=True,
        return_document=True,
    )
    count = int((doc or {}).get("count", 1))
    retry_after = max(1, window_start + window_seconds - int(time.time()))
    return count <= limit, retry_after


def check_rate_limit(bucket: str, identity: str, limit: int, window_seconds: int) -> Tuple[bool, int]:
    """Return (allowed, retry_after). Shared via Mongo when available."""
    if limit <= 0:
        return True, 0
    window_seconds = max(1, int(window_seconds))
    window_start = _window_start(window_seconds)
    key = f"{bucket}:{identity}:{window_start}"

    collection = _mongo_collection(RATE_LIMIT_COLLECTION)
    if collection is not None:
        try:
            return _rate_limit_mongo(collection, key, limit, window_seconds, window_start)
        except Exception as exc:  # noqa: BLE001
            logger.warning("mongo rate limit failed, using in-memory: %s", exc)
    return _rate_limit_memory(key, limit, window_seconds, window_start)


def _client_identity(request: Request) -> str:
    forwarded = (request.headers.get("x-forwarded-for") or "").split(",", 1)[0].strip()
    if forwarded:
        return forwarded
    return request.client.host if request.client else "unknown"


def _enforce_rate_limit(bucket: str, identity: str, limit: int, window_seconds: int) -> None:
    allowed, retry_after = check_rate_limit(bucket, identity, limit, window_seconds)
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Too many authentication attempts; retry later",
            headers={"Retry-After": str(retry_after)},
        )


def rate_limit_oauth(request: Request) -> None:
    """Per-IP fixed-window limit for every /api/auth/oauth/* call."""
    _enforce_rate_limit(
        "oauth",
        _client_identity(request),
        _env_int("PCA_AUTH_RATE_LIMIT", 20),
        _env_int("PCA_AUTH_RATE_WINDOW_SECONDS", 60),
    )


def rate_limit_session_exchange(request: Request) -> None:
    """Stricter per-IP limit for the code -> session exchange (callback)."""
    _enforce_rate_limit(
        "session-exchange",
        _client_identity(request),
        _env_int("PCA_AUTH_EXCHANGE_RATE_LIMIT", 10),
        _env_int("PCA_AUTH_RATE_WINDOW_SECONDS", 60),
    )


def record_login_failure(identity: str) -> int:
    """Increment the failed-login counter for ``identity``; return the count."""
    identity = str(identity or "").strip() or "unknown"
    window_seconds = _env_int("PCA_AUTH_LOCKOUT_WINDOW_SECONDS", 900)
    window_start = _window_start(window_seconds)
    key = f"{identity}:{window_start}"
    count = 0

    collection = _mongo_collection(LOGIN_FAILURES_COLLECTION)
    if collection is not None:
        try:
            _ensure_ttl_index(collection, LOGIN_FAILURES_COLLECTION)
            doc = collection.find_one_and_update(
                {"_id": key},
                {
                    "$inc": {"count": 1},
                    "$setOnInsert": {
                        "identity": identity,
                        "expires_at": _utc_from_ts(window_start + window_seconds),
                    },
                },
                upsert=True,
                return_document=True,
            )
            count = int((doc or {}).get("count", 1))
        except Exception as exc:  # noqa: BLE001
            logger.warning("mongo login-failure counter failed: %s", exc)

    with _LOGIN_FAILURE_LOCK:
        prev_count, prev_window = _LOGIN_FAILURE_MEMORY.get(identity, (0, window_start))
        if prev_window != window_start:
            prev_count = 0
        count = max(count, prev_count + 1)
        _LOGIN_FAILURE_MEMORY[identity] = (count, window_start)
    return count


def is_login_locked(identity: str) -> Tuple[bool, int]:
    """Return (locked, retry_after) for an identity."""
    identity = str(identity or "").strip() or "unknown"
    threshold = _env_int("PCA_AUTH_MAX_FAILED_LOGINS", 5)
    window_seconds = _env_int("PCA_AUTH_LOCKOUT_WINDOW_SECONDS", 900)
    window_start = _window_start(window_seconds)
    retry_after = max(1, window_start + window_seconds - int(time.time()))
    count = 0

    collection = _mongo_collection(LOGIN_FAILURES_COLLECTION)
    if collection is not None:
        try:
            doc = collection.find_one({"_id": f"{identity}:{window_start}"})
            count = int((doc or {}).get("count", 0))
        except Exception as exc:  # noqa: BLE001
            logger.warning("mongo login-lockout lookup failed: %s", exc)

    with _LOGIN_FAILURE_LOCK:
        mem_count, mem_window = _LOGIN_FAILURE_MEMORY.get(identity, (0, window_start))
        if mem_window == window_start:
            count = max(count, mem_count)
    return count >= threshold, retry_after


def clear_login_failures(identity: str) -> None:
    identity = str(identity or "").strip() or "unknown"
    with _LOGIN_FAILURE_LOCK:
        for key in [k for k in _LOGIN_FAILURE_MEMORY if k == identity]:
            _LOGIN_FAILURE_MEMORY.pop(key, None)
    collection = _mongo_collection(LOGIN_FAILURES_COLLECTION)
    if collection is not None:
        try:
            collection.delete_many({"identity": identity})
        except Exception as exc:  # noqa: BLE001
            logger.warning("mongo login-failure clear failed: %s", exc)


# ---------------------------------------------------------------------------
# Cookie helpers
# ---------------------------------------------------------------------------

def _cookie_policy(secure: Optional[bool], samesite: Optional[str]) -> Tuple[str, bool]:
    if samesite is None:
        samesite = (os.environ.get("PCA_COOKIE_SAMESITE") or "lax").strip().lower()
    if samesite not in ("lax", "strict", "none"):
        samesite = "lax"
    if samesite == "none":
        secure = True
    elif secure is None:
        secure = os.environ.get("PCA_ENV", "development").lower() == "production"
    return samesite, bool(secure)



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
    samesite, secure = _cookie_policy(secure, samesite)

    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=TOKEN_TTL_SECONDS,
        httponly=True,
        samesite=samesite,
        secure=bool(secure),
        path="/",
    )


def _set_csrf_cookie(
    response: Response,
    csrf_token: str,
    *,
    secure: Optional[bool] = None,
    samesite: Optional[str] = None,
) -> None:
    """Set the readable CSRF cookie (must mirror the session cookie policy).

    It is deliberately *not* HttpOnly: the SPA reads it and echoes the value in
    the ``X-CSRF-Token`` header. With ``SameSite=None`` both cookies are
    ``Secure`` so the pair still works across origins.
    """
    samesite, secure = _cookie_policy(secure, samesite)
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        max_age=TOKEN_TTL_SECONDS,
        httponly=False,
        samesite=samesite,
        secure=bool(secure),
        path="/",
    )


def _clear_session_cookie(response: Response) -> None:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    response.delete_cookie(key=CSRF_COOKIE_NAME, path="/")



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
    "CLIENT_FAMILY": ["dashboard", "portals", "chat", "files", "esign"],
}


def _ensure_auth_tables(cur: sqlite3.Cursor) -> None:
    from clinical_core.db.user_store import ensure_user_tables

    ensure_user_tables(cur.connection)
def _issue_session_response(
    user_row: Dict[str, Any],
    response: Response,
    db: sqlite3.Connection,
    *,
    secure: Optional[bool] = None,
) -> Dict[str, Any]:
    now_dt = datetime.datetime.now(datetime.timezone.utc)
    exp = int(now_dt.timestamp()) + TOKEN_TTL_SECONDS
    claims = {
        "sub": user_row["id"],
        "email": user_row["email"],
        "name": user_row["name"],
        "role": user_row["role"],
        "client_scope": user_row.get("client_scope") if isinstance(user_row, dict) else None,
        "jti": uuid.uuid4().hex,
        "iat": int(now_dt.timestamp()),
        "exp": exp,
    }
    token = _sign_token(claims)
    csrf_token = _csrf_token_for_claims(claims)
    from clinical_core.db import user_store

    user_store.touch_last_login(user_row["id"], now_dt.isoformat(), db)
    _set_session_cookie(response, token, secure=secure)
    _set_csrf_cookie(response, csrf_token, secure=secure)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": TOKEN_TTL_SECONDS,
        "csrf_token": csrf_token,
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
    from clinical_core.db import user_store

    return user_store.find_or_create_oauth_user(
        email,
        display_name,
        role=role,
        valid_roles=_VALID_ROLES,
        db=db,
    )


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


@router.get("/oauth/{provider}/authorize", dependencies=[Depends(rate_limit_oauth)])
def oauth_authorize(
    provider: str,
    request: Request,
    redirect_to: Optional[str] = Query(default=None),
):
    """Redirect to Auth0 Universal Login (authorization-code + PKCE).

    A caller can never choose its own role: roles are assigned server-side on
    account creation (first identity bootstraps ADMIN, everyone else PCW) or by
    an administrator.
    """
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
    code_verifier, code_challenge = _pkce_pair()
    nonce = secrets.token_hex(16)
    state = _sign_token({
        "sub": "auth0-flow",
        "purpose": "oauth_flow",
        "nonce": nonce,
        "code_verifier": code_verifier,
        "provider": prov,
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


@router.get("/oauth/callback", dependencies=[Depends(rate_limit_session_exchange)])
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
    client_key = f"ip:{_client_identity(request)}"
    locked, retry_after = is_login_locked(client_key)
    if locked:
        raise HTTPException(
            status_code=429,
            detail="Too many failed sign-in attempts; retry later",
            headers={"Retry-After": str(retry_after)},
        )
    if error or not code or not flow or flow.get("purpose") != "oauth_flow":
        record_login_failure(client_key)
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
        record_login_failure(client_key)
        logger.warning("auth0 code exchange failed: %s", exc)
        return RedirectResponse(url=f"{next_url}{separator}auth0_error=login_failed", status_code=302)
    email = str(claims.get("email") or "").strip().lower()
    sub = str(claims.get("sub") or "").strip()
    if not email and sub:
        email = f"{sub.replace('|', '.')}@auth0.local"
    identity_key = f"email:{email}" if email else client_key
    locked, retry_after = is_login_locked(identity_key)
    if locked:
        raise HTTPException(
            status_code=429,
            detail="Too many failed sign-in attempts; retry later",
            headers={"Retry-After": str(retry_after)},
        )
    if not email or not sub:
        record_login_failure(identity_key)
        logger.warning("auth0 claims missing identity: sub_present=%s email_present=%s", bool(sub), bool(email))
        return RedirectResponse(url=f"{next_url}{separator}auth0_error=login_failed", status_code=302)

    meta = claims.get("user_metadata") or {}
    display_name = str(
        claims.get("name") or claims.get("nickname")
        or meta.get("full_name") or meta.get("name")
        or email.split("@")[0]
    ).strip()
    user_row = _find_or_create_oauth_user(email, display_name, db)
    clear_login_failures(client_key)
    clear_login_failures(f"email:{email}")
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
def logout(
    response: Response,
    authorization: Optional[str] = Header(default=None),
    pca_session: Optional[str] = Cookie(default=None),
):
    """Revoke the presented session server-side, then clear the cookies."""
    tokens: List[str] = []
    if pca_session:
        tokens.append(pca_session.strip())
    if authorization and authorization.lower().startswith("bearer "):
        tokens.append(authorization.split(" ", 1)[1].strip())
    for token in tokens:
        # check_revoked=False keeps logout idempotent for an already-revoked token.
        claims = _verify_token(token, check_revoked=False)
        if claims and claims.get("jti"):
            revoke_session(str(claims["jti"]), claims.get("exp"))
    _clear_session_cookie(response)
    return {"status": "SIGNED_OUT"}


@router.get("/me")
def get_me(
    response: Response,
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
            csrf_token = _csrf_token_for_claims(claims)
            _set_csrf_cookie(response, csrf_token)
            return {
                "id": claims["sub"],
                "email": claims["email"],
                "name": claims["name"],
                "role": claims["role"],
                "client_scope": claims.get("client_scope"),
                "permissions": ROLE_PERMISSIONS.get(claims["role"], ["dashboard"]),
                "csrf_token": csrf_token,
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
    from clinical_core.db import user_store

    return {"users": user_store.list_users(db)}


