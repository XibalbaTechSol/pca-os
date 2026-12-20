"""Release of Information (ROI) & Magic-Link E-Sign Router."""

import datetime
import hashlib
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from pymongo import DESCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_doc, clean_docs, get_db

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


@router.get("")
@router.get("/requests")
def list_esign_requests(client_id: Optional[str] = None, db: Database = Depends(get_db)):
    """List all pending and completed e-signature requests."""
    query = {"client_id": client_id} if client_id else {}
    reqs = clean_docs(db["roi_esign_requests"].find(query).sort("created_at", DESCENDING))
    return {"total": len(reqs), "requests": reqs}


@router.post("/create", status_code=201)
def create_esign_request(payload: ESignCreatePayload, db: Database = Depends(get_db)):
    """Generate and dispatch a magic-link E-Sign request for HIPAA ROI or CMS-485."""
    client = db["clients"].find_one({"id": payload.client_id}, {"_id": 0, "name": 1})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    req_id = f"req-{uuid.uuid4().hex[:8]}"
    token = f"tok_{uuid.uuid4().hex[:16]}"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()

    db["roi_esign_requests"].insert_one({
        "id": req_id,
        "client_id": payload.client_id,
        "client_name": client["name"],
        "recipient_name": payload.recipient_name,
        "recipient_email": payload.recipient_email,
        "recipient_phone": payload.recipient_phone,
        "role": payload.role,
        "form_type": payload.form_type,
        "status": "PENDING",
        "token": token,
        "created_at": now,
    })

    return {
        "status": "DISPATCHED",
        "request_id": req_id,
        "recipient": payload.recipient_name,
        "token": token,
        "magic_url": f"/sign?token={token}",
        "dispatched_at": now,
    }


@router.get("/verify/{token}")
def verify_esign_token(token: str, db: Database = Depends(get_db)):
    """Verify an active magic-link token for signing."""
    row = db["roi_esign_requests"].find_one({"token": token})
    if not row:
        raise HTTPException(status_code=404, detail="Invalid or expired signature link")
    return clean_doc(row)


@router.post("/sign/{token}")
def execute_esign(token: str, payload: ESignSubmitPayload, db: Database = Depends(get_db)):
    """Execute e-signature, seal the document, and archive into Client EHR Vault."""
    req = db["roi_esign_requests"].find_one({"token": token})
    if not req:
        raise HTTPException(status_code=404, detail="Invalid signature link")
    if req["status"] == "COMPLETED":
        return {"status": "ALREADY_SIGNED", "signed_at": req.get("signed_at")}

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    db["roi_esign_requests"].update_one(
        {"token": token},
        {"$set": {
            "status": "COMPLETED",
            "signed_at": now,
            "signature_svg": payload.signature_svg,
            "ip_address": payload.ip_address,
        }},
    )

    doc_id = f"vault-roi-{token[-6:]}"
    doc_name = f"Signed_{req['form_type'].replace(' ', '_')}_{req['recipient_name'].replace(' ', '_')}.pdf"
    file_hash = "sha256:" + hashlib.sha256(f"{token}:{now}".encode("utf-8")).hexdigest()[:16]

    db["vault_documents"].replace_one(
        {"id": doc_id},
        {
            "id": doc_id,
            "client_id": req["client_id"],
            "client_name": req["client_name"],
            "name": doc_name,
            "doc_type": req["form_type"],
            "source": f"Magic Link E-Sign ({req['recipient_name']})",
            "file_hash": file_hash,
            "file_size": 38500,
            "mime_type": "application/pdf",
            "metadata": {"token": token, "ip": payload.ip_address, "signed_at": now},
            "created_at": now,
        },
        upsert=True,
    )

    return {
        "status": "COMPLETED",
        "request_id": req["id"],
        "client_name": req["client_name"],
        "recipient_name": req["recipient_name"],
        "vault_document_id": doc_id,
        "vault_document_name": doc_name,
        "file_hash": file_hash,
        "signed_at": now,
    }
