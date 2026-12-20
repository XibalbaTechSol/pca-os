"""Live Nurse Rachel Agent Engine integration.

Talks to the Atlas Agent Engine orchestration endpoint (`AGENT_STACK_URL`,
default `http://127.0.0.1:3002`) via stdlib `urllib.request`.

Every error returns an honest status dict (`OK`, `UNAVAILABLE`, `TIMEOUT`,
`ERROR`) -- never fabricates a reply.
"""

from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
import uuid
from typing import Any, Dict, Optional

DEFAULT_AGENT_STACK_URL = "http://127.0.0.1:3002"
POLL_INTERVAL_SECONDS = 3.0
HEALTH_CACHE_TTL_SECONDS = 10.0

_health_cache: Dict[str, Any] = {"ts": 0.0, "value": None}


def get_agent_stack_url() -> str:
    return os.environ.get("AGENT_STACK_URL", DEFAULT_AGENT_STACK_URL).rstrip("/")


def check_health(timeout: float = 6.0) -> Dict[str, Any]:
    """Probe GET /api/health on the configured Agent Engine stack (10s cache)."""
    now = time.monotonic()
    cached = _health_cache.get("value")
    if cached is not None and (now - _health_cache.get("ts", 0.0)) < HEALTH_CACHE_TTL_SECONDS:
        return cached

    url = f"{get_agent_stack_url()}/api/health"
    req = urllib.request.Request(url, method="GET", headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            result = {
                "online": data.get("status") == "ok",
                "url": get_agent_stack_url(),
                "component": data.get("component"),
                "version": data.get("version"),
                "active_executions": (data.get("details") or {}).get("active_executions"),
            }
    except Exception as exc:  # noqa: BLE001
        result = {
            "online": False,
            "url": get_agent_stack_url(),
            "detail": f"{type(exc).__name__}: {exc}",
        }

    _health_cache["ts"] = time.monotonic()
    _health_cache["value"] = result
    return result


def _poll_execution(
    base_url: str,
    execution_id: str,
    deadline: float,
) -> Dict[str, Any]:
    url = f"{base_url}/api/v1/executions/{execution_id}"
    while time.monotonic() < deadline:
        time.sleep(POLL_INTERVAL_SECONDS)
        req = urllib.request.Request(url, method="GET", headers={"Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=15.0) as resp:
                body = json.loads(resp.read().decode("utf-8"))
        except Exception:  # noqa: BLE001
            continue
        execution = body.get("execution") or {}
        status = execution.get("status")
        if status == "completed" and execution.get("result"):
            return {
                "status": "OK",
                "reply": execution["result"],
                "backend": "agent_engine",
                "execution_id": execution_id,
            }
        if status in ("failed", "error"):
            return {
                "status": "ERROR",
                "backend": "agent_engine",
                "execution_id": execution_id,
                "detail": execution.get("error") or "The agent run failed.",
            }
    return {
        "status": "TIMEOUT",
        "backend": "agent_engine",
        "execution_id": execution_id,
        "detail": "Agent execution did not complete before timeout.",
    }


def ask(
    message: str,
    module_context: Optional[str] = None,
    session_id: Optional[str] = None,
    user_id: Optional[str] = None,
    timeout: float = 180.0,
) -> Dict[str, Any]:
    """Send one message to the live Nurse Rachel Agent Engine stack."""
    base_url = get_agent_stack_url()
    sid = session_id or f"pca-api-{uuid.uuid4()}"
    uid = user_id or "pca-api-user"

    full_message = message
    if module_context:
        full_message = f"{message}\n\n[UI context: {module_context}]"

    payload = json.dumps({
        "message": full_message,
        "session_id": sid,
        "user_id": uid,
    }).encode("utf-8")

    req = urllib.request.Request(
        f"{base_url}/api/invoke",
        data=payload,
        method="POST",
        headers={
            "Accept": "application/json",
            "Content-Type": "application/json",
        },
    )

    deadline = time.monotonic() + timeout
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:500]
        if exc.code == 409:
            return {
                "status": "BUSY",
                "backend": "agent_engine",
                "session_id": sid,
                "detail": "A previous request is still running in this session.",
            }
        return {
            "status": "ERROR",
            "backend": "agent_engine",
            "session_id": sid,
            "detail": f"HTTP {exc.code}: {detail}",
        }
    except urllib.error.URLError as exc:
        return {
            "status": "UNAVAILABLE",
            "backend": "agent_engine",
            "session_id": sid,
            "detail": f"{type(exc.reason).__name__}: {exc.reason}",
        }
    except TimeoutError:
        return {
            "status": "TIMEOUT",
            "backend": "agent_engine",
            "session_id": sid,
            "detail": f"No response within {timeout}s.",
        }
    except Exception as exc:  # noqa: BLE001
        return {
            "status": "ERROR",
            "backend": "agent_engine",
            "session_id": sid,
            "detail": f"{type(exc).__name__}: {exc}",
        }

    if data.get("result"):
        return {
            "status": "OK",
            "reply": data["result"],
            "backend": "agent_engine",
            "execution_id": data.get("execution_id"),
            "session_id": data.get("session_id") or sid,
        }

    if data.get("execution_id") and data.get("status") != "completed":
        polled = _poll_execution(base_url, data["execution_id"], deadline)
        polled.setdefault("session_id", data.get("session_id") or sid)
        return polled

    return {
        "status": "ERROR",
        "backend": "agent_engine",
        "session_id": data.get("session_id") or sid,
        "detail": data.get("error") or "Agent returned no result.",
    }
