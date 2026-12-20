"""Xibalba Shield policy gate for the Nurse Rachel harness.

Shield is the boundary-gating layer of the Integrity ecosystem: it evaluates
an action against the signed Nurse Rachel Wisconsin Medicaid policy pack and
returns a permit/deny decision plus an AIS reward.

This adapter calls ``POST /api/shield/nurse-rachel/evaluate`` on a running
Shield backend:

- ``SHIELD_URL``          base URL, e.g. ``http://127.0.0.1:8765``
- ``SHIELD_TOKEN``        operator bearer token
- ``SHIELD_TENANT_ID``    tenant id (default ``nurse-rachel``)
- ``SHIELD_REQUIRED``     ``1`` forces fail-closed when Shield is unavailable

When Shield is not configured the gate fails open in development and closed
in production (``PCA_ENV=production``). An unavailable gate is always reported
as such -- never as a permit that was actually evaluated.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any, Dict, Optional

DEFAULT_TIMEOUT = 8.0
_PERMITTING_EFFECTS = {"PERMIT", "ALLOW"}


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
        "allowed": not required,
        "action": "deny" if required else "log_only",
        "reason": detail,
        "fail_closed": required,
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
    if not is_configured():
        return _unavailable("SHIELD_URL is not set.")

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
