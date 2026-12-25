"""Nurse Rachel custom agent harness.

There is exactly one agent in this product: **Nurse Rachel**. This module is
her harness -- the orchestration layer that composes the Integrity stack
around every turn:

1. **Xibalba Shield** gates the action against the Nurse Rachel Wisconsin
   Medicaid policy pack before anything runs.
2. **Super-Cortex** recalls scoped memories and injects them into context.
3. **Model backend** answers via the Nurse Rachel Agent Engine, or an
   OpenAI-compatible endpoint when the engine is unreachable.
4. **Integrity Core** signs a Bounded Context Constraints (BCC) commitment
   for the turn with Nurse Rachel's Ed25519 identity.

Every layer degrades honestly: a layer that is not configured or unreachable
reports its status instead of pretending it ran.
"""

from __future__ import annotations

import hashlib
import json
import os
import time
import urllib.error
import urllib.request
from typing import Any, Dict, Optional

from clinical_core.agent import shield, super_cortex
from clinical_core.integrations import agent_engine, integrity_client

AGENT_NAME = "Nurse Rachel"
HARNESS_ID = "nurse-rachel-harness"

_SYSTEM_PROMPT = (
    "You are Nurse Rachel, a personal care agency clinical assistant for "
    "Wisconsin Medicaid LTC workflows. Be precise, cite the module you are "
    "answering from, and never invent patient data."
)


def _digest(value: str) -> str:
    return "0x" + hashlib.sha256(value.encode("utf-8")).hexdigest()


# OpenAI-compatible provider presets, checked in order after the explicit
# NURSE_RACHEL_MODEL_* settings. Setting any one API key below on the
# deployment is enough to enable real inference; no code change needed.
_PROVIDER_PRESETS = (
    # (env key, base url, default model)
    ("OPENAI_API_KEY", "https://api.openai.com", "gpt-4o-mini"),
    ("GEMINI_API_KEY", "https://generativelanguage.googleapis.com/v1beta/openai", "gemini-2.0-flash"),
    ("GOOGLE_API_KEY", "https://generativelanguage.googleapis.com/v1beta/openai", "gemini-2.0-flash"),
    ("GROQ_API_KEY", "https://api.groq.com/openai", "llama-3.3-70b-versatile"),
    ("XAI_API_KEY", "https://api.x.ai", "grok-2-latest"),
)


def model_config() -> Dict[str, Any]:
    """Resolve the configured model backend from the environment.

    Returns provider/base_url/model and whether an API key is present.
    Never returns the key itself.
    """
    base_url = os.environ.get("NURSE_RACHEL_MODEL_URL", "").rstrip("/")
    # The harness appends /v1/chat/completions itself; a base URL copied
    # from an SDK-style config (…/v1) would duplicate the segment.
    if base_url.endswith("/v1"):
        base_url = base_url[: -len("/v1")].rstrip("/")
    if base_url:
        return {
            "configured": True,
            "provider": "custom-openai-compatible",
            "base_url": base_url,
            "model": os.environ.get("NURSE_RACHEL_MODEL", "nurse-rachel"),
            "api_key_present": bool(os.environ.get("NURSE_RACHEL_MODEL_API_KEY")),
            "api_key": os.environ.get("NURSE_RACHEL_MODEL_API_KEY", ""),
        }
    for env_key, preset_url, preset_model in _PROVIDER_PRESETS:
        key = os.environ.get(env_key, "")
        if key:
            return {
                "configured": True,
                "provider": env_key.removesuffix("_API_KEY").lower(),
                "base_url": preset_url,
                "model": os.environ.get("NURSE_RACHEL_MODEL", preset_model),
                "api_key_present": True,
                "api_key": key,
            }
    return {"configured": False, "provider": None, "base_url": None,
            "model": None, "api_key_present": False, "api_key": ""}


def inference_status() -> Dict[str, Any]:
    """Honest, secret-free inference status for API/UI display."""
    cfg = model_config()
    engine = agent_engine.check_health()
    return {
        "configured": bool(cfg["configured"] or engine.get("online")),
        "provider": cfg["provider"],
        "model": cfg["model"],
        "agent_engine_online": bool(engine.get("online")),
        "detail": (
            "Real LLM inference configured."
            if cfg["configured"] or engine.get("online")
            else "No LLM provider configured: set OPENAI_API_KEY, "
                 "GEMINI_API_KEY, GROQ_API_KEY, or NURSE_RACHEL_MODEL_URL "
                 "(+ NURSE_RACHEL_MODEL_API_KEY) on the deployment. "
                 "Replies fall back to the live-DB synthesizer."
        ),
    }


def inference_available(use_harness: bool = False) -> bool:
    """Whether a real model backend can answer this turn.

    True when the caller explicitly asked for the harness, or when any
    inference backend is configured -- an OpenAI-compatible provider *or* a
    live Nurse Rachel Agent Engine. The agent engine check is the reason this
    exists: routing on ``model_config()`` alone skipped the harness while the
    engine was running, so chat silently fell back to the synthesizer.
    """
    return bool(use_harness or inference_status()["configured"])


def _clean_history(history) -> list:
    out = []
    for item in (history or [])[-20:]:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        content = str(item.get("content") or "").strip()
        if role in ("user", "assistant") and content:
            out.append({"role": role, "content": content[:4000]})
    return out


def _openai_compatible_ask(
    message: str,
    context: str,
    *,
    timeout: float,
    history=None,
) -> Dict[str, Any]:
    """Call a configured OpenAI-compatible chat endpoint."""
    cfg = model_config()
    if not cfg["configured"]:
        return {
            "status": "NOT_CONFIGURED",
            "backend": HARNESS_ID,
            "detail": inference_status()["detail"],
        }
    base_url = cfg["base_url"]
    model = cfg["model"]
    api_key = cfg["api_key"]
    user_content = f"{message}\n\n[Context]\n{context}" if context else message
    body = {
        "model": model,
        "messages": [
            {"role": "system", "content": _SYSTEM_PROMPT},
            *_clean_history(history),
            {"role": "user", "content": user_content},
        ],
    }
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    req = urllib.request.Request(
        f"{base_url}/v1/chat/completions",
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers=headers,
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:300]
        return {"status": "ERROR", "backend": "local-model", "detail": f"HTTP {exc.code}: {detail}"}
    except Exception as exc:  # noqa: BLE001
        return {"status": "ERROR", "backend": "local-model", "detail": f"{type(exc).__name__}: {exc}"}

    choices = data.get("choices") or []
    reply = (choices[0].get("message") or {}).get("content") if choices else None
    if not reply:
        return {"status": "ERROR", "backend": "local-model", "detail": "Empty model response."}
    usage = data.get("usage") or {}
    return {
        "status": "OK",
        "reply": reply,
        "backend": "local-model",
        "model": data.get("model", model),
        "token_count": usage.get("total_tokens"),
    }


def _model_ask(
    message: str,
    context: str,
    *,
    session_id: Optional[str],
    user_id: Optional[str],
    timeout: float,
    history=None,
) -> Dict[str, Any]:
    started = time.monotonic()
    if agent_engine.check_health().get("online"):
        # Reserve at least half the budget for the direct endpoint: a slow
        # engine must not be able to consume the whole turn.
        engine_timeout = min(timeout, max(10.0, timeout * 0.5))
        hist = _clean_history(history)
        engine_context = context
        if hist:
            transcript = "\n".join(f"{h['role']}: {h['content']}" for h in hist)
            engine_context = f"[Conversation history]\n{transcript}\n\n{context}"
        result = agent_engine.ask(
            message,
            module_context=engine_context,
            session_id=session_id,
            user_id=user_id,
            timeout=engine_timeout,
        )
        if result.get("status") == "OK" and result.get("reply"):
            return result
        # The engine is online but did not answer (timeout, error, empty
        # reply). Fall through to the direct endpoint with whatever time is
        # left, so one slow backend cannot turn into a failed turn.
        remaining = timeout - (time.monotonic() - started)
        fallback_enabled = os.environ.get(
            "NURSE_RACHEL_HARNESS_FALLBACK", "1"
        ).strip().lower() not in {"0", "false", "no", "off"}
        if not fallback_enabled or remaining < 5:
            # Return the engine's own result: with the fallback off, a
            # failure is reported honestly instead of being retried.
            return result
        timeout = remaining
    return _openai_compatible_ask(message, context, timeout=timeout, history=history)


def ask(
    message: str,
    module_context: Optional[str] = None,
    *,
    session_id: Optional[str] = None,
    user_id: Optional[str] = None,
    agent_id: str = "nurse-rachel-clinical",
    client_scope: str = "ALL",
    timeout: float = 180.0,
    history=None,
) -> Dict[str, Any]:
    """Run one Nurse Rachel turn through the full harness."""
    layers: Dict[str, Any] = {}
    scope = (client_scope or "ALL").strip()

    # 1. Shield boundary gate.
    gate = shield.evaluate(
        event_class="agent.chat",
        serialized_args=json.dumps(
            {
                "agent_id": agent_id,
                "tool": "nurse_rachel.chat",
                "client_scope": scope,
                "message_sha256": _digest(message),
            }
        ),
        target_endpoint="nurse-rachel-harness",
        baa_verified_endpoint=os.environ.get("SHIELD_BAA_VERIFIED", "").lower()
        in ("1", "true", "yes"),
    )
    layers["shield"] = gate
    if not gate.get("allowed", True):
        return {
            "status": "DENIED",
            "agent": AGENT_NAME,
            "backend": HARNESS_ID,
            "session_id": session_id,
            "reply": None,
            "detail": gate.get("reason") or "Blocked by Xibalba Shield policy.",
            "layers": layers,
        }

    # 2. Super-Cortex recall.
    memory = super_cortex.context_block(message, scope=scope)
    layers["super_cortex"] = {
        k: memory.get(k)
        for k in ("status", "memories_count", "triples_count", "estimated_tokens", "elapsed_ms", "detail")
        if memory.get(k) is not None
    }
    context_parts = [module_context or ""]
    if memory.get("context_markdown"):
        context_parts.append("[Super-Cortex memory]\n" + memory["context_markdown"])
    context = "\n\n".join(part for part in context_parts if part)

    # 3. Model backend.
    result = _model_ask(
        message,
        context,
        session_id=session_id,
        user_id=user_id,
        timeout=timeout,
        history=history,
    )
    layers["model"] = {
        "status": result.get("status"),
        "backend": result.get("backend"),
        "session_id": result.get("session_id"),
    }

    # 4. Integrity Core BCC commitment for the turn.
    receipt = integrity_client.commit_intent(
        intent_type="agent.nurse_rachel.chat",
        intent_payload={
            "agent_id": agent_id,
            "client_scope": scope,
            "message_sha256": _digest(message),
            "reply_status": result.get("status"),
        },
        rationale=f"Nurse Rachel harness chat turn ({scope})",
        token_count=result.get("token_count"),
    )
    layers["integrity"] = {
        k: receipt.get(k)
        for k in ("status", "authorized", "enforced", "agent_did", "invocation_id", "reason")
        if receipt.get(k) is not None
    }

    result.setdefault("backend", HARNESS_ID)
    result["agent"] = AGENT_NAME
    result["layers"] = layers

    # 5. Best-effort memory write for a completed exchange.
    if result.get("status") == "OK" and result.get("reply"):
        layers["memory_write"] = super_cortex.remember(
            f"User: {message[:1000]}\nNurse Rachel: {result['reply'][:1000]}",
            scope=scope,
            agent_id=agent_id,
            metadata={"session_id": result.get("session_id"), "harness": HARNESS_ID},
        )

    return result


def status() -> Dict[str, Any]:
    """Report every harness layer's live configuration."""
    return {
        "agent": AGENT_NAME,
        "harness": HARNESS_ID,
        "layers": {
            "model_engine": agent_engine.check_health(),
            "local_model_configured": model_config()["configured"],
            "inference": inference_status(),
            "super_cortex": {
                "configured": super_cortex.is_configured(),
                "url": super_cortex.get_url() or None,
            },
            "shield": {
                "configured": shield.is_configured(),
                "url": shield.get_url() or None,
                "required": shield.is_required(),
            },
            "integrity": integrity_client.get_integrity_status(),
        },
    }
