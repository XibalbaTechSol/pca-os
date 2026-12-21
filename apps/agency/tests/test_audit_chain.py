"""Tamper-evident audit chain: linking, verification, edit/delete detection."""

import json
import sqlite3
import threading

import mongomock
import pytest

from clinical_core.db.audit_store import (
    GENESIS_HASH,
    persist_audit,
    verify_audit_chain,
)


def _entry(event_id: str) -> dict:
    return {
        "id": event_id,
        "timestamp": f"2026-12-20T12:00:0{event_id[-1]}+00:00",
        "actor": "RN Supervisor",
        "action": "API_POST_EVV",
        "resource_type": "EVV",
        "resource_id": "SH-1",
        "details_json": json.dumps({"event": event_id}),
        "ip_address": "127.0.0.1",
    }


def _sqlite_with_audit_table(path: str = ":memory:", check_same_thread: bool = True) -> sqlite3.Connection:
    conn = sqlite3.connect(path, check_same_thread=check_same_thread)
    conn.execute(
        """
        CREATE TABLE audit_logs (
            id TEXT, timestamp TEXT, actor TEXT, action TEXT, resource_type TEXT,
            resource_id TEXT, details_json TEXT, ip_address TEXT
        )
        """
    )
    return conn


def _mongo():
    return mongomock.MongoClient()["pca_os_clinical"]


def test_entries_are_chained_in_both_backends():
    mdb = _mongo()
    conn = _sqlite_with_audit_table()

    for i in range(1, 4):
        assert persist_audit(_entry(f"aud-{i}"), conn, mdb) == {"mongodb": True, "sqlite": True}

    mongo_docs = list(mdb["audit_logs"].find({}, {"_id": 0}).sort("seq", 1))
    assert [d["seq"] for d in mongo_docs] == [1, 2, 3]
    assert mongo_docs[0]["prev_hash"] == GENESIS_HASH
    for prev, cur in zip(mongo_docs, mongo_docs[1:]):
        assert cur["prev_hash"] == prev["entry_hash"]

    sqlite_rows = [
        dict(zip([c[0] for c in conn.execute("SELECT * FROM audit_logs").description], r))
        for r in conn.execute("SELECT * FROM audit_logs ORDER BY seq ASC")
    ]
    assert [r["seq"] for r in sqlite_rows] == [1, 2, 3]
    assert sqlite_rows[1]["prev_hash"] == sqlite_rows[0]["entry_hash"]

    report = verify_audit_chain(db=conn, mdb=mdb)
    assert report["valid"], report
    assert report["backends"]["mongodb"]["entries_checked"] == 3
    assert report["backends"]["sqlite"]["entries_checked"] == 3


def test_edited_entry_is_detected():
    mdb = _mongo()
    for i in range(1, 4):
        persist_audit(_entry(f"aud-{i}"), None, mdb)

    mdb["audit_logs"].update_one({"seq": 2}, {"$set": {"details_json": json.dumps({"tampered": True})}})

    report = verify_audit_chain(mdb=mdb)
    assert not report["valid"]
    errors = " ".join(report["backends"]["mongodb"]["errors"])
    assert "entry_hash mismatch" in errors


def test_deleted_middle_entry_is_detected():
    mdb = _mongo()
    for i in range(1, 4):
        persist_audit(_entry(f"aud-{i}"), None, mdb)

    mdb["audit_logs"].delete_one({"seq": 2})

    report = verify_audit_chain(mdb=mdb)
    assert not report["valid"]
    errors = " ".join(report["backends"]["mongodb"]["errors"])
    assert "sequence break" in errors


def test_truncated_tail_is_detected():
    mdb = _mongo()
    for i in range(1, 4):
        persist_audit(_entry(f"aud-{i}"), None, mdb)

    mdb["audit_logs"].delete_one({"seq": 3})

    report = verify_audit_chain(mdb=mdb)
    assert not report["valid"]
    errors = " ".join(report["backends"]["mongodb"]["errors"])
    assert "chain length mismatch" in errors


def test_sqlite_edit_and_delete_are_detected():
    conn = _sqlite_with_audit_table()
    for i in range(1, 4):
        persist_audit(_entry(f"aud-{i}"), conn)

    conn.execute("UPDATE audit_logs SET actor = 'Someone Else' WHERE seq = 2")
    conn.commit()
    report = verify_audit_chain(db=conn)
    assert not report["valid"]
    assert "entry_hash mismatch" in " ".join(report["backends"]["sqlite"]["errors"])

    conn.execute("DELETE FROM audit_logs WHERE seq = 3")
    conn.commit()
    report = verify_audit_chain(db=conn)
    assert not report["valid"]


def test_legacy_unchained_rows_do_not_break_verification():
    conn = _sqlite_with_audit_table()
    conn.execute(
        "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json, ip_address) "
        "VALUES ('legacy-1', '2026-01-01T00:00:00+00:00', 'old', 'LEGACY', 'API', 'x', '{}', '127.0.0.1')"
    )
    conn.commit()
    persist_audit(_entry("aud-1"), conn)

    report = verify_audit_chain(db=conn)
    assert report["valid"], report
    assert report["backends"]["sqlite"]["legacy_entries"] == 1
    assert report["backends"]["sqlite"]["entries_checked"] == 1


def test_concurrent_sqlite_writers_do_not_fork_the_chain(tmp_path):
    db_path = str(tmp_path / "concurrent.db")
    setup = _sqlite_with_audit_table(db_path)
    setup.close()
    write_errors: list[str] = []

    def worker(worker_id: int) -> None:
        conn = sqlite3.connect(db_path, timeout=60)
        try:
            for i in range(5):
                entry = _entry(f"w{worker_id}-{i}")
                # A loaded machine can exhaust SQLite's busy timeout; retrying
                # a rejected write is safe (the transaction rolled back) and
                # keeps the test about chain integrity, not lock timing.
                for _attempt in range(10):
                    if persist_audit(entry, conn)["sqlite"]:
                        break
                else:
                    write_errors.append(f"{worker_id}-{i}")
        finally:
            conn.close()

    threads = [threading.Thread(target=worker, args=(n,)) for n in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert not write_errors
    conn = sqlite3.connect(db_path)
    report = verify_audit_chain(db=conn)
    conn.close()
    assert report["valid"], report
    assert report["backends"]["sqlite"]["entries_checked"] == 20


def _jwt(role: str) -> str:
    import datetime

    from clinical_core.api.routers import auth as auth_router

    exp = int(datetime.datetime.now(datetime.timezone.utc).timestamp()) + 600
    return auth_router._sign_token(
        {"sub": "usr-test", "email": f"{role.lower()}@example.com", "role": role, "exp": exp}
    )


def test_verify_endpoint_is_admin_gated(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient

    from clinical_core.api.server import app
    from clinical_core.db.database import init_db

    db_path = str(tmp_path / "audit_api.db")
    monkeypatch.setenv("NURSE_RACHEL_DB_PATH", db_path)
    monkeypatch.setenv("PCA_REQUIRE_AUTH", "true")
    # Keep the endpoint test offline: SQLite is the backend under test here.
    monkeypatch.setattr("clinical_core.db.audit_store.is_mongo_available", lambda: False)
    init_db(db_path)
    with TestClient(app) as tc:
        assert tc.get("/api/system/audit-logs/verify").status_code == 401
        assert tc.get(
            "/api/system/audit-logs/verify", headers={"Authorization": f"Bearer {_jwt('PCW')}"}
        ).status_code == 403
        ok = tc.get("/api/system/audit-logs/verify", headers={"Authorization": f"Bearer {_jwt('ADMIN')}"})
        assert ok.status_code == 200, ok.text
        assert "backends" in ok.json()

