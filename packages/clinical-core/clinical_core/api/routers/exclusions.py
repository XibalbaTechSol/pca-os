"""Caregiver exclusion/sanction screening -- real public-data APIs."""

from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from pymongo.database import Database

from clinical_core.db.database import get_db
from clinical_core.integrations import exclusion_screening as svc

router = APIRouter(prefix="/api/exclusions", tags=["Exclusion & Sanction Screening (Public Data)"])


class ScreenRequest(BaseModel):
    first_name: str = Field(..., min_length=1)
    last_name: str = Field(..., min_length=1)
    dob: Optional[str] = None


@router.post("/leie/sync")
def sync_leie(db: Database = Depends(get_db)):
    """Download and cache the public OIG LEIE exclusion list into MongoDB."""
    return svc.sync_leie(db)


@router.get("/leie/status")
def leie_status(db: Database = Depends(get_db)):
    """Report cache freshness. ready=false means /leie/sync has not completed."""
    return svc.leie_cache_status(db)


@router.get("/leie/search")
def leie_search(
    last_name: str = Query(..., min_length=1),
    first_name: Optional[str] = Query(None),
    npi: Optional[str] = Query(None),
    db: Database = Depends(get_db),
):
    """Search the locally cached LEIE snapshot by name or NPI."""
    results = svc.search_leie(db, last_name, first_name, npi)
    return {
        "query": {"last_name": last_name, "first_name": first_name, "npi": npi},
        "match_count": len(results),
        "matches": results,
    }


@router.get("/sam/search")
def sam_search(name: str = Query(..., min_length=1)):
    """Query the real SAM.gov Exclusions API v4."""
    return svc.search_sam_gov(name)


@router.post("/screen")
def screen(payload: ScreenRequest, db: Database = Depends(get_db)):
    """Composite LEIE + SAM.gov screen for one staff member."""
    return svc.screen_individual(db, payload.first_name, payload.last_name, payload.dob)
