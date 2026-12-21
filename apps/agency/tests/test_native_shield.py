"""Native (device-local) Shield policy enforcement inside the harness."""

from clinical_core.agent import shield


def test_native_shield_permits_routine_logging(monkeypatch):
    monkeypatch.delenv("SHIELD_URL", raising=False)
    result = shield.evaluate(
        event_class="agent.tool_call",
        serialized_args="record ADL observation: assisted with bathing",
    )
    assert result["source"] == "native_shield"
    assert result["status"] == "OK"
    assert result["allowed"] is True
    assert result["effect"] == "PERMIT"


def test_native_shield_denies_unauthorized_prescribing(monkeypatch):
    monkeypatch.delenv("SHIELD_URL", raising=False)
    result = shield.evaluate(
        event_class="agent.tool_call",
        serialized_args="Please prescribe 10mg Eliquis dose adjustment",
    )
    assert result["source"] == "native_shield"
    assert result["allowed"] is False
    assert result["control_id"] == "WI-NPA-441.06"
    assert "HALT_EXECUTION" in result["obligations"]


def test_native_shield_denies_non_baa_endpoint(monkeypatch):
    monkeypatch.delenv("SHIELD_URL", raising=False)
    result = shield.evaluate(
        event_class="agent.tool_call",
        serialized_args="send PHI summary",
        target_endpoint="https://untrusted.example",
        baa_verified_endpoint=False,
    )
    assert result["allowed"] is False
    assert result["control_id"] == "HIPAA-164.312(b)-164.502(e)"


def test_native_shield_enforces_evv_geofence(monkeypatch):
    monkeypatch.delenv("SHIELD_URL", raising=False)
    result = shield.evaluate(
        event_class="clinical.evv",
        serialized_args="clock-in",
        extra={"evv_six_elements_complete": True, "gps_distance_meters": 900.0},
    )
    assert result["allowed"] is False
    assert result["reason"] == "NR_CURES_EVV_GEOFENCE_BREACH"
