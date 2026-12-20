"""Nurse Rachel AI -- dedicated module. Powers both the full chat module and
the global floating avatar, which passes whatever module the user is
currently viewing as context so the same endpoint serves both surfaces.
"""

import datetime
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from pymongo import DESCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_docs, get_db
from clinical_core.integrations import hermes_agent

router = APIRouter(prefix="/api/nurse-rachel", tags=["Nurse Rachel AI"])


class ChatPayload(BaseModel):
    message: str = Field(..., min_length=1)
    module_context: Optional[str] = Field(
        None,
        description="Free-text description of what the user is currently viewing, "
                    "passed by the floating avatar or chat module.",
    )
    session_id: Optional[str] = None


@router.post("/chat")
def chat(payload: ChatPayload, db: Database = Depends(get_db)):
    """Real chat turn through the local Hermes agent (tool-access restricted
    -- see hermes_agent.py for the safety boundary this depends on)."""
    result = hermes_agent.ask(payload.message, payload.module_context)

    db["nurse_rachel_chat_log"].insert_one({
        "id": f"chat-{datetime.datetime.now().strftime('%Y%m%d%H%M%S%f')}",
        "session_id": payload.session_id,
        "module_context": payload.module_context,
        "user_message": payload.message,
        "status": result["status"],
        "reply": result.get("reply"),
        "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    })
    return result


@router.get("/status")
def status():
    """Whether the real Hermes backend is reachable at all, without sending a chat turn."""
    from clinical_core.integrations.hermes_agent import _find_hermes_bin
    bin_path = _find_hermes_bin()
    return {"status": "CONFIGURED" if bin_path else "NOT_CONFIGURED", "hermes_bin": bin_path}


@router.get("/history")
def history(session_id: Optional[str] = None, limit: int = 50, db: Database = Depends(get_db)):
    query = {"session_id": session_id} if session_id else {}
    rows = clean_docs(
        db["nurse_rachel_chat_log"]
        .find(query)
        .sort("created_at", DESCENDING)
        .limit(limit)
    )
    return {"messages": rows}
