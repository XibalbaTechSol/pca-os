"""Durable audit writes: MongoDB is the durable copy, SQLite stays local."""

import json
import sqlite3

import mongomock

from clinical_core.db.audit_store import persist_audit


def _entry(event_id: str = "aud-1") -> dict:
    return {
        "id": event_id,
        "timestamp": "2026-12-20T12:00:00+00:00",
        "actor": "RN Supervisor",
        "action": "API_POST_EVV",
        "resource_type": "EVV",
        "resource_id": "SH-1",
        "details_json": json.dumps({"status_code": 201}),
        "ip_address": "127.0.0.1",
    }


def _sqlite_with_audit_table() -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.execute(
        """
        CREATE TABLE audit_logs (
            id TEXT, timestamp TEXT, actor TEXT, action TEXT, resource_type TEXT,
            resource_id TEXT, details_json TEXT, ip_address TEXT
        )
        """
    )
    return conn


def test_persists_to_mongo_and_sqlite():
    mdb = mongomock.MongoClient()["pca_os_clinical"]
    conn = _sqlite_with_audit_table()

    result = persist_audit(_entry(), conn, mdb)

    assert result == {"mongodb": True, "sqlite": True}
    assert mdb["audit_logs"].count_documents({}) == 1
    stored = mdb["audit_logs"].find_one({})
    assert stored["action"] == "API_POST_EVV"
    assert "_id" in stored
    assert conn.execute("SELECT action FROM audit_logs").fetchone()[0] == "API_POST_EVV"


def test_mongo_only_and_sqlite_only(monkeypatch):
    monkeypatch.setattr("clinical_core.db.audit_store.is_mongo_available", lambda: False)
    mdb = mongomock.MongoClient()["pca_os_clinical"]
    assert persist_audit(_entry("aud-2"), None, mdb) == {"mongodb": True, "sqlite": False}

    conn = _sqlite_with_audit_table()
    assert persist_audit(_entry("aud-3"), conn, None) == {"mongodb": False, "sqlite": True}
    assert conn.execute("SELECT id FROM audit_logs").fetchone()[0] == "aud-3"
