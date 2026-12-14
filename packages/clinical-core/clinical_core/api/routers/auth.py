"""Authentication, RBAC, Auth0 OIDC & Supabase OAuth 2.0 Broker & HIPAA Session Management Router.

Matches the Render-hosted Xibalba Shield, Super-Cortex & Integrity Console authentication architecture:
- Auth0 Universal OIDC / Social SSO (Google & GitHub) with RS256 JWKS token verification
- Supabase OAuth 2.0 broker fallback
- Email + Password Sign In and Create Account (PBKDF2-SHA256)
- HttpOnly SameSite session cookie (`pca_session`) + Bearer token dual support
- Role-based access control (ADMIN, RN_SUPERVISOR, BILLING, PCW)
"""

import base64
import datetime
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from clinical_core.db.database import get_db

router = APIRouter(prefix="/api/auth", tags=["Authentication & RBAC"])

AUTH_SECRET = os.environ.get("PCA_AUTH_SECRET", "pca-agency-os-dev-hmac-secret-2026")
TOKEN_TTL_SECONDS = 8 * 3600
SESSION_COOKIE_NAME = "pca_session"
DEFAULT_AUTH0_DOMAIN = "dev-xibalba-solutions.us.auth0.com"
DEFAULT_AUTH0_CLIENT_ID = "PK3wrtR5kJT9sAXfcQRYaJvsH0KfQw9r"
DEFAULT_SUPABASE_URL = "https://ftspunijfgcbkuybobhf.supabase.co"
SUPPORTED_OAUTH_PROVIDERS = ("google", "github", "auth0")


def _auth0_domain() -> str:
    raw = os.environ.get("AUTH0_DOMAIN", DEFAULT_AUTH0_DOMAIN)
    return raw.strip().removeprefix("https://").removeprefix("http://").rstrip("/")


def _auth0_client_id() -> str:
    return os.environ.get("AUTH0_CLIENT_ID", DEFAULT_AUTH0_CLIENT_ID).strip()


def _supabase_url() -> str:
    return os.environ.get("SUPABASE_URL", DEFAULT_SUPABASE_URL).strip().rstrip("/")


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


def _set_session_cookie(response: Response, token: str) -> None:
    is_prod = os.environ.get("PCA_ENV", "development").lower() == "production"
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=TOKEN_TTL_SECONDS,
        httponly=True,
        samesite="lax",
        secure=is_prod,
        path="/",
    )


def _clear_session_cookie(response: Response) -> None:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")


def _verify_supabase_access_token(access_token: str) -> Dict[str, Any]:
    """Verify a Supabase OAuth access token via JWKS (if PyJWT available) or Supabase /auth/v1/user."""
    cleaned = access_token.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="Missing Supabase access_token")

    sb_url = _supabase_url()

    # 1. Try PyJWT asymmetric JWKS verification first (identical to xibalba-shield)
    try:
        import jwt
        from jwt import PyJWKClient

        jwks_client = PyJWKClient(f"{sb_url}/auth/v1/.well-known/jwks.json")
        signing_key = jwks_client.get_signing_key_from_jwt(cleaned)
        claims = jwt.decode(
            cleaned,
            signing_key.key,
            algorithms=["RS256", "ES256", "EdDSA"],
            audience=os.environ.get("SUPABASE_JWT_AUDIENCE", "authenticated"),
            options={"verify_exp": True, "verify_aud": True},
        )
        return {
            "email": claims.get("email") or "",
            "name": (claims.get("user_metadata") or {}).get("full_name")
            or (claims.get("user_metadata") or {}).get("name")
            or claims.get("email", "").split("@")[0],
            "sub": claims.get("sub") or "",
        }
    except ImportError:
        pass
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Invalid or expired Supabase token: {exc}")

    # 2. Native ES256/RS256 JWKS verification via cryptography (no PyJWT dependency required)
    try:
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import ec, padding, utils
        from cryptography.hazmat.primitives.asymmetric.ec import EllipticCurvePublicNumbers, SECP256R1
        from cryptography.hazmat.primitives.asymmetric.rsa import RSAPublicNumbers

        parts = cleaned.split(".")
        if len(parts) != 3:
            raise HTTPException(status_code=401, detail="Malformed Supabase JWT")

        def _b64d(seg: str) -> bytes:
            pad = "=" * (-len(seg) % 4)
            return base64.urlsafe_b64decode((seg + pad).encode("ascii"))

        header = json.loads(_b64d(parts[0]).decode("utf-8"))
        claims = json.loads(_b64d(parts[1]).decode("utf-8"))
        sig_bytes = _b64d(parts[2])
        signing_input = f"{parts[0]}.{parts[1]}".encode("ascii")

        with urllib.request.urlopen(f"{sb_url}/auth/v1/.well-known/jwks.json", timeout=8) as r:
            jwks = json.loads(r.read().decode("utf-8"))
        kid = header.get("kid")
        jwk = next((k for k in jwks.get("keys", []) if not kid or k.get("kid") == kid), None)
        if not jwk:
            raise HTTPException(status_code=401, detail="Matching Supabase signing key not found in JWKS")

        alg = (header.get("alg") or "").upper()
        if alg == "ES256" and jwk.get("kty") == "EC":
            x = int.from_bytes(_b64d(jwk["x"]), "big")
            y = int.from_bytes(_b64d(jwk["y"]), "big")
            pub = EllipticCurvePublicNumbers(x, y, SECP256R1()).public_key()
            r_int = int.from_bytes(sig_bytes[:32], "big")
            s_int = int.from_bytes(sig_bytes[32:], "big")
            der_sig = utils.encode_dss_signature(r_int, s_int)
            pub.verify(der_sig, signing_input, ec.ECDSA(hashes.SHA256()))
        elif alg == "RS256" and jwk.get("kty") == "RSA":
            n = int.from_bytes(_b64d(jwk["n"]), "big")
            e = int.from_bytes(_b64d(jwk["e"]), "big")
            pub = RSAPublicNumbers(e, n).public_key()
            pub.verify(sig_bytes, signing_input, padding.PKCS1v15(), hashes.SHA256())
        else:
            raise HTTPException(status_code=401, detail=f"Unsupported Supabase JWT alg: {alg}")

        now_ts = int(datetime.datetime.now(datetime.timezone.utc).timestamp())
        if int(claims.get("exp") or 0) < now_ts:
            raise HTTPException(status_code=401, detail="Supabase token has expired")
        expected_aud = os.environ.get("SUPABASE_JWT_AUDIENCE", "authenticated")
        if expected_aud and claims.get("aud") != expected_aud:
            raise HTTPException(status_code=401, detail="Invalid Supabase token audience")

        meta = claims.get("user_metadata") or {}
        email = (claims.get("email") or "").strip().lower()
        if not email:
            raise HTTPException(status_code=401, detail="Supabase account has no verified email")
        return {
            "email": email,
            "name": meta.get("full_name") or meta.get("name") or email.split("@")[0],
            "sub": claims.get("sub") or "",
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Invalid or expired Supabase token: {exc}")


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
    cur.execute("SELECT COUNT(*) FROM agency_users")
    if cur.fetchone()[0] == 0:
        now = datetime.datetime.now(datetime.timezone.utc).isoformat()
        is_prod = os.environ.get("PCA_ENV", "development").lower() == "production"
        if is_prod:
            admin_email = os.environ.get("PCA_ADMIN_EMAIL", "admin@wihhs.com").strip().lower()
            admin_pwd = os.environ.get("PCA_ADMIN_PASSWORD", "")
            if len(admin_pwd) < 12:
                raise RuntimeError("PCA_ADMIN_PASSWORD (>=12 chars) is required in production mode.")
            defaults = [
                ("usr-admin", admin_email, os.environ.get("PCA_ADMIN_NAME", "Agency Administrator"), "ADMIN", admin_pwd),
            ]
        else:
            defaults = [
                ("usr-admin", "admin@wihhs.com", "Elena Rostova, MHA", "ADMIN", "Agency2026!"),
                ("usr-rn", "rachel.rn@wihhs.com", "Rachel Vance, RN", "RN_SUPERVISOR", "Nurse2026!"),
                ("usr-billing", "billing@wihhs.com", "Marcus Thorne, CPC", "BILLING", "Billing2026!"),
                ("usr-pcw", "dana.pcw@wihhs.com", "Dana Whitfield, PCW", "PCW", "Care2026!"),
            ]
        for uid, email, name, role, pwd in defaults:
            salt = uuid.uuid4().hex[:16]
            cur.execute(
                """
                INSERT INTO agency_users
                (id, email, name, role, password_salt, password_hash, mfa_enabled, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 1, 'ACTIVE', ?)
                """,
                (uid, email, name, role, salt, _hash_password(pwd, salt), now),
            )


def _issue_session_response(user_row: Dict[str, Any], response: Response, db: sqlite3.Connection) -> Dict[str, Any]:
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
    _set_session_cookie(response, token)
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


class LoginPayload(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=4)


class RegisterPayload(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=6)
    display_name: str = Field(..., min_length=2)
    agency_name: Optional[str] = Field(default="Heritage Health Services LLC")
    role: str = Field("ADMIN", pattern="^(ADMIN|RN_SUPERVISOR|BILLING|PCW)$")


class Auth0SessionPayload(BaseModel):
    access_token: Optional[str] = None
    id_token: Optional[str] = None


class SupabaseSessionPayload(BaseModel):
    access_token: Optional[str] = None
    id_token: Optional[str] = None


class CreateUserPayload(BaseModel):
    email: str = Field(..., min_length=3)
    name: str = Field(..., min_length=2)
    role: str = Field("RN_SUPERVISOR", pattern="^(ADMIN|RN_SUPERVISOR|BILLING|PCW)$")
    password: str = Field(..., min_length=6)


def _verify_auth0_token(token: str) -> Dict[str, Any]:
    """Verify an Auth0 RS256 ID/access JWT against the tenant JWKS."""
    cleaned = token.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="Missing Auth0 token")
    domain = _auth0_domain()
    client_id = _auth0_client_id()
    if not domain or not client_id:
        raise HTTPException(status_code=503, detail="Auth0 is not configured")
    issuer = f"https://{domain}/"
    expected_audiences = [a for a in [client_id, os.environ.get("AUTH0_AUDIENCE", "").strip(), f"{issuer}userinfo"] if a]
    jwks_url = f"{issuer}.well-known/jwks.json"

    try:
        import jwt
        from jwt import PyJWKClient

        jwks_client = PyJWKClient(jwks_url, timeout=10)
        signing_key = jwks_client.get_signing_key_from_jwt(cleaned)
        decode_options: Dict[str, Any] = {"require": ["exp", "iat", "sub", "iss"]}
        decode_kwargs: Dict[str, Any] = {
            "algorithms": ["RS256"],
            "issuer": issuer,
            "options": decode_options,
        }
        if expected_audiences:
            decode_options["verify_aud"] = True
            decode_kwargs["audience"] = expected_audiences
        else:
            decode_options["verify_aud"] = False
        claims = jwt.decode(cleaned, signing_key.key, **decode_kwargs)
    except ImportError:
        try:
            from cryptography.hazmat.primitives import hashes
            from cryptography.hazmat.primitives.asymmetric import padding
            from cryptography.hazmat.primitives.asymmetric.rsa import RSAPublicNumbers

            parts = cleaned.split(".")
            if len(parts) != 3:
                raise HTTPException(status_code=401, detail="Malformed Auth0 JWT")

            def _b64d(seg: str) -> bytes:
                return base64.urlsafe_b64decode((seg + "=" * (-len(seg) % 4)).encode("ascii"))

            header = json.loads(_b64d(parts[0]).decode("utf-8"))
            claims = json.loads(_b64d(parts[1]).decode("utf-8"))
            sig_bytes = _b64d(parts[2])
            signing_input = f"{parts[0]}.{parts[1]}".encode("ascii")

            with urllib.request.urlopen(jwks_url, timeout=8) as r:
                jwks = json.loads(r.read().decode("utf-8"))
            kid = header.get("kid")
            jwk = next((k for k in jwks.get("keys", []) if not kid or k.get("kid") == kid), None)
            if not jwk or (header.get("alg") or "").upper() != "RS256" or jwk.get("kty") != "RSA":
                raise HTTPException(status_code=401, detail="Matching Auth0 RS256 key not found")

            pub = RSAPublicNumbers(
                int.from_bytes(_b64d(jwk["e"]), "big"),
                int.from_bytes(_b64d(jwk["n"]), "big"),
            ).public_key()
            pub.verify(sig_bytes, signing_input, padding.PKCS1v15(), hashes.SHA256())

            now_ts = int(datetime.datetime.now(datetime.timezone.utc).timestamp())
            if int(claims.get("exp") or 0) < now_ts:
                raise HTTPException(status_code=401, detail="Auth0 token has expired")
            if claims.get("iss") != issuer:
                raise HTTPException(status_code=401, detail="Invalid Auth0 issuer")
            aud = claims.get("aud")
            if expected_aud and not (aud == expected_aud or (isinstance(aud, list) and expected_aud in aud)):
                raise HTTPException(status_code=401, detail="Invalid Auth0 audience")
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=401, detail=f"Invalid or expired Auth0 token: {exc}")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Invalid or expired Auth0 token: {exc}")

    sub = str(claims.get("sub") or "").strip()
    email = str(claims.get("email") or "").strip().lower()
    if not email and sub:
        email = f"{sub.replace('|', '.')}@auth0.local"
    if not email or not sub:
        raise HTTPException(status_code=401, detail="Auth0 token missing email or sub")
    meta = claims.get("user_metadata") or {}
    name = str(
        claims.get("name")
        or claims.get("nickname")
        or meta.get("full_name")
        or meta.get("name")
        or email.split("@")[0]
    ).strip()
    return {"email": email, "name": name, "sub": sub}


def _find_or_create_oauth_user(email: str, display_name: str, db: sqlite3.Connection) -> Dict[str, Any]:
    cur = db.cursor()
    _ensure_auth_tables(cur)
    cur.execute("SELECT * FROM agency_users WHERE LOWER(email) = ?", (email,))
    row = cur.fetchone()
    if row:
        return dict(row)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    uid = f"usr-oauth-{uuid.uuid4().hex[:8]}"
    salt = uuid.uuid4().hex[:16]
    rand_pwd = uuid.uuid4().hex
    cur.execute(
        """
        INSERT OR IGNORE INTO agency_users
        (id, email, name, role, password_salt, password_hash, mfa_enabled, status, created_at)
        VALUES (?, ?, ?, 'ADMIN', ?, ?, 1, 'ACTIVE', ?)
        """,
        (uid, email, display_name, salt, _hash_password(rand_pwd, salt), now),
    )
    db.commit()
    cur.execute("SELECT * FROM agency_users WHERE LOWER(email) = ?", (email,))
    return dict(cur.fetchone())


@router.get("/providers")
def auth_providers():
    """Return enabled OAuth providers (Auth0 primary + Supabase fallback)."""
    return {
        "google": True,
        "github": True,
        "auth0": bool(_auth0_domain() and _auth0_client_id()),
        "email_password": True,
        "auth0_domain": _auth0_domain(),
        "supabase_url": _supabase_url(),
    }


@router.get("/oauth/{provider}/authorize")
def oauth_authorize(
    provider: str,
    request: Request,
    mode: str = Query(default="login"),
    redirect_to: Optional[str] = Query(default=None),
):
    """Redirect to Auth0 Universal Login (or Supabase fallback) for Google/GitHub SSO."""
    prov = provider.strip().lower()
    if prov not in SUPPORTED_OAUTH_PROVIDERS:
        raise HTTPException(status_code=400, detail=f"Unsupported OAuth provider: {provider}")
    scheme = request.headers.get("x-forwarded-proto") or request.url.scheme
    origin = f"{scheme}://{request.headers.get('host', '127.0.0.1:7010')}"
    target = (redirect_to or f"{origin}/").strip()

    domain = _auth0_domain()
    client_id = _auth0_client_id()
    if domain and client_id and prov != "supabase":
        params: Dict[str, str] = {
            "client_id": client_id,
            "response_type": "token id_token",
            "redirect_uri": target,
            "scope": "openid profile email",
            "nonce": secrets.token_hex(16),
        }
        if prov == "google":
            params["connection"] = "google-oauth2"
        elif prov == "github":
            params["connection"] = "github"
        return RedirectResponse(
            url=f"https://{domain}/authorize?{urllib.parse.urlencode(params)}",
            status_code=302,
        )

    params = urllib.parse.urlencode({"provider": prov, "redirect_to": target})
    return RedirectResponse(url=f"{_supabase_url()}/auth/v1/authorize?{params}", status_code=302)


@router.post("/auth0/session")
@router.post("/supabase/session")
def oauth_session(
    payload: Auth0SessionPayload,
    response: Response,
    db: sqlite3.Connection = Depends(get_db),
):
    """Exchange an Auth0 (id_token/access_token) or Supabase OAuth token for a signed HttpOnly PCA OS session."""
    presented = (payload.id_token or payload.access_token or "").strip()
    if not presented:
        raise HTTPException(status_code=400, detail="id_token or access_token is required")

    oauth_user: Optional[Dict[str, Any]] = None
    if _auth0_domain() and _auth0_client_id():
        try:
            oauth_user = _verify_auth0_token(presented)
        except HTTPException:
            oauth_user = None

    if oauth_user is None:
        oauth_user = _verify_supabase_access_token(payload.access_token or presented)

    email = oauth_user["email"].strip().lower()
    display_name = oauth_user["name"].strip() or email.split("@")[0]
    user_row = _find_or_create_oauth_user(email, display_name, db)
    return _issue_session_response(user_row, response, db)


@router.post("/register", status_code=201)
def register(
    payload: RegisterPayload,
    response: Response,
    db: sqlite3.Connection = Depends(get_db),
):
    """Create a new agency operator account and establish an HttpOnly session."""
    cur = db.cursor()
    _ensure_auth_tables(cur)
    email = payload.email.strip().lower()
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    uid = f"usr-{uuid.uuid4().hex[:8]}"
    salt = uuid.uuid4().hex[:16]
    try:
        cur.execute(
            """
            INSERT INTO agency_users
            (id, email, name, role, password_salt, password_hash, mfa_enabled, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, 'ACTIVE', ?)
            """,
            (uid, email, payload.display_name.strip(), payload.role, salt, _hash_password(payload.password, salt), now),
        )
        db.commit()
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="An account with this email already exists. Please sign in.")

    user_row = {"id": uid, "email": email, "name": payload.display_name.strip(), "role": payload.role}
    return _issue_session_response(user_row, response, db)


@router.post("/login")
def login(
    payload: LoginPayload,
    response: Response,
    db: sqlite3.Connection = Depends(get_db),
):
    cur = db.cursor()
    _ensure_auth_tables(cur)
    cur.execute("SELECT * FROM agency_users WHERE LOWER(email) = ?", (payload.email.strip().lower(),))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    u = dict(row)
    if _hash_password(payload.password, u["password_salt"]) != u["password_hash"]:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    return _issue_session_response(u, response, db)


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
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    elif pca_session:
        token = pca_session.strip()

    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    claims = _verify_token(token)
    if not claims:
        raise HTTPException(status_code=401, detail="Invalid or expired session token")
    return {
        "id": claims["sub"],
        "email": claims["email"],
        "name": claims["name"],
        "role": claims["role"],
        "permissions": ROLE_PERMISSIONS.get(claims["role"], ["dashboard"]),
    }


@router.get("/users")
def list_users(db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_auth_tables(cur)
    db.commit()
    cur.execute(
        "SELECT id, email, name, role, mfa_enabled, status, last_login_at, created_at FROM agency_users ORDER BY role ASC, name ASC"
    )
    return {"users": [dict(r) for r in cur.fetchall()]}


@router.post("/users", status_code=201)
def create_user(payload: CreateUserPayload, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_auth_tables(cur)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    uid = f"usr-{uuid.uuid4().hex[:8]}"
    salt = uuid.uuid4().hex[:16]
    try:
        cur.execute(
            """
            INSERT INTO agency_users
            (id, email, name, role, password_salt, password_hash, mfa_enabled, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, 'ACTIVE', ?)
            """,
            (uid, payload.email.strip().lower(), payload.name.strip(), payload.role, salt, _hash_password(payload.password, salt), now),
        )
        db.commit()
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="Email already registered")
    return {"id": uid, "email": payload.email.strip().lower(), "name": payload.name.strip(), "role": payload.role}
