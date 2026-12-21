"""Durable agent key custody: Mongo-encrypted material survives restarts."""

import mongomock
import pytest

from clinical_core.integrations import integrity_client as ic


def _setup(tmp_path, monkeypatch, client=None):
    monkeypatch.setattr(ic, "KEY_DIR", tmp_path / "keys")
    monkeypatch.setattr(ic, "KEY_PATH", tmp_path / "keys" / "private_key.pem")
    monkeypatch.setattr(ic, "NONCE_PATH", tmp_path / "keys" / "nonce.txt")
    monkeypatch.setattr(ic, "_mongo_client_override", client)
    monkeypatch.setattr(ic, "_identity_cache", None)
    monkeypatch.setenv(ic.KEY_SECRET_ENV, "unit-test-secret")
    monkeypatch.setenv("MONGODB_DB_NAME", "pca_os_clinical")


def test_key_survives_restart_without_local_file(tmp_path, monkeypatch):
    client = mongomock.MongoClient()
    _setup(tmp_path, monkeypatch, client)
    monkeypatch.setenv("PCA_ENV", "production")

    _, did1, pub1 = ic._load_or_create_identity()
    assert not (tmp_path / "keys" / "private_key.pem").exists()

    # Simulated restart: no in-memory cache, no local PEM.
    monkeypatch.setattr(ic, "_identity_cache", None)
    _, did2, pub2 = ic._load_or_create_identity()

    assert did1 == did2
    assert pub1 == pub2
    doc = client["pca_os_clinical"]["agent_identities"].find_one({"_id": "nurse-rachel"})
    assert doc["enc"] == "AES-256-GCM"
    assert "BEGIN PRIVATE KEY" not in doc["private_key_enc"]


def test_two_booters_converge_on_one_identity(tmp_path, monkeypatch):
    client = mongomock.MongoClient()
    _setup(tmp_path, monkeypatch, client)
    monkeypatch.setenv("PCA_ENV", "production")

    _, did1, _ = ic._load_or_create_identity()
    monkeypatch.setattr(ic, "_identity_cache", None)
    _, did2, _ = ic._load_or_create_identity()

    assert did1 == did2
    assert client["pca_os_clinical"]["agent_identities"].count_documents({}) == 1


def test_nonce_is_durable_and_monotonic(tmp_path, monkeypatch):
    client = mongomock.MongoClient()
    _setup(tmp_path, monkeypatch, client)

    values = [ic._next_nonce() for _ in range(5)]
    assert values == [1, 2, 3, 4, 5]
    assert ic._next_nonce() == 6


def test_production_without_secure_store_fails_closed(tmp_path, monkeypatch):
    _setup(tmp_path, monkeypatch, client=None)
    monkeypatch.setenv("PCA_ENV", "production")

    with pytest.raises(RuntimeError, match="durable agent key custody"):
        ic._load_or_create_identity()


def test_local_development_still_uses_a_private_file(tmp_path, monkeypatch):
    _setup(tmp_path, monkeypatch, client=None)
    monkeypatch.setenv("PCA_ENV", "development")

    _, did, _ = ic._load_or_create_identity()
    assert did.startswith("did:integrity:")
    pem = tmp_path / "keys" / "private_key.pem"
    assert pem.exists()
    assert oct(pem.stat().st_mode & 0o777) == "0o600"
