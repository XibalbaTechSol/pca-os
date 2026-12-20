"""RN/LPN License Verification -- dedicated module."""

from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from pymongo.database import Database

from clinical_core.db.database import get_db
from clinical_core.integrations import nursys_licensure as svc

router = APIRouter(prefix="/api/licensure", tags=["License Verification (Nursys)"])


class VerifyPayload(BaseModel):
    staff_name: str = Field(..., min_length=1)
    license_type: str = Field(..., description="e.g. RN, LPN")
    license_number: Optional[str] = None
    license_state: str = "WI"
    status: str = Field(..., description="ACTIVE | EXPIRED | NOT_FOUND | SUSPENDED")
    verified_by: str = Field(..., description="Who performed the manual check")
    expiration_date: Optional[str] = None
    staff_id: Optional[str] = None
    notes: Optional[str] = None


@router.get("/nursys/status")
def nursys_status():
    """Real status of the Nursys e-Notify API integration."""
    return svc.e_notify_api_status()


@router.post("/verify")
def record_verification(payload: VerifyPayload, db: Database = Depends(get_db)):
    """Record a manually-performed license check (e.g. via Nursys QuickConfirm)."""
    return svc.record_manual_verification(
        db,
        payload.staff_name,
        payload.license_type,
        payload.license_number,
        payload.license_state,
        payload.status,
        payload.verified_by,
        payload.expiration_date,
        payload.staff_id,
        payload.notes,
    )


@router.get("/staff/{staff_id}")
def staff_verification_status(staff_id: str, db: Database = Depends(get_db)):
    """Latest verification status for one staff member."""
    return svc.get_latest_verification(db, staff_id)


@router.get("/")
def list_all(db: Database = Depends(get_db)):
    """All verification records on file."""
    results = svc.list_verifications(db)
    return {"total": len(results), "verifications": results}
