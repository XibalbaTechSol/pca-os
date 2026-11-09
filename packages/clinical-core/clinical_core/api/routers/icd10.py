"""ICD-10-CM Diagnosis Code Lookup -- dedicated module, real public data.

Separate from the ehr module on purpose: this wraps an independent public
API (NLM Clinical Tables) and is reused anywhere a diagnosis code is needed
(EHR charting, care-maximizer justification narratives, claims scrubbing),
not just inside the chart screen.
"""

from fastapi import APIRouter, Query

from clinical_core.integrations import icd10_lookup as svc

router = APIRouter(prefix="/api/icd10", tags=["ICD-10-CM Diagnosis Codes (Public Data)"])


@router.get("/search")
def search(
    q: str = Query(..., min_length=2, description="Diagnosis description, e.g. 'diabetes'"),
    max_results: int = Query(20, ge=1, le=100),
):
    """Search ICD-10-CM by diagnosis description via the live NLM Clinical Tables API."""
    return svc.search_by_description(q, max_results)


@router.get("/search-by-code")
def search_by_code(
    prefix: str = Query(..., min_length=1, description="Code or code prefix, e.g. 'E11'"),
    max_results: int = Query(20, ge=1, le=100),
):
    """Search ICD-10-CM by code prefix."""
    return svc.search_by_code_prefix(prefix, max_results)


@router.get("/lookup/{code}")
def lookup(code: str):
    """Look up the exact description for one ICD-10-CM code."""
    return svc.lookup_exact_code(code)
