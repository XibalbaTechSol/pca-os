"""The BCC client signs as the agent's v2 subject identity when it exists."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from clinical_core.integrations import integrity_client


def _pem(priv: Ed25519PrivateKey) -> bytes:
    return priv.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )


def _multibase(priv: Ed25519PrivateKey) -> str:
    raw = priv.public_key().public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    return "z" + integrity_client._b58encode(integrity_client._MULTICODEC_ED25519_PUB + raw)


@pytest.fixture()
def isolated(tmp_path, monkeypatch):
    monkeypatch.setenv("NURSE_RACHEL_DID_DIR", str(tmp_path / "legacy"))
    monkeypatch.setenv("MONGODB_URI", "")
    monkeypatch.setenv("PCA_ENV", "development")
    monkeypatch.delenv("PCA_AGENT_KEY_SECRET", raising=False)
    # Never let a test read the operator's real identity document.
    monkeypatch.setenv("NURSE_RACHEL_AGENT_DID_PATH", str(tmp_path / "agent.did.json"))
    monkeypatch.delenv("NURSE_RACHEL_SUBJECT_ROLE", raising=False)
    integrity_client.reset_identity_cache_for_testing()
    yield tmp_path
    integrity_client.reset_identity_cache_for_testing()


def _write_v2(root: Path, roles: dict[str, Ed25519PrivateKey], *, subject: str) -> Path:
    keys = []
    for role, priv in roles.items():
        kid = f"{role}-1"
        pem = root / "profiles" / "abc123" / f"{kid}.pem"
        pem.parent.mkdir(parents=True, exist_ok=True)
        pem.write_bytes(_pem(priv))
        keys.append({"kid": kid, "role": role, "public_key_multibase": _multibase(priv), "suite": "ed25519"})
    doc = {
        "did_file_version": 2,
        "subject": subject,
        "profile_root": str(root),
        "document": {"doc_version": "integrity.identity.document.v2", "keys": keys},
    }
    path = root / "agent.did.json"
    path.write_text(json.dumps(doc))
    return path


def test_v2_subject_identity_is_used(isolated) -> None:
    subject = "did:integrity:agent:test-subject"
    _write_v2(
        isolated,
        {"subject": Ed25519PrivateKey.generate(), "telemetry": Ed25519PrivateKey.generate()},
        subject=subject,
    )
    ident = integrity_client.get_agent_identity()
    assert ident["agent_id"] == subject
    assert ident["did_class"] == "DidClassSubject"
    assert ident["key_role"] == "subject"
    assert ident["key_path"].endswith("subject-1.pem")


def test_role_override_selects_another_key_but_keeps_the_subject(isolated, monkeypatch) -> None:
    subject = "did:integrity:agent:test-subject"
    _write_v2(
        isolated,
        {"subject": Ed25519PrivateKey.generate(), "telemetry": Ed25519PrivateKey.generate()},
        subject=subject,
    )
    monkeypatch.setenv("NURSE_RACHEL_SUBJECT_ROLE", "telemetry")
    integrity_client.reset_identity_cache_for_testing()
    ident = integrity_client.get_agent_identity()
    assert ident["agent_id"] == subject
    assert ident["key_role"] == "telemetry"
    assert ident["key_path"].endswith("telemetry-1.pem")


def test_missing_document_falls_back_to_the_legacy_key(isolated) -> None:
    ident = integrity_client.get_agent_identity()
    assert ident["did_class"] == "DidClassKey"
    assert ident["agent_id"].startswith("did:integrity:")
    assert "key_role" not in ident
    assert Path(ident["key_path"]).name == "private_key.pem"


def test_v1_document_is_ignored(isolated) -> None:
    path = isolated / "agent.did.json"
    path.write_text(json.dumps({"did_file_version": 1, "did": "did:integrity:" + "ab" * 32}))
    ident = integrity_client.get_agent_identity()
    assert ident["did_class"] == "DidClassKey"
