"""Super-Cortex memory adapter for the Nurse Rachel harness.

Super-Cortex is the Navigational Engine for Verifiable Autonomy in the
Integrity ecosystem. This adapter talks to its studio HTTP API:

- ``GET  /api/context/inject`` -- hybrid recall rendered as context markdown
- ``POST /api/remember``       -- persist a memory with provenance

Configuration:
- ``SUPER_CORTEX_URL``      base URL, e.g. ``http://127.0.0.1:4174``
- ``SUPER_CORTEX_API_KEY``  optional bearer/tenant API key
- ``SUPER_CORTEX_SCOPE``    default scope (falls back to the chat scope)

Every call returns an honest status dict. Nothing is fabricated when the
service is not configured or unreachable.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, Optional

DEFAULT_TIMEOUT = 8.0


def get_url() -> str:
    return os.environ.get("SUPER_CORTEX_URL", "").rstrip("/")


def get_api_key() -> str:
    return os.environ.get("SUPER_CORTEX_API_KEY", "")


def is_configured() -> bool:
    return bool(get_url())


def _request(
    method: str,
    path: str,
    *,
    params: Optional[Dict[str, Any]] = None,
    body: Optional[Dict[str, Any]] = None,
    timeout: float = DEFAULT_TIMEOUT,
) -> Dict[str, Any]:
    url = get_url() + path
    if params:
        url += "?" + urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    key = get_api_key()
    if key:
        headers["Authorization"] = f"Bearer {key}"
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
    return json.loads(raw) if raw else {}


def status(timeout: float = DEFAULT_TIMEOUT) -> Dict[str, Any]:
    """Live Super-Cortex status via GET /api/status (chain, memories, agents)."""
    if not is_configured():
        return {"status": "NOT_CONFIGURED", "connected": False, "detail": "SUPER_CORTEX_URL is not set."}
    try:
        data = _request("GET", "/api/status", timeout=timeout)
    except Exception as exc:  # noqa: BLE001
        return {"status": "UNAVAILABLE", "connected": False, "detail": f"{type(exc).__name__}: {exc}"}
    return {
        "status": "OK",
        "connected": True,
        "chain_valid": bool(data.get("chain_valid")),
        "event_log_count": int(data.get("event_count") or 0),
        "head_hash": data.get("head_hash"),
        "agents_count": int(data.get("agent_count") or 0),
        "facts_count": int(data.get("memories") or 0),
        "entities_count": int(data.get("entities") or 0),
        "relations_count": int(data.get("relations") or 0),
        "sessions_count": int(data.get("sessions") or 0),
        "profile_id": data.get("profile_id"),
        "actor_did": data.get("actor_did"),
    }


def context_block(query: str, scope: str = "ALL", max_tokens: int = 800) -> Dict[str, Any]:
    """Recall relevant memories and render them as a context block."""
    if not is_configured():
        return {"status": "NOT_CONFIGURED", "detail": "SUPER_CORTEX_URL is not set."}
    try:
        data = _request(
            "GET",
            "/api/context/inject",
            params={"q": query, "scope": scope or "shared", "max_tokens": max_tokens},
        )
    except Exception as exc:  # noqa: BLE001
        return {"status": "UNAVAILABLE", "detail": f"{type(exc).__name__}: {exc}"}

    return {
        "status": "OK",
        "scope": data.get("scope"),
        "context_markdown": data.get("context_markdown") or "",
        "memories_count": data.get("memories_count", 0),
        "triples_count": data.get("triples_count", 0),
        "estimated_tokens": data.get("estimated_tokens", 0),
        "elapsed_ms": data.get("elapsed_ms"),
    }


def remember(
    text: str,
    *,
    scope: str = "ALL",
    agent_id: str = "nurse-rachel",
    metadata: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Persist one memory (with provenance) in Super-Cortex."""
    if not is_configured():
        return {"status": "NOT_CONFIGURED", "detail": "SUPER_CORTEX_URL is not set."}
    if not text.strip():
        return {"status": "SKIPPED", "detail": "Empty memory text."}
    try:
        data = _request(
            "POST",
            "/api/remember",
            body={
                "text": text,
                "scope": scope or "shared",
                "agent_id": agent_id,
                "metadata": metadata or {},
            },
        )
    except Exception as exc:  # noqa: BLE001
        return {"status": "UNAVAILABLE", "detail": f"{type(exc).__name__}: {exc}"}

    return {
        "status": "OK",
        "memory_id": data.get("memory_id"),
        "content_hash": data.get("content_hash"),
        "namespace": data.get("namespace"),
    }
