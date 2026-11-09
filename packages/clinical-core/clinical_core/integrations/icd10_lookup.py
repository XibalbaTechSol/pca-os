"""ICD-10-CM diagnosis code lookup -- real, public, keyless API.

Wraps the National Library of Medicine's Clinical Tables API
(clinicaltables.nlm.nih.gov), a free federal service built specifically for
this kind of autocomplete/lookup use, published and maintained by NIH/NLM.
No API key or signup required. Confirmed live during implementation:
default search only matches against the code field, so name/description
search requires the explicit sf=code,name parameter -- both modes are
exposed below.
"""

import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List, Optional

ICD10_API_BASE = "https://clinicaltables.nlm.nih.gov/api/icd10cm/v3/search"


def _call(terms: str, search_fields: Optional[str], max_list: int) -> Dict[str, Any]:
    params = {"terms": terms, "maxList": str(max_list)}
    if search_fields:
        params["sf"] = search_fields
    url = f"{ICD10_API_BASE}?{urllib.parse.urlencode(params)}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "NurseRachel-ICD10Lookup/1.0"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            total, codes, _extra, display = json.loads(resp.read().decode("utf-8"))
        results = [{"code": c, "description": d[1] if len(d) > 1 else ""} for c, d in zip(codes, display)]
        return {"status": "OK", "total_available": total, "results": results}
    except urllib.error.URLError as exc:
        return {"status": "ERROR", "detail": f"{type(exc).__name__}: {exc}", "results": []}
    except Exception as exc:  # noqa: BLE001
        return {"status": "ERROR", "detail": f"{type(exc).__name__}: {exc}", "results": []}


def search_by_description(query: str, max_list: int = 20) -> Dict[str, Any]:
    """Search ICD-10-CM codes by diagnosis description (e.g. 'diabetes', 'pressure ulcer')."""
    return _call(query, search_fields="code,name", max_list=max_list)


def search_by_code_prefix(prefix: str, max_list: int = 20) -> Dict[str, Any]:
    """Search ICD-10-CM codes by code prefix (e.g. 'E11' for diabetes mellitus type 2 family)."""
    return _call(prefix, search_fields=None, max_list=max_list)


def lookup_exact_code(code: str) -> Dict[str, Any]:
    """Look up the description for one exact ICD-10-CM code."""
    result = _call(code.strip().upper(), search_fields=None, max_list=5)
    if result["status"] != "OK":
        return result
    exact = next((r for r in result["results"] if r["code"].upper() == code.strip().upper()), None)
    if exact:
        return {"status": "FOUND", "code": exact["code"], "description": exact["description"]}
    return {"status": "NOT_FOUND", "code": code,
            "note": "No exact match in ICD-10-CM. It may be mistyped, retired, or not a billable code.",
            "close_matches": result["results"]}
