"""Community & Provider Directory Contacts Router."""

import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo import ASCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_doc, clean_docs, get_db

router = APIRouter(prefix="/api/contacts", tags=["Directory Contacts"])


class ContactCreatePayload(BaseModel):
    name: str = Field(..., min_length=2)
    category: str = Field("Physician", description="Physician | Payer | Regulatory | Hospital | Caregiver")
    role: Optional[str] = None
    organization: Optional[str] = None
    phone: Optional[str] = None
    fax: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None


@router.get("")
def list_contacts(category: Optional[str] = None, db: Database = Depends(get_db)):
    """List all directory contacts, optionally filtered by category."""
    query = {"category": category} if category else {}
    rows = clean_docs(db["contacts"].find(query).sort("name", ASCENDING))
    return {"total": len(rows), "contacts": rows}


@router.get("/{contact_id}")
def get_contact(contact_id: str, db: Database = Depends(get_db)):
    """Retrieve details for a specific contact."""
    row = db["contacts"].find_one({"id": contact_id})
    if not row:
        raise HTTPException(status_code=404, detail="Contact not found")
    return clean_doc(row)


@router.post("", status_code=201)
def create_contact(payload: ContactCreatePayload, db: Database = Depends(get_db)):
    """Add a new contact to the agency directory."""
    contact_id = f"cont-{datetime.datetime.now().strftime('%M%S%f')[:8]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    db["contacts"].insert_one({
        "id": contact_id,
        "name": payload.name,
        "category": payload.category,
        "role": payload.role,
        "organization": payload.organization,
        "phone": payload.phone,
        "fax": payload.fax,
        "email": payload.email,
        "address": payload.address,
        "notes": payload.notes,
        "created_at": now,
    })

    return {"status": "SUCCESS", "id": contact_id, "name": payload.name, "created_at": now}


@router.delete("/{contact_id}")
def delete_contact(contact_id: str, db: Database = Depends(get_db)):
    """Remove a contact from the agency directory."""
    db["contacts"].delete_one({"id": contact_id})
    return {"status": "SUCCESS", "id": contact_id}
