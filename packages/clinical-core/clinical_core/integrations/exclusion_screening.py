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
"""

import csv
import io
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from pymongo import DESCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_doc, clean_docs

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


def sync_leie(db: Database, timeout: float = 60.0) -> Dict[str, Any]:
    """Download the public OIG LEIE CSV and upsert it into MongoDB.

    Returns a status dict rather than raising, so API callers always get a
    clear, honest result even when the download fails.
    """
    sync_id = str(uuid.uuid4())
    started = _now()
    db["exclusion_sync_log"].insert_one({
        "id": sync_id,
        "source": "OIG_LEIE",
        "status": "RUNNING",
        "record_count": 0,
        "error_detail": None,
        "started_at": started,
        "completed_at": None,
    })

    try:
        req = urllib.request.Request(
            LEIE_CSV_URL,
            headers={"User-Agent": "NurseRachel-ExclusionScreening/1.0"},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8-sig", errors="replace")
    except Exception as exc:  # noqa: BLE001 -- report any failure honestly
        detail = f"{type(exc).__name__}: {exc}"
        db["exclusion_sync_log"].update_one(
            {"id": sync_id},
            {"$set": {"status": "FAILED", "error_detail": detail, "completed_at": _now()}},
        )
        return {"status": "FAILED", "sync_id": sync_id, "error": detail}

    reader = csv.DictReader(io.StringIO(raw))
    count = 0
    batch: List[Dict[str, Any]] = []
    batch_size = 1000
    now = _now()

    db["exclusion_entries"].delete_many({"source": "OIG_LEIE"})
    for row in reader:
        last = _get(row, "LASTNAME", "LAST NAME")
        first = _get(row, "FIRSTNAME", "FIRST NAME")
        business = _get(row, "BUSNAME", "BUSINESS NAME")
        if not last and not business:
            continue
        batch.append({
            "id": str(uuid.uuid4()),
            "source": "OIG_LEIE",
            "last_name": last,
            "first_name": first,
            "mid_name": _get(row, "MIDNAME", "MIDDLE NAME"),
            "business_name": business,
            "npi": _get(row, "NPI"),
            "upin": _get(row, "UPIN"),
            "dob": _get(row, "DOB"),
            "exclusion_type": _get(row, "EXCLTYPE", "EXCLUSION TYPE"),
            "exclusion_date": _get(row, "EXCLDATE", "EXCLUSION DATE"),
            "reinstated_date": _get(row, "REINDATE", "REINSTATE DATE"),
            "general_desc": _get(row, "GENERAL"),
            "specialty": _get(row, "SPECIALTY"),
            "address": _get(row, "ADDRESS"),
            "city": _get(row, "CITY"),
            "state": _get(row, "STATE"),
            "zip": _get(row, "ZIP"),
            "raw": row,
            "synced_at": now,
        })
        count += 1
        if len(batch) >= batch_size:
            db["exclusion_entries"].insert_many(batch, ordered=False)
            batch.clear()

    if batch:
        db["exclusion_entries"].insert_many(batch, ordered=False)

    db["exclusion_sync_log"].update_one(
        {"id": sync_id},
        {"$set": {"status": "COMPLETE", "record_count": count, "completed_at": _now()}},
    )
    return {"status": "COMPLETE", "sync_id": sync_id, "record_count": count}


def search_leie(
    db: Database,
    last_name: str,
    first_name: Optional[str] = None,
    npi: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Search the locally cached LEIE snapshot in MongoDB."""
    query: Dict[str, Any] = {"source": "OIG_LEIE"}
    if npi:
        query["npi"] = npi
    elif first_name:
        query["last_name"] = {"$regex": re.escape(last_name), "$options": "i"}
        query["first_name"] = {"$regex": re.escape(first_name), "$options": "i"}
    else:
        query["last_name"] = {"$regex": re.escape(last_name), "$options": "i"}
    return clean_docs(db["exclusion_entries"].find(query))


def leie_cache_status(db: Database) -> Dict[str, Any]:
    cached = db["exclusion_entries"].count_documents({"source": "OIG_LEIE"})
    last = db["exclusion_sync_log"].find_one(
        {"source": "OIG_LEIE"},
        sort=[("started_at", DESCENDING)],
    )
    return {
        "cached_record_count": cached,
        "last_sync": clean_doc(last) if last else None,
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
    db: Database,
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
    elif leie_status == "STALE_CACHE" or sam_status in ("NOT_CONFIGURED", "ERROR"):
        overall = "INCOMPLETE"
    else:
        overall = "CLEAR"

    screen_id = str(uuid.uuid4())
    now = _now()
    db["exclusion_screens"].insert_one({
        "id": screen_id,
        "staff_name": f"{first_name} {last_name}",
        "first_name": first_name,
        "last_name": last_name,
        "dob": dob,
        "leie_status": leie_status,
        "leie_match_count": len(leie_matches),
        "leie_matches": leie_matches,
        "sam_status": sam_status,
        "sam_matches": sam_matches,
        "overall_status": overall,
        "screened_at": now,
    })

    return {
        "screen_id": screen_id,
        "staff_name": f"{first_name} {last_name}",
        "leie": {
            "status": leie_status,
            "match_count": len(leie_matches),
            "matches": leie_matches,
            "cache_info": cache,
        },
        "sam_gov": {"status": sam_status, "matches": sam_matches, "detail": sam_result.get("detail")},
        "overall_status": overall,
        "screened_at": now,
        "note": "STALE_CACHE means /api/exclusions/leie/sync has not been run yet. "
                "NOT_CONFIGURED means SAM_GOV_API_KEY is unset. Neither is the same as CLEAR.",
    }
