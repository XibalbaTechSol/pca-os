"""Shared MongoDB-first repository helpers.

SQLite remains the local query engine while modules migrate to MongoDB one at
a time.  This module centralizes the repeated plumbing so routers do not grow
their own ad-hoc Mongo logic:

* collection access (respecting ``MONGODB_DB_NAME`` or an injected db such as
  a mongomock database in tests),
* SQLite row <-> MongoDB document conversion,
* best-effort dual writes keyed by a document's stable id.

Reads return ``None`` only when MongoDB is unavailable (so callers fall back to
SQLite).  ``find_one`` uses :data:`MONGO_UNAVAILABLE` to distinguish "Mongo is
down" from "the document does not exist".  Every Mongo failure is logged and
reported to the caller; nothing is swallowed silently.
"""

from __future__ import annotations

import logging
import sqlite3
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

from clinical_core.db.mongodb import (
    get_mongo_db,
    is_mongo_available,
    serialize_doc,
    serialize_docs,
)

logger = logging.getLogger("clinical_core.repository")

# Returned by find_one when MongoDB could not be reached, so the caller knows
# to fall back to SQLite instead of treating it as a missing document.
MONGO_UNAVAILABLE = object()


def mongo_available(mdb: Any = None) -> bool:
    """True when a Mongo database is injected or the live cluster is reachable."""
    if mdb is not None:
        return True
    return is_mongo_available()


def get_collection(name: str, mdb: Any = None) -> Optional[Any]:
    """Return a Mongo collection, or ``None`` when MongoDB is unavailable."""
    if mdb is None:
        if not is_mongo_available():
            return None
        mdb = get_mongo_db()
    if mdb is None:
        return None
    return mdb[name]


def row_to_doc(row: Any) -> Dict[str, Any]:
    """Convert a SQLite row (or mapping) into a plain MongoDB-ready document."""
    if row is None:
        return {}
    if isinstance(row, sqlite3.Row):
        return dict(row)
    if isinstance(row, dict):
        return dict(row)
    try:
        return dict(row)
    except (TypeError, ValueError):
        return {}


def doc_to_row(doc: Optional[Dict[str, Any]], columns: Optional[Sequence[str]] = None) -> Optional[Dict[str, Any]]:
    """Convert a MongoDB document back into a SQLite-shaped row mapping."""
    if doc is None:
        return None
    clean = serialize_doc(doc) or {}
    if columns is not None:
        return {c: clean.get(c) for c in columns}
    return clean


def _normalize_sort(sort: Optional[Any]) -> Optional[List[Tuple[str, int]]]:
    if not sort:
        return None
    if isinstance(sort, tuple) and len(sort) == 2 and isinstance(sort[0], str):
        return [sort]
    return list(sort)


def find_docs(
    name: str,
    query: Optional[Dict[str, Any]] = None,
    *,
    sort: Optional[Any] = None,
    limit: Optional[int] = None,
    projection: Optional[Dict[str, Any]] = None,
    mdb: Any = None,
) -> Optional[List[Dict[str, Any]]]:
    """Read documents from Mongo.

    Returns ``None`` when MongoDB is unavailable or the read fails, so the
    caller can explicitly fall back to its SQLite query.
    """
    coll = get_collection(name, mdb)
    if coll is None:
        return None
    try:
        cursor = coll.find(query or {}, projection or None)
        normalized = _normalize_sort(sort)
        if normalized:
            cursor = cursor.sort(normalized)
        if limit:
            cursor = cursor.limit(limit)
        return serialize_docs(list(cursor))
    except Exception as exc:  # noqa: BLE001 - report and let caller fall back
        logger.error("MongoDB read failed for collection %s: %s", name, exc)
        return None


def find_one(
    name: str,
    query: Dict[str, Any],
    *,
    projection: Optional[Dict[str, Any]] = None,
    mdb: Any = None,
) -> Any:
    """Read a single document.

    Returns :data:`MONGO_UNAVAILABLE` when Mongo is down/failed, ``None`` when
    Mongo answered but the document is absent, otherwise the document.
    """
    coll = get_collection(name, mdb)
    if coll is None:
        return MONGO_UNAVAILABLE
    try:
        doc = coll.find_one(query, projection or None)
        return serialize_doc(doc)
    except Exception as exc:  # noqa: BLE001
        logger.error("MongoDB find_one failed for collection %s: %s", name, exc)
        return MONGO_UNAVAILABLE


def count_docs(name: str, query: Optional[Dict[str, Any]] = None, mdb: Any = None) -> Optional[int]:
    """Count documents, or ``None`` when MongoDB is unavailable."""
    coll = get_collection(name, mdb)
    if coll is None:
        return None
    try:
        return int(coll.count_documents(query or {}))
    except Exception as exc:  # noqa: BLE001
        logger.error("MongoDB count failed for collection %s: %s", name, exc)
        return None


def upsert_doc(
    name: str,
    doc: Dict[str, Any],
    *,
    key: str = "id",
    mdb: Any = None,
) -> bool:
    """Upsert one document keyed by its stable id. Returns success."""
    coll = get_collection(name, mdb)
    if coll is None:
        return False
    clean = serialize_doc(doc) or {}
    key_value = clean.get(key)
    if key_value is None:
        logger.warning("Refusing to upsert %s document without key %r", name, key)
        return False
    try:
        coll.update_one({key: key_value}, {"$set": clean}, upsert=True)
        return True
    except Exception as exc:  # noqa: BLE001
        logger.error("MongoDB upsert failed for collection %s (key=%s): %s", name, key_value, exc)
        return False


def upsert_many(
    name: str,
    docs: Iterable[Dict[str, Any]],
    *,
    key: str = "id",
    mdb: Any = None,
) -> int:
    """Upsert several documents keyed by ``key``. Returns the count written."""
    written = 0
    for doc in docs:
        if upsert_doc(name, doc, key=key, mdb=mdb):
            written += 1
    return written


def delete_doc(name: str, key_value: Any, *, key: str = "id", mdb: Any = None) -> bool:
    """Delete one document by key. Returns success (False also when Mongo is down)."""
    coll = get_collection(name, mdb)
    if coll is None:
        return False
    try:
        coll.delete_one({key: key_value})
        return True
    except Exception as exc:  # noqa: BLE001
        logger.error("MongoDB delete failed for collection %s (key=%s): %s", name, key_value, exc)
        return False


def delete_docs(name: str, query: Dict[str, Any], mdb: Any = None) -> Optional[int]:
    """Delete every document matching ``query``. ``None`` when Mongo is unavailable."""
    coll = get_collection(name, mdb)
    if coll is None:
        return None
    try:
        return int(coll.delete_many(query).deleted_count)
    except Exception as exc:  # noqa: BLE001
        logger.error("MongoDB delete_many failed for collection %s: %s", name, exc)
        return None


def sync_row(
    cur: sqlite3.Cursor,
    table: str,
    key_value: Any,
    *,
    collection: Optional[str] = None,
    key: str = "id",
    mdb: Any = None,
    extra: Optional[Dict[str, Any]] = None,
) -> bool:
    """Re-read a SQLite row and upsert it into Mongo (the dual-write step).

    Call after the SQLite write/commit so both stores converge on the same
    document.  Returns ``False`` when the row is gone or Mongo is unavailable.
    """
    cur.execute(f"SELECT * FROM {table} WHERE {key} = ?", (key_value,))
    row = cur.fetchone()
    if row is None:
        return False
    doc = row_to_doc(row)
    if extra:
        doc.update(extra)
    return upsert_doc(collection or table, doc, key=key, mdb=mdb)


def sync_rows(
    cur: sqlite3.Cursor,
    table: str,
    *,
    collection: Optional[str] = None,
    key: str = "id",
    mdb: Any = None,
    where: str = "",
    params: Sequence[Any] = (),
) -> int:
    """Upsert every matching SQLite row into Mongo. Returns the count written."""
    sql = f"SELECT * FROM {table}"
    if where:
        sql += f" WHERE {where}"
    cur.execute(sql, tuple(params))
    return upsert_many(collection or table, (row_to_doc(r) for r in cur.fetchall()), key=key, mdb=mdb)


def change_doc(
    name: str,
    key_value: Any,
    changes: Dict[str, Any],
    *,
    key: str = "id",
    mdb: Any = None,
) -> bool:
    """Apply a partial ``$set`` to an existing Mongo document. Returns success."""
    coll = get_collection(name, mdb)
    if coll is None:
        return False
    try:
        coll.update_one({key: key_value}, {"$set": dict(changes)})
        return True
    except Exception as exc:  # noqa: BLE001
        logger.error("MongoDB update failed for collection %s (key=%s): %s", name, key_value, exc)
        return False
