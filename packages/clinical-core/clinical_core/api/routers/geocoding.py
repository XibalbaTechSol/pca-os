"""Address Geocoding & Autocomplete -- dedicated module, real public data + local index.

Separate module on purpose: geocoding is consumed by multiple other modules
(EVV client addresses, referral intake, field routing, EHR, CRM) rather than owned by
any one of them. Built specifically to supply ClientAddressLatitude/
ClientAddressLongitude, which the Sandata Alt-EVV v2.6 spec requires on
every client address segment.
"""

import sqlite3
import urllib.parse
import urllib.request
import json
from typing import Any, Dict, List
from fastapi import APIRouter, Depends, Query

from clinical_core.db.database import get_db
from clinical_core.integrations import census_geocoder as svc

router = APIRouter(prefix="/api/geocoding", tags=["Address Geocoding (Public Data)"])

# Curated Wisconsin clinical & residential street reference set for instant offline autofill
WI_ADDRESS_DIRECTORY: List[Dict[str, Any]] = [
    {"label": "1420 N Prospect Ave, Milwaukee, WI 53202", "street": "1420 N Prospect Ave", "city": "Milwaukee", "state": "WI", "zip": "53202", "lat": 43.0528, "lng": -87.8920},
    {"label": "789 N Water St, Milwaukee, WI 53202", "street": "789 N Water St", "city": "Milwaukee", "state": "WI", "zip": "53202", "lat": 43.0402, "lng": -87.9102},
    {"label": "9200 W Wisconsin Ave, Wauwatosa, WI 53226", "street": "9200 W Wisconsin Ave", "city": "Wauwatosa", "state": "WI", "zip": "53226", "lat": 43.0442, "lng": -88.0268},
    {"label": "2900 W Oklahoma Ave, Milwaukee, WI 53215", "street": "2900 W Oklahoma Ave", "city": "Milwaukee", "state": "WI", "zip": "53215", "lat": 42.9889, "lng": -87.9510},
    {"label": "2301 N Lake Dr, Milwaukee, WI 53211", "street": "2301 N Lake Dr", "city": "Milwaukee", "state": "WI", "zip": "53211", "lat": 43.0604, "lng": -87.8781},
    {"label": "600 Highland Ave, Madison, WI 53792", "street": "600 Highland Ave", "city": "Madison", "state": "WI", "zip": "53792", "lat": 43.0766, "lng": -89.4310},
    {"label": "1 W Wilson St, Madison, WI 53703", "street": "1 W Wilson St", "city": "Madison", "state": "WI", "zip": "53703", "lat": 43.0717, "lng": -89.3812},
    {"label": "1000 N Oak Ave, Marshfield, WI 54449", "street": "1000 N Oak Ave", "city": "Marshfield", "state": "WI", "zip": "54449", "lat": 44.6772, "lng": -90.1818},
    {"label": "1910 South Ave, La Crosse, WI 54601", "street": "1910 South Ave", "city": "La Crosse", "state": "WI", "zip": "54601", "lat": 43.7966, "lng": -91.2464},
    {"label": "725 American Ave, Waukesha, WI 53188", "street": "725 American Ave", "city": "Waukesha", "state": "WI", "zip": "53188", "lat": 43.0195, "lng": -88.2412},
    {"label": "2845 Greenbrier Rd, Green Bay, WI 54311", "street": "2845 Greenbrier Rd", "city": "Green Bay", "state": "WI", "zip": "54311", "lat": 44.4926, "lng": -87.9571},
    {"label": "1818 N Meade St, Appleton, WI 54911", "street": "1818 N Meade St", "city": "Appleton", "state": "WI", "zip": "54911", "lat": 44.2798, "lng": -88.3970},
    {"label": "4200 W Burnham St, West Milwaukee, WI 53215", "street": "4200 W Burnham St", "city": "West Milwaukee", "state": "WI", "zip": "53215", "lat": 43.0102, "lng": -87.9675},
    {"label": "835 S 8th St, Sheboygan, WI 53081", "street": "835 S 8th St", "city": "Sheboygan", "state": "WI", "zip": "53081", "lat": 43.7438, "lng": -87.7128},
    {"label": "3801 Spring St, Racine, WI 53405", "street": "3801 Spring St", "city": "Racine", "state": "WI", "zip": "53405", "lat": 42.7336, "lng": -87.8237},
]


@router.get("/lookup")
def lookup(
    address: str = Query(..., min_length=3, description="Street address, e.g. '789 N Water St'"),
    city: str = Query(..., min_length=1),
    state: str = Query("WI", min_length=2, max_length=2),
    zip: str = Query(..., min_length=5, description="5 or 9 digit ZIP"),
):
    """Geocode an address via the live Census Bureau API. Returns status=NO_MATCH
    (not a fabricated coordinate) when the address can't be resolved."""
    return svc.geocode_oneline(address, city, state, zip)


@router.get("/suggest")
def suggest_addresses(
    q: str = Query(..., min_length=2, description="Partial street, city, or ZIP"),
    limit: int = Query(8, ge=1, le=20),
    db: sqlite3.Connection = Depends(get_db),
):
    """Fast address autocomplete combining local SQLite agency addresses, WI reference directory,
    and OpenStreetMap Nominatim US lookup when network is available."""
    ql = q.strip().lower()
    seen: set[str] = set()
    results: List[Dict[str, Any]] = []

    # 1. Local SQLite addresses already in clients / contacts / staff_roster
    cur = db.cursor()
    for sql in (
        "SELECT DISTINCT address FROM clients WHERE address IS NOT NULL AND address != ''",
        "SELECT DISTINCT address FROM contacts WHERE address IS NOT NULL AND address != ''",
        "SELECT DISTINCT address FROM staff_roster WHERE address IS NOT NULL AND address != ''",
    ):
        try:
            cur.execute(sql)
            for row in cur.fetchall():
                addr = str(row[0]).strip()
                if ql in addr.lower() and addr.lower() not in seen:
                    seen.add(addr.lower())
                    results.append({"label": addr, "source": "agency_db"})
        except Exception:
            pass

    # 2. Local Wisconsin reference directory (with lat/lng for Sandata EVV)
    for item in WI_ADDRESS_DIRECTORY:
        if ql in item["label"].lower() and item["label"].lower() not in seen:
            seen.add(item["label"].lower())
            results.append({**item, "source": "wi_directory"})

    # 3. Live OpenStreetMap Nominatim US autocomplete if we still have room & query >= 4 chars
    if len(results) < limit and len(ql) >= 4:
        try:
            params = urllib.parse.urlencode({
                "q": q.strip(),
                "format": "json",
                "addressdetails": 1,
                "countrycodes": "us",
                "limit": max(3, limit - len(results)),
            })
            req = urllib.request.Request(
                f"https://nominatim.openstreetmap.org/search?{params}",
                headers={"User-Agent": "PersonalCareAgencyOS/2.0 (clinical-evv)"},
            )
            with urllib.request.urlopen(req, timeout=2.5) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                for hit in data:
                    addr_obj = hit.get("address", {})
                    house = addr_obj.get("house_number", "")
                    road = addr_obj.get("road", "")
                    city = addr_obj.get("city") or addr_obj.get("town") or addr_obj.get("village") or ""
                    state = addr_obj.get("state", "")
                    postcode = addr_obj.get("postcode", "")
                    street = f"{house} {road}".strip()
                    formatted = ", ".join(p for p in [street, city, f"{state} {postcode}".strip()] if p) or hit.get("display_name", "")
                    if formatted and formatted.lower() not in seen:
                        seen.add(formatted.lower())
                        results.append({
                            "label": formatted,
                            "street": street,
                            "city": city,
                            "state": state,
                            "zip": postcode,
                            "lat": float(hit["lat"]) if hit.get("lat") else None,
                            "lng": float(hit["lon"]) if hit.get("lon") else None,
                            "source": "nominatim_us",
                        })
        except Exception:
            pass

    return {"query": q, "total": len(results[:limit]), "suggestions": results[:limit]}
