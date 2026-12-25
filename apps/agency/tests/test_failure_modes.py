"""Failure injection: every external boundary must degrade honestly.

Covers the four pilot-critical failure modes:

1. MongoDB unavailable  -> mirror reports NOT_CONFIGURED, the user store
   falls back to SQLite, and audit entries still land in SQLite.
2. BCC (Integrity middleware) unreachable -> ``commit_intent`` is never
   authorized and the signed intent is queued in the durable outbox.
3. Model unavailable -> the harness reports NOT_CONFIGURED/UNAVAILABLE and
   never fabricates a reply.
4. Shield unavailable in production -> fail closed (DENIED), the model is
   never called.

No network, no real Atlas, no real model: every boundary is stubbed.
"""

import sqlite3
import urllib.error

import httpx
import mongomock

from clinical_core.agent import harness, shield, super_cortex
from clinical_core.db import audit_store, mirror, user_store
from clinical_core.integrations import agent_engine, integrity_client as ic


# ---------------------------------------------------------------------------
# 1. MongoDB unavailable
# ---------------------------------------------------------------------------


def _no_mongo(monkeypatch):
    """Make every MongoDB entry point behave as if MONGODB_URI is unset."""
    monkeypatch.setattr("clinical_core.db.mongodb.get_mongo_client", lambda: None)
    monkeypatch.delenv("MONGODB_URI", raising=False)


def _sqlite_with_clients() -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.execute("CREATE TABLE clients (id TEXT PRIMARY KEY, name TEXT)")
    conn.execute("INSERT INTO clients VALUES ('c-1', 'Arthur')")
    conn.commit()
    return conn


def _audit_entry(event_id: str = "aud-failure-1") -> dict:
    return {
        "id": event_id,
        "timestamp": "2026-12-20T12:00:00+00:00",
        "actor": "RN Supervisor",
        "action": "API_POST_EVV",
        "resource_type": "EVV",
        "resource_id": "SH-1",
        "details_json": "{}",
        "ip_address": "127.0.0.1",
    }


def test_mirror_reports_not_configured_without_mongodb(monkeypatch):
    _no_mongo(monkeypatch)
    conn = _sqlite_with_clients()

    result = mirror.mirror_sqlite_to_mongo(conn)

    assert result["status"] == "NOT_CONFIGURED"
    assert result["mirrored"] == {}


def test_user_store_falls_back_to_sqlite_without_mongodb(monkeypatch):
    _no_mongo(monkeypatch)
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row  # mirrors database.get_connection()

    created = user_store.find_or_create_oauth_user("rn@example.com", "RN Fallback", db=conn)

    assert created["email"] == "rn@example.com"
    assert created["role"] == "ADMIN"  # first identity bootstraps admin
    assert user_store.count_users(db=conn) == 1
    assert user_store.find_by_email("RN@EXAMPLE.COM", conn)["id"] == created["id"]


def test_audit_still_writes_sqlite_without_mongodb(monkeypatch):
    monkeypatch.setattr(audit_store, "is_mongo_available", lambda: False)
    conn = sqlite3.connect(":memory:")
    conn.execute(
        """
        CREATE TABLE audit_logs (
            id TEXT, timestamp TEXT, actor TEXT, action TEXT, resource_type TEXT,
            resource_id TEXT, details_json TEXT, ip_address TEXT
        )
        """
    )

    result = audit_store.persist_audit(_audit_entry(), conn)

    assert result == {"mongodb": False, "sqlite": True}
    assert conn.execute("SELECT action FROM audit_logs").fetchone()[0] == "API_POST_EVV"


# ---------------------------------------------------------------------------
# 2. BCC unreachable
# ---------------------------------------------------------------------------


def _integrity_setup(tmp_path, monkeypatch, client):
    """Isolate key material, nonce state and the Mongo override per test."""
    monkeypatch.setattr(ic, "KEY_DIR", tmp_path / "keys")
    monkeypatch.setattr(ic, "KEY_PATH", tmp_path / "keys" / "private_key.pem")
    monkeypatch.setattr(ic, "NONCE_PATH", tmp_path / "keys" / "nonce.txt")
    monkeypatch.setattr(ic, "_mongo_client_override", client)
    monkeypatch.setattr(ic, "_identity_cache", None)
    monkeypatch.setenv(ic.KEY_SECRET_ENV, "unit-test-secret")
    monkeypatch.setenv("MONGODB_DB_NAME", "failure_modes_test")
    monkeypatch.setenv("PCA_ENV", "development")


def _bcc_unreachable(monkeypatch):
    def boom(*args, **kwargs):
        raise httpx.ConnectError("connection refused")

    monkeypatch.setattr(ic.httpx, "post", boom)


def test_bcc_unreachable_is_never_authorized_and_is_queued(tmp_path, monkeypatch):
    client = mongomock.MongoClient()
    _integrity_setup(tmp_path, monkeypatch, client)
    _bcc_unreachable(monkeypatch)

    outcome = ic.commit_intent(
        intent_type="agent.nurse_rachel.chat",
        intent_payload={"turn": 1},
        rationale="failure injection",
    )

    assert outcome["authorized"] is False
    assert outcome["enforced"] is False
    assert outcome["status"] == "QUEUED_FOR_RETRY"
    assert outcome["queued_for_retry"] is True

    queued = client["failure_modes_test"]["integrity_outbox"].find_one(
        {"_id": outcome["invocation_id"]}
    )
    assert queued["status"] == "pending"
    assert queued["wire_payload"]["signature"].startswith("0x")
    assert queued["wire_payload"]["nonce"] == outcome["nonce"]


def test_bcc_unreachable_without_outbox_stays_unauthorized(tmp_path, monkeypatch):
    _integrity_setup(tmp_path, monkeypatch, client=None)
    monkeypatch.setattr("clinical_core.db.mongodb.get_mongo_client", lambda: None)
    _bcc_unreachable(monkeypatch)

    outcome = ic.commit_intent(
        intent_type="agent.nurse_rachel.chat",
        intent_payload={"turn": 2},
        rationale="failure injection",
    )

    assert outcome["authorized"] is False
    assert outcome["status"] == "BCC_UNREACHABLE"
    assert outcome["queued_for_retry"] is False


# ---------------------------------------------------------------------------
# 3. Model unavailable
# ---------------------------------------------------------------------------


def _allow_shield(monkeypatch):
    monkeypatch.setattr(
        shield,
        "evaluate",
        lambda **_: {"status": "NOT_CONFIGURED", "allowed": True, "action": "log_only"},
    )


def _no_memory(monkeypatch):
    monkeypatch.setattr(super_cortex, "context_block", lambda *a, **k: {"status": "NOT_CONFIGURED"})
    monkeypatch.setattr(super_cortex, "remember", lambda *a, **k: {"status": "NOT_CONFIGURED"})


def _stub_integrity_commit(monkeypatch):
    monkeypatch.setattr(
        ic,
        "commit_intent",
        lambda **_: {
            "status": "COMMITTED",
            "authorized": True,
            "enforced": True,
            "agent_did": "did:integrity:test",
            "invocation_id": "inv-1",
        },
    )


def test_model_unavailable_returns_honest_status_without_a_reply(monkeypatch):
    monkeypatch.delenv("NURSE_RACHEL_MODEL_URL", raising=False)
    monkeypatch.setattr(agent_engine, "check_health", lambda: {"online": False})
    _allow_shield(monkeypatch)
    _no_memory(monkeypatch)
    _stub_integrity_commit(monkeypatch)

    result = harness.ask("what is the care plan?")

    assert result["status"] == "NOT_CONFIGURED"
    assert not result.get("reply")
    assert result["layers"]["model"]["status"] == "NOT_CONFIGURED"


def test_harness_propagates_agent_engine_unavailable(monkeypatch):
    # Fallback defaults on since #99; with it off the engine's own failure
    # status is what the turn must report.
    monkeypatch.setenv("NURSE_RACHEL_HARNESS_FALLBACK", "0")
    monkeypatch.setattr(agent_engine, "check_health", lambda: {"online": True})
    monkeypatch.setattr(
        agent_engine,
        "ask",
        lambda *a, **k: {"status": "UNAVAILABLE", "backend": "agent_engine", "detail": "connection refused"},
    )
    _allow_shield(monkeypatch)
    _no_memory(monkeypatch)
    _stub_integrity_commit(monkeypatch)

    result = harness.ask("summarize the last visit")

    assert result["status"] == "UNAVAILABLE"
    assert not result.get("reply")
    assert result["layers"]["model"]["status"] == "UNAVAILABLE"


def test_agent_engine_offline_is_reported_not_faked(monkeypatch):
    def offline(*args, **kwargs):
        raise urllib.error.URLError("connection refused")

    monkeypatch.setattr(agent_engine.urllib.request, "urlopen", offline)

    result = agent_engine.ask("hello")

    assert result["status"] == "UNAVAILABLE"
    assert "reply" not in result
    assert "connection refused" in result["detail"]


# ---------------------------------------------------------------------------
# 4. Shield unavailable in production
# ---------------------------------------------------------------------------


def test_shield_unavailable_in_production_fails_closed(monkeypatch):
    monkeypatch.setenv("PCA_ENV", "production")
    monkeypatch.delenv("SHIELD_REQUIRED", raising=False)
    monkeypatch.delenv("SHIELD_URL", raising=False)
    monkeypatch.setattr(shield, "is_configured", lambda: False)
    monkeypatch.setattr(shield, "_native_evaluate", lambda **_: None)
    called = {"model": False}

    def fake_model(*args, **kwargs):
        called["model"] = True
        return {"status": "OK", "reply": "fabricated"}

    monkeypatch.setattr(harness, "_model_ask", fake_model)
    _stub_integrity_commit(monkeypatch)

    result = harness.ask("record a visit")

    assert result["status"] == "DENIED"
    assert result["layers"]["shield"]["allowed"] is False
    assert result["layers"]["shield"]["fail_closed"] is True
    assert called["model"] is False
    assert not result.get("reply")
