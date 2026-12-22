"""Unit tests for the PHI-safe Super-Cortex OTLP emitter."""

from __future__ import annotations

import json
import unittest
from unittest import mock

from clinical_core.integrations import cortex_telemetry


class _FakeResponse:
    status = 200

    def __enter__(self) -> "_FakeResponse":
        return self

    def __exit__(self, *exc: object) -> bool:
        return False


class CortexTelemetryTests(unittest.TestCase):
    def setUp(self) -> None:
        patcher = mock.patch.dict(
            "os.environ",
            {
                "XIBALBA_CORTEX_URL": "https://cortex.example.test",
                "XIBALBA_CORTEX_TOKEN": "sc_live_test",
                "XIBALBA_CORTEX_SCOPE": "nurse-rachel",
            },
            clear=False,
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def _capture(self) -> tuple[list, mock.Mock]:
        captured: list = []

        def fake_urlopen(request, timeout=0):
            captured.append(request)
            return _FakeResponse()

        return captured, mock.patch.object(cortex_telemetry.urllib.request, "urlopen", fake_urlopen)

    def test_disabled_without_url(self) -> None:
        with mock.patch.dict("os.environ", {"XIBALBA_CORTEX_URL": ""}):
            self.assertFalse(cortex_telemetry.emit_cortex_log("hello"))

    def test_bcc_commitment_is_phi_free_envelope(self) -> None:
        captured, patcher = self._capture()
        with patcher:
            ok = cortex_telemetry.emit_bcc_commitment(
                {
                    "protocol": "integrity-bcc/v3",
                    "agent_did": "did:integrity:abc",
                    "intent_type": "clinical.evv.clock_in",
                    "intended_state_hash": "0x" + "a" * 64,
                    "invocation_id": "inv-1",
                    "nonce": 7,
                    "timestamp_ms": 1700000000000,
                    "authorized": True,
                    "enforced": True,
                    "status": "COMMITTED",
                    "reason": None,
                    # The two fields that can carry PHI: must never be exported.
                    "intent_payload": {"member_name": "Jane Doe", "diagnosis": "F00"},
                    "rationale": "Jane Doe at 123 Main St",
                }
            )
        self.assertTrue(ok)
        self.assertEqual(len(captured), 1)
        request = captured[0]
        self.assertEqual(request.full_url, "https://cortex.example.test/v1/logs")
        self.assertEqual(request.get_header("Authorization"), "Bearer sc_live_test")
        body = json.loads(request.data.decode("utf-8"))
        resource_logs = body["resourceLogs"]
        resource_attrs = {a["key"]: a["value"] for a in resource_logs[0]["resource"]["attributes"]}
        self.assertEqual(resource_attrs["service.name"]["stringValue"], "nurse-rachel")
        self.assertEqual(resource_attrs["cortex.scope"]["stringValue"], "nurse-rachel")
        record = resource_logs[0]["scopeLogs"][0]["logRecords"][0]
        attrs = {a["key"]: a["value"] for a in record["attributes"]}
        self.assertEqual(attrs["bcc.intent_type"]["stringValue"], "clinical.evv.clock_in")
        self.assertEqual(attrs["bcc.status"]["stringValue"], "COMMITTED")
        self.assertTrue(attrs["bcc.authorized"]["boolValue"])
        serialized = json.dumps(body)
        self.assertNotIn("Jane Doe", serialized)
        self.assertNotIn("member_name", serialized)
        self.assertNotIn("intent_payload", serialized)
        self.assertNotIn("rationale", serialized)

    def test_shield_decision_exports_receipt_and_reward(self) -> None:
        captured, patcher = self._capture()
        with patcher:
            ok = cortex_telemetry.emit_shield_decision(
                event_class="clinical.claim",
                effect="DENY",
                allowed=False,
                reason_code="WI-DHS-107.112(4)",
                control_id="inpatient_hospital_billing_hold",
                severity="critical",
                pack_hash="sha256:pack",
                receipt_hash="sha256:receipt",
                ais_score_1000=812.5,
                obligations=["HALT_EXECUTION", "NOTIFY_SUPERVISING_RN"],
            )
        self.assertTrue(ok)
        body = json.loads(captured[0].data.decode("utf-8"))
        record = body["resourceLogs"][0]["scopeLogs"][0]["logRecords"][0]
        attrs = {a["key"]: a["value"] for a in record["attributes"]}
        self.assertEqual(attrs["telemetry.kind"]["stringValue"], "shield_decision")
        self.assertEqual(attrs["shield.effect"]["stringValue"], "DENY")
        self.assertFalse(attrs["shield.allowed"]["boolValue"])
        self.assertEqual(attrs["shield.receipt_hash"]["stringValue"], "sha256:receipt")
        self.assertEqual(attrs["shield.ais_score_1000"]["doubleValue"], 812.5)
        self.assertEqual(
            attrs["shield.obligations"]["stringValue"],
            "HALT_EXECUTION,NOTIFY_SUPERVISING_RN",
        )

    def test_delivery_failure_never_raises(self) -> None:
        with mock.patch.object(
            cortex_telemetry.urllib.request, "urlopen", side_effect=OSError("unreachable")
        ):
            self.assertFalse(cortex_telemetry.emit_cortex_log("hello"))


if __name__ == "__main__":
    unittest.main()
