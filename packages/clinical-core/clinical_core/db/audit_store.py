"""Durable audit-log persistence.

HIPAA §164.312(b) audit controls must survive an instance or disk loss.
MongoDB Atlas is the durable copy; the local SQLite ``audit_logs`` table is
kept for offline kiosks and immediate local queries. Writes never fail
silently: each backend's outcome is returned and failures are logged.
"""

from __future__ import annotations

import logging
import sqlite3
from typing import Any, Dict, Optional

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


def persist_audit(
    entry: Dict[str, Any],
    db: Optional[sqlite3.Connection] = None,
    mdb: Any = None,
) -> Dict[str, bool]:
    """Write an audit entry to MongoDB and/or SQLite, reporting each outcome."""
    doc = {k: entry.get(k) for k in _AUDIT_COLUMNS}
    result = {"mongodb": False, "sqlite": False}

    if mdb is None and is_mongo_available():
        mdb = get_mongo_db()
    if mdb is not None:
        try:
            mdb["audit_logs"].insert_one(dict(doc))
            result["mongodb"] = True
        except Exception as exc:  # noqa: BLE001
            logger.error("MongoDB audit write failed: %s", exc)

    if db is not None:
        try:
            db.execute(
                f"INSERT INTO audit_logs ({', '.join(_AUDIT_COLUMNS)}) "
                f"VALUES ({', '.join('?' for _ in _AUDIT_COLUMNS)})",
                tuple(doc[c] for c in _AUDIT_COLUMNS),
            )
            db.commit()
            result["sqlite"] = True
        except Exception as exc:  # noqa: BLE001
            logger.error("SQLite audit write failed: %s", exc)

    if not any(result.values()):
        logger.error("Audit entry was not persisted to any backend: %s", doc.get("id"))
    return result
