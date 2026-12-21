"""BCC integrity client fails closed and durably queues un-evaluated intents."""

import httpx
import mongomock

from clinical_core.integrations import integrity_client as ic


class _Resp:
    def __init__(self, status_code, payload=None, text=""):
        self.status_code = status_code
        self._payload = payload or {}
        self.text = text

    def json(self):
        return self._payload


def _setup(tmp_path, monkeypatch, client):
    monkeypatch.setattr(ic, "KEY_DIR", tmp_path / "keys")
    monkeypatch.setattr(ic, "KEY_PATH", tmp_path / "keys" / "private_key.pem")
    monkeypatch.setattr(ic, "NONCE_PATH", tmp_path / "keys" / "nonce.txt")
    monkeypatch.setattr(ic, "_mongo_client_override", client)
    monkeypatch.setattr(ic, "_identity_cache", None)
    monkeypatch.setenv(ic.KEY_SECRET_ENV, "unit-test-secret")
    monkeypatch.setenv("MONGODB_DB_NAME", "pca_os_clinical")
    monkeypatch.setenv("PCA_ENV", "development")


def _unreachable(monkeypatch):
    def boom(*args, **kwargs):
        raise httpx.ConnectError("connection refused")

    monkeypatch.setattr(ic.httpx, "post", boom)


def _outbox(client):
    return client["pca_os_clinical"]["integrity_outbox"]


def test_unreachable_bcc_is_never_authorized_and_is_queued(tmp_path, monkeypatch):
    client = mongomock.MongoClient()
    _setup(tmp_path, monkeypatch, client)
    _unreachable(monkeypatch)

    outcome = ic.commit_intent(
        intent_type="clinical.test.write",
        intent_payload={"value": 1},
        rationale="unit test",
    )

    assert outcome["authorized"] is False
    assert outcome["status"] == "QUEUED_FOR_RETRY"
    assert outcome["queued_for_retry"] is True
    assert _outbox(client).count_documents({"status": "pending"}) == 1


def test_unreachable_without_outbox_reports_unreachable(tmp_path, monkeypatch):
    _setup(tmp_path, monkeypatch, client=None)
    monkeypatch.setattr(
        "clinical_core.db.mongodb.get_mongo_client", lambda: None
    )
    monkeypatch.delenv("MONGODB_URI", raising=False)
    _unreachable(monkeypatch)

    outcome = ic.commit_intent(
        intent_type="clinical.test.write",
        intent_payload={"value": 1},
        rationale="unit test",
    )

    assert outcome["authorized"] is False
    assert outcome["status"] == "BCC_UNREACHABLE"
    assert outcome["queued_for_retry"] is False


def test_queued_payload_keeps_the_original_signed_commitment(tmp_path, monkeypatch):
    client = mongomock.MongoClient()
    _setup(tmp_path, monkeypatch, client)
    _unreachable(monkeypatch)

    outcome = ic.commit_intent(
        intent_type="clinical.medication.adjust",
        intent_payload={"dose_mg": 2},
        rationale="physician order",
    )
    doc = _outbox(client).find_one({"_id": outcome["invocation_id"]})

    assert doc["status"] == "pending"
    assert doc["attempts"] == 0
    assert doc["intent_type"] == "clinical.medication.adjust"
    assert doc["payload"] == {"dose_mg": 2}
    assert doc["rationale"] == "physician order"
    assert doc["invocation_id"] == outcome["invocation_id"]
    assert doc["nonce"] == outcome["nonce"]
    assert doc["timestamp"] == outcome["timestamp_ms"]
    assert doc["agent_did"] == outcome["agent_did"]
    assert doc["signature"].startswith("0x")
    # The queued payload is exactly what was signed; retries must replay it.
    assert doc["signature"] == doc["wire_payload"]["signature"]
    assert doc["wire_payload"]["nonce"] == outcome["nonce"]


def test_flush_delivers_and_marks_the_document(tmp_path, monkeypatch):
    client = mongomock.MongoClient()
    _setup(tmp_path, monkeypatch, client)
    _unreachable(monkeypatch)
    outcome = ic.commit_intent(
        intent_type="clinical.test.write",
        intent_payload={"value": 1},
        rationale="unit test",
    )
    queued = _outbox(client).find_one({"_id": outcome["invocation_id"]})

    sent = []

    def accepted(url, json=None, timeout=None):
        sent.append(json)
        return _Resp(200, {"authorized": True, "enforced": True, "batch_index": 7})

    monkeypatch.setattr(ic.httpx, "post", accepted)

    summary = ic.flush_outbox()

    assert summary["status"] == "OK"
    assert summary["claimed"] == 1
    assert summary["delivered"] == 1
    assert summary["pending_remaining"] == 0
    doc = _outbox(client).find_one({"_id": outcome["invocation_id"]})
    assert doc["status"] == "delivered"
    assert doc["attempts"] == 1
    assert doc["authorized"] is True
    # Replayed verbatim: same nonce and signature, never re-signed.
    assert len(sent) == 1
    assert sent[0]["nonce"] == queued["nonce"]
    assert sent[0]["signature"] == queued["signature"]


def test_duplicate_flush_does_not_double_send(tmp_path, monkeypatch):
    client = mongomock.MongoClient()
    _setup(tmp_path, monkeypatch, client)
    _unreachable(monkeypatch)
    ic.commit_intent(
        intent_type="clinical.test.write",
        intent_payload={"value": 1},
        rationale="unit test",
    )

    sent = []

    def accepted(url, json=None, timeout=None):
        sent.append(json)
        return _Resp(200, {"authorized": True})

    monkeypatch.setattr(ic.httpx, "post", accepted)

    first = ic.flush_outbox()
    second = ic.flush_outbox()

    assert first["delivered"] == 1
    assert second["claimed"] == 0
    assert len(sent) == 1


def test_retry_after_failure_reuses_the_original_signature(tmp_path, monkeypatch):
    client = mongomock.MongoClient()
    _setup(tmp_path, monkeypatch, client)
    _unreachable(monkeypatch)
    outcome = ic.commit_intent(
        intent_type="clinical.test.write",
        intent_payload={"value": 1},
        rationale="unit test",
    )
    queued = _outbox(client).find_one({"_id": outcome["invocation_id"]})

    # First flush still cannot reach the middleware: it goes back to pending.
    first = ic.flush_outbox()
    assert first["retried"] == 1
    doc = _outbox(client).find_one({"_id": outcome["invocation_id"]})
    assert doc["status"] == "pending"
    assert doc["attempts"] == 1

    sent = []

    def accepted(url, json=None, timeout=None):
        sent.append(json)
        return _Resp(200, {"authorized": True})

    monkeypatch.setattr(ic.httpx, "post", accepted)
    second = ic.flush_outbox()

    assert second["delivered"] == 1
    doc = _outbox(client).find_one({"_id": outcome["invocation_id"]})
    assert doc["status"] == "delivered"
    assert doc["attempts"] == 2
    assert sent[0]["nonce"] == queued["nonce"]
    assert sent[0]["signature"] == queued["signature"]


def test_flush_marks_failed_when_attempts_are_exhausted(tmp_path, monkeypatch):
    client = mongomock.MongoClient()
    _setup(tmp_path, monkeypatch, client)
    _unreachable(monkeypatch)
    outcome = ic.commit_intent(
        intent_type="clinical.test.write",
        intent_payload={"value": 1},
        rationale="unit test",
    )
    monkeypatch.setattr(ic, "OUTBOX_MAX_ATTEMPTS", 1)

    summary = ic.flush_outbox()

    assert summary["failed"] == 1
    doc = _outbox(client).find_one({"_id": outcome["invocation_id"]})
    assert doc["status"] == "failed"
    assert doc["attempts"] == 1
    assert "connection refused" in doc["last_error"]

