"""Community & Provider Directory Contacts Router."""

import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db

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
def list_contacts(category: Optional[str] = None, db: sqlite3.Connection = Depends(get_db)):
    """List all directory contacts, optionally filtered by category."""
    cur = db.cursor()
    if category:
        cur.execute("SELECT * FROM contacts WHERE category = ? ORDER BY name ASC", (category,))
    else:
        cur.execute("SELECT * FROM contacts ORDER BY name ASC")
    rows = [dict(r) for r in cur.fetchall()]
    return {"total": len(rows), "contacts": rows}


@router.get("/{contact_id}")
def get_contact(contact_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve details for a specific contact."""
    cur = db.cursor()
    cur.execute("SELECT * FROM contacts WHERE id = ?", (contact_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Contact not found")
    return dict(row)


@router.post("", status_code=201)
def create_contact(payload: ContactCreatePayload, db: sqlite3.Connection = Depends(get_db)):
    """Add a new contact to the agency directory."""
    contact_id = f"cont-{datetime.datetime.now().strftime('%M%S%f')[:8]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    cur = db.cursor()
    cur.execute("""
        INSERT INTO contacts
        (id, name, category, role, organization, phone, fax, email, address, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        contact_id, payload.name, payload.category, payload.role, payload.organization,
        payload.phone, payload.fax, payload.email, payload.address, payload.notes, now
    ))
    db.commit()

    return {"status": "SUCCESS", "id": contact_id, "name": payload.name, "created_at": now}


@router.delete("/{contact_id}")
def delete_contact(contact_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Remove a contact from the agency directory."""
    cur = db.cursor()
    cur.execute("DELETE FROM contacts WHERE id = ?", (contact_id,))
    db.commit()
    return {"status": "SUCCESS", "id": contact_id}
