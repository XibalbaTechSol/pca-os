"""Caregiver exclusion/sanction screening -- real public-data APIs.

Wraps OIG LEIE (public bulk file, synced locally) and the SAM.gov Exclusions
API v4 (real federal API, requires SAM_GOV_API_KEY) into one composite
screening endpoint. See clinical_core.integrations.exclusion_screening for
the honesty rules this router depends on: a missing sync or missing API key
is reported as such, never silently treated as "cleared."
"""

import sqlite3
from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from clinical_core.db.database import get_db
from clinical_core.integrations import exclusion_screening as svc

router = APIRouter(prefix="/api/exclusions", tags=["Exclusion & Sanction Screening (Public Data)"])


class ScreenRequest(BaseModel):
    first_name: str = Field(..., min_length=1)
    last_name: str = Field(..., min_length=1)
    dob: Optional[str] = None


@router.post("/leie/sync")
def sync_leie(db: sqlite3.Connection = Depends(get_db)):
    """Download and cache the public OIG LEIE exclusion list. No API key required.

    This hits oig.hhs.gov directly; if that host's TLS chain doesn't verify in
    your deployment environment, this returns status=FAILED with the real
    error rather than silently succeeding with no data.
    """
    return svc.sync_leie(db)


@router.get("/leie/status")
def leie_status(db: sqlite3.Connection = Depends(get_db)):
    """Report cache freshness. A ready=false result means /leie/sync has not
    completed -- downstream screens will show STALE_CACHE, not CLEAR."""
    return svc.leie_cache_status(db)


@router.get("/leie/search")
def leie_search(
    last_name: str = Query(..., min_length=1),
    first_name: Optional[str] = Query(None),
    npi: Optional[str] = Query(None),
    db: sqlite3.Connection = Depends(get_db),
):
    """Search the locally cached LEIE snapshot by name or NPI."""
    results = svc.search_leie(db, last_name, first_name, npi)
    return {"query": {"last_name": last_name, "first_name": first_name, "npi": npi},
            "match_count": len(results), "matches": results}


@router.get("/sam/search")
def sam_search(name: str = Query(..., min_length=1)):
    """Query the real SAM.gov Exclusions API v4. Returns status=NOT_CONFIGURED
    (not a fake pass) if SAM_GOV_API_KEY is unset."""
    return svc.search_sam_gov(name)


@router.post("/screen")
def screen(payload: ScreenRequest, db: sqlite3.Connection = Depends(get_db)):
    """Composite LEIE + SAM.gov screen for one staff member. This is the
    real implementation behind what background.py's /sweep-oig-sam used to
    fake -- overall_status is CLEAR, REVIEW_REQUIRED, or INCOMPLETE, never a
    blanket 'compliant' regardless of input."""
    return svc.screen_individual(db, payload.first_name, payload.last_name, payload.dob)
