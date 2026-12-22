"""The OpenUI chat must route to the harness whenever a real backend exists.

Regression for chat falling back to the synthesizer while the Nurse Rachel
Agent Engine was running: the router used to check ``model_config()`` only,
which is False when inference comes from the agent engine.
"""

from __future__ import annotations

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
