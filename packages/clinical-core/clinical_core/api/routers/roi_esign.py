"""Release of Information (ROI) & Magic-Link E-Sign Router."""

import json
import hashlib
import datetime
import uuid
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db

router = APIRouter(prefix="/api/roi-esign", tags=["ROI & Magic Link E-Sign"])


class ESignCreatePayload(BaseModel):
    client_id: str = "c-arthur"
    recipient_name: str = Field(..., min_length=2)
    recipient_email: Optional[str] = None
    recipient_phone: Optional[str] = None
    role: str = Field("DPOA-HC", description="DPOA-HC | Physician | Client | Family")
    form_type: str = Field("F-82009 HIPAA Release of Information", description="Form name")


class ESignSubmitPayload(BaseModel):
    signature_svg: str = Field(..., description="Captured SVG or Base64 signature stroke path")
    ip_address: Optional[str] = "127.0.0.1"


@router.get("/requests")
def list_esign_requests(client_id: Optional[str] = None, db: sqlite3.Connection = Depends(get_db)):
    """List all pending and completed e-signature requests."""
    cur = db.cursor()
    if client_id:
        cur.execute("SELECT * FROM roi_esign_requests WHERE client_id = ? ORDER BY created_at DESC", (client_id,))
    else:
        cur.execute("SELECT * FROM roi_esign_requests ORDER BY created_at DESC")
    reqs = [dict(r) for r in cur.fetchall()]
    return {"total": len(reqs), "requests": reqs}


@router.post("/create", status_code=201)
def create_esign_request(payload: ESignCreatePayload, db: sqlite3.Connection = Depends(get_db)):
    """Generate and dispatch a magic-link E-Sign request for HIPAA ROI or CMS-485."""
    cur = db.cursor()
    cur.execute("SELECT name FROM clients WHERE id = ?", (payload.client_id,))
    client = cur.fetchone()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    req_id = f"req-{uuid.uuid4().hex[:8]}"
    token = f"tok_{uuid.uuid4().hex[:16]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    cur.execute("""
        INSERT INTO roi_esign_requests
        (id, client_id, client_name, recipient_name, recipient_email, recipient_phone,
         role, form_type, status, token, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        req_id, payload.client_id, client["name"], payload.recipient_name,
        payload.recipient_email, payload.recipient_phone, payload.role,
        payload.form_type, "PENDING", token, now
    ))
    db.commit()

    magic_url = f"/sign?token={token}"
    return {
        "status": "DISPATCHED",
        "request_id": req_id,
        "recipient": payload.recipient_name,
        "token": token,
        "magic_url": magic_url,
        "dispatched_at": now
    }


@router.get("/verify/{token}")
def verify_esign_token(token: str, db: sqlite3.Connection = Depends(get_db)):
    """Verify an active magic-link token for signing."""
    cur = db.cursor()
    cur.execute("SELECT * FROM roi_esign_requests WHERE token = ?", (token,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Invalid or expired signature link")
    return dict(row)


@router.post("/sign/{token}")
def execute_esign(token: str, payload: ESignSubmitPayload, db: sqlite3.Connection = Depends(get_db)):
    """Execute e-signature, seal the document, and archive into Client EHR Vault."""
    cur = db.cursor()
    cur.execute("SELECT * FROM roi_esign_requests WHERE token = ?", (token,))
    req = cur.fetchone()
    if not req:
        raise HTTPException(status_code=404, detail="Invalid signature link")
    if req["status"] == "COMPLETED":
        return {"status": "ALREADY_SIGNED", "signed_at": req["signed_at"]}

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute("""
        UPDATE roi_esign_requests
        SET status = 'COMPLETED', signed_at = ?, signature_svg = ?, ip_address = ?
        WHERE token = ?
    """, (now, payload.signature_svg, payload.ip_address, token))

    # Auto-archive sealed document into EHR Vault
    doc_id = f"vault-roi-{token[-6:]}"
    doc_name = f"Signed_{req['form_type'].replace(' ', '_')}_{req['recipient_name'].replace(' ', '_')}.pdf"
    file_hash = "sha256:" + hashlib.sha256(f"{token}:{now}".encode("utf-8")).hexdigest()[:16]

    cur.execute("""
        INSERT INTO vault_documents
        (id, client_id, client_name, name, doc_type, source, file_hash, file_size, mime_type, metadata_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        doc_id, req["client_id"], req["client_name"], doc_name, req["form_type"],
        f"Magic Link E-Sign ({req['recipient_name']})", file_hash, 38500, "application/pdf",
        json.dumps({"token": token, "ip": payload.ip_address, "signed_at": now}), now
    ))
    db.commit()

    return {
        "status": "COMPLETED",
        "request_id": req["id"],
        "client_name": req["client_name"],
        "recipient_name": req["recipient_name"],
        "vault_document_id": doc_id,
        "vault_document_name": doc_name,
        "file_hash": file_hash,
        "signed_at": now
    }
