"""Integrity Protocol (BCC Middleware v3.0) Client for Personal Care Agency OS.

Gives the Nurse Rachel / PCA OS agent its own isolated Ed25519 cryptographic
identity (`did:integrity:<sha256(ed25519_pubkey)>`), signs RFC 8785-canonical
Behavioral Commitment Chain (BCC) intents, and submits them to the live
Integrity Protocol BCC Middleware (`/v1/bcc/intercept`) before agent actions.
"""

from __future__ import annotations

import datetime
import hashlib
import json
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

_MULTICODEC_ED25519_PUB = bytes([0xED, 0x01])
_B58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
_LOCK = threading.Lock()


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


def _load_or_create_identity() -> tuple[Ed25519PrivateKey, str, str]:
    """Load or generate Nurse Rachel's isolated Ed25519 keypair, DID, and multibase pubkey."""
    KEY_DIR.mkdir(parents=True, exist_ok=True)
    if KEY_PATH.exists():
        priv = serialization.load_pem_private_key(KEY_PATH.read_bytes(), password=None)
        assert isinstance(priv, Ed25519PrivateKey)
    else:
        priv = Ed25519PrivateKey.generate()
        pem = priv.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption(),
        )
        KEY_PATH.write_bytes(pem)
        try:
            os.chmod(KEY_PATH, 0o600)
        except OSError:
            pass

    raw_pub = priv.public_key().public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    did = "did:integrity:" + hashlib.sha256(raw_pub).hexdigest()
    pub_multibase = "z" + _b58encode(_MULTICODEC_ED25519_PUB + raw_pub)
    return priv, did, pub_multibase


def _next_nonce() -> int:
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


def _canonical_json_bytes(obj: Dict[str, Any]) -> bytes:
    """RFC 8785 (JCS)-compatible canonical UTF-8 JSON for string/int/null commitment dicts."""
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def get_agent_identity() -> Dict[str, str]:
    """Return Nurse Rachel's cryptographic DID and multibase public key."""
    _, did, pub_mb = _load_or_create_identity()
    return {
        "agent_id": did,
        "agent_public_key": pub_mb,
        "key_path": str(KEY_PATH),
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
    """Sign a BCCCommitment with Nurse Rachel's Ed25519 key and POST to Integrity BCC Middleware."""
    priv, did, pub_mb = _load_or_create_identity()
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
        "authorized": True,
        "enforced": False,
        "shadow_would_deny": False,
        "verification_token": None,
        "batch_index": None,
        "status": "OFFLINE_FALLBACK",
        "reason": None,
    }

    try:
        resp = httpx.post(f"{BCC_BASE_URL}/v1/bcc/intercept", json=wire_payload, timeout=5.0)
        if resp.status_code == 200:
            data = resp.json()
            outcome.update(
                {
                    "status": "COMMITTED",
                    "authorized": bool(data.get("authorized", True)),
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
    except Exception as exc:
        outcome["status"] = "BCC_UNREACHABLE"
        outcome["reason"] = str(exc)

    # Record cryptographic intent edge into local audit_logs table
    if db is not None:
        try:
            cur = db.cursor()
            now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
            cur.execute(
                "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json) "
                "VALUES (?, ?, ?, ?, 'integrity_bcc', ?, ?)",
                (
                    f"bcc-{uuid.uuid4().hex[:8]}",
                    now_iso,
                    did,
                    f"BCC_{intent_type.upper()}",
                    invocation_id,
                    json.dumps(
                        {
                            "status": outcome["status"],
                            "authorized": outcome["authorized"],
                            "enforced": outcome["enforced"],
                            "batch_index": outcome["batch_index"],
                            "intended_state_hash": state_hash,
                            "nonce": nonce,
                        }
                    ),
                ),
            )
            db.commit()
        except Exception:
            pass

    # Mirror the commitment envelope into Super-Cortex so the Integrity Console
    # sees BCC decisions beside Shield telemetry. Best-effort and PHI-free:
    # cortex_telemetry exports metadata only and never raises.
    try:
        from clinical_core.integrations.cortex_telemetry import emit_bcc_commitment

        emit_bcc_commitment(outcome)
    except Exception:
        pass

    return outcome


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
