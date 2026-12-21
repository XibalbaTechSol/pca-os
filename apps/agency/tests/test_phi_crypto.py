"""Application-level PHI encryption: round-trip, idempotency, fail-closed."""

import base64
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest

from clinical_core.security import phi_crypto

AAD = "test.field"


@pytest.fixture(autouse=True)
def _phi_key(monkeypatch):
    monkeypatch.setenv("PCA_PHI_KEY", "unit-test-phi-key-material-0123456789")
    monkeypatch.setenv("PCA_ENV", "development")


def test_round_trip_text_and_bytes():
    token = phi_crypto.encrypt_text("Arthur Kowalski, DOB 1942-03-01", aad=AAD)
    assert phi_crypto.is_encrypted(token)
    assert "Arthur" not in token
    assert phi_crypto.decrypt_text(token, aad=AAD) == "Arthur Kowalski, DOB 1942-03-01"

    raw = b"%PDF-1.7 clinical payload"
    blob_token = phi_crypto.encrypt_bytes(raw, aad=phi_crypto.AAD_VAULT_FILE_DATA)
    assert phi_crypto.decrypt_bytes(blob_token, aad=phi_crypto.AAD_VAULT_FILE_DATA) == raw


def test_nonce_is_random_per_encryption():
    first = phi_crypto.encrypt_text("same plaintext", aad=AAD)
    second = phi_crypto.encrypt_text("same plaintext", aad=AAD)
    assert first != second


def test_no_double_encryption():
    once = phi_crypto.encrypt_text("progress note body", aad=AAD)
    twice = phi_crypto.encrypt_text(once, aad=AAD)
    assert twice == once
    assert phi_crypto.decrypt_text(twice, aad=AAD) == "progress note body"


def test_aad_is_bound_to_the_field():
    token = phi_crypto.encrypt_text("vault bytes", aad=phi_crypto.AAD_VAULT_FILE_DATA)
    with pytest.raises(phi_crypto.PhiDecryptionError):
        phi_crypto.decrypt_text(token, aad=phi_crypto.AAD_CLINICAL_NOTE_BODY)


def test_tampered_ciphertext_is_rejected():
    token = phi_crypto.encrypt_text("tamper me", aad=AAD)
    flipped = token[:-4] + ("AAAA" if not token.endswith("AAAA") else "BBBB")
    with pytest.raises(phi_crypto.PhiDecryptionError):
        phi_crypto.decrypt_text(flipped, aad=AAD)


def test_production_fails_closed_without_key(monkeypatch):
    monkeypatch.delenv("PCA_PHI_KEY", raising=False)
    monkeypatch.setenv("PCA_ENV", "production")
    with pytest.raises(phi_crypto.PhiKeyMissingError):
        phi_crypto.encrypt_text("PHI", aad=AAD)
    with pytest.raises(phi_crypto.PhiKeyMissingError):
        phi_crypto.decrypt_text(phi_crypto.TOKEN_PREFIX + base64.urlsafe_b64encode(b"0" * 40).decode(), aad=AAD)


def test_development_fallback_without_key(monkeypatch):
    monkeypatch.delenv("PCA_PHI_KEY", raising=False)
    monkeypatch.setenv("PCA_ENV", "development")
    token = phi_crypto.encrypt_text("dev only", aad=AAD)
    assert phi_crypto.decrypt_text(token, aad=AAD) == "dev only"


def test_wrong_key_fails_authentication(monkeypatch):
    token = phi_crypto.encrypt_text("secret", aad=AAD)
    monkeypatch.setenv("PCA_PHI_KEY", "a-completely-different-key-material-987654321")
    with pytest.raises(phi_crypto.PhiDecryptionError):
        phi_crypto.decrypt_text(token, aad=AAD)


def _make_db(path: Path) -> None:
    conn = sqlite3.connect(path)
    conn.executescript(
        """
        CREATE TABLE vault_documents (id TEXT PRIMARY KEY, file_data_base64 TEXT);
        CREATE TABLE clinical_notes (id TEXT PRIMARY KEY, body TEXT NOT NULL DEFAULT '');
        """
    )
    pdf = b"%PDF-1.7 vault document"
    conn.execute(
        "INSERT INTO vault_documents VALUES (?, ?)",
        ("vault-1", base64.b64encode(pdf).decode("ascii")),
    )
    conn.execute("INSERT INTO clinical_notes VALUES (?, ?)", ("note-1", "Visit note: client ambulated."))
    conn.commit()
    conn.close()


def _run_migration(db_path: Path, *extra: str) -> subprocess.CompletedProcess:
    repo_root = Path(__file__).resolve().parents[3]
    env = dict(os.environ)
    env["PCA_PHI_KEY"] = "unit-test-phi-key-material-0123456789"
    env["PCA_ENV"] = "development"
    return subprocess.run(
        [sys.executable, str(repo_root / "scripts" / "phi_encrypt_migrate.py"), "--db-path", str(db_path), *extra],
        capture_output=True,
        text=True,
        env=env,
        cwd=str(repo_root),
    )


def test_migration_encrypts_once_and_is_idempotent(tmp_path):
    db_path = tmp_path / "migrate.db"
    _make_db(db_path)

    first = _run_migration(db_path, "--include-notes")
    assert first.returncode == 0, first.stderr

    conn = sqlite3.connect(db_path)
    vault_value = conn.execute("SELECT file_data_base64 FROM vault_documents").fetchone()[0]
    note_value = conn.execute("SELECT body FROM clinical_notes").fetchone()[0]
    conn.close()
    assert phi_crypto.is_encrypted(vault_value)
    assert phi_crypto.is_encrypted(note_value)
    assert phi_crypto.decrypt_bytes(vault_value, aad=phi_crypto.AAD_VAULT_FILE_DATA) == b"%PDF-1.7 vault document"
    assert phi_crypto.decrypt_note_body(note_value) == "Visit note: client ambulated."

    second = _run_migration(db_path, "--include-notes")
    assert second.returncode == 0, second.stderr
    conn = sqlite3.connect(db_path)
    assert conn.execute("SELECT file_data_base64 FROM vault_documents").fetchone()[0] == vault_value
    assert conn.execute("SELECT body FROM clinical_notes").fetchone()[0] == note_value
    conn.close()


def test_migration_dry_run_writes_nothing(tmp_path):
    db_path = tmp_path / "dry.db"
    _make_db(db_path)
    before = sqlite3.connect(db_path).execute("SELECT file_data_base64 FROM vault_documents").fetchone()[0]
    result = _run_migration(db_path, "--dry-run")
    assert result.returncode == 0, result.stderr
    after = sqlite3.connect(db_path).execute("SELECT file_data_base64 FROM vault_documents").fetchone()[0]
    assert after == before
