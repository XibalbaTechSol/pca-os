"""Agency user persistence.

MongoDB Atlas is the system of record for agency users. The SQLite
``agency_users`` table remains only as the offline/local fallback used when
``MONGODB_URI`` is not configured (dev machines and the field kiosk).

Documents keep the same field names the API already returns, plus
``email_lower`` for a case-insensitive unique index.
"""

from __future__ import annotations

import datetime
import hashlib
import os
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

USERS_COLLECTION = "agency_users"

_ENSURE_SQL = """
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

_indexed: set[str] = set()


def _now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def _mongo_collection(client: Any = None):
    """Return the users collection, or None when MongoDB is not configured."""
    if client is None:
        from clinical_core.db.mongodb import get_mongo_client

        client = get_mongo_client()
    if client is None:
        return None
    db_name = os.environ.get("MONGODB_DB_NAME", "pca_os_clinical")
    if db_name not in _indexed:
        coll = client[db_name][USERS_COLLECTION]
        coll.create_index([("email_lower", 1)], unique=True, name="uniq_agency_user_email")
        coll.create_index([("id", 1)], unique=True, name="uniq_agency_user_id")
        _indexed.add(db_name)
    return client[db_name][USERS_COLLECTION]


def _clean(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if doc is None:
        return None
    out = dict(doc)
    out.pop("_id", None)
    out.pop("email_lower", None)
    return out


def ensure_user_tables(db: sqlite3.Connection) -> None:
    db.execute(_ENSURE_SQL)
    db.commit()


def find_by_email(email: str, db: Optional[sqlite3.Connection] = None, *, client: Any = None) -> Optional[Dict[str, Any]]:
    coll = _mongo_collection(client)
    if coll is not None:
        return _clean(coll.find_one({"email_lower": email.strip().lower()}))
    if db is None:
        return None
    ensure_user_tables(db)
    row = db.execute("SELECT * FROM agency_users WHERE LOWER(email) = ?", (email.strip().lower(),)).fetchone()
    return dict(row) if row else None


def count_users(db: Optional[sqlite3.Connection] = None, *, client: Any = None) -> int:
    coll = _mongo_collection(client)
    if coll is not None:
        return int(coll.estimated_document_count())
    if db is None:
        return 0
    ensure_user_tables(db)
    return int(db.execute("SELECT COUNT(*) FROM agency_users").fetchone()[0])


def find_or_create_oauth_user(
    email: str,
    display_name: str,
    *,
    role: Optional[str] = None,
    valid_roles: tuple[str, ...] = (),
    db: Optional[sqlite3.Connection] = None,
    client: Any = None,
) -> Dict[str, Any]:
    """Find an agency user by email or create them (first identity is ADMIN)."""
    normalized = email.strip()
    existing = find_by_email(normalized, db, client=client)
    if existing:
        return existing

    if count_users(db, client=client) == 0:
        assigned_role = "ADMIN"
    elif role in valid_roles:
        assigned_role = role
    else:
        assigned_role = "PCW"

    now = _now_iso()
    user_id = f"usr-oauth-{uuid.uuid4().hex[:8]}"
    salt = uuid.uuid4().hex[:16]
    password_hash = hashlib.pbkdf2_hmac(
        "sha256", uuid.uuid4().hex.encode(), salt.encode(), 120_000
    ).hex()
    record = {
        "id": user_id,
        "email": normalized,
        "email_lower": normalized.lower(),
        "name": display_name,
        "role": assigned_role,
        "password_salt": salt,
        "password_hash": password_hash,
        "mfa_enabled": 1,
        "status": "ACTIVE",
        "last_login_at": None,
        "created_at": now,
    }

    coll = _mongo_collection(client)
    if coll is not None:
        try:
            coll.insert_one(dict(record))
        except Exception:  # duplicate key: another request created it first
            pass
        found = coll.find_one({"email_lower": normalized.lower()})
        return _clean(found) or _clean(record)  # type: ignore[return-value]

    if db is None:
        raise RuntimeError("No user store configured (MongoDB unavailable and no SQLite connection)")
    ensure_user_tables(db)
    db.execute(
        """
        INSERT OR IGNORE INTO agency_users
        (id, email, name, role, password_salt, password_hash, mfa_enabled, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, 'ACTIVE', ?)
        """,
        (user_id, normalized, display_name, assigned_role, salt, "", now),
    )
    db.commit()
    row = db.execute("SELECT * FROM agency_users WHERE LOWER(email) = ?", (normalized.lower(),)).fetchone()
    return dict(row)


def touch_last_login(user_id: str, timestamp: Optional[str] = None, db: Optional[sqlite3.Connection] = None, *, client: Any = None) -> None:
    ts = timestamp or _now_iso()
    coll = _mongo_collection(client)
    if coll is not None:
        coll.update_one({"id": user_id}, {"$set": {"last_login_at": ts}})
        return
    if db is not None:
        db.execute("UPDATE agency_users SET last_login_at = ? WHERE id = ?", (ts, user_id))
        db.commit()


def list_users(db: Optional[sqlite3.Connection] = None, *, client: Any = None) -> List[Dict[str, Any]]:
    coll = _mongo_collection(client)
    projection = {"_id": 0, "email_lower": 0}
    if coll is not None:
        return list(coll.find({}, projection).sort([("role", 1), ("name", 1)]))
    if db is None:
        return []
    ensure_user_tables(db)
    rows = db.execute(
        "SELECT id, email, name, role, mfa_enabled, status, last_login_at, created_at "
        "FROM agency_users ORDER BY role ASC, name ASC"
    ).fetchall()
    return [dict(r) for r in rows]
