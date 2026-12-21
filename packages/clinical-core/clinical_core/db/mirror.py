"""Continuous SQLite -> MongoDB Atlas mirror and disaster-recovery restore.

MongoDB is the durable system of record for pca-os data. During the
module-by-module migration the SQLite file remains the live query engine, so
this module keeps Atlas continuously in sync with it and can rebuild the
SQLite working copy from Atlas if the Render disk is lost.

Mirrored documents carry ``_mirror``/``_mirror_table`` markers. Deletion
propagation only ever removes documents this mirror wrote, never records
created directly in MongoDB by a router (CRM clients, agent memory, ...).
"""

from __future__ import annotations

import datetime
import logging
import os
import sqlite3
import threading
import time
from typing import Any, Dict, Iterable, List, Optional

logger = logging.getLogger("clinical_core.mirror")

STATE_COLLECTION = "_mirror_state"
STATE_ID = "clinical_core"
# These tables are already MongoDB-authoritative through their own stores.
EXCLUDED_TABLES = {"agency_users", "audit_logs"}


def _now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def _tables(conn: sqlite3.Connection) -> List[str]:
    rows = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    ).fetchall()
    return [r[0] for r in rows if r[0] not in EXCLUDED_TABLES]


def _columns(conn: sqlite3.Connection, table: str) -> List[str]:
    return [r[1] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()]


def _key_columns(conn: sqlite3.Connection, table: str) -> List[str]:
    rows = conn.execute(f"PRAGMA table_info({table})").fetchall()
    keyed = sorted((r for r in rows if r[5]), key=lambda r: r[5])
    return [r[1] for r in keyed]


def _mongo_db(client: Any = None):
    if client is None:
        from clinical_core.db.mongodb import get_mongo_client

        client = get_mongo_client()
    if client is None:
        return None
    return client[os.environ.get("MONGODB_DB_NAME", "pca_os_clinical")]


def mirror_sqlite_to_mongo(
    conn: sqlite3.Connection,
    client: Any = None,
    *,
    tables: Optional[Iterable[str]] = None,
) -> Dict[str, Any]:
    """Upsert every row of every (or the given) SQLite table into MongoDB."""
    mdb = _mongo_db(client)
    if mdb is None:
        return {"status": "NOT_CONFIGURED", "mirrored": {}}

    selected = list(tables) if tables is not None else _tables(conn)
    mirrored: Dict[str, int] = {}
    errors: Dict[str, str] = {}
    now = _now_iso()

    for table in selected:
        try:
            rows = [dict(r) for r in conn.execute(f"SELECT * FROM {table}").fetchall()]
            keys = _key_columns(conn, table) or _columns(conn, table)
            collection = mdb[table]

            if rows and keys and all(r.get(keys[0]) is not None for r in rows) and len(keys) == 1:
                key = keys[0]
                values = [r[key] for r in rows]
                collection.delete_many({"_mirror": True, "_mirror_table": table, key: {"$nin": values}})

            for row in rows:
                if not keys:
                    continue
                flt = {k: row[k] for k in keys}
                doc = dict(row)
                doc.update({"_mirror": True, "_mirror_table": table, "_mirror_synced_at": now})
                collection.update_one(flt, {"$set": doc}, upsert=True)
            mirrored[table] = len(rows)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Mirror failed for table %s: %s", table, exc)
            errors[table] = str(exc)[:300]

    mdb[STATE_COLLECTION].update_one(
        {"_id": STATE_ID},
        {
            "$set": {
                "tables": mirrored,
                "errors": errors,
                "synced_at": now,
            }
        },
        upsert=True,
    )
    return {
        "status": "OK" if not errors else "PARTIAL",
        "mirrored": mirrored,
        "errors": errors,
        "synced_at": now,
    }


def mirror_status(client: Any = None) -> Dict[str, Any]:
    mdb = _mongo_db(client)
    if mdb is None:
        return {"status": "NOT_CONFIGURED", "connected": False}
    state = mdb[STATE_COLLECTION].find_one({"_id": STATE_ID}) or {}
    state.pop("_id", None)
    return {"status": "OK", "connected": True, **state}


def restore_sqlite_from_mongo(conn: sqlite3.Connection, client: Any = None) -> Dict[str, Any]:
    """Replace SQLite table contents with the mirrored MongoDB documents.

    Only tables recorded as fully mirrored in ``_mirror_state`` are replaced,
    so a partial or never-run mirror can never wipe local data.
    """
    mdb = _mongo_db(client)
    if mdb is None:
        return {"status": "NOT_CONFIGURED", "restored": {}}
    state = mdb[STATE_COLLECTION].find_one({"_id": STATE_ID}) or {}
    tables = state.get("tables") or {}
    if not tables:
        return {"status": "NO_MIRROR", "restored": {}}

    restored: Dict[str, int] = {}
    errors: Dict[str, str] = {}
    for table in tables:
        try:
            cols = _columns(conn, table)
            docs = list(mdb[table].find({}))
            rows = []
            for doc in docs:
                clean = {c: doc[c] for c in cols if c in doc}
                if clean:
                    rows.append(clean)
            with conn:
                conn.execute(f"DELETE FROM {table}")
                if rows:
                    names = list(rows[0].keys())
                    placeholders = ", ".join("?" for _ in names)
                    conn.executemany(
                        f"INSERT OR REPLACE INTO {table} ({', '.join(names)}) VALUES ({placeholders})",
                        [tuple(r.get(n) for n in names) for r in rows],
                    )
            restored[table] = len(rows)
        except Exception as exc:  # noqa: BLE001
            logger.error("Restore failed for table %s: %s", table, exc)
            errors[table] = str(exc)[:300]
    return {
        "status": "OK" if not errors else "PARTIAL",
        "restored": restored,
        "errors": errors,
        "source_synced_at": state.get("synced_at"),
    }


# ---------------------------------------------------------------------------
# Background loop
# ---------------------------------------------------------------------------

_loop_lock = threading.Lock()
_loop_started = False


def start_mirror_loop(interval_seconds: Optional[int] = None) -> bool:
    """Start the periodic mirror thread once. Returns True if started."""
    global _loop_started
    with _loop_lock:
        if _loop_started:
            return False
        interval = interval_seconds or int(os.environ.get("PCA_MONGO_MIRROR_INTERVAL_SECONDS", "60"))
        if interval <= 0:
            return False

        def _run() -> None:
            from clinical_core.db.database import get_connection

            while True:
                time.sleep(interval)
                conn = None
                try:
                    conn = get_connection()
                    mirror_sqlite_to_mongo(conn)
                except Exception as exc:  # noqa: BLE001
                    logger.warning("Periodic MongoDB mirror failed: %s", exc)
                finally:
                    if conn is not None:
                        conn.close()

        threading.Thread(target=_run, name="mongo-mirror", daemon=True).start()
        _loop_started = True
        return True
