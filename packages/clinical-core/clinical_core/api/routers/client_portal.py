"""Client & Family Care Portal Backend Router."""

import json
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.api.security import client_scope_allows
from clinical_core.db.database import get_db

router = APIRouter(prefix="/api/client", tags=["Client & Family Care Portal"])


def _enforce_scope(request: Request, client_id: str) -> None:
    """Client/family logins may touch exactly the client bound to their session."""
    claims = getattr(request.state, "auth_user", None) or {}
    if not client_scope_allows(claims, client_id):
        raise HTTPException(status_code=403, detail="Not authorized for this client")


class MessageCareTeamPayload(BaseModel):
    client_id: str = "c-arthur"
    sender_name: str = "Walter Kowalski (Son / DPOA-HC)"
    subject: str = "Arthur's Morning Mobility"
    message_text: str = "Hi Patricia, Arthur felt slightly stiff this morning. Could Dana take extra care with the shower transfer?"


class SignConsentPayload(BaseModel):
    client_id: str = "c-arthur"
    signer_name: str = "Arthur Kowalski"
    form_id: str = "F-11049"
    signature_data: str


@router.get("/portal-view/{client_id}")
def get_portal_view(client_id: str, request: Request, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve personalized patient dashboard for client and family care portal."""
    _enforce_scope(request, client_id)
    cur = db.cursor()
    cur.execute("SELECT * FROM clients WHERE id = ?", (client_id,))
    client = cur.fetchone()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    data = dict(client)
    data["vitals"] = json.loads(data["vitals_json"]) if data.get("vitals_json") else {}
    data["medications"] = json.loads(data["medications_json"]) if data.get("medications_json") else []

    # Get recent visits
    cur.execute("SELECT * FROM evv_shifts WHERE client_id = ? ORDER BY start_time DESC LIMIT 5", (client_id,))
    data["recent_visits"] = [dict(r) for r in cur.fetchall()]

    return data


@router.post("/message-care-team", status_code=201)
def message_care_team(payload: MessageCareTeamPayload, request: Request, db: sqlite3.Connection = Depends(get_db)):
    """Send an in-app inquiry or message to supervising nurse and care coordinator."""
    _enforce_scope(request, payload.client_id)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    msg_id = f"msg-portal-{datetime.datetime.now().strftime('%M%S%f')[:8]}"

    cur = db.cursor()
    cur.execute("""
        INSERT INTO communications
        (id, channel, direction, client_id, client_name, sender, recipient, subject, body, metadata_json, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        msg_id, "messaging", "INBOUND", payload.client_id, "Arthur Kowalski",
        payload.sender_name, "Patricia Nolan, RN", payload.subject, payload.message_text,
        json.dumps({"source": "Client Portal Mobile App"}), "DELIVERED", now
    ))
    db.commit()

    return {
        "status": "SENT",
        "message_id": msg_id,
        "recipient": "Patricia Nolan, RN (Supervising Nurse)",
        "sent_at": now
    }


@router.post("/sign-consent")
def sign_client_consent(payload: SignConsentPayload, request: Request, db: sqlite3.Connection = Depends(get_db)):
    """E-sign Wisconsin Client Rights & Personal Care Agreement (F-11049)."""
    _enforce_scope(request, payload.client_id)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    doc_id = f"vault-consent-{datetime.datetime.now().strftime('%M%S')}"

    cur = db.cursor()
    cur.execute("""
        INSERT INTO vault_documents
        (id, client_id, client_name, name, doc_type, source, file_hash, file_size, mime_type, metadata_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        doc_id, payload.client_id, payload.signer_name,
        "WI_Client_Rights_EVV_Consent_Signed.pdf", "Client Rights & Consent (F-11049)",
        f"In-App E-Sign ({payload.signer_name})", "sha256:consent88419920", 38000,
        "application/pdf", json.dumps({"signed_by": payload.signer_name, "signed_at": now}), now
    ))
    db.commit()

    return {
        "status": "SIGNED_AND_SEALED",
        "document_id": doc_id,
        "client_id": payload.client_id,
        "signer": payload.signer_name,
        "timestamp": now
    }
