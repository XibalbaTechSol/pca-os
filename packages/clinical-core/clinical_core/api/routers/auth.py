"""Authentication, RBAC & HIPAA Session Management Router."""

import base64
import datetime
import hashlib
import hmac
import json
import os
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from clinical_core.db.database import get_db

router = APIRouter(prefix="/api/auth", tags=["Authentication & RBAC"])

AUTH_SECRET = os.environ.get("PCA_AUTH_SECRET", "pca-agency-os-dev-hmac-secret-2026")
TOKEN_TTL_SECONDS = 8 * 3600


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


ROLE_PERMISSIONS: Dict[str, List[str]] = {
    "ADMIN": ["*"],
    "RN_SUPERVISOR": ["dashboard", "ehr", "calendar", "pcw-crm", "contacts", "npi", "email", "fax", "voip", "interoffice", "files", "esign", "evv", "compliance", "care-maximizer", "portals", "clinical", "workflows", "pa-copilot", "chat", "scheduling", "incidents"],
    "BILLING": ["dashboard", "billing", "care-maximizer", "evv", "files", "interoffice", "email", "fax", "pa-copilot", "scheduling", "incidents"],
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
            admin_email = os.environ.get("PCA_ADMIN_EMAIL", "admin@agency.local").strip().lower()
            admin_pwd = os.environ.get("PCA_ADMIN_PASSWORD", "")
            if len(admin_pwd) < 12:
                raise RuntimeError("PCA_ADMIN_PASSWORD (>=12 chars) is required in production mode.")
            defaults = [
                ("usr-admin", admin_email, os.environ.get("PCA_ADMIN_NAME", "Agency Administrator"), "ADMIN", admin_pwd),
            ]
        else:
            defaults = [
                ("usr-admin", "admin@lakeshorecare.wi.us", "Elena Rostova, MHA", "ADMIN", "Agency2026!"),
                ("usr-rn", "rachel.rn@lakeshorecare.wi.us", "Rachel Vance, RN", "RN_SUPERVISOR", "Nurse2026!"),
                ("usr-billing", "billing@lakeshorecare.wi.us", "Marcus Thorne, CPC", "BILLING", "Billing2026!"),
                ("usr-pcw", "dana.pcw@lakeshorecare.wi.us", "Dana Whitfield, PCW", "PCW", "Care2026!"),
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


class LoginPayload(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=4)


class CreateUserPayload(BaseModel):
    email: str = Field(..., min_length=3)
    name: str = Field(..., min_length=2)
    role: str = Field("RN_SUPERVISOR", pattern="^(ADMIN|RN_SUPERVISOR|BILLING|PCW)$")
    password: str = Field(..., min_length=6)


@router.post("/login")
def login(payload: LoginPayload, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_auth_tables(cur)
    cur.execute("SELECT * FROM agency_users WHERE LOWER(email) = ?", (payload.email.strip().lower(),))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    u = dict(row)
    if _hash_password(payload.password, u["password_salt"]) != u["password_hash"]:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    now_dt = datetime.datetime.now(datetime.timezone.utc)
    exp = int(now_dt.timestamp()) + TOKEN_TTL_SECONDS
    token = _sign_token({"sub": u["id"], "email": u["email"], "name": u["name"], "role": u["role"], "exp": exp})
    cur.execute("UPDATE agency_users SET last_login_at = ? WHERE id = ?", (now_dt.isoformat(), u["id"]))
    db.commit()

    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": TOKEN_TTL_SECONDS,
        "user": {
            "id": u["id"],
            "email": u["email"],
            "name": u["name"],
            "role": u["role"],
            "permissions": ROLE_PERMISSIONS.get(u["role"], ["dashboard"]),
        },
    }


@router.get("/me")
def get_me(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    claims = _verify_token(authorization.split(" ", 1)[1].strip())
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
    cur.execute("SELECT id, email, name, role, mfa_enabled, status, last_login_at, created_at FROM agency_users ORDER BY role ASC, name ASC")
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
