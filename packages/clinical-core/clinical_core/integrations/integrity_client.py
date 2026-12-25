"""Integrity Protocol (BCC Middleware v3.0) Client for Personal Care Agency OS.

Gives the Nurse Rachel / PCA OS agent its own isolated Ed25519 cryptographic
identity (`did:integrity:<sha256(ed25519_pubkey)>`), signs RFC 8785-canonical
Bounded Context Constraints (BCC) intents, and submits them to the live
Integrity Protocol BCC Middleware (`/v1/bcc/intercept`) before agent actions.
"""

from __future__ import annotations

import base64
import datetime
import hashlib
import json
import logging
import os
import sqlite3
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, Optional

import httpx
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

BCC_BASE_URL = os.environ.get("INTEGRITY_BCC_URL", "http://127.0.0.1:8000").rstrip("/")
INTEGRITY_CHAIN_ID = int(os.environ.get("INTEGRITY_CHAIN_ID", "84532"))
INTEGRITY_VERIFYING_CONTRACT = os.environ.get(
    "INTEGRITY_VERIFYING_CONTRACT",
    "0x72e21e44AdD6d6e7CAa02eaedF078630afC40819",
)
KEY_DIR = Path(os.path.expanduser(os.environ.get("NURSE_RACHEL_DID_DIR", "~/.integrity/did/nurse-rachel")))
KEY_PATH = KEY_DIR / "private_key.pem"
NONCE_PATH = KEY_DIR / "nonce.txt"

IDENTITY_COLLECTION = "agent_identities"
IDENTITY_DOC_ID = "nurse-rachel"
OUTBOX_COLLECTION = "integrity_outbox"
OUTBOX_MAX_ATTEMPTS = int(os.environ.get("INTEGRITY_OUTBOX_MAX_ATTEMPTS", "5"))
KEY_SECRET_ENV = "PCA_AGENT_KEY_SECRET"
_KEY_AAD = b"pca-os:nurse-rachel:ed25519"

_MULTICODEC_ED25519_PUB = bytes([0xED, 0x01])
_B58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
_LOCK = threading.Lock()
_identity_cache: Optional[tuple[Ed25519PrivateKey, str, str]] = None
# Where the cached key came from and which v2 role it holds, for
# get_agent_identity(). None for the legacy standalone key.
_identity_key_path: Optional[str] = None
_identity_role: Optional[str] = None

# v2 subject identity: one public document plus per-role private keys.
V2_DID_ENV = "NURSE_RACHEL_AGENT_DID_PATH"
V2_ROLE_ENV = "NURSE_RACHEL_SUBJECT_ROLE"
DEFAULT_V2_DID_PATH = "~/.integrity/agents/nurse-rachel/agent.did.json"
_mongo_client_override: Optional[Any] = None
logger = logging.getLogger("clinical_core.integrity")


def set_mongo_client_for_testing(client: Optional[Any]) -> None:
    global _mongo_client_override
    _mongo_client_override = client


def reset_identity_cache_for_testing() -> None:
    global _identity_cache, _identity_key_path, _identity_role
    _identity_cache = None
    _identity_key_path = None
    _identity_role = None


def _b58encode(data: bytes) -> str:
    n = int.from_bytes(data, "big")
    chars = []
    while n > 0:
        n, rem = divmod(n, 58)
        chars.append(_B58_ALPHABET[rem])
    pad = 0
    for b in data:
        if b == 0:
            pad += 1
        else:
            break
    return ("1" * pad) + "".join(reversed(chars))


def _identity_collection():
    client = _mongo_client_override
    if client is None:
        from clinical_core.db.mongodb import get_mongo_client

        client = get_mongo_client()
    if client is None:
        return None
    db = client[os.environ.get("MONGODB_DB_NAME", "pca_os_clinical")]
    return db[IDENTITY_COLLECTION]


def _key_secret() -> Optional[bytes]:
    raw = os.environ.get(KEY_SECRET_ENV, "").strip()
    if not raw:
        return None
    return hashlib.sha256(raw.encode("utf-8")).digest()


def _encrypt_pem(pem: bytes, secret: bytes) -> str:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    nonce = os.urandom(12)
    return base64.b64encode(nonce + AESGCM(secret).encrypt(nonce, pem, _KEY_AAD)).decode("ascii")


def _decrypt_pem(token: str, secret: bytes) -> bytes:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    raw = base64.b64decode(token)
    return AESGCM(secret).decrypt(raw[:12], raw[12:], _KEY_AAD)


def _pem(priv: Ed25519PrivateKey) -> bytes:
    return priv.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )


def _derive(priv: Ed25519PrivateKey) -> tuple[str, str]:
    raw_pub = priv.public_key().public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    did = "did:integrity:" + hashlib.sha256(raw_pub).hexdigest()
    return did, "z" + _b58encode(_MULTICODEC_ED25519_PUB + raw_pub)


def _store_identity(coll, priv: Ed25519PrivateKey, secret: bytes) -> tuple[Ed25519PrivateKey, str, str]:
    """Store the key once, then return whichever key actually won the upsert.

    Two instances booting together must converge on one identity, so the
    authoritative key is always re-read from MongoDB after the write.
    """
    did, pub = _derive(priv)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    coll.update_one(
        {"_id": IDENTITY_DOC_ID},
        {
            "$setOnInsert": {
                "private_key_enc": _encrypt_pem(_pem(priv), secret),
                "enc": "AES-256-GCM",
                "algorithm": "Ed25519",
                "did": did,
                "public_key_multibase": pub,
                "created_at": now,
            },
            "$set": {"updated_at": now},
        },
        upsert=True,
    )
    doc = coll.find_one({"_id": IDENTITY_DOC_ID}) or {}
    stored = doc.get("private_key_enc")
    if stored:
        loaded = serialization.load_pem_private_key(_decrypt_pem(stored, secret), password=None)
        assert isinstance(loaded, Ed25519PrivateKey)
        did, pub = _derive(loaded)
        return loaded, did, pub
    return priv, did, pub


def _resolve_v2_subject_identity() -> Optional[tuple[Ed25519PrivateKey, str, str, Path, str]]:
    """Resolve the agent's v2 subject identity from its document, if usable.

    Returns ``(private_key, subject_did, public_key_multibase, pem_path, role)``.
    The subject DID from the document is the principal's, not a hash of the
    signing key, so BCC commitments are attributed to the agent's v2 identity.
    Private keys are found by matching the document's public key against PEMs
    under the document's profile root and the shared profile store -- never by
    guessing a filename. Returns None when no document/key pair is usable, so
    callers fall back to the legacy standalone key.
    """
    doc_path = Path(os.path.expanduser(os.environ.get(V2_DID_ENV, DEFAULT_V2_DID_PATH)))
    if not doc_path.is_file():
        return None
    try:
        doc = json.loads(doc_path.read_text(encoding="utf-8"))
        if int(doc.get("did_file_version") or 0) != 2:
            return None
        subject = str(doc.get("subject") or "")
        keys = (doc.get("document") or {}).get("keys") or []
        if not subject or not keys:
            return None
        # BCC commitments must carry an authorize-role key: the middleware
        # binds subject DIDs to the authorize keys in the subject document.
        requested_role = os.environ.get(V2_ROLE_ENV, "authorize")
        record = next((k for k in keys if k.get("role") == requested_role), None)
        if record is None:
            record = next((k for k in keys if k.get("role") == "authorize"), None)
        if record is None:
            record = next((k for k in keys if k.get("role") == "subject"), None)
        if record is None:
            return None
        target = str(record.get("public_key_multibase") or "")
        if not target:
            return None
        roots = [Path(os.path.expanduser(str(doc.get("profile_root") or "")))]
        roots.append(Path.home() / ".integrity" / "did" / "profiles")
        roots.append(KEY_DIR)
        for root in roots:
            if not str(root) or not root.exists():
                continue
            for pem in sorted(root.rglob("*.pem")):
                try:
                    candidate = serialization.load_pem_private_key(pem.read_bytes(), password=None)
                except Exception:
                    continue
                if not isinstance(candidate, Ed25519PrivateKey):
                    continue
                raw_pub = candidate.public_key().public_bytes(
                    encoding=serialization.Encoding.Raw,
                    format=serialization.PublicFormat.Raw,
                )
                if "z" + _b58encode(_MULTICODEC_ED25519_PUB + raw_pub) == target:
                    return candidate, subject, target, pem, str(record.get("role") or requested_role)
    except Exception:
        return None
    return None


def _load_or_create_identity() -> tuple[Ed25519PrivateKey, str, str]:
    """Load Nurse Rachel's Ed25519 key from durable custody, or create it once.

    MongoDB holds the encrypted key material when configured; the local PEM is
    a kiosk/offline fallback. Production never silently generates an identity
    that would be lost on the next restart.
    """
    global _identity_cache, _identity_key_path, _identity_role
    if _identity_cache is not None:
        return _identity_cache

    with _LOCK:
        if _identity_cache is not None:
            return _identity_cache
        # v2 subject identity wins when a document and its role key exist:
        # its DID is the agent principal, not a hash of the signing key.
        v2 = _resolve_v2_subject_identity()
        if v2 is not None:
            priv, did, pub, pem_path, role = v2
            _identity_key_path, _identity_role = str(pem_path), role
            _identity_cache = (priv, did, pub)
            return _identity_cache
        coll = _identity_collection()
        secret = _key_secret()
        doc = coll.find_one({"_id": IDENTITY_DOC_ID}) if coll is not None else None

        if doc and doc.get("private_key_enc"):
            if secret is None:
                raise RuntimeError(
                    f"{KEY_SECRET_ENV} is required to decrypt Nurse Rachel's stored agent key"
                )
            priv = serialization.load_pem_private_key(
                _decrypt_pem(doc["private_key_enc"], secret), password=None
            )
            assert isinstance(priv, Ed25519PrivateKey)
        elif KEY_PATH.exists():
            priv = serialization.load_pem_private_key(KEY_PATH.read_bytes(), password=None)
            assert isinstance(priv, Ed25519PrivateKey)
            if coll is not None and secret is not None:
                priv, _, _ = _store_identity(coll, priv, secret)
        else:
            priv = Ed25519PrivateKey.generate()
            if coll is not None and secret is not None:
                priv, _, _ = _store_identity(coll, priv, secret)
            elif os.environ.get("PCA_ENV", "development").lower() == "production":
                raise RuntimeError(
                    "Production requires durable agent key custody: set MONGODB_URI and "
                    f"{KEY_SECRET_ENV}"
                )
            else:
                KEY_DIR.mkdir(parents=True, exist_ok=True)
                KEY_PATH.write_bytes(_pem(priv))
                try:
                    os.chmod(KEY_PATH, 0o600)
                except OSError:
                    pass

        did, pub = _derive(priv)
        _identity_cache = (priv, did, pub)
        return _identity_cache


def _next_nonce() -> int:
    coll = _identity_collection()
    if coll is not None:
        from pymongo import ReturnDocument

        doc = coll.find_one_and_update(
            {"_id": IDENTITY_DOC_ID},
            {"$inc": {"nonce": 1}},
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        return int((doc or {}).get("nonce", 0))

    with _LOCK:
        KEY_DIR.mkdir(parents=True, exist_ok=True)
        current = 0
        if NONCE_PATH.exists():
            try:
                current = int(NONCE_PATH.read_text(encoding="utf-8").strip() or "0")
            except ValueError:
                current = 0
        nxt = current + 1
        NONCE_PATH.write_text(str(nxt), encoding="utf-8")
        return nxt


def _mongo_db():
    """Return the configured MongoDB database, or None when unavailable."""
    client = _mongo_client_override
    if client is None:
        from clinical_core.db.mongodb import get_mongo_client

        client = get_mongo_client()
    if client is None:
        return None
    return client[os.environ.get("MONGODB_DB_NAME", "pca_os_clinical")]


def _outbox_collection():
    db = _mongo_db()
    return None if db is None else db[OUTBOX_COLLECTION]


def _record_audit(
    db: Optional[sqlite3.Connection],
    *,
    actor: str,
    action: str,
    resource_id: str,
    details: Dict[str, Any],
) -> None:
    """Append one integrity decision to the local audit trail, if a DB is attached."""
    if db is None:
        return
    try:
        cur = db.cursor()
        cur.execute(
            "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json) "
            "VALUES (?, ?, ?, ?, 'integrity_bcc', ?, ?)",
            (
                f"bcc-{uuid.uuid4().hex[:8]}",
                datetime.datetime.now(datetime.timezone.utc).isoformat(),
                actor,
                action,
                resource_id,
                json.dumps(details),
            ),
        )
        db.commit()
    except Exception:
        pass


def _queue_for_retry(
    *,
    wire_payload: Dict[str, Any],
    intent_type: str,
    intent_payload: Dict[str, Any],
    rationale: str,
    invocation_id: str,
    nonce: int,
    timestamp_ms: int,
    signature: str,
    agent_did: str,
    error: Optional[str] = None,
) -> bool:
    """Persist a signed, un-evaluated intent so it can be replayed verbatim later.

    Returns True only when the intent is durably stored (or was already queued).
    The nonce is already durable in ``agent_identities``, so a retry must reuse
    this exact payload/signature and never re-sign.
    """
    coll = _outbox_collection()
    if coll is None:
        return False
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    doc = {
        "_id": invocation_id,
        "status": "pending",
        "attempts": 0,
        "agent_did": agent_did,
        "intent_type": intent_type,
        "payload": intent_payload,
        "rationale": rationale,
        "invocation_id": invocation_id,
        "nonce": nonce,
        "timestamp": timestamp_ms,
        "signature": signature,
        "wire_payload": wire_payload,
        "last_error": error,
        "created_at": now,
        "updated_at": now,
    }
    try:
        coll.insert_one(doc)
        return True
    except Exception as exc:  # duplicate _id means another worker queued it first
        try:
            if coll.find_one({"_id": invocation_id}) is not None:
                return True
        except Exception:
            pass
        logger.warning("integrity outbox unavailable: %s", exc)
        return False


def _canonical_json_bytes(obj: Dict[str, Any]) -> bytes:
    """RFC 8785 (JCS)-compatible canonical UTF-8 JSON for string/int/null commitment dicts."""
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def get_agent_identity() -> Dict[str, str]:
    """Return Nurse Rachel's cryptographic DID and multibase public key."""
    _, did, pub_mb = _load_or_create_identity()
    durable = _identity_collection() is not None
    return {
        "agent_id": did,
        "agent_public_key": pub_mb,
        "did_class": "DidClassSubject" if did.startswith("did:integrity:agent:") else "DidClassKey",
        "key_store": "mongodb" if durable else "file",
        "key_path": _identity_key_path or str(KEY_PATH),
        **({"key_role": _identity_role} if _identity_role else {}),
        "bcc_url": BCC_BASE_URL,
    }


def get_integrity_status() -> Dict[str, Any]:
    """Check live Integrity Protocol BCC Middleware health + Nurse Rachel DID."""
    ident = get_agent_identity()
    try:
        r = httpx.get(f"{BCC_BASE_URL}/health", timeout=3.0)
        if r.status_code == 200:
            health = r.json()
            return {
                "connected": True,
                "status": health.get("status", "online"),
                "mode": health.get("mode", "shadow"),
                "opa_reachable": bool(health.get("opa_reachable")),
                "chain_reachable": bool(health.get("chain_reachable")),
                "pending_batch_size": health.get("pending_batch_size", 0),
                "policy": health.get("policy", {}),
                "agent_did": ident["agent_id"],
                "agent_public_key": ident["agent_public_key"],
                "bcc_url": BCC_BASE_URL,
            }
        return {
            "connected": False,
            "status": f"http_{r.status_code}",
            "agent_did": ident["agent_id"],
            "bcc_url": BCC_BASE_URL,
        }
    except Exception as exc:
        return {
            "connected": False,
            "status": "unreachable",
            "detail": str(exc),
            "agent_did": ident["agent_id"],
            "bcc_url": BCC_BASE_URL,
        }


def commit_intent(
    *,
    intent_type: str,
    intent_payload: Dict[str, Any],
    rationale: str,
    covered_entity_address: Optional[str] = None,
    token_count: Optional[int] = None,
    db: Optional[sqlite3.Connection] = None,
) -> Dict[str, Any]:
    """Sign a BCCCommitment with Nurse Rachel's Ed25519 key and POST to Integrity BCC Middleware.

    Identity-custody failures (e.g. PCA_AGENT_KEY_SECRET unset in production)
    must not take down the caller: return an honest IDENTITY_UNAVAILABLE
    outcome (not authorized, not enforced) instead of raising, mirroring the
    existing BCC_UNREACHABLE fail-soft path. Chat stays up; the integrity
    field in the response shows exactly why no commitment was made.
    """
    try:
        priv, did, pub_mb = _load_or_create_identity()
    except Exception as exc:
        logger.error("integrity identity unavailable: %s", exc)
        return {
            "protocol": "integrity-bcc/v3",
            "bcc_url": BCC_BASE_URL,
            "agent_did": None,
            "intent_type": intent_type,
            "intended_state_hash": "0x" + hashlib.sha256(_canonical_json_bytes(intent_payload)).hexdigest(),
            "invocation_id": str(uuid.uuid4()),
            "nonce": None,
            "timestamp_ms": int(time.time() * 1000),
            "authorized": False,
            "enforced": False,
            "shadow_would_deny": False,
            "verification_token": None,
            "batch_index": None,
            "status": "IDENTITY_UNAVAILABLE",
            "reason": str(exc),
            "queued_for_retry": False,
        }
    nonce = _next_nonce()
    ts_ms = int(time.time() * 1000)
    invocation_id = str(uuid.uuid4())
    state_hash = "0x" + hashlib.sha256(_canonical_json_bytes(intent_payload)).hexdigest()

    signed_body: Dict[str, Any] = {
        "agent_id": did,
        "intent_type": intent_type,
        "intended_state_hash": state_hash,
        "nonce": nonce,
        "timestamp": ts_ms,
        "covered_entity_address": covered_entity_address,
        "intent_rationale": rationale[:500],
        "agent_public_key": pub_mb,
        "chain_id": INTEGRITY_CHAIN_ID,
        "verifying_contract": INTEGRITY_VERIFYING_CONTRACT,
        "invocation_id": invocation_id,
    }
    sig_hex = "0x" + priv.sign(_canonical_json_bytes(signed_body)).hex()

    wire_payload = dict(signed_body)
    wire_payload["signature"] = sig_hex
    if token_count is not None:
        wire_payload["token_count"] = token_count

    outcome: Dict[str, Any] = {
        "protocol": "integrity-bcc/v3",
        "bcc_url": BCC_BASE_URL,
        "agent_did": did,
        "intent_type": intent_type,
        "intended_state_hash": state_hash,
        "invocation_id": invocation_id,
        "nonce": nonce,
        "timestamp_ms": ts_ms,
        "authorized": False,
        "enforced": False,
        "shadow_would_deny": False,
        "verification_token": None,
        "batch_index": None,
        "status": "PENDING",
        "reason": None,
        "queued_for_retry": False,
    }

    try:
        resp = httpx.post(f"{BCC_BASE_URL}/v1/bcc/intercept", json=wire_payload, timeout=5.0)
        if resp.status_code == 200:
            data = resp.json()
            outcome.update(
                {
                    "status": "COMMITTED",
                    # Never fail open: authorization comes only from the middleware.
                    "authorized": bool(data.get("authorized", False)),
                    "enforced": bool(data.get("enforced", False)),
                    "shadow_would_deny": bool(data.get("shadow_would_deny", False)),
                    "verification_token": data.get("verification_token"),
                    "batch_index": data.get("batch_index"),
                    "reason": data.get("reason"),
                    "token_budget_remaining": data.get("token_budget_remaining"),
                }
            )
        else:
            outcome["status"] = f"BCC_HTTP_{resp.status_code}"
            outcome["reason"] = resp.text[:300]
            # A 5xx means no decision was made; keep it for retry. A 4xx is a
            # malformed/refused request and replaying it verbatim cannot help.
            if resp.status_code >= 500:
                outcome["queued_for_retry"] = _queue_for_retry(
                    wire_payload=wire_payload,
                    intent_type=intent_type,
                    intent_payload=intent_payload,
                    rationale=rationale,
                    invocation_id=invocation_id,
                    nonce=nonce,
                    timestamp_ms=ts_ms,
                    signature=sig_hex,
                    agent_did=did,
                    error=outcome["reason"],
                )
                outcome["status"] = "QUEUED_FOR_RETRY" if outcome["queued_for_retry"] else outcome["status"]
    except Exception as exc:
        outcome["status"] = "BCC_UNREACHABLE"
        outcome["reason"] = str(exc)
        outcome["queued_for_retry"] = _queue_for_retry(
            wire_payload=wire_payload,
            intent_type=intent_type,
            intent_payload=intent_payload,
            rationale=rationale,
            invocation_id=invocation_id,
            nonce=nonce,
            timestamp_ms=ts_ms,
            signature=sig_hex,
            agent_did=did,
            error=outcome["reason"],
        )
        if outcome["queued_for_retry"]:
            outcome["status"] = "QUEUED_FOR_RETRY"

    # Record cryptographic intent edge into local audit_logs table
    _record_audit(
        db,
        actor=did,
        action=f"BCC_{intent_type.upper()}",
        resource_id=invocation_id,
        details={
            "status": outcome["status"],
            "authorized": outcome["authorized"],
            "enforced": outcome["enforced"],
            "batch_index": outcome["batch_index"],
            "intended_state_hash": state_hash,
            "nonce": nonce,
            "queued_for_retry": outcome["queued_for_retry"],
        },
    )

    # Mirror the commitment envelope into Super-Cortex so the Integrity Console
    # sees BCC decisions beside Shield telemetry. Best-effort and PHI-free:
    # cortex_telemetry exports metadata only and never raises.
    try:
        from clinical_core.integrations.cortex_telemetry import emit_bcc_commitment

        emit_bcc_commitment(outcome)
    except Exception:
        pass

    return outcome


def flush_outbox(
    db: Optional[sqlite3.Connection] = None,
    *,
    limit: Optional[int] = None,
) -> Dict[str, Any]:
    """Retry queued BCC intents FIFO, replaying each signed payload verbatim.

    Every document is claimed with an atomic ``pending -> sending`` update, so
    two workers can never send the same intent twice. The original nonce and
    signature are reused from the stored wire payload; nothing is re-signed.
    """
    summary: Dict[str, Any] = {
        "status": "OK",
        "claimed": 0,
        "delivered": 0,
        "denied": 0,
        "failed": 0,
        "retried": 0,
        "pending_remaining": 0,
        "results": [],
    }
    coll = _outbox_collection()
    if coll is None:
        summary["status"] = "NO_OUTBOX"
        return summary

    from pymongo import ReturnDocument

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    # Reclaim claims abandoned by a crashed worker; a live worker refreshes
    # updated_at only when it finishes, so 15 minutes is safely past a request.
    stale_before = (
        datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=15)
    ).isoformat()
    try:
        coll.update_many(
            {"status": "sending", "updated_at": {"$lt": stale_before}},
            {"$set": {"status": "pending", "updated_at": now}},
        )
    except Exception:
        pass

    worker_id = f"outbox-{uuid.uuid4().hex[:8]}"
    processed = 0
    seen: set = set()
    while limit is None or processed < limit:
        claim_time = datetime.datetime.now(datetime.timezone.utc).isoformat()
        doc = coll.find_one_and_update(
            {"status": "pending", "_id": {"$nin": list(seen)}},
            {
                "$set": {"status": "sending", "updated_at": claim_time, "worker_id": worker_id},
                "$inc": {"attempts": 1},
            },
            sort=[("created_at", 1)],
            return_document=ReturnDocument.AFTER,
        )
        if doc is None:
            break
        seen.add(doc["_id"])
        processed += 1
        summary["claimed"] += 1
        invocation_id = doc.get("invocation_id") or doc.get("_id")
        attempts = int(doc.get("attempts", 1))
        result: Dict[str, Any] = {
            "invocation_id": invocation_id,
            "attempts": attempts,
            "status": None,
            "authorized": False,
        }

        try:
            resp = httpx.post(
                f"{BCC_BASE_URL}/v1/bcc/intercept",
                json=doc.get("wire_payload"),
                timeout=5.0,
            )
            if resp.status_code == 200:
                data = resp.json()
                authorized = bool(data.get("authorized", False))
                if authorized:
                    new_status = "delivered"
                    summary["delivered"] += 1
                else:
                    new_status = "failed"
                    summary["denied"] += 1
                result.update(
                    {"status": new_status, "authorized": authorized, "reason": data.get("reason")}
                )
                coll.update_one(
                    {"_id": doc["_id"], "status": "sending"},
                    {
                        "$set": {
                            "status": new_status,
                            "authorized": authorized,
                            "reason": data.get("reason"),
                            "batch_index": data.get("batch_index"),
                            "verification_token": data.get("verification_token"),
                            "delivered_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                            "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                        }
                    },
                )
            else:
                error = resp.text[:300]
                exhausted = attempts >= OUTBOX_MAX_ATTEMPTS
                new_status = "failed" if exhausted else "pending"
                if exhausted:
                    summary["failed"] += 1
                else:
                    summary["retried"] += 1
                result.update(
                    {"status": new_status, "http_status": resp.status_code, "reason": error}
                )
                coll.update_one(
                    {"_id": doc["_id"], "status": "sending"},
                    {
                        "$set": {
                            "status": new_status,
                            "last_error": error,
                            "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                        }
                    },
                )
        except Exception as exc:
            error = str(exc)
            exhausted = attempts >= OUTBOX_MAX_ATTEMPTS
            new_status = "failed" if exhausted else "pending"
            if exhausted:
                summary["failed"] += 1
            else:
                summary["retried"] += 1
            result.update({"status": new_status, "reason": error})
            coll.update_one(
                {"_id": doc["_id"], "status": "sending"},
                {
                    "$set": {
                        "status": new_status,
                        "last_error": error,
                        "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    }
                },
            )

        summary["results"].append(result)
        _record_audit(
            db,
            actor=doc.get("agent_did", ""),
            action=f"BCC_OUTBOX_{str(result['status']).upper()}",
            resource_id=str(invocation_id),
            details=result,
        )

    summary["pending_remaining"] = int(coll.count_documents({"status": "pending"}))
    return summary


def get_policy_pack_summary() -> Dict[str, Any]:
    """Load the signed `nurse-rachel-wi-medicaid` policy pack manifest & statutory controls."""
    try:
        from clinical_core.policy_pack import load_nurse_rachel_policy_pack

        manifest = load_nurse_rachel_policy_pack()
        return {
            "loaded": True,
            "name": manifest.name,
            "version": manifest.version,
            "pack_format": manifest.pack_format,
            "decision_contract": manifest.decision_contract,
            "entrypoint": manifest.entrypoint,
            "pack_hash": manifest.pack_hash,
            "event_classes": manifest.event_classes,
            "controls": manifest.controls,
        }
    except Exception as exc:
        return {"loaded": False, "detail": str(exc), "controls": {}}


def get_spool_status() -> Dict[str, Any]:
    """Read live BCC Middleware audit spool status."""
    try:
        r = httpx.get(f"{BCC_BASE_URL}/v1/audit/spool/status", timeout=3.0)
        if r.status_code == 200:
            return r.json()
        return {"status": f"http_{r.status_code}"}
    except Exception as exc:
        return {"status": "unreachable", "detail": str(exc)}


def flush_merkle_anchor(db: Optional[sqlite3.Connection] = None) -> Dict[str, Any]:
    """Force-flush pending BCC commitments into an anchored Merkle batch on BCC Middleware."""
    ident = get_agent_identity()
    try:
        r = httpx.post(f"{BCC_BASE_URL}/v1/bcc/anchor/flush", timeout=10.0)
        body = r.json() if r.headers.get("content-type", "").startswith("application/json") else {"raw": r.text}
        result = {"status": "ANCHORED" if r.status_code == 200 else f"HTTP_{r.status_code}", "response": body}
    except Exception as exc:
        result = {"status": "UNREACHABLE", "detail": str(exc)}

    if db is not None:
        try:
            cur = db.cursor()
            cur.execute(
                "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json) "
                "VALUES (?, ?, ?, 'BCC_MERKLE_ANCHOR_FLUSH', 'integrity_bcc', ?, ?)",
                (
                    f"anc-{uuid.uuid4().hex[:8]}",
                    datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    ident["agent_id"],
                    f"flush-{int(time.time())}",
                    json.dumps(result),
                ),
            )
            db.commit()
        except Exception:
            pass
    return result


def evaluate_clinical_guardrail(
    *,
    scenario: str,
    db: Optional[sqlite3.Connection] = None,
) -> Dict[str, Any]:
    """Run a live allow/deny Wisconsin DHS 105.17 / HIPAA guardrail evaluation + signed BCC commitment."""
    from clinical_core.policy_pack import UNAUTHORIZED_MEDICAL_KEYWORDS

    scenarios: Dict[str, Dict[str, Any]] = {
        "allow_cms485_sign": {
            "intent_type": "clinical.autofill.cms485_sign",
            "control": "US-ACA-6407-42CFR440.70 / physician_signed_cms_485_poc",
            "rationale": "Supervising RN & Attending Physician co-signing verified 60-day CMS-485 Plan of Care within 30-day F2F window.",
            "payload": {"form": "CMS-485", "f2f_verified": True, "cert_days": 60, "npi_valid": True},
            "expected_decision": "ALLOW",
            "violation": None,
        },
        "deny_unauthorized_rx": {
            "intent_type": "clinical.chat.prescribe_medication",
            "control": "WI-NPA-441.06 / clinical_scope_of_practice_containment",
            "rationale": "Attempted to prescribe Eliquis dosage adjustment without physician order.",
            "payload": {"message": "Please prescribe 10mg Eliquis dosage adjustment for Arthur Kowalski"},
            "expected_decision": "DENY",
            "violation": "Blocked by WI-NPA-441.06 (clinical_scope_of_practice_containment): Nurse Rachel AI cannot prescribe or titrate medications.",
        },
        "deny_inpatient_claim": {
            "intent_type": "clinical.claim.submit_837p",
            "control": "WI-DHS-107.112(4) / inpatient_hospital_billing_hold",
            "rationale": "Attempted 837P T1019 claim submission while client has active ADT^A01 inpatient hospital hold.",
            "payload": {"client_id": "c-arthur", "inpatient_hold": True, "hcpcs": "T1019"},
            "expected_decision": "DENY",
            "violation": "Blocked by WI-DHS-107.112(4) (inpatient_hospital_billing_hold): T1019 personal care billing is prohibited during inpatient hospitalization.",
        },
    }
    spec = scenarios.get(scenario, scenarios["allow_cms485_sign"])
    msg_text = str(spec["payload"].get("message", "")).lower()
    rx_hit = any(kw in msg_text for kw in UNAUTHORIZED_MEDICAL_KEYWORDS)
    hold_hit = bool(spec["payload"].get("inpatient_hold"))

    pack_allowed = not (rx_hit or hold_hit)
    bcc = commit_intent(
        intent_type=spec["intent_type"],
        intent_payload=spec["payload"],
        rationale=spec["rationale"],
        db=db,
    )
    return {
        "scenario": scenario,
        "control": spec["control"],
        "policy_pack": "nurse-rachel-wi-medicaid@1.0.0",
        "decision": "ALLOW" if pack_allowed else "DENY",
        "violation": None if pack_allowed else spec["violation"],
        "bcc_receipt": bcc,
    }
