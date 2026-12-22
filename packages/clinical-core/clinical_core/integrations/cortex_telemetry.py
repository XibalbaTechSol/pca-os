"""PHI-safe Super-Cortex telemetry emitter (OTLP/JSON over HTTP).

Nurse Rachel emits *metadata only*: BCC commitment outcomes and Shield policy
decisions. Never clinical notes, member identifiers, intent payloads or
rationales -- Super-Cortex's own redactor is a second line of defense, not the
first.

Configuration (all optional; an unset ``XIBALBA_CORTEX_URL`` disables export)::

    XIBALBA_CORTEX_URL        Super-Cortex base URL, e.g. https://cortex.example.com
    XIBALBA_CORTEX_TOKEN      tenant API key (``sc_live_...``), sent as Bearer
    XIBALBA_CORTEX_SCOPE      scope prefix, default ``agent:nurse-rachel``
    XIBALBA_CORTEX_TIMEOUT_S  request timeout seconds, default 3

The emitter is best-effort by contract: it never raises and a clinical decision
is never blocked on telemetry delivery. Super-Cortex ingests these as OTLP log
records (``POST /v1/logs``), which is also what makes them visible in the
Integrity Console's Cortex memory views.
"""

from __future__ import annotations

import json
import os
import time
import urllib.request
from typing import Any, Mapping

_DEFAULT_SCOPE = "agent:nurse-rachel"
_DEFAULT_SERVICE = "nurse-rachel"
_SCOPE_NAME = "xibalba.nurse-rachel.telemetry"
_SCOPE_VERSION = "1.0.0"

_SEVERITY_NUMBER = {"DEBUG": 5, "INFO": 9, "WARN": 13, "WARNING": 13, "ERROR": 17, "CRITICAL": 21}


def _env(name: str, default: str = "") -> str:
    return (os.environ.get(name) or default).strip()


def cortex_enabled() -> bool:
    """Whether a Super-Cortex endpoint is configured for this process."""
    return bool(_env("XIBALBA_CORTEX_URL"))


def _cortex_base_url() -> str:
    return _env("XIBALBA_CORTEX_URL").rstrip("/")


def _timeout() -> float:
    try:
        return max(0.25, float(_env("XIBALBA_CORTEX_TIMEOUT_S", "3")))
    except ValueError:
        return 3.0


def _scope(scope: str | None) -> str:
    return (scope or _env("XIBALBA_CORTEX_SCOPE", _DEFAULT_SCOPE) or _DEFAULT_SCOPE).strip()


def _attr_value(value: Any) -> dict[str, Any]:
    if isinstance(value, bool):
        return {"boolValue": value}
    if isinstance(value, int):
        return {"intValue": str(value)}
    if isinstance(value, float):
        return {"doubleValue": value}
    if value is None:
        return {"stringValue": ""}
    return {"stringValue": str(value)}


def _attributes(values: Mapping[str, Any]) -> list[dict[str, Any]]:
    """OTLP KeyValue list, dropping None values so absent facts stay absent."""
    return [
        {"key": str(key), "value": _attr_value(value)}
        for key, value in values.items()
        if value is not None
    ]


def _post_logs(payload: dict[str, Any]) -> bool:
    base = _cortex_base_url()
    if not base:
        return False
    if not base.startswith(("http://", "https://")):
        return False
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    token = _env("XIBALBA_CORTEX_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(
        f"{base}/v1/logs",
        data=json.dumps(payload, separators=(",", ":")).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=_timeout()) as response:  # noqa: S310 - scheme checked above
            return 200 <= int(response.status) < 300
    except Exception:
        return False


def emit_cortex_log(
    body: str,
    *,
    severity: str = "INFO",
    attributes: Mapping[str, Any] | None = None,
    scope: str | None = None,
    service_name: str = _DEFAULT_SERVICE,
    agent_id: str | None = None,
    trace_id: str = "",
) -> bool:
    """Export one metadata-only OTLP log record to Super-Cortex.

    Returns ``True`` when Cortex accepted the record, ``False`` when export is
    disabled or delivery failed. Never raises.
    """
    try:
        resolved_scope = _scope(scope)
        resource: dict[str, Any] = {
            "service.name": service_name,
            "cortex.scope": resolved_scope,
        }
        if agent_id:
            resource["agent.id"] = agent_id
        record: dict[str, Any] = {
            "timeUnixNano": str(time.time_ns()),
            "severityText": severity.upper(),
            "severityNumber": _SEVERITY_NUMBER.get(severity.upper(), 9),
            "body": {"stringValue": str(body)[:2048]},
            "attributes": _attributes(attributes or {}),
        }
        if trace_id:
            record["traceId"] = str(trace_id)[:32]
        payload = {
            "resourceLogs": [
                {
                    "resource": {"attributes": _attributes(resource)},
                    "scopeLogs": [
                        {
                            "scope": {"name": _SCOPE_NAME, "version": _SCOPE_VERSION},
                            "logRecords": [record],
                        }
                    ],
                }
            ]
        }
        return _post_logs(payload)
    except Exception:
        return False


def emit_bcc_commitment(outcome: Mapping[str, Any], *, scope: str | None = None) -> bool:
    """Mirror a signed BCC commitment outcome into Super-Cortex.

    Only the commitment envelope is exported -- intent type, decision, hashes,
    nonce and identifiers. The intent payload and rationale stay out: they are
    the two fields that can carry PHI.
    """
    intent_type = str(outcome.get("intent_type") or "unknown")
    status = str(outcome.get("status") or "UNKNOWN")
    authorized = bool(outcome.get("authorized"))
    enforced = bool(outcome.get("enforced"))
    return emit_cortex_log(
        f"BCC {intent_type} -> {status} authorized={authorized} enforced={enforced}",
        severity="INFO" if authorized else "WARN",
        scope=scope,
        agent_id=str(outcome.get("agent_did") or "") or None,
        attributes={
            "telemetry.kind": "bcc_commitment",
            "bcc.protocol": outcome.get("protocol"),
            "bcc.intent_type": intent_type,
            "bcc.status": status,
            "bcc.authorized": authorized,
            "bcc.enforced": enforced,
            "bcc.shadow_would_deny": outcome.get("shadow_would_deny"),
            "bcc.agent_did": outcome.get("agent_did"),
            "bcc.invocation_id": outcome.get("invocation_id"),
            "bcc.intended_state_hash": outcome.get("intended_state_hash"),
            "bcc.verification_token": outcome.get("verification_token"),
            "bcc.batch_index": outcome.get("batch_index"),
            "bcc.nonce": outcome.get("nonce"),
            "bcc.timestamp_ms": outcome.get("timestamp_ms"),
            "bcc.reason": str(outcome.get("reason") or "")[:300] or None,
        },
    )


def emit_shield_decision(
    *,
    event_class: str,
    effect: str,
    allowed: bool,
    reason_code: str,
    control_id: str,
    severity: str = "info",
    pack_hash: str = "",
    receipt_hash: str = "",
    ais_score_1000: float | None = None,
    zone: str = "",
    obligations: list[str] | None = None,
    backend: str = "cloud",
    scope: str | None = None,
) -> bool:
    """Export one Shield policy decision (and its receipt hash) to Super-Cortex.

    ``event_class`` and the decision envelope are metadata; no member data is
    accepted or forwarded.
    """
    return emit_cortex_log(
        f"Shield {event_class}: {effect} {reason_code} ({control_id})",
        severity="INFO" if allowed else "WARN",
        scope=scope,
        attributes={
            "telemetry.kind": "shield_decision",
            "shield.event_class": event_class,
            "shield.effect": effect,
            "shield.allowed": bool(allowed),
            "shield.reason_code": reason_code,
            "shield.control_id": control_id,
            "shield.severity": severity,
            "shield.pack_hash": pack_hash or None,
            "shield.receipt_hash": receipt_hash or None,
            "shield.ais_score_1000": ais_score_1000,
            "shield.zone": zone or None,
            "shield.obligations": ",".join(obligations or []) or None,
            "shield.backend": backend,
        },
    )
