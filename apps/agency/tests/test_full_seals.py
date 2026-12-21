"""Seals are the full SHA-256 digest, never a truncated prefix."""

import base64
import os

import pytest
from fastapi.testclient import TestClient

from clinical_core.api.server import app
from clinical_core.db.database import init_db

FULL_SHA256_HEX = 64


@pytest.fixture()
def client(monkeypatch, tmp_path):
    db_path = tmp_path / "seals.db"
    monkeypatch.setenv("NURSE_RACHEL_DB_PATH", str(db_path))
    monkeypatch.delenv("PCA_REQUIRE_AUTH", raising=False)
    init_db(str(db_path))
    with TestClient(app) as test_client:
        yield test_client
    if os.path.exists(db_path):
        os.unlink(db_path)


def test_pcst_seal_is_full_length(client):
    response = client.post(
        "/api/pcst",
        json={
            "client_id": "c-arthur",
            "screener_name": "Patricia Nolan, RN",
            "bathing_score": 3,
            "dressing_score": 3,
            "toileting_score": 2,
            "mobility_score": 3,
            "transfer_score": 3,
            "eating_score": 1,
            "mots_hours": 5.5,
        },
    )
    assert response.status_code == 201, response.text
    seal = response.json()["sha256_seal"]
    assert seal.startswith("0x")
    assert len(seal) == 2 + FULL_SHA256_HEX


def test_form_autofill_seal_is_full_length(client):
    response = client.post("/api/forms/autofill", json={"form_id": "F-11018", "client_id": "c-arthur"})
    assert response.status_code == 200, response.text
    seal = response.json()["sha256_seal"]
    assert seal.startswith("0x")
    assert len(seal) == 2 + FULL_SHA256_HEX


def test_vault_file_hash_and_encrypted_body_round_trip(client):
    pdf_bytes = b"%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n%%EOF\n"
    upload = client.post(
        "/api/vault/upload",
        json={
            "client_id": "c-arthur",
            "title": "Full_Seal_Test.pdf",
            "category": "Consent",
            "file_data_base64": base64.b64encode(pdf_bytes).decode("ascii"),
        },
    )
    assert upload.status_code == 201, upload.text
    file_hash = upload.json()["sha256_hash"]
    assert file_hash.startswith("sha256:")
    assert len(file_hash) == len("sha256:") + FULL_SHA256_HEX

    doc_id = upload.json()["document_id"]
    served = client.get(f"/api/vault/documents/{doc_id}/pdf")
    assert served.status_code == 200, served.text
    assert served.headers.get("X-Vault-Source") == "SEALED_BINARY"
    assert served.content == pdf_bytes
