"""Persistent Nurse Rachel Agents & Context Memory Router (MongoDB Atlas)."""

from __future__ import annotations

import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from clinical_core.db.mongodb import (
    expand_scope_values,
    get_agent_memory_db,
    get_agent_store_db,
    get_mongo_db,
    is_mongo_available,
    serialize_doc,
    serialize_docs,
    utcnow_iso,
)

router = APIRouter(prefix="/api/agents", tags=["MongoDB Persistent Agents"])


class ContextMemoryCreatePayload(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    content: str = Field(..., min_length=2, max_length=4000)
    client_scope: str = Field("ALL", description="ALL or client ID (e.g. WI_LTC_9901, c-ellie)")
    category: str = Field("clinical_note", description="policy | clinical_note | supervisory_watch | safety_reminder | preference")
    importance: str = Field("normal", description="low | normal | high")
    created_by: str = Field("rn_supervisor")


def _require_mongo_db():
    if not is_mongo_available():
        raise HTTPException(status_code=503, detail="MongoDB Atlas is currently unreachable.")
    db = get_mongo_db()
    if db is None:
        raise HTTPException(status_code=503, detail="MongoDB Atlas is not configured.")
    return db


def _agent_engine_telemetry() -> Dict[str, Any]:
    """Read live counts from the Atlas Agent Engine memory/store DBs (read-only)."""
    telemetry: Dict[str, Any] = {
        "memory_collections": {},
        "memory_total": 0,
        "sessions_total": 0,
        "executions_total": 0,
    }
    try:
        mem_db = get_agent_memory_db()
        if mem_db is not None:
            for cname in ("memory_semantic", "memory_episodic", "memory_short_term", "memory_user_context", "memory_procedural"):
                cnt = int(mem_db[cname].estimated_document_count())
                telemetry["memory_collections"][cname] = cnt
                telemetry["memory_total"] += cnt
    except Exception:
        pass
    try:
        store_db = get_agent_store_db()
        if store_db is not None:
            telemetry["sessions_total"] = int(store_db["sessions"].estimated_document_count())
            telemetry["executions_total"] = int(store_db["executions"].estimated_document_count())
    except Exception:
        pass
    return telemetry


@router.get("")
def list_agents():
    """List all persistent Nurse Rachel agents in MongoDB with live context counts."""
    db = _require_mongo_db()
    agents = serialize_docs(list(db["agents"].find({}, sort=[("id", 1)])))
    ae_stats = _agent_engine_telemetry()

    enriched = []
    for agent in agents:
        aid = agent.get("id")
        agent["sessions_count"] = int(db["agent_sessions"].count_documents({"agent_id": aid}))
        agent["memories_count"] = int(db["agent_memories"].count_documents({"agent_id": aid}))
        enriched.append(agent)

    return {
        "status": "OK",
        "database": db.name,
        "total": len(enriched),
        "agents": enriched,
        "agent_engine_atlas": ae_stats,
    }


@router.get("/{agent_id}/sessions")
def list_agent_sessions(
    agent_id: str,
    client_scope: Optional[str] = Query(None),
    limit: int = Query(30, ge=1, le=200),
):
    """List persistent conversation sessions for an agent."""
    db = _require_mongo_db()
    query: Dict[str, Any] = {"agent_id": agent_id}
    if client_scope and client_scope.upper() != "ALL":
        query["client_scope"] = {"$in": expand_scope_values(client_scope)}
    docs = list(db["agent_sessions"].find(query).sort("updated_at", -1).limit(limit))
    return {
        "status": "OK",
        "agent_id": agent_id,
        "total": len(docs),
        "sessions": serialize_docs(docs),
    }


@router.get("/{agent_id}/sessions/{session_id}")
def get_agent_session(agent_id: str, session_id: str):
    """Return session metadata and ordered persistent messages from MongoDB."""
    db = _require_mongo_db()
    session_doc = db["agent_sessions"].find_one({"agent_id": agent_id, "session_id": session_id})
    messages = list(
        db["agent_messages"]
        .find({"agent_id": agent_id, "session_id": session_id})
        .sort("created_at", 1)
    )
    return {
        "status": "OK",
        "agent_id": agent_id,
        "session_id": session_id,
        "session": serialize_doc(session_doc),
        "total_messages": len(messages),
        "messages": serialize_docs(messages),
    }


@router.get("/{agent_id}/context")
def list_agent_context(
    agent_id: str,
    client_scope: Optional[str] = Query("ALL"),
    limit: int = Query(50, ge=1, le=200),
):
    """List persistent context memories for an agent, enforcing CLIENT_SELF_ONLY."""
    db = _require_mongo_db()
    agent = db["agents"].find_one({"id": agent_id})
    boundary = (agent or {}).get("access_boundary", "STAFF_ACTIVE_CLIENT")

    query: Dict[str, Any] = {"agent_id": agent_id}
    scope = (client_scope or "ALL").strip()

    if boundary == "CLIENT_SELF_ONLY":
        # Strict boundary: never return ALL or other clients' memories
        target_scope = scope if scope and scope.upper() != "ALL" else "WI_LTC_9901"
        query["client_scope"] = {"$in": expand_scope_values(target_scope)}
    elif scope and scope.upper() != "ALL":
        query["client_scope"] = {"$in": list(set(["ALL"] + expand_scope_values(scope)))}

    docs = list(db["agent_memories"].find(query).sort("updated_at", -1).limit(limit))
    return {
        "status": "OK",
        "agent_id": agent_id,
        "access_boundary": boundary,
        "client_scope": scope,
        "total": len(docs),
        "memories": serialize_docs(docs),
    }


@router.post("/{agent_id}/context", status_code=201)
def create_agent_context(agent_id: str, payload: ContextMemoryCreatePayload):
    """Persist a new context memory document in MongoDB Atlas `agent_memories`."""
    db = _require_mongo_db()
    agent = db["agents"].find_one({"id": agent_id})
    if not agent:
        raise HTTPException(status_code=404, detail=f"Agent '{agent_id}' not found.")

    if agent.get("access_boundary") == "CLIENT_SELF_ONLY" and payload.client_scope.upper() == "ALL":
        raise HTTPException(
            status_code=400,
            detail="CLIENT_SELF_ONLY agent requires a specific client_scope (e.g. WI_LTC_9901).",
        )

    now = utcnow_iso()
    mem_id = f"mem-{uuid.uuid4().hex[:12]}"
    doc = {
        "id": mem_id,
        "agent_id": agent_id,
        "client_scope": payload.client_scope.strip() or "ALL",
        "category": payload.category,
        "importance": payload.importance,
        "title": payload.title.strip(),
        "content": payload.content.strip(),
        "created_by": payload.created_by,
        "created_at": now,
        "updated_at": now,
    }
    db["agent_memories"].insert_one(doc)
    return {
        "status": "CREATED",
        "database": db.name,
        "memory": serialize_doc(doc),
    }


@router.delete("/{agent_id}/context/{memory_id}")
def delete_agent_context(agent_id: str, memory_id: str):
    """Delete a persistent context memory document from MongoDB Atlas."""
    db = _require_mongo_db()
    res = db["agent_memories"].delete_one({"agent_id": agent_id, "id": memory_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Context memory not found.")
    return {"status": "DELETED", "agent_id": agent_id, "id": memory_id}
