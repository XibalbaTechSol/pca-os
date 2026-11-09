"""Address geocoding -- real, public, keyless API.

Wraps the Census Bureau's Geocoding Services API (geocoding.geo.census.gov),
a free federal service, no signup or key required. Confirmed live during
implementation against a real Milwaukee address.

Built specifically to fill a confirmed gap: the Sandata Alt-EVV v2.6 spec
requires ClientAddressLatitude/ClientAddressLongitude on every client
address segment, and nothing in this codebase currently produces those
values. This module is the real source for them.
"""

import json
import math
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, Optional

CENSUS_GEOCODER_URL = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"
CENSUS_BENCHMARK = "Public_AR_Current"


def geocode_full_address(single_line_address: str) -> Dict[str, Any]:
    """Geocode an address already stored as one combined string (e.g.
    "1842 N Prospect Ave, Apt 8B, Milwaukee, WI 53202"), as used in the
    clients table. Thin wrapper around geocode_oneline that skips the
    line/city/state/zip split this codebase doesn't otherwise have."""
    return geocode_oneline(single_line_address, "", "", "")


def haversine_distance_ft(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance between two lat/lng points, in feet."""
    r_ft = 20902231.0  # Earth's mean radius in feet
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return r_ft * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def geocode_oneline(address_line: str, city: str, state: str, zip_code: str) -> Dict[str, Any]:
    """Geocode a US address to latitude/longitude via the Census Bureau API.

    Returns a status dict, never raises for a no-match or network failure --
    callers (including anything feeding Sandata) should check `status` before
    trusting the coordinates.
    """
    full_address = f"{address_line}, {city}, {state} {zip_code}".strip(", ")
    params = {"address": full_address, "benchmark": CENSUS_BENCHMARK, "format": "json"}
    url = f"{CENSUS_GEOCODER_URL}?{urllib.parse.urlencode(params)}"

    try:
        req = urllib.request.Request(url, headers={"User-Agent": "NurseRachel-Geocoder/1.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.URLError as exc:
        return {"status": "ERROR", "detail": f"{type(exc).__name__}: {exc}",
                "input_address": full_address, "matched": False}
    except Exception as exc:  # noqa: BLE001
        return {"status": "ERROR", "detail": f"{type(exc).__name__}: {exc}",
                "input_address": full_address, "matched": False}

    matches = data.get("result", {}).get("addressMatches", [])
    if not matches:
        return {
            "status": "NO_MATCH",
            "input_address": full_address,
            "matched": False,
            "note": "Census could not match this address. Check for typos, or it may be a PO "
                    "Box / new construction not yet in the TIGER/Line reference data.",
        }

    best = matches[0]
    coords = best.get("coordinates", {})
    comps = best.get("addressComponents", {})
    # NOTE: addressComponents.fromAddress/toAddress are the TIGER/Line block-face
    # RANGE BOUNDS used for interpolation, not the matched building's own house
    # number -- using either as "the" street number silently produces a wrong
    # address (confirmed: input 789 N Water St returned fromAddress=759).
    # matched_address is Census's own assembled, correct standardized string.
    return {
        "status": "MATCHED",
        "matched": True,
        "input_address": full_address,
        "matched_address": best.get("matchedAddress"),
        "latitude": coords.get("y"),
        "longitude": coords.get("x"),
        "standardized": {
            "street_name": comps.get("streetName"),
            "city": comps.get("city"),
            "state": comps.get("state"),
            "zip": comps.get("zip"),
            "note": "Use matched_address for the full standardized street+number line; "
                    "street number is intentionally omitted here -- Census only returns a "
                    "block-face range, not the specific matched house number, as a separate field.",
        },
        "match_count": len(matches),
        "note": "Multiple candidate matches exist; the closest/first is returned." if len(matches) > 1 else None,
    }
