#!/usr/bin/env python3
"""Package a DQA / surveyor evidence bundle from a running pca-os backend.

The bundle is a timestamped ZIP containing the governance binder, the audit
log, and the forms / PCST seal records, plus a manifest with the SHA-256 of
every file. It is meant to be handed to a state surveyor or kept as
pre-survey evidence.

    .venv/bin/python scripts/surveyor_export.py \
        --base-url https://agency.example.com \
        --token "$PCA_API_TOKEN" \
        --output ~/Documents/surveyor

Authentication failures abort the run loudly and no bundle is written. The
token is never written into the bundle, the manifest, or the console output.

Exit codes: 0 = bundle written, 2 = bad arguments, 3 = authentication failed,
4 = backend unreachable or returned an error.
"""

from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Tuple

TOOL_VERSION = "1.0.0"
USER_AGENT = f"pca-os-surveyor-export/{TOOL_VERSION}"

# (bundle filename, API path, description)
ENDPOINTS: Tuple[Tuple[str, str, str], ...] = (
    ("governance_binder.json", "/api/governance/status", "Latest sealed DQA governance binder"),
    ("audit_logs.json", "/api/system/audit-logs?limit={audit_limit}", "HIPAA audit log (Mongo first, SQLite fallback)"),
    ("forms_seals.json", "/api/forms", "Managed forms with sha256_seal"),
    ("pcst_seals.json", "/api/pcst", "PCST F-11133 screens with sha256_seal"),
)

#: Field names whose values are secrets and must never enter an evidence bundle.
SECRET_KEYS = frozenset(
    {
        "token",
        "access_token",
        "refresh_token",
        "id_token",
        "authorization",
        "cookie",
        "session",
        "password",
        "password_hash",
        "password_salt",
        "secret",
        "client_secret",
        "api_key",
        "apikey",
        "mongo_uri",
        "mongodb_uri",
        "database_url",
        "private_key",
    }
)


class AuthError(RuntimeError):
    """The backend rejected the supplied credentials."""


class FetchError(RuntimeError):
    """The backend could not be reached or returned an unexpected error."""


# ---------------------------------------------------------------------------
# Fetching and scrubbing
# ---------------------------------------------------------------------------


def _auth_headers(token: str) -> Dict[str, str]:
    headers = {"Accept": "application/json", "User-Agent": USER_AGENT}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def fetch_json(base_url: str, path: str, token: str, timeout: float) -> Any:
    """GET one API path and decode JSON, raising AuthError / FetchError."""
    url = base_url.rstrip("/") + path
    # Never echo the token, even if a caller put it in the URL.
    parts = urllib.parse.urlsplit(url)
    netloc = parts.hostname or ""
    if parts.port:
        netloc = f"{netloc}:{parts.port}"
    display = urllib.parse.urlunsplit((parts.scheme, netloc, parts.path, parts.query, ""))
    request = urllib.request.Request(url, headers=_auth_headers(token), method="GET")
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw = response.read()
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")[:300]
        if exc.code in (401, 403):
            raise AuthError(f"authentication failed (HTTP {exc.code}) for {display}: {body}") from exc
        raise FetchError(f"HTTP {exc.code} from {display}: {body}") from exc
    except urllib.error.URLError as exc:
        raise FetchError(f"cannot reach {display}: {exc.reason}") from exc
    except TimeoutError as exc:
        raise FetchError(f"timeout after {timeout}s from {display}") from exc

    try:
        return json.loads(raw.decode("utf-8") or "null")
    except json.JSONDecodeError as exc:
        raise FetchError(f"non-JSON response from {display}: {exc}") from exc


def scrub(value: Any) -> Any:
    """Recursively redact secret-looking fields and connection strings."""
    if isinstance(value, dict):
        return {
            key: "[REDACTED]" if str(key).lower() in SECRET_KEYS else scrub(item)
            for key, item in value.items()
        }
    if isinstance(value, list):
        return [scrub(item) for item in value]
    if isinstance(value, str) and value.startswith(("mongodb://", "mongodb+srv://", "postgres://", "postgresql://")):
        return "[REDACTED-CONNECTION-STRING]"
    return value


def _json_bytes(payload: Any) -> bytes:
    return (json.dumps(payload, indent=2, sort_keys=True, default=str) + "\n").encode("utf-8")


def _seal_summary(payload: Any, collection_key: str) -> List[Dict[str, Any]]:
    """Project id/status/seal fields out of a list-style API response."""
    records = payload.get(collection_key, []) if isinstance(payload, dict) else []
    summary = []
    for record in records:
        if not isinstance(record, dict):
            continue
        summary.append(
            {
                key: record.get(key)
                for key in ("id", "form_number", "title", "client_id", "client_name", "status", "sha256_seal", "created_at")
                if key in record
            }
        )
    return summary


# ---------------------------------------------------------------------------
# Bundle
# ---------------------------------------------------------------------------


def build_bundle(base_url: str, token: str, output_dir: Path, audit_limit: int, timeout: float) -> Path:
    fetched_at = datetime.datetime.now(datetime.timezone.utc)
    payloads: Dict[str, Any] = {}
    manifest_files: List[Dict[str, Any]] = []

    for filename, path_template, description in ENDPOINTS:
        path = path_template.format(audit_limit=audit_limit)
        payload = scrub(fetch_json(base_url, path, token, timeout))
        payloads[filename] = payload
        manifest_files.append(
            {
                "file": filename,
                "endpoint": path,
                "description": description,
                "fetched_at": fetched_at.isoformat(),
            }
        )
        print(f"  fetched {path}")

    # Human-readable seal projections alongside the full records.
    payloads["forms_seals_summary.json"] = _seal_summary(payloads["forms_seals.json"], "forms")
    payloads["pcst_seals_summary.json"] = _seal_summary(payloads["pcst_seals.json"], "screens")
    manifest_files.extend(
        [
            {
                "file": "forms_seals_summary.json",
                "endpoint": "(derived from /api/forms)",
                "description": "Form id/status/sha256_seal projection",
                "fetched_at": fetched_at.isoformat(),
            },
            {
                "file": "pcst_seals_summary.json",
                "endpoint": "(derived from /api/pcst)",
                "description": "PCST id/status/sha256_seal projection",
                "fetched_at": fetched_at.isoformat(),
            },
        ]
    )

    metadata = {
        "tool": USER_AGENT,
        "generated_at": fetched_at.isoformat(),
        "base_url": base_url,
        "audit_limit": audit_limit,
        "endpoints": [entry["endpoint"] for entry in manifest_files],
        "counts": {
            "audit_logs": len((payloads["audit_logs.json"] or {}).get("logs", [])),
            "forms": len((payloads["forms_seals.json"] or {}).get("forms", [])),
            "pcst_screens": len((payloads["pcst_seals.json"] or {}).get("screens", [])),
        },
        "handling": "CONFIDENTIAL - contains PHI. Store and transmit per the agency HIPAA policy.",
    }
    payloads["metadata.json"] = metadata
    manifest_files.append(
        {
            "file": "metadata.json",
            "endpoint": "(generated)",
            "description": "Bundle metadata (no credentials)",
            "fetched_at": fetched_at.isoformat(),
        }
    )

    output_dir.mkdir(parents=True, exist_ok=True)
    stamp = fetched_at.strftime("%Y%m%dT%H%M%SZ")
    zip_path = output_dir / f"surveyor-evidence-{stamp}.zip"

    manifest_entries = []
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
        for entry in manifest_files:
            data = _json_bytes(payloads[entry["file"]])
            bundle.writestr(entry["file"], data)
            manifest_entries.append(
                {
                    **entry,
                    "bytes": len(data),
                    "sha256": hashlib.sha256(data).hexdigest(),
                }
            )

        manifest = {
            "tool": USER_AGENT,
            "created_at": fetched_at.isoformat(),
            "base_url": base_url,
            "algorithm": "sha256",
            "files": manifest_entries,
        }
        bundle.writestr("manifest.json", _json_bytes(manifest))

    return zip_path


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Export a DQA/surveyor evidence bundle from a running pca-os backend")
    parser.add_argument("--base-url", required=True, help="backend origin, e.g. https://agency.example.com")
    parser.add_argument("--token", default=os.environ.get("PCA_API_TOKEN", ""), help="Bearer token (or PCA_API_TOKEN)")
    parser.add_argument("--output", default=".", help="directory for the ZIP (default: current directory)")
    parser.add_argument("--audit-limit", type=int, default=1000, help="maximum audit rows to include (default: 1000)")
    parser.add_argument("--timeout", type=float, default=30.0, help="per-request timeout in seconds")
    args = parser.parse_args(argv)

    if not args.base_url.startswith(("http://", "https://")):
        print("ERROR: --base-url must start with http:// or https://", file=sys.stderr)
        return 2
    if args.audit_limit <= 0:
        print("ERROR: --audit-limit must be positive", file=sys.stderr)
        return 2
    if not args.token:
        print("WARNING: no token supplied; the backend will reject the request if auth is required.", file=sys.stderr)

    print(f"Surveyor evidence export from {args.base_url}")
    try:
        zip_path = build_bundle(args.base_url, args.token, Path(args.output), args.audit_limit, args.timeout)
    except AuthError as exc:
        print(f"AUTH FAILED: {exc}", file=sys.stderr)
        return 3
    except FetchError as exc:
        print(f"EXPORT FAILED: {exc}", file=sys.stderr)
        return 4

    digest = hashlib.sha256(zip_path.read_bytes()).hexdigest()
    print(f"Bundle written: {zip_path}")
    print(f"Bundle SHA-256: {digest}")
    print("The bundle contains PHI; handle it per the agency HIPAA policy.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
