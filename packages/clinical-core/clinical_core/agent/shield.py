"""Xibalba Shield policy gate for the Nurse Rachel harness.

Shield is the boundary-gating layer of the Integrity ecosystem: it evaluates
an action against the signed Nurse Rachel Wisconsin Medicaid policy pack and
returns a permit/deny decision plus an AIS reward.

Two enforcement planes, one decision shape:

- **Device-local (native):** when the ``xibalba-shield`` package is installed,
  ``shield.nurse_rachel.policy_pack.NurseRachelPolicyEvaluator`` evaluates the
  action in-process. This is the enforcer that runs where Nurse Rachel runs.
- **Shared cloud (HTTP):** ``POST /api/shield/nurse-rachel/evaluate`` on the
  fleet-wide Shield service (``SHIELD_URL``, ``SHIELD_TOKEN``,
  ``SHIELD_TENANT_ID``).

``SHIELD_REQUIRED=1`` forces fail-closed when neither plane is available. An
unavailable gate is always reported as such -- never as a permit that was
actually evaluated.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any, Dict, Optional

DEFAULT_TIMEOUT = 8.0
_PERMITTING_EFFECTS = {"PERMIT", "ALLOW"}
_evaluator: Any = None


def get_url() -> str:
    return os.environ.get("SHIELD_URL", "").rstrip("/")


def get_token() -> str:
    return os.environ.get("SHIELD_TOKEN", "")


def get_tenant() -> str:
    return os.environ.get("SHIELD_TENANT_ID", "nurse-rachel")


def is_configured() -> bool:
    return bool(get_url())


def is_required() -> bool:
    explicit = os.environ.get("SHIELD_REQUIRED")
    if explicit is not None:
        return explicit.strip().lower() in ("1", "true", "yes", "on")
    return os.environ.get("PCA_ENV", "development").lower() == "production"


def _unavailable(detail: str) -> Dict[str, Any]:
    required = is_required()
    return {
        "status": "UNAVAILABLE" if is_configured() else "NOT_CONFIGURED",
        "source": "none",
        "allowed": not required,
        "action": "deny" if required else "log_only",
        "reason": detail,
        "fail_closed": required,
    }


def _native_evaluator() -> Any:
    """Cached device-local policy evaluator, or None if Shield isn't installed."""
    global _evaluator
    if _evaluator is None:
        try:
            from shield.nurse_rachel.policy_pack import NurseRachelPolicyEvaluator

            # The wheel ships code only; the signed pack lives with pca-os at
            # clinical_core/packs/nurse-rachel-wi-medicaid.
            from clinical_core.policy_pack import PACK_DIR

            _evaluator = NurseRachelPolicyEvaluator(PACK_DIR)
        except Exception:  # noqa: BLE001
            return None
    return _evaluator


def _native_evaluate(
    *,
    event_class: str,
    serialized_args: str,
    target_endpoint: str,
    baa_verified_endpoint: bool,
    extra: Optional[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    evaluator = _native_evaluator()
    if evaluator is None:
        return None
    policy_input: Dict[str, Any] = {
        "tenant_id": get_tenant(),
        "event_class": event_class,
        "serialized_args": serialized_args,
        "target_endpoint": target_endpoint,
        "baa_verified_endpoint": baa_verified_endpoint,
    }
    if extra:
        policy_input.update(extra)
    try:
        decision = evaluator.evaluate(policy_input)
    except Exception as exc:  # noqa: BLE001
        return _unavailable(f"Native Shield evaluation failed: {type(exc).__name__}: {exc}")
    allowed = str(decision.effect).upper() in _PERMITTING_EFFECTS
    return {
        "status": "OK",
        "source": "native_shield",
        "allowed": allowed,
        "action": "allow" if allowed else "deny",
        "effect": decision.effect,
        "reason": decision.reason_code,
        "control_id": decision.control_id,
        "pack_hash": decision.pack_hash,
        "severity": decision.severity,
        "obligations": list(decision.obligations or ()),
        "ais_reward": None,
    }


def evaluate(
    *,
    event_class: str,
    serialized_args: str,
    target_endpoint: str = "",
    baa_verified_endpoint: bool = False,
    extra: Optional[Dict[str, Any]] = None,
    timeout: float = DEFAULT_TIMEOUT,
) -> Dict[str, Any]:
    """Evaluate one agent action against Shield's Nurse Rachel policy pack."""
    native = _native_evaluate(
        event_class=event_class,
        serialized_args=serialized_args,
        target_endpoint=target_endpoint,
        baa_verified_endpoint=baa_verified_endpoint,
        extra=extra,
    )
    if native is not None:
        return native

    if not is_configured():
        return _unavailable("Neither the native Shield package nor SHIELD_URL is available.")

    payload: Dict[str, Any] = {
        "tenant_id": get_tenant(),
        "event_class": event_class,
        "serialized_args": serialized_args,
        "target_endpoint": target_endpoint,
        "baa_verified_endpoint": baa_verified_endpoint,
    }
    if extra:
        payload.update(extra)

    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    if get_token():
        headers["Authorization"] = f"Bearer {get_token()}"
    req = urllib.request.Request(
        f"{get_url()}/api/shield/nurse-rachel/evaluate",
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers=headers,
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:300]
        return _unavailable(f"Shield HTTP {exc.code}: {detail}")
    except Exception as exc:  # noqa: BLE001
        return _unavailable(f"{type(exc).__name__}: {exc}")

    decision = data.get("decision") or {}
    effect = str(decision.get("effect", "")).upper()
    allowed = decision.get("allowed")
    if allowed is None:
        allowed = effect in _PERMITTING_EFFECTS

    return {
        "status": "OK",
        "allowed": bool(allowed),
        "action": "allow" if allowed else "deny",
        "effect": effect,
        "reason": decision.get("reason_code"),
        "control_id": decision.get("control_id"),
        "pack_hash": decision.get("pack_hash"),
        "severity": decision.get("severity"),
        "ais_reward": data.get("ais_reward"),
    }
