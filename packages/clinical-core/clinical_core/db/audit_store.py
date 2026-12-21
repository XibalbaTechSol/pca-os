"""Durable, tamper-evident audit-log persistence.

HIPAA §164.312(b) audit controls must survive an instance or disk loss.
MongoDB Atlas is the durable copy; the local SQLite ``audit_logs`` table is
kept for offline kiosks and immediate local queries. Writes never fail
silently: each backend's outcome is returned and failures are logged.

Tamper evidence
---------------
Every entry is linked into a hash chain::

    entry_hash = SHA-256(canonical(seq, prev_hash, id, timestamp, actor,
                                   action, resource_type, resource_id,
                                   details_json, ip_address))

``seq`` is a monotonically increasing position and ``prev_hash`` is the
previous entry's ``entry_hash`` (the genesis value for the first entry).  The
next position is reserved atomically -- a MongoDB counter document updated
with compare-and-swap, or a SQLite transaction holding the write lock -- so
concurrent writers cannot fork the chain.  :func:`verify_audit_chain`
recomputes the whole chain and detects an edited entry (hash mismatch), a
deleted middle entry (sequence gap) and truncated tail entries (head no longer
matches the counter document).

Each backend keeps its own chain state, so the SQLite copy stays verifiable
even when MongoDB is unreachable (and vice versa).
"""

from __future__ import annotations

import datetime
import hashlib
import json
import logging
import sqlite3
from typing import Any, Dict, List, Optional, Sequence, Tuple

from clinical_core.db.mongodb import get_mongo_db, is_mongo_available

logger = logging.getLogger("clinical_core.audit")

_AUDIT_COLUMNS = (
    "id",
    "timestamp",
    "actor",
    "action",
    "resource_type",
    "resource_id",
    "details_json",
    "ip_address",
)

_CHAIN_COLUMNS = ("seq", "prev_hash", "entry_hash")

#: ``prev_hash`` of the first entry in a chain.
GENESIS_HASH = "0" * 64

_CHAIN_STATE_ID = "audit_logs"
_MONGO_CHAIN_COLLECTION = "audit_chain"
_SQLITE_CHAIN_TABLE = "audit_chain_state"


# ---------------------------------------------------------------------------
# Canonical hashing
# ---------------------------------------------------------------------------


def _canonical_fields(seq: int, prev_hash: str, fields: Dict[str, Any]) -> Dict[str, Any]:
    """Canonical, backend-independent representation of one audit entry."""
    payload: Dict[str, Any] = {col: ("" if fields.get(col) is None else str(fields.get(col))) for col in _AUDIT_COLUMNS}
    payload["seq"] = int(seq)
    payload["prev_hash"] = str(prev_hash)
    return payload


def entry_hash(seq: int, prev_hash: str, fields: Dict[str, Any]) -> str:
    """SHA-256 over the canonical entry fields."""
    canonical = json.dumps(
        _canonical_fields(seq, prev_hash, fields),
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


# ---------------------------------------------------------------------------
# MongoDB chain (atomic counter document + compare-and-swap)
# ---------------------------------------------------------------------------


def _reserve_mongo_link(mdb: Any, fields: Dict[str, Any]) -> Tuple[int, str, str]:
    """Atomically reserve the next chain position in MongoDB.

    The counter document holds ``seq`` and ``last_hash``.  A compare-and-swap
    update only succeeds when nobody else advanced the chain in between, so two
    concurrent writers retry instead of both linking to the same predecessor.
    """
    state = mdb[_MONGO_CHAIN_COLLECTION]
    for _ in range(100):
        doc = state.find_one({"_id": _CHAIN_STATE_ID})
        if doc is None:
            try:
                state.insert_one({"_id": _CHAIN_STATE_ID, "seq": 0, "last_hash": GENESIS_HASH})
            except Exception:  # noqa: BLE001 - another writer inserted first
                pass
            continue
        current_seq = int(doc.get("seq") or 0)
        current_hash = doc.get("last_hash") or GENESIS_HASH
        seq = current_seq + 1
        prev_hash = current_hash
        new_hash = entry_hash(seq, prev_hash, fields)
        updated = state.find_one_and_update(
            {"_id": _CHAIN_STATE_ID, "seq": current_seq, "last_hash": current_hash},
            {"$set": {"seq": seq, "last_hash": new_hash}},
        )
        if updated is not None:
            return seq, prev_hash, new_hash
    raise RuntimeError("Could not reserve an audit chain position (counter contention).")


def _write_mongo(mdb: Any, doc: Dict[str, Any]) -> bool:
    try:
        seq, prev_hash, current_hash = _reserve_mongo_link(mdb, doc)
        stored = dict(doc)
        stored.update({"seq": seq, "prev_hash": prev_hash, "entry_hash": current_hash})
        mdb["audit_logs"].insert_one(stored)
        return True
    except Exception as exc:  # noqa: BLE001
        logger.error("MongoDB audit write failed: %s", exc)
        return False


# ---------------------------------------------------------------------------
# SQLite chain (transactional write lock)
# ---------------------------------------------------------------------------


def _ensure_sqlite_chain_schema(db: sqlite3.Connection) -> None:
    existing = {row[1] for row in db.execute("PRAGMA table_info(audit_logs)").fetchall()}
    for column, decl in (("seq", "INTEGER"), ("prev_hash", "TEXT"), ("entry_hash", "TEXT")):
        if column not in existing:
            db.execute(f"ALTER TABLE audit_logs ADD COLUMN {column} {decl}")
    db.execute(
        f"""
        CREATE TABLE IF NOT EXISTS {_SQLITE_CHAIN_TABLE} (
            id TEXT PRIMARY KEY,
            seq INTEGER NOT NULL DEFAULT 0,
            last_hash TEXT NOT NULL
        )
        """
    )


def _reserve_sqlite_link(db: sqlite3.Connection, fields: Dict[str, Any]) -> Tuple[int, str, str]:
    """Reserve the next chain position while holding SQLite's write lock."""
    row = db.execute(
        f"SELECT seq, last_hash FROM {_SQLITE_CHAIN_TABLE} WHERE id = ?",
        (_CHAIN_STATE_ID,),
    ).fetchone()
    if row is None:
        seq, prev_hash = 1, GENESIS_HASH
    else:
        seq, prev_hash = int(row[0]) + 1, (row[1] or GENESIS_HASH)
    new_hash = entry_hash(seq, prev_hash, fields)
    if row is None:
        db.execute(
            f"INSERT INTO {_SQLITE_CHAIN_TABLE} (id, seq, last_hash) VALUES (?, ?, ?)",
            (_CHAIN_STATE_ID, seq, new_hash),
        )
    else:
        db.execute(
            f"UPDATE {_SQLITE_CHAIN_TABLE} SET seq = ?, last_hash = ? WHERE id = ?",
            (seq, new_hash, _CHAIN_STATE_ID),
        )
    return seq, prev_hash, new_hash


def _write_sqlite(db: sqlite3.Connection, doc: Dict[str, Any]) -> bool:
    owns_transaction = not db.in_transaction
    savepoint = "audit_chain_write"
    try:
        if owns_transaction:
            # BEGIN IMMEDIATE takes the write lock up front: reserve + insert
            # are serialized against every other writer of this database.
            db.execute("BEGIN IMMEDIATE")
        else:
            db.execute(f"SAVEPOINT {savepoint}")
        _ensure_sqlite_chain_schema(db)
        seq, prev_hash, current_hash = _reserve_sqlite_link(db, doc)
        columns = _AUDIT_COLUMNS + _CHAIN_COLUMNS
        values = tuple(doc.get(c) for c in _AUDIT_COLUMNS) + (seq, prev_hash, current_hash)
        db.execute(
            f"INSERT INTO audit_logs ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})",
            values,
        )
        if owns_transaction:
            db.commit()
        else:
            db.execute(f"RELEASE {savepoint}")
        return True
    except Exception as exc:  # noqa: BLE001
        logger.error("SQLite audit write failed: %s", exc)
        try:
            if owns_transaction:
                if db.in_transaction:
                    db.rollback()
            else:
                db.execute(f"ROLLBACK TO {savepoint}")
                db.execute(f"RELEASE {savepoint}")
        except Exception:  # noqa: BLE001 - already rolled back / closed
            pass
        return False


# ---------------------------------------------------------------------------
# Public write API
# ---------------------------------------------------------------------------


def persist_audit(
    entry: Dict[str, Any],
    db: Optional[sqlite3.Connection] = None,
    mdb: Any = None,
) -> Dict[str, bool]:
    """Write an audit entry to MongoDB and/or SQLite, reporting each outcome.

    Both backends receive the entry linked into their own hash chain.
    """
    doc = {k: entry.get(k) for k in _AUDIT_COLUMNS}
    result = {"mongodb": False, "sqlite": False}

    if mdb is None and is_mongo_available():
        mdb = get_mongo_db()
    if mdb is not None:
        result["mongodb"] = _write_mongo(mdb, doc)

    if db is not None:
        result["sqlite"] = _write_sqlite(db, doc)

    if not any(result.values()):
        logger.error("Audit entry was not persisted to any backend: %s", doc.get("id"))
    return result


# ---------------------------------------------------------------------------
# Verification
# ---------------------------------------------------------------------------


def _verify_entries(
    entries: Sequence[Dict[str, Any]],
    head_seq: Optional[int],
    head_hash: Optional[str],
    legacy_entries: int = 0,
) -> Dict[str, Any]:
    """Validate a sequence of chained entries (already ordered by seq)."""
    errors: List[str] = []
    expected_seq = 1
    expected_prev = GENESIS_HASH
    for entry in entries:
        seq = entry.get("seq")
        try:
            seq = int(seq)
        except (TypeError, ValueError):
            errors.append(f"entry {entry.get('id')} has a non-numeric seq {seq!r}")
            continue
        if seq != expected_seq:
            errors.append(f"sequence break: expected seq {expected_seq}, found {seq} (entry {entry.get('id')})")
        stored_prev = entry.get("prev_hash")
        if stored_prev != expected_prev:
            errors.append(f"prev_hash mismatch at seq {seq} (entry {entry.get('id')})")
        stored_hash = entry.get("entry_hash")
        recomputed = entry_hash(seq, stored_prev or "", entry)
        if stored_hash != recomputed:
            errors.append(f"entry_hash mismatch at seq {seq} (entry {entry.get('id')}) -- entry was edited")
        expected_seq = seq + 1
        expected_prev = stored_hash or recomputed

    if head_seq is not None and int(head_seq) != expected_seq - 1:
        errors.append(
            f"chain length mismatch: counter says seq {head_seq}, verified {expected_seq - 1} entries (entries deleted?)"
        )
    if head_hash is not None and head_hash != expected_prev:
        errors.append("head hash mismatch: counter document no longer matches the verified chain (truncation?)")

    return {
        "valid": not errors,
        "entries_checked": len(entries),
        "legacy_entries": legacy_entries,
        "head_seq": expected_seq - 1,
        "head_hash": expected_prev,
        "errors": errors,
    }


def _verify_mongo(mdb: Any) -> Dict[str, Any]:
    collection = mdb["audit_logs"]
    entries = list(collection.find({"seq": {"$ne": None}}, {"_id": 0}).sort("seq", 1))
    legacy = collection.count_documents({"seq": None})
    state = mdb[_MONGO_CHAIN_COLLECTION].find_one({"_id": _CHAIN_STATE_ID})
    head_seq = int(state.get("seq") or 0) if state else None
    head_hash = (state.get("last_hash") or GENESIS_HASH) if state else None
    result = _verify_entries(entries, head_seq, head_hash, legacy)
    result["backend"] = "mongodb"
    return result


def _verify_sqlite(db: sqlite3.Connection) -> Dict[str, Any]:
    try:
        columns = {row[1] for row in db.execute("PRAGMA table_info(audit_logs)").fetchall()}
    except Exception as exc:  # noqa: BLE001
        return {"backend": "sqlite", "valid": False, "entries_checked": 0, "errors": [f"cannot read audit schema: {exc}"]}
    if not columns:
        return {"backend": "sqlite", "valid": False, "entries_checked": 0, "errors": ["audit_logs table not found"]}

    legacy = db.execute("SELECT COUNT(*) FROM audit_logs WHERE seq IS NULL").fetchone()[0] if "seq" in columns else 0
    if "seq" not in columns:
        # Chain columns were never introduced: nothing chained to verify yet.
        return {
            "backend": "sqlite",
            "valid": True,
            "entries_checked": 0,
            "legacy_entries": legacy,
            "head_seq": None,
            "head_hash": None,
            "errors": [],
        }

    cursor = db.execute("SELECT * FROM audit_logs WHERE seq IS NOT NULL ORDER BY seq ASC")
    columns_names = [description[0] for description in cursor.description]
    entries = [dict(zip(columns_names, row)) for row in cursor.fetchall()]
    try:
        state = db.execute(
            f"SELECT seq, last_hash FROM {_SQLITE_CHAIN_TABLE} WHERE id = ?",
            (_CHAIN_STATE_ID,),
        ).fetchone()
    except sqlite3.OperationalError:
        state = None
    head_seq = int(state[0]) if state else None
    head_hash = state[1] if state else None
    result = _verify_entries(entries, head_seq, head_hash, legacy)
    result["backend"] = "sqlite"
    return result


def verify_audit_chain(
    db: Optional[sqlite3.Connection] = None,
    mdb: Any = None,
) -> Dict[str, Any]:
    """Verify the hash chain of every requested backend.

    Returns ``{"valid": bool, "backends": {name: report}, "verified_at": ...}``.
    A backend is reported when it is passed explicitly or (for MongoDB) when it
    is reachable.
    """
    backends: Dict[str, Any] = {}
    if mdb is not None or is_mongo_available():
        target = mdb if mdb is not None else get_mongo_db()
        if target is not None:
            try:
                backends["mongodb"] = _verify_mongo(target)
            except Exception as exc:  # noqa: BLE001
                backends["mongodb"] = {"backend": "mongodb", "valid": False, "errors": [str(exc)]}
    if db is not None:
        backends["sqlite"] = _verify_sqlite(db)

    return {
        "valid": bool(backends) and all(report.get("valid") for report in backends.values()),
        "backends": backends,
        "verified_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    }
