"""Application-level PHI encryption at rest (AES-256-GCM).

HIPAA §164.312(a)(2)(iv) requires encryption of ePHI at rest.  Disk/volume
encryption is not enough on its own: the SQLite file and any mirror copy are
readable by anything that can open them.  This module encrypts individual
PHI-bearing *fields* before they are written and decrypts them on read.

Key management
--------------
The master key comes from ``PCA_PHI_KEY``.  Any 32+ byte secret works
(``openssl rand -hex 32`` is the recommended form); the actual AES key is
derived with HKDF-SHA256, so the raw environment value is never used directly.
A different AAD is bound to every field (see the ``AAD_*`` constants), which
means a ciphertext copied into another column fails authentication instead of
decrypting.

Fail-closed policy
------------------
In production (``PCA_ENV=production``) a missing key raises
:class:`PhiKeyMissingError` instead of silently storing plaintext.  Local
development is allowed to run without a key using a fixed, clearly insecure
fallback so ``uv run pytest`` and the dev server work out of the box; the
fallback is logged once and must never be used with real PHI.

Ciphertext format
-----------------
``enc:v1:<base64url(nonce || ciphertext+tag)>``

The prefix makes detection trivial (:func:`is_encrypted`), which is what keeps
the migration idempotent and prevents double encryption.
"""

from __future__ import annotations

import base64
import logging
import os
from functools import lru_cache
from typing import Optional

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

logger = logging.getLogger("clinical_core.phi_crypto")

#: Prefix that marks a stored value as ciphertext produced by this module.
TOKEN_PREFIX = "enc:v1:"

#: HKDF domain separation: salt identifies the product, info the purpose.
_HKDF_SALT = b"pca-os/phi-at-rest/v1"
_HKDF_INFO = b"aes-256-gcm-field-key"

_NONCE_SIZE = 12

#: Fixed, intentionally public key material for local development only.
#: NEVER use it with real PHI; production fails closed without PCA_PHI_KEY.
_DEV_FALLBACK_MATERIAL = "pca-os-local-dev-insecure-phi-key-do-not-use-in-prod"

#: Minimum amount of key material accepted in production.
_MIN_MATERIAL_BYTES = 16

# Per-field associated data.  Binding the field identity to the ciphertext
# stops a value from being moved between columns/rows undetected.
AAD_VAULT_FILE_DATA = "vault_documents.file_data_base64"
AAD_CLINICAL_NOTE_BODY = "clinical_notes.body"
AAD_FORM_DATA = "forms.data_json"

_warned_dev_fallback = False


class PhiKeyMissingError(RuntimeError):
    """Raised when PHI crypto is requested without usable key material."""


class PhiDecryptionError(RuntimeError):
    """Raised when a ciphertext cannot be authenticated (wrong key or tampering)."""


def is_production() -> bool:
    """True when PCA_ENV selects production (same convention as the API server)."""
    return os.environ.get("PCA_ENV", "development").strip().lower() == "production"


def _material() -> str:
    global _warned_dev_fallback
    material = (os.environ.get("PCA_PHI_KEY") or "").strip()
    if material:
        if len(material.encode("utf-8")) < _MIN_MATERIAL_BYTES and is_production():
            raise PhiKeyMissingError(
                f"PCA_PHI_KEY is too short ({_MIN_MATERIAL_BYTES}+ bytes required in production)."
            )
        return material
    if is_production():
        raise PhiKeyMissingError(
            "PCA_PHI_KEY is not set. Refusing to write or read PHI in production without encryption key material."
        )
    if not _warned_dev_fallback:
        logger.warning(
            "PCA_PHI_KEY is not set: using the INSECURE local-development fallback key. "
            "Never use this with real PHI."
        )
        _warned_dev_fallback = True
    return _DEV_FALLBACK_MATERIAL


@lru_cache(maxsize=8)
def _derive_aes_key(material: str) -> bytes:
    """Derive the 32-byte AES key with HKDF-SHA256 from the configured material."""
    hkdf = HKDF(algorithm=SHA256(), length=32, salt=_HKDF_SALT, info=_HKDF_INFO)
    return hkdf.derive(material.encode("utf-8"))


def _aesgcm() -> AESGCM:
    return AESGCM(_derive_aes_key(_material()))


def phi_key_configured() -> bool:
    """True when PCA_PHI_KEY is present in the environment."""
    return bool((os.environ.get("PCA_PHI_KEY") or "").strip())


def is_encrypted(value: Optional[str]) -> bool:
    """True when ``value`` is a ciphertext token produced by this module."""
    return isinstance(value, str) and value.startswith(TOKEN_PREFIX)


def _aad_bytes(aad: str) -> bytes:
    if not aad:
        raise ValueError("AAD is required: every field must be authenticated under its own context.")
    return aad.encode("utf-8")


def encrypt_bytes(data: bytes, *, aad: str) -> str:
    """Encrypt raw bytes and return a ``enc:v1:`` token."""
    if not isinstance(data, (bytes, bytearray)):
        raise TypeError("encrypt_bytes expects bytes")
    nonce = os.urandom(_NONCE_SIZE)
    ciphertext = _aesgcm().encrypt(nonce, bytes(data), _aad_bytes(aad))
    return TOKEN_PREFIX + base64.urlsafe_b64encode(nonce + ciphertext).decode("ascii")


def decrypt_bytes(token: str, *, aad: str) -> bytes:
    """Decrypt a ``enc:v1:`` token back to the original bytes."""
    if not is_encrypted(token):
        raise PhiDecryptionError("Value is not a PHI ciphertext token.")
    try:
        blob = base64.urlsafe_b64decode(token[len(TOKEN_PREFIX):].encode("ascii"))
    except Exception as exc:  # noqa: BLE001
        raise PhiDecryptionError("PHI ciphertext is not valid base64.") from exc
    if len(blob) <= _NONCE_SIZE:
        raise PhiDecryptionError("PHI ciphertext is truncated.")
    nonce, ciphertext = blob[:_NONCE_SIZE], blob[_NONCE_SIZE:]
    try:
        return _aesgcm().decrypt(nonce, ciphertext, _aad_bytes(aad))
    except InvalidTag as exc:
        raise PhiDecryptionError(
            "PHI ciphertext failed authentication (wrong PCA_PHI_KEY, wrong field AAD, or tampering)."
        ) from exc


def encrypt_text(text: str, *, aad: str) -> str:
    """Encrypt a text field. Already-encrypted values pass through untouched."""
    if is_encrypted(text):
        return text
    return encrypt_bytes(text.encode("utf-8"), aad=aad)


def decrypt_text(token: str, *, aad: str) -> str:
    """Decrypt a text field token."""
    return decrypt_bytes(token, aad=aad).decode("utf-8")


def maybe_decrypt_text(value: Optional[str], *, aad: str) -> Optional[str]:
    """Read helper: decrypt ciphertext, return legacy plaintext unchanged."""
    if value is None:
        return None
    if is_encrypted(value):
        return decrypt_text(value, aad=aad)
    return value


def encrypt_note_body(body: Optional[str]) -> Optional[str]:
    """Encrypt a clinical note body (idempotent)."""
    if body is None:
        return None
    return encrypt_text(body, aad=AAD_CLINICAL_NOTE_BODY)


def decrypt_note_body(body: Optional[str]) -> Optional[str]:
    """Decrypt a clinical note body, tolerating legacy plaintext rows."""
    return maybe_decrypt_text(body, aad=AAD_CLINICAL_NOTE_BODY)
