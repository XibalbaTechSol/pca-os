"""The OpenUI chat must route to the harness whenever a real backend exists.

Regression for chat falling back to the synthesizer while the Nurse Rachel
Agent Engine was running: the router used to check ``model_config()`` only,
which is False when inference comes from the agent engine.
"""

from __future__ import annotations

import pytest

from clinical_core.agent import harness


def test_agent_engine_alone_routes_to_the_harness(monkeypatch) -> None:
    monkeypatch.setattr(
        harness,
        "inference_status",
        lambda: {"configured": True, "agent_engine_online": True, "provider": None},
    )
    monkeypatch.setattr(harness, "model_config", lambda: {"configured": False})
    assert harness.inference_available() is True


def test_no_backend_stays_on_the_synthesizer(monkeypatch) -> None:
    monkeypatch.setattr(
        harness,
        "inference_status",
        lambda: {"configured": False, "agent_engine_online": False, "provider": None},
    )
    assert harness.inference_available() is False


def test_explicit_harness_request_always_routes(monkeypatch) -> None:
    monkeypatch.setattr(
        harness,
        "inference_status",
        lambda: {"configured": False, "agent_engine_online": False, "provider": None},
    )
    assert harness.inference_available(True) is True


def test_model_ask_falls_back_when_the_engine_fails(monkeypatch) -> None:
    """An online-but-slow engine must not turn into a failed turn."""
    monkeypatch.setenv("NURSE_RACHEL_HARNESS_FALLBACK", "1")
    monkeypatch.setattr(harness.agent_engine, "check_health", lambda: {"online": True})
    monkeypatch.setattr(
        harness.agent_engine, "ask", lambda *a, **k: {"status": "TIMEOUT", "backend": "agent_engine"}
    )
    seen = {}

    def fake_direct(message, context, *, timeout, history=None):
        seen["timeout"] = timeout
        return {"status": "OK", "reply": "direct answer", "backend": "local-model"}

    monkeypatch.setattr(harness, "_openai_compatible_ask", fake_direct)
    res = harness._model_ask("hi", "", session_id=None, user_id=None, timeout=30)
    assert res["reply"] == "direct answer"
    assert 0 < seen["timeout"] <= 30


def test_model_ask_keeps_a_good_engine_answer(monkeypatch) -> None:
    monkeypatch.setattr(harness.agent_engine, "check_health", lambda: {"online": True})
    monkeypatch.setattr(
        harness.agent_engine,
        "ask",
        lambda *a, **k: {"status": "OK", "reply": "engine answer", "backend": "agent_engine"},
    )
    monkeypatch.setattr(
        harness, "_openai_compatible_ask", lambda *a, **k: pytest.fail("must not fall back")
    )
    assert harness._model_ask("hi", "", session_id=None, user_id=None, timeout=30)["reply"] == "engine answer"


def test_model_ask_reports_the_engine_failure_when_no_time_is_left(monkeypatch) -> None:
    monkeypatch.setattr(harness.agent_engine, "check_health", lambda: {"online": True})
    monkeypatch.setattr(
        harness.agent_engine, "ask", lambda *a, **k: {"status": "TIMEOUT", "backend": "agent_engine"}
    )
    monkeypatch.setattr(
        harness, "_openai_compatible_ask", lambda *a, **k: pytest.fail("no time left to retry")
    )
    assert harness._model_ask("hi", "", session_id=None, user_id=None, timeout=4)["status"] == "TIMEOUT"


def test_fallback_can_be_turned_off(monkeypatch) -> None:
    """NURSE_RACHEL_HARNESS_FALLBACK=0 keeps the engine's honest failure."""
    monkeypatch.setenv("NURSE_RACHEL_HARNESS_FALLBACK", "0")
    monkeypatch.setattr(harness.agent_engine, "check_health", lambda: {"online": True})
    monkeypatch.setattr(
        harness.agent_engine, "ask", lambda *a, **k: {"status": "TIMEOUT", "backend": "agent_engine"}
    )
    monkeypatch.setattr(
        harness, "_openai_compatible_ask", lambda *a, **k: pytest.fail("fallback is off")
    )
    assert harness._model_ask("hi", "", session_id=None, user_id=None, timeout=30)["status"] == "TIMEOUT"


def test_clean_history_keeps_nonce_turns() -> None:
    hist = harness._clean_history([
        {"role": "user", "content": "Nonce test: BANANA"},
        {"role": "assistant", "content": "ok"},
        {"role": "system", "content": "drop"},
        {"role": "user", "content": ""},
    ])
    assert hist == [
        {"role": "user", "content": "Nonce test: BANANA"},
        {"role": "assistant", "content": "ok"},
    ]
