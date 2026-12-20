"""Tests for the single-agent Nurse Rachel harness.

The harness composes Shield, Super-Cortex, the model backend, and Integrity
Core. These tests exercise the composition and its honest degradation with
each layer stubbed -- no network, no model, no PHI.
"""

from clinical_core.agent import harness, shield, super_cortex
from clinical_core.integrations import agent_engine, integrity_client


def _stub_integrity(monkeypatch):
    calls = []

    def fake_commit(**kwargs):
        calls.append(kwargs)
        return {
            "status": "COMMITTED",
            "authorized": True,
            "enforced": True,
            "agent_did": "did:integrity:test",
            "invocation_id": "inv-1",
        }

    monkeypatch.setattr(integrity_client, "commit_intent", fake_commit)
    return calls


def _offline_engine(monkeypatch):
    monkeypatch.setattr(agent_engine, "check_health", lambda: {"online": False})


def test_harness_is_one_agent_and_degrades_honestly(monkeypatch):
    monkeypatch.delenv("NURSE_RACHEL_MODEL_URL", raising=False)
    monkeypatch.setenv("PCA_ENV", "development")
    monkeypatch.setattr(
        shield,
        "evaluate",
        lambda **_: {"status": "NOT_CONFIGURED", "allowed": True, "action": "log_only"},
    )
    monkeypatch.setattr(super_cortex, "context_block", lambda *a, **k: {"status": "NOT_CONFIGURED"})
    _offline_engine(monkeypatch)
    _stub_integrity(monkeypatch)

    result = harness.ask("hello")

    assert result["agent"] == "Nurse Rachel"
    assert result["backend"] == harness.HARNESS_ID
    assert result["status"] == "NOT_CONFIGURED"
    assert result["layers"]["shield"]["status"] == "NOT_CONFIGURED"
    assert result["layers"]["super_cortex"]["status"] == "NOT_CONFIGURED"
    assert result["layers"]["integrity"]["status"] == "COMMITTED"
    assert result["backend"] == harness.HARNESS_ID


def test_shield_denial_stops_the_turn(monkeypatch):
    monkeypatch.setattr(
        shield,
        "evaluate",
        lambda **_: {"status": "OK", "allowed": False, "action": "deny", "reason": "OUT_OF_ZONE"},
    )
    called = {"model": False}

    def fake_model(*a, **k):
        called["model"] = True
        return {"status": "OK", "reply": "should not run"}

    monkeypatch.setattr(harness, "_model_ask", fake_model)
    _stub_integrity(monkeypatch)

    result = harness.ask("order a controlled substance")

    assert result["status"] == "DENIED"
    assert result["detail"] == "OUT_OF_ZONE"
    assert called["model"] is False


def test_super_cortex_memory_reaches_the_model(monkeypatch):
    monkeypatch.setattr(
        shield,
        "evaluate",
        lambda **_: {"status": "NOT_CONFIGURED", "allowed": True, "action": "log_only"},
    )
    monkeypatch.setattr(
        super_cortex,
        "context_block",
        lambda *a, **k: {
            "status": "OK",
            "context_markdown": "Client prefers morning visits.",
            "memories_count": 1,
        },
    )
    monkeypatch.setattr(super_cortex, "remember", lambda *a, **k: {"status": "OK", "memory_id": "m-1"})
    captured = {}

    def fake_model(message, context, **kwargs):
        captured["message"] = message
        captured["context"] = context
        return {"status": "OK", "reply": "Noted.", "backend": "local-model", "token_count": 12}

    monkeypatch.setattr(harness, "_model_ask", fake_model)
    calls = _stub_integrity(monkeypatch)

    result = harness.ask("When should we visit?", client_scope="c-arthur")

    assert result["status"] == "OK"
    assert "Client prefers morning visits." in captured["context"]
    assert calls[0]["intent_type"] == "agent.nurse_rachel.chat"
    assert calls[0]["intent_payload"]["client_scope"] == "c-arthur"
    assert calls[0]["token_count"] == 12
    assert result["layers"]["memory_write"]["memory_id"] == "m-1"
