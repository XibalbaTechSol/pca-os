"""Community & Provider Directory Contacts Router (Insightly-style labels & entity links)."""

import datetime
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from clinical_core.db.database import get_db
from clinical_core.db import repository
from clinical_core.db.mongodb import get_mongo_db, is_mongo_available, serialize_doc, serialize_docs, utcnow_iso

router = APIRouter(prefix="/api/contacts", tags=["Directory Contacts"])


class ContactCreatePayload(BaseModel):
    name: str = Field(..., min_length=2)
    category: str = Field(
        "Physician",
        description="Physician | Payer | Regulatory | Hospital | Caregiver",
    )
    role: Optional[str] = None
    organization: Optional[str] = None
    phone: Optional[str] = None
    fax: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None
    labels: Optional[List[str]] = None


class ContactLabelPayload(BaseModel):
    label: str = Field(..., min_length=1)
    color: str = "cyan"


class ContactLinkPayload(BaseModel):
    target_type: str = Field(..., pattern="^(client|staff|contact)$")
    target_id: str = Field(..., min_length=1)
    target_name: str = Field(..., min_length=1)
    relationship: str = Field("Related To", min_length=1)


class ContactNotePayload(BaseModel):
    title: str = Field("Relationship Note", min_length=1)
    category: str = "Call Summary"
    author: str = "Agency Coordinator"
    body: str = Field(..., min_length=1)


def _ensure_contact_notes_table(cur: sqlite3.Cursor) -> None:
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS contact_notes (
            id TEXT PRIMARY KEY,
            contact_id TEXT NOT NULL,
            title TEXT NOT NULL,
            category TEXT DEFAULT 'Call Summary',
            author TEXT DEFAULT 'Agency Coordinator',
            body TEXT NOT NULL,
            pinned INTEGER DEFAULT 0,
            created_at TEXT NOT NULL
        )
        """
    )


def _hydrate_contacts(cur: sqlite3.Cursor, rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    if not rows:
        return rows
    ids = [r["id"] for r in rows]
    placeholders = ",".join("?" for _ in ids)

    label_docs = repository.find_docs(
        "contact_labels", {"contact_id": {"$in": ids}}, sort=[("label", 1)]
    )
    if label_docs is None:
        cur.execute(
            f"SELECT * FROM contact_labels WHERE contact_id IN ({placeholders}) ORDER BY label ASC",
            ids,
        )
        label_docs = [dict(lr) for lr in cur.fetchall()]
    labels_by_id: Dict[str, List[Dict[str, Any]]] = {}
    for d in label_docs:
        labels_by_id.setdefault(d["contact_id"], []).append(
            {"id": d["id"], "label": d["label"], "color": d["color"]}
        )

    link_docs = repository.find_docs(
        "contact_links", {"contact_id": {"$in": ids}}, sort=[("created_at", -1)]
    )
    if link_docs is None:
        cur.execute(
            f"SELECT * FROM contact_links WHERE contact_id IN ({placeholders}) ORDER BY created_at DESC",
            ids,
        )
        link_docs = [dict(lk) for lk in cur.fetchall()]
    links_by_id: Dict[str, List[Dict[str, Any]]] = {}
    for d in link_docs:
        links_by_id.setdefault(d["contact_id"], []).append(d)

    note_docs = repository.find_docs(
        "contact_notes", {"contact_id": {"$in": ids}}, sort=[("pinned", -1), ("created_at", -1)]
    )
    if note_docs is None:
        _ensure_contact_notes_table(cur)
        cur.execute(
            f"SELECT * FROM contact_notes WHERE contact_id IN ({placeholders}) ORDER BY pinned DESC, created_at DESC",
            ids,
        )
        note_docs = [dict(nr) for nr in cur.fetchall()]
    notes_by_id: Dict[str, List[Dict[str, Any]]] = {}
    for d in note_docs:
        notes_by_id.setdefault(d["contact_id"], []).append(d)

    for r in rows:
        r["labels"] = labels_by_id.get(r["id"], [])
        r["links"] = links_by_id.get(r["id"], [])
        r["crm_notes"] = notes_by_id.get(r["id"], [])
    return rows


@router.get("/suggest-names")
def suggest_names(
    q: str = "",
    entity_types: Optional[str] = None,
    limit: int = 10,
    db: sqlite3.Connection = Depends(get_db),
):
    """Unified autocomplete across Clients (EHR), PCW/Staff (CRM), and Directory Contacts."""
    cur = db.cursor()
    ql = q.strip().lower()
    allowed = (
        {t.strip().lower() for t in entity_types.split(",") if t.strip()}
        if entity_types
        else {"client", "staff", "contact"}
    )
    results: List[Dict[str, Any]] = []

    if "client" in allowed:
        client_docs = repository.find_docs("clients", sort=[("name", 1)])
        if client_docs is None:
            cur.execute("SELECT * FROM clients ORDER BY name ASC")
            client_docs = [dict(r) for r in cur.fetchall()]
        for d in client_docs:
            if not ql or ql in (d.get("name") or "").lower() or ql in (d.get("medicaid_id") or "").lower():
                results.append({
                    "entity_type": "client",
                    "id": d["id"],
                    "name": d["name"],
                    "subtitle": f"Client · {d.get('medicaid_id') or d['id']}",
                    "email": d.get("email") or "",
                    "phone": d.get("phone") or "",
                    "fax": "",
                    "address": d.get("address") or "",
                })

    if "staff" in allowed:
        staff_docs = repository.find_docs(
            "staff_roster",
            sort=[("name", 1)],
            projection={"id": 1, "name": 1, "role": 1, "phone": 1, "email": 1, "address": 1},
        )
        if staff_docs is None:
            cur.execute("SELECT id, name, role, phone, email, address FROM staff_roster ORDER BY name ASC")
            staff_docs = [dict(r) for r in cur.fetchall()]
        for d in staff_docs:
            if not ql or ql in (d.get("name") or "").lower() or ql in (d.get("role") or "").lower():
                results.append({
                    "entity_type": "staff",
                    "id": d["id"],
                    "name": d["name"],
                    "subtitle": f"Staff · {d.get('role') or 'PCW'}",
                    "email": d.get("email") or "",
                    "phone": d.get("phone") or "",
                    "fax": "",
                    "address": d.get("address") or "",
                })

    if "contact" in allowed:
        contact_docs = repository.find_docs(
            "contacts",
            sort=[("name", 1)],
            projection={
                "id": 1, "name": 1, "category": 1, "organization": 1,
                "phone": 1, "fax": 1, "email": 1, "address": 1,
            },
        )
        if contact_docs is None:
            cur.execute("SELECT id, name, category, organization, phone, fax, email, address FROM contacts ORDER BY name ASC")
            contact_docs = [dict(r) for r in cur.fetchall()]
        for d in contact_docs:
            hay = f"{d.get('name') or ''} {d.get('organization') or ''} {d.get('category') or ''}".lower()
            if not ql or ql in hay:
                org = d.get("organization") or ""
                cat = d.get("category") or "Contact"
                results.append({
                    "entity_type": "contact",
                    "id": d["id"],
                    "name": d["name"],
                    "subtitle": f"{cat} · {org}" if org else cat,
                    "email": d.get("email") or "",
                    "phone": d.get("phone") or "",
                    "fax": d.get("fax") or "",
                    "address": d.get("address") or "",
                })

    return {"query": q, "total": len(results[:limit]), "suggestions": results[:limit]}


@router.get("")
def list_contacts(
    category: Optional[str] = None,
    label: Optional[str] = None,
    db: sqlite3.Connection = Depends(get_db),
):
    """List all directory contacts (MongoDB Atlas primary) with Insightly-style labels and entity links."""
    if not label and is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            q = {"category": category} if category else {}
            docs = serialize_docs(list(mdb["contacts"].find(q).sort("name", 1)))
            cur = db.cursor()
            cur.execute("SELECT DISTINCT label FROM contact_labels ORDER BY label ASC")
            all_labels = [r["label"] for r in cur.fetchall()]
            return {"source": "mongodb", "total": len(docs), "contacts": docs, "all_labels": all_labels}

    cur = db.cursor()
    if label:
        cur.execute(
            """
            SELECT c.* FROM contacts c
            INNER JOIN contact_labels cl ON cl.contact_id = c.id
            WHERE lower(cl.label) = lower(?)
            ORDER BY c.name ASC
            """,
            (label,),
        )
    elif category:
        cur.execute("SELECT * FROM contacts WHERE category = ? ORDER BY name ASC", (category,))
    else:
        cur.execute("SELECT * FROM contacts ORDER BY name ASC")
    rows = _hydrate_contacts(cur, [dict(r) for r in cur.fetchall()])
    cur.execute("SELECT DISTINCT label FROM contact_labels ORDER BY label ASC")
    all_labels = [r["label"] for r in cur.fetchall()]
    return {"source": "sqlite", "total": len(rows), "contacts": rows, "all_labels": all_labels}


@router.get("/{contact_id}")
def get_contact(contact_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve details, labels, and entity links for a specific contact."""
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            doc = mdb["contacts"].find_one({"id": contact_id})
            if doc:
                return serialize_doc(doc)

    cur = db.cursor()
    cur.execute("SELECT * FROM contacts WHERE id = ?", (contact_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Contact not found")
    return _hydrate_contacts(cur, [dict(row)])[0]


@router.post("", status_code=201)
def create_contact(payload: ContactCreatePayload, db: sqlite3.Connection = Depends(get_db)):
    """Add a new contact with optional initial labels (MongoDB Atlas primary)."""
    contact_id = f"cont-{uuid.uuid4().hex[:8]}"
    now = utcnow_iso()
    doc = {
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
        "labels": [item.strip() for item in (payload.labels or []) if item.strip()],
        "created_at": now,
    }

    mongo_ok = False
    if is_mongo_available():
        mongo_ok = repository.upsert_doc("contacts", doc)

    cur = db.cursor()
    cur.execute(
        """
        INSERT INTO contacts
        (id, name, category, role, organization, phone, fax, email, address, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            contact_id, payload.name, payload.category, payload.role, payload.organization,
            payload.phone, payload.fax, payload.email, payload.address, payload.notes, now,
        ),
    )
    for lbl in payload.labels or []:
        clean = lbl.strip()
        if clean:
            cur.execute(
                "INSERT OR IGNORE INTO contact_labels (id, contact_id, label, color, created_at) VALUES (?, ?, ?, 'cyan', ?)",
                (f"lbl-{uuid.uuid4().hex[:8]}", contact_id, clean, now),
            )
    db.commit()

    return {
        "status": "SUCCESS",
        "source": "mongodb" if mongo_ok else "sqlite",
        "id": contact_id,
        "name": payload.name,
        "created_at": now,
        "contact": doc,
    }


@router.post("/{contact_id}/labels", status_code=201)
def add_contact_label(
    contact_id: str,
    payload: ContactLabelPayload,
    db: sqlite3.Connection = Depends(get_db),
):
    """Attach a custom Insightly-style label/tag to a contact."""
    cur = db.cursor()
    cur.execute("SELECT id FROM contacts WHERE id = ?", (contact_id,))
    if not cur.fetchone():
        raise HTTPException(status_code=404, detail="Contact not found")
    lbl_id = f"lbl-{uuid.uuid4().hex[:8]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        "INSERT OR IGNORE INTO contact_labels (id, contact_id, label, color, created_at) VALUES (?, ?, ?, ?, ?)",
        (lbl_id, contact_id, payload.label.strip(), payload.color, now),
    )
    db.commit()
    repository.sync_row(cur, "contact_labels", lbl_id)
    return {"status": "SUCCESS", "contact_id": contact_id, "label": payload.label.strip(), "color": payload.color}


@router.delete("/{contact_id}/labels/{label}")
def remove_contact_label(
    contact_id: str,
    label: str,
    db: sqlite3.Connection = Depends(get_db),
):
    cur = db.cursor()
    cur.execute(
        "SELECT id FROM contact_labels WHERE contact_id = ? AND lower(label) = lower(?)",
        (contact_id, label),
    )
    label_ids = [r["id"] for r in cur.fetchall()]
    cur.execute(
        "DELETE FROM contact_labels WHERE contact_id = ? AND lower(label) = lower(?)",
        (contact_id, label),
    )
    db.commit()
    for label_id in label_ids:
        repository.delete_doc("contact_labels", label_id)
    return {"status": "DELETED", "contact_id": contact_id, "label": label}


@router.post("/{contact_id}/links", status_code=201)
def add_contact_link(
    contact_id: str,
    payload: ContactLinkPayload,
    db: sqlite3.Connection = Depends(get_db),
):
    """Link a contact to a Client, PCW/Staff member, or another Contact with a relationship role."""
    cur = db.cursor()
    cur.execute("SELECT id FROM contacts WHERE id = ?", (contact_id,))
    if not cur.fetchone():
        raise HTTPException(status_code=404, detail="Contact not found")
    link_id = f"lnk-{uuid.uuid4().hex[:8]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        """
        INSERT INTO contact_links (id, contact_id, target_type, target_id, target_name, relationship, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (link_id, contact_id, payload.target_type, payload.target_id, payload.target_name, payload.relationship, now),
    )
    db.commit()
    repository.sync_row(cur, "contact_links", link_id)
    return {
        "status": "SUCCESS",
        "id": link_id,
        "contact_id": contact_id,
        "target_type": payload.target_type,
        "target_id": payload.target_id,
        "target_name": payload.target_name,
        "relationship": payload.relationship,
    }


@router.delete("/{contact_id}/links/{link_id}")
def remove_contact_link(
    contact_id: str,
    link_id: str,
    db: sqlite3.Connection = Depends(get_db),
):
    cur = db.cursor()
    cur.execute(
        "DELETE FROM contact_links WHERE contact_id = ? AND id = ?",
        (contact_id, link_id),
    )
    db.commit()
    repository.delete_doc("contact_links", link_id)
    return {"status": "DELETED", "id": link_id}


@router.post("/{contact_id}/notes", status_code=201)
def add_contact_note(
    contact_id: str,
    payload: ContactNotePayload,
    db: sqlite3.Connection = Depends(get_db),
):
    """Add an Insightly-style timestamped note to a CRM contact."""
    cur = db.cursor()
    _ensure_contact_notes_table(cur)
    nid = f"cn-{uuid.uuid4().hex[:8]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        "INSERT INTO contact_notes (id, contact_id, title, category, author, body, pinned, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?, 0, ?)",
        (nid, contact_id, payload.title, payload.category, payload.author, payload.body, now),
    )
    db.commit()
    cur.execute("SELECT * FROM contact_notes WHERE id = ?", (nid,))
    created = dict(cur.fetchone())
    repository.sync_row(cur, "contact_notes", nid)
    return created


@router.post("/{contact_id}/notes/{note_id}/pin")
def toggle_contact_note_pin(contact_id: str, note_id: str, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_contact_notes_table(cur)
    cur.execute("SELECT pinned FROM contact_notes WHERE id = ? AND contact_id = ?", (note_id, contact_id))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Contact note not found")
    new_val = 0 if row["pinned"] else 1
    cur.execute("UPDATE contact_notes SET pinned = ? WHERE id = ?", (new_val, note_id))
    db.commit()
    repository.change_doc("contact_notes", note_id, {"pinned": new_val})
    return {"status": "OK", "id": note_id, "pinned": bool(new_val)}


@router.delete("/{contact_id}/notes/{note_id}")
def delete_contact_note(contact_id: str, note_id: str, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_contact_notes_table(cur)
    cur.execute("DELETE FROM contact_notes WHERE id = ? AND contact_id = ?", (note_id, contact_id))
    db.commit()
    repository.delete_doc("contact_notes", note_id)
    return {"status": "DELETED", "id": note_id}


@router.delete("/{contact_id}")
def delete_contact(contact_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Remove a contact and its labels/links from the agency directory (MongoDB Atlas primary)."""
    if is_mongo_available() and repository.delete_doc("contacts", contact_id):
        cur = db.cursor()
        cur.execute("DELETE FROM contact_labels WHERE contact_id = ?", (contact_id,))
        cur.execute("DELETE FROM contact_links WHERE contact_id = ?", (contact_id,))
        cur.execute("DELETE FROM contacts WHERE id = ?", (contact_id,))
        db.commit()
        repository.delete_docs("contact_labels", {"contact_id": contact_id})
        repository.delete_docs("contact_links", {"contact_id": contact_id})
        return {"status": "SUCCESS", "source": "mongodb", "id": contact_id}

    cur = db.cursor()
    cur.execute("DELETE FROM contact_labels WHERE contact_id = ?", (contact_id,))
    cur.execute("DELETE FROM contact_links WHERE contact_id = ?", (contact_id,))
    cur.execute("DELETE FROM contacts WHERE id = ?", (contact_id,))
    db.commit()
    return {"status": "SUCCESS", "source": "sqlite", "id": contact_id}
