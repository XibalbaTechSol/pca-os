"""Caregiver exclusion/sanction screening against genuinely public federal data sources.

Two independent sources, confirmed during API-access research (see
docs/superpowers/specs/2026-11-09-external-api-access-matrix.md):

- OIG LEIE (List of Excluded Individuals/Entities): a public-domain bulk CSV
  published by HHS-OIG for exactly this kind of redistribution/search use.
  No API key required. Synced locally rather than queried live, since it is a
  distributed file, not a live lookup API.
- SAM.gov Exclusions API v4: a real federal API, but it requires a SAM.gov
  account + API key (SAM_GOV_API_KEY env var). When no key is configured,
  this module reports that honestly (NOT_CONFIGURED) rather than fabricating
  a "cleared" result -- the prior background-check mock in this codebase
  always returned "CLEARED" regardless of input, which is unsafe for
  anything feeding a hiring decision.

Known caveat found during implementation: in this development environment,
oig.hhs.gov's TLS certificate chain fails verification (missing intermediate
certificate) even though other .hhs.gov hosts like npiregistry.cms.hhs.gov
verify cleanly. This module does NOT disable certificate verification to
work around that -- whoever deploys this should confirm the chain verifies
in their own environment (it may be a sandbox-specific CA bundle gap, or a
genuine server misconfiguration affecting everyone) before relying on
unattended LEIE syncs.
"""

import csv
import io
import json
import os
import sqlite3
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

LEIE_CSV_URL = "https://oig.hhs.gov/exclusions/downloadables/UPDATED.csv"
SAM_EXCLUSIONS_API_URL = "https://api.sam.gov/entity-information/v3/exclusions"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _get(row: Dict[str, str], *candidates: str) -> str:
    """Case/spacing-tolerant lookup across known LEIE header-name variants."""
    normalized = {k.strip().upper().replace(" ", ""): v for k, v in row.items()}
    for c in candidates:
        v = normalized.get(c.strip().upper().replace(" ", ""))
        if v:
            return v.strip()
    return ""


def sync_leie(db: sqlite3.Connection, timeout: float = 60.0) -> Dict[str, Any]:
    """Download the public OIG LEIE CSV and upsert it into the local cache.

    Returns a status dict rather than raising, so API callers always get a
    clear, honest result even when the download fails (e.g. the TLS chain
    issue noted above, or no network access in a given environment).
    """
    sync_id = str(uuid.uuid4())
    started = _now()
    cur = db.cursor()
    cur.execute(
        "INSERT INTO exclusion_sync_log (id, source, status, record_count, error_detail, started_at) "
        "VALUES (?, 'OIG_LEIE', 'RUNNING', 0, NULL, ?)",
        (sync_id, started),
    )
    db.commit()

    try:
        req = urllib.request.Request(
            LEIE_CSV_URL,
            headers={"User-Agent": "NurseRachel-ExclusionScreening/1.0"},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8-sig", errors="replace")
    except Exception as exc:  # noqa: BLE001 -- deliberately broad: any failure must be reported, not crash the API
        detail = f"{type(exc).__name__}: {exc}"
        cur.execute(
            "UPDATE exclusion_sync_log SET status='FAILED', error_detail=?, completed_at=? WHERE id=?",
            (detail, _now(), sync_id),
        )
        db.commit()
        return {"status": "FAILED", "sync_id": sync_id, "error": detail}

    reader = csv.DictReader(io.StringIO(raw))
    count = 0
    cur.execute("DELETE FROM exclusion_entries WHERE source = 'OIG_LEIE'")
    for row in reader:
        last = _get(row, "LASTNAME", "LAST NAME")
        first = _get(row, "FIRSTNAME", "FIRST NAME")
        business = _get(row, "BUSNAME", "BUSINESS NAME")
        if not last and not business:
            continue  # skip rows that match neither a person nor a business name
        cur.execute(
            """
            INSERT INTO exclusion_entries
            (id, source, last_name, first_name, mid_name, business_name, npi, upin, dob,
             exclusion_type, exclusion_date, reinstated_date, general_desc, specialty,
             address, city, state, zip, raw_json, synced_at)
            VALUES (?, 'OIG_LEIE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(uuid.uuid4()),
                last, first,
                _get(row, "MIDNAME", "MIDDLE NAME"),
                business,
                _get(row, "NPI"),
                _get(row, "UPIN"),
                _get(row, "DOB"),
                _get(row, "EXCLTYPE", "EXCLUSION TYPE"),
                _get(row, "EXCLDATE", "EXCLUSION DATE"),
                _get(row, "REINDATE", "REINSTATE DATE"),
                _get(row, "GENERAL"),
                _get(row, "SPECIALTY"),
                _get(row, "ADDRESS"),
                _get(row, "CITY"),
                _get(row, "STATE"),
                _get(row, "ZIP"),
                json.dumps(row),
                _now(),
            ),
        )
        count += 1

    cur.execute(
        "UPDATE exclusion_sync_log SET status='COMPLETE', record_count=?, completed_at=? WHERE id=?",
        (count, _now(), sync_id),
    )
    db.commit()
    return {"status": "COMPLETE", "sync_id": sync_id, "record_count": count}


def search_leie(
    db: sqlite3.Connection,
    last_name: str,
    first_name: Optional[str] = None,
    npi: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Search the locally cached LEIE snapshot. Returns an empty list if never synced --
    callers should check /api/exclusions/leie/status before treating an empty result as clean."""
    cur = db.cursor()
    if npi:
        cur.execute("SELECT * FROM exclusion_entries WHERE source='OIG_LEIE' AND npi = ?", (npi,))
    elif first_name:
        cur.execute(
            "SELECT * FROM exclusion_entries WHERE source='OIG_LEIE' AND last_name LIKE ? AND first_name LIKE ?",
            (f"%{last_name}%", f"%{first_name}%"),
        )
    else:
        cur.execute(
            "SELECT * FROM exclusion_entries WHERE source='OIG_LEIE' AND last_name LIKE ?",
            (f"%{last_name}%",),
        )
    return [dict(r) for r in cur.fetchall()]


def leie_cache_status(db: sqlite3.Connection) -> Dict[str, Any]:
    cur = db.cursor()
    cur.execute("SELECT COUNT(*) AS c FROM exclusion_entries WHERE source='OIG_LEIE'")
    cached = cur.fetchone()["c"]
    cur.execute(
        "SELECT * FROM exclusion_sync_log WHERE source='OIG_LEIE' ORDER BY started_at DESC LIMIT 1"
    )
    last = cur.fetchone()
    return {
        "cached_record_count": cached,
        "last_sync": dict(last) if last else None,
        "ready": cached > 0,
    }


def search_sam_gov(name: str, api_key: Optional[str] = None) -> Dict[str, Any]:
    """Query the real SAM.gov Exclusions API v4. Requires an API key (SAM_GOV_API_KEY env var
    or the api_key parameter). Returns NOT_CONFIGURED -- never a fabricated "clear" result --
    when no key is available."""
    key = api_key or os.environ.get("SAM_GOV_API_KEY")
    if not key:
        return {
            "status": "NOT_CONFIGURED",
            "detail": "SAM_GOV_API_KEY is not set. Register a SAM.gov account and API key to enable this check.",
            "matches": [],
        }

    params = urllib.parse.urlencode({"api_key": key, "q": name})
    url = f"{SAM_EXCLUSIONS_API_URL}?{params}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "NurseRachel-ExclusionScreening/1.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        matches = data.get("exclusionDetails", data.get("results", []))
        return {"status": "QUERIED", "matches": matches, "match_count": len(matches)}
    except urllib.error.HTTPError as exc:
        return {"status": "ERROR", "detail": f"HTTP {exc.code}: {exc.reason}", "matches": []}
    except Exception as exc:  # noqa: BLE001
        return {"status": "ERROR", "detail": f"{type(exc).__name__}: {exc}", "matches": []}


def screen_individual(
    db: sqlite3.Connection,
    first_name: str,
    last_name: str,
    dob: Optional[str] = None,
) -> Dict[str, Any]:
    """Composite OIG LEIE + SAM.gov screen for one person. Every status is honest about
    its own confidence -- STALE_CACHE/NOT_CONFIGURED are real outcomes, not failures to hide."""
    cache = leie_cache_status(db)
    leie_matches = search_leie(db, last_name, first_name) if cache["ready"] else []
    leie_status = "CLEAR" if cache["ready"] and not leie_matches else (
        "POTENTIAL_MATCH" if leie_matches else "STALE_CACHE"
    )

    sam_result = search_sam_gov(f"{first_name} {last_name}")
    sam_matches = sam_result.get("matches", [])
    sam_status = (
        "POTENTIAL_MATCH" if sam_matches else
        ("CLEAR" if sam_result["status"] == "QUERIED" else sam_result["status"])
    )

    if leie_status == "POTENTIAL_MATCH" or sam_status == "POTENTIAL_MATCH":
        overall = "REVIEW_REQUIRED"
    elif leie_status == "STALE_CACHE" or sam_status == "NOT_CONFIGURED" or sam_status == "ERROR":
        overall = "INCOMPLETE"
    else:
        overall = "CLEAR"

    screen_id = str(uuid.uuid4())
    now = _now()
    cur = db.cursor()
    cur.execute(
        """
        INSERT INTO exclusion_screens
        (id, staff_name, first_name, last_name, dob, leie_status, leie_match_count,
         leie_matches_json, sam_status, sam_matches_json, overall_status, screened_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            screen_id, f"{first_name} {last_name}", first_name, last_name, dob,
            leie_status, len(leie_matches), json.dumps(leie_matches),
            sam_status, json.dumps(sam_matches), overall, now,
        ),
    )
    db.commit()

    return {
        "screen_id": screen_id,
        "staff_name": f"{first_name} {last_name}",
        "leie": {"status": leie_status, "match_count": len(leie_matches), "matches": leie_matches,
                 "cache_info": cache},
        "sam_gov": {"status": sam_status, "matches": sam_matches, "detail": sam_result.get("detail")},
        "overall_status": overall,
        "screened_at": now,
        "note": "STALE_CACHE means /api/exclusions/leie/sync has not been run yet. "
                "NOT_CONFIGURED means SAM_GOV_API_KEY is unset. Neither is the same as CLEAR.",
    }
