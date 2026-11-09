"""Address Geocoding -- dedicated module, real public data.

Separate module on purpose: geocoding is consumed by multiple other modules
(EVV client addresses, referral intake, field routing) rather than owned by
any one of them. Built specifically to supply ClientAddressLatitude/
ClientAddressLongitude, which the Sandata Alt-EVV v2.6 spec requires on
every client address segment.
"""

from fastapi import APIRouter, Query

from clinical_core.integrations import census_geocoder as svc

router = APIRouter(prefix="/api/geocoding", tags=["Address Geocoding (Public Data)"])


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
