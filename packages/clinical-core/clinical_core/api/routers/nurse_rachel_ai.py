"""Nurse Rachel AI -- dedicated module. Powers both the full chat module and
the global floating avatar, which passes whatever module the user is
currently viewing as context so the same endpoint serves both surfaces.
"""

import datetime
import sqlite3
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from clinical_core.db.database import get_db
from clinical_core.integrations import hermes_agent

router = APIRouter(prefix="/api/nurse-rachel", tags=["Nurse Rachel AI"])


class ChatPayload(BaseModel):
    message: str = Field(..., min_length=1)
    module_context: Optional[str] = Field(
        None, description="Free-text description of what the user is currently viewing, "
                           "passed by the floating avatar or chat module."
    )
    session_id: Optional[str] = None


@router.post("/chat")
def chat(payload: ChatPayload, db: sqlite3.Connection = Depends(get_db)):
    """Real chat turn through the local Hermes agent (tool-access restricted
    -- see hermes_agent.py for the safety boundary this depends on).
    NOT_CONFIGURED/ERROR/TIMEOUT are real, honest outcomes, not failures to
    paper over with a canned response."""
    result = hermes_agent.ask(payload.message, payload.module_context)

    cur = db.cursor()
    cur.execute(
        "INSERT INTO nurse_rachel_chat_log (id, session_id, module_context, user_message, status, reply, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            f"chat-{datetime.datetime.now().strftime('%Y%m%d%H%M%S%f')}",
            payload.session_id, payload.module_context, payload.message,
            result["status"], result.get("reply"),
            datetime.datetime.now(datetime.timezone.utc).isoformat(),
        ),
    )
    db.commit()
    return result


@router.get("/status")
def status():
    """Whether the real Hermes backend is reachable at all, without sending a chat turn."""
    from clinical_core.integrations.hermes_agent import _find_hermes_bin
    bin_path = _find_hermes_bin()
    return {"status": "CONFIGURED" if bin_path else "NOT_CONFIGURED", "hermes_bin": bin_path}


@router.get("/history")
def history(session_id: Optional[str] = None, limit: int = 50, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    if session_id:
        cur.execute("SELECT * FROM nurse_rachel_chat_log WHERE session_id = ? ORDER BY created_at DESC LIMIT ?",
                    (session_id, limit))
    else:
        cur.execute("SELECT * FROM nurse_rachel_chat_log ORDER BY created_at DESC LIMIT ?", (limit,))
    return {"messages": [dict(r) for r in cur.fetchall()]}
