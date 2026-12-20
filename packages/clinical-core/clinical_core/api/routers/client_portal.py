"""Client & Family Care Portal Backend Router."""

import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from pymongo import DESCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_doc, clean_docs, get_db, maybe_parse_json

router = APIRouter(prefix="/api/client", tags=["Client & Family Care Portal"])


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
def get_portal_view(client_id: str, db: Database = Depends(get_db)):
    """Retrieve personalized patient dashboard for client and family care portal."""
    client = db["clients"].find_one({"id": client_id})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    data = clean_doc(client)
    data["vitals"] = maybe_parse_json(data.get("vitals", data.get("vitals_json")), {})
    data["medications"] = maybe_parse_json(data.get("medications", data.get("medications_json")), [])

    data["recent_visits"] = clean_docs(
        db["evv_shifts"]
        .find({"client_id": client_id})
        .sort("start_time", DESCENDING)
        .limit(5)
    )
    return data


@router.post("/message-care-team", status_code=201)
def message_care_team(payload: MessageCareTeamPayload, db: Database = Depends(get_db)):
    """Send an in-app inquiry or message to supervising nurse and care coordinator."""
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    msg_id = f"msg-portal-{datetime.datetime.now().strftime('%M%S%f')[:8]}"

    db["communications"].insert_one({
        "id": msg_id,
        "channel": "messaging",
        "direction": "INBOUND",
        "client_id": payload.client_id,
        "client_name": "Arthur Kowalski",
        "sender": payload.sender_name,
        "recipient": "Patricia Nolan, RN",
        "subject": payload.subject,
        "body": payload.message_text,
        "metadata": {"source": "Client Portal Mobile App"},
        "status": "DELIVERED",
        "created_at": now,
    })

    return {
        "status": "SENT",
        "message_id": msg_id,
        "recipient": "Patricia Nolan, RN (Supervising Nurse)",
        "sent_at": now,
    }


@router.post("/sign-consent")
def sign_client_consent(payload: SignConsentPayload, db: Database = Depends(get_db)):
    """E-sign Wisconsin Client Rights & Personal Care Agreement (F-11049)."""
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    doc_id = f"vault-consent-{datetime.datetime.now().strftime('%M%S%f')[:8]}"

    db["vault_documents"].insert_one({
        "id": doc_id,
        "client_id": payload.client_id,
        "client_name": payload.signer_name,
        "name": "WI_Client_Rights_EVV_Consent_Signed.pdf",
        "doc_type": "Client Rights & Consent (F-11049)",
        "source": f"In-App E-Sign ({payload.signer_name})",
        "file_hash": "sha256:consent88419920",
        "file_size": 38000,
        "mime_type": "application/pdf",
        "metadata": {"signed_by": payload.signer_name, "signed_at": now},
        "created_at": now,
    })

    return {
        "status": "SIGNED_AND_SEALED",
        "document_id": doc_id,
        "client_id": payload.client_id,
        "signer": payload.signer_name,
        "timestamp": now,
    }
