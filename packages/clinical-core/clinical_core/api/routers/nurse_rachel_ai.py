"""Nurse Rachel AI -- MongoDB Atlas persistent context + the Nurse Rachel harness.

The harness (`clinical_core.agent.harness`) composes Shield policy gating,
Super-Cortex memory, the model backend, and Integrity Core BCC commitments.
Persistent MongoDB context is loaded here from `pca_os_clinical.agents`,
`agent_memories`, and `agent_messages` before the turn.

Every chat turn is persisted to MongoDB Atlas (`agent_sessions` + `agent_messages`)
when reachable (and mirrored to SQLite `nurse_rachel_chat_log`).
"""

import datetime
import sqlite3
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from clinical_core.db.database import get_db
from clinical_core.db.mongodb import (
    expand_scope_values,
    get_mongo_db,
    is_mongo_available,
    mongo_health,
    serialize_docs,
    utcnow_iso,
)
from clinical_core.agent import harness, ontology, super_cortex
from clinical_core.integrations import integrity_client

router = APIRouter(prefix="/api/nurse-rachel", tags=["Nurse Rachel AI"])


class ChatPayload(BaseModel):
    message: str = Field(..., min_length=1)
    module_context: Optional[str] = Field(
        None,
        description="Non-PHI description of what the user is currently viewing.",
    )
    session_id: Optional[str] = None
    user_id: Optional[str] = None
    agent_id: str = Field("nurse-rachel-clinical", description="MongoDB agent ID in pca_os_clinical.agents")
    client_scope: Optional[str] = Field("ALL", description="ALL or client ID (e.g. WI_LTC_9901, c-ellie)")


def _build_persistent_context(mdb, agent_id: str, client_scope: str, session_id: str) -> tuple[str, int, str]:
    """Load scoped memories + recent turns from MongoDB Atlas and return context string."""
    agent_doc = mdb["agents"].find_one({"id": agent_id}) or {}
    boundary = agent_doc.get("access_boundary", "STAFF_ACTIVE_CLIENT")
    effective_scope = (client_scope or "ALL").strip()

    if boundary == "CLIENT_SELF_ONLY":
        target_scope = effective_scope if effective_scope and effective_scope.upper() != "ALL" else "WI_LTC_9901"
        mem_query = {"agent_id": agent_id, "client_scope": {"$in": expand_scope_values(target_scope)}}
        effective_scope = target_scope
    elif effective_scope.upper() != "ALL":
        mem_query = {"agent_id": agent_id, "client_scope": {"$in": list(set(["ALL"] + expand_scope_values(effective_scope)))}}
    else:
        mem_query = {"agent_id": agent_id}

    memories = list(mdb["agent_memories"].find(mem_query).sort("updated_at", -1).limit(8))
    recent_msgs = list(
        mdb["agent_messages"]
        .find({"agent_id": agent_id, "session_id": session_id})
        .sort("created_at", -1)
        .limit(6)
    )
    recent_msgs.reverse()

    parts: List[str] = [
        f"agent_id={agent_id}",
        f"access_boundary={boundary}",
        f"client_scope={effective_scope}",
    ]
    if boundary == "CLIENT_SELF_ONLY":
        parts.append(
            f"STRICT: Only discuss care, schedule, safety, and rights for {effective_scope}. "
            "Do NOT disclose any other clients or agency roster."
        )
    if memories:
        mem_lines = [f"- [{m.get('category','note')}] {m.get('title','')}: {m.get('content','')}" for m in memories]
        parts.append("Pinned MongoDB Memories:\n" + "\n".join(mem_lines))
    if recent_msgs:
        hist_lines = [f"- {m.get('role','user')}: {str(m.get('text',''))[:220]}" for m in recent_msgs]
        parts.append("Recent Session Turns:\n" + "\n".join(hist_lines))

    return "\n".join(parts), len(memories), effective_scope


@router.post("/chat")
def chat(payload: ChatPayload, db: sqlite3.Connection = Depends(get_db)):
    """Route a chat turn to the live Nurse Rachel Agent Engine with MongoDB Atlas context."""
    session_id = payload.session_id or f"pca-os-{uuid.uuid4().hex[:12]}"
    agent_id = payload.agent_id or "nurse-rachel-clinical"
    client_scope = (payload.client_scope or "ALL").strip()

    mdb = get_mongo_db() if is_mongo_available() else None
    memories_applied = 0
    enriched_context = payload.module_context or ""
    effective_scope = client_scope

    if mdb is not None:
        try:
            ctx_block, memories_applied, effective_scope = _build_persistent_context(
                mdb, agent_id, client_scope, session_id
            )
            enriched_context = (
                f"{enriched_context}\n\n[Persistent MongoDB Agent Context:\n{ctx_block}]"
                if enriched_context
                else f"[Persistent MongoDB Agent Context:\n{ctx_block}]"
            )
        except Exception:
            pass

    result = harness.ask(
        payload.message,
        module_context=enriched_context,
        session_id=session_id,
        user_id=payload.user_id,
        agent_id=agent_id,
        client_scope=effective_scope,
    )

    now = utcnow_iso()
    final_session_id = result.get("session_id") or session_id
    reply_text = result.get("reply")
    mongodb_persisted = False

    if mdb is not None:
        try:
            mdb["agent_messages"].insert_many([
                {
                    "id": f"msg-{uuid.uuid4().hex[:12]}",
                    "agent_id": agent_id,
                    "session_id": final_session_id,
                    "client_scope": effective_scope,
                    "role": "user",
                    "text": payload.message,
                    "status": "OK",
                    "module_context": payload.module_context,
                    "created_at": now,
                },
                {
                    "id": f"msg-{uuid.uuid4().hex[:12]}",
                    "agent_id": agent_id,
                    "session_id": final_session_id,
                    "client_scope": effective_scope,
                    "role": "assistant" if result.get("status") == "OK" else "system",
                    "text": reply_text or result.get("detail") or f"[{result.get('status')}] No response.",
                    "status": result.get("status"),
                    "backend": result.get("backend"),
                    "created_at": utcnow_iso(),
                },
            ])
            mdb["agent_sessions"].update_one(
                {"agent_id": agent_id, "session_id": final_session_id},
                {
                    "$set": {
                        "agent_id": agent_id,
                        "session_id": final_session_id,
                        "client_scope": effective_scope,
                        "user_id": payload.user_id,
                        "last_message_preview": (payload.message or "")[:120],
                        "updated_at": now,
                    },
                    "$setOnInsert": {"created_at": now},
                    "$inc": {"message_count": 2},
                },
                upsert=True,
            )
            mongodb_persisted = True
        except Exception:
            mongodb_persisted = False

    # Mirror to SQLite audit log for compatibility
    try:
        cur = db.cursor()
        cur.execute(
            "INSERT INTO nurse_rachel_chat_log (id, session_id, module_context, user_message, status, reply, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                f"chat-{datetime.datetime.now().strftime('%Y%m%d%H%M%S%f')}",
                final_session_id,
                payload.module_context,
                payload.message,
                result["status"],
                reply_text,
                now,
            ),
        )
        db.commit()
    except Exception:
        pass

    result["agent_id"] = agent_id
    result["client_scope"] = effective_scope
    result["session_id"] = final_session_id
    result["mongodb_persisted"] = mongodb_persisted
    result["memories_applied"] = memories_applied
    return result


_erc8004_cache: Dict[str, tuple[float, Optional[Dict[str, Any]]]] = {}


def _fetch_oracle_erc8004(did: str) -> Optional[Dict[str, Any]]:
    """Fetch verified ERC-8004 passport binding for one DID from the Oracle (60s cache)."""
    import json as _json
    import os
    import time as _time
    import urllib.parse
    import urllib.request

    if not did or not did.startswith("did:integrity:"):
        return None
    now = _time.monotonic()
    cached = _erc8004_cache.get(did)
    if cached is not None and (now - cached[0]) < 60.0:
        return cached[1]
    oracle_url = (
        os.environ.get("INTEGRITY_ORACLE_URL")
        or os.environ.get("ORACLE_URL")
        or "https://integrity-oracle.onrender.com"
    ).rstrip("/")
    binding: Optional[Dict[str, Any]] = None
    try:
        req = urllib.request.Request(
            f"{oracle_url}/v1/agent/{urllib.parse.quote(did, safe='')}/erc8004",
            headers={"Accept": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=3.0) as resp:
            if getattr(resp, "status", 200) == 200:
                payload = _json.loads(resp.read().decode("utf-8"))
                if isinstance(payload, dict) and payload.get("agent_token_id") is not None:
                    binding = payload
    except Exception:
        binding = None
    _erc8004_cache[did] = (now, binding)
    return binding


def _is_pca_fleet_agent(agent: Dict[str, Any], local_did: str, subject_id: str) -> bool:
    """True only for agents that belong to PCA OS itself.

    Shield's tenant fleet is account-wide (workstation/dev agents from other
    UIs and devices); PCA OS must not surface those. An agent is PCA-scoped
    when it is this deployed harness instance, the Nurse Rachel subject, the
    PCA backend subject, or explicitly allowlisted via
    PCA_FLEET_AGENT_HANDLES (comma-separated handles/agent ids).
    """
    import os

    if not isinstance(agent, dict):
        return False
    did = str(agent.get("did") or agent.get("agent_id") or "")
    if local_did and did == local_did:
        return True
    handle = str(agent.get("handle") or "").strip().lower()
    agent_id = str(agent.get("agent_id") or "").strip().lower()
    display = str(agent.get("display_name") or "").strip().lower()
    agent_subject = str(agent.get("subject_id") or "").strip().lower()
    if handle in {"nurse.rachel", "nurse-rachel", "nurse-rachel-clinical"}:
        return True
    if agent_id in {"nurse.rachel", "nurse-rachel", "nurse-rachel-clinical"}:
        return True
    if subject_id and agent_subject == subject_id.strip().lower():
        return True
    if agent_subject in {"pca-os-agency-backend", "nurse-rachel", "nurse.rachel"}:
        return True
    if display in {"nurse rachel", "nurse rachel ai"}:
        return True
    allow = {
        h.strip().lower()
        for h in (os.environ.get("PCA_FLEET_AGENT_HANDLES") or "").split(",")
        if h.strip()
    }
    return bool(allow & {handle, agent_id})


def _scope_pca_fleet(
    agents: List[Dict[str, Any]], local_agent: Dict[str, Any], subject_id: str
) -> List[Dict[str, Any]]:
    """Filter a Shield account fleet down to PCA OS agents, local first."""
    local_did = str(local_agent.get("did") or "")
    scoped = [a for a in agents if _is_pca_fleet_agent(a, local_did, subject_id)]
    if not any(str(a.get("did") or a.get("agent_id") or "") == local_did for a in scoped):
        scoped.insert(
            0,
            {
                "agent_id": local_did,
                "did": local_did,
                "did_class": local_agent.get("did_class"),
                "handle": subject_id,
                "display_name": "Nurse Rachel (PCA OS backend)",
                "subject_id": subject_id,
                "deployment_scope": local_agent.get("deployment_scope"),
                "erc8004": local_agent.get("erc8004"),
                "erc8004_identities": local_agent.get("erc8004_identities") or [],
            },
        )
    return scoped


def _fetch_shield_fleet(tenant_id: str) -> tuple[List[Dict[str, Any]], str]:
    """Fetch the account-scoped fleet from Shield when SHIELD_URL is configured.

    Callers must scope the result with _scope_pca_fleet before returning it;
    the raw Shield fleet spans other UIs/devices and is not PCA OS's fleet.
    """
    import json as _json
    import os
    import urllib.parse
    import urllib.request

    shield_url = (os.environ.get("SHIELD_URL") or "").strip().rstrip("/")
    shield_token = (os.environ.get("SHIELD_TOKEN") or "").strip()
    if not shield_url:
        return [], "SHIELD_URL not configured"
    headers = {"Accept": "application/json"}
    if shield_token:
        headers["Authorization"] = f"Bearer {shield_token}"
    try:
        qs = urllib.parse.urlencode({"tenant_id": tenant_id})
        req = urllib.request.Request(f"{shield_url}/api/shield/agents?{qs}", headers=headers)
        with urllib.request.urlopen(req, timeout=4.0) as resp:
            payload = _json.loads(resp.read().decode("utf-8"))
            agents = payload.get("agents") if isinstance(payload, dict) else []
            return (agents if isinstance(agents, list) else []), "shield"
    except Exception as exc:
        return [], f"shield unavailable: {exc}"


@router.get("/fleet")
def get_fleet_projection():
    """Project this deployed harness instance into the v0.8.0 ontology and ERC-8004 model.

    One deployed harness instance is one agent. The pca-os backend and each
    kiosk run the same Nurse Rachel harness but are distinct agents with their
    own DIDs, keys and memberships; this endpoint only projects the instance it
    runs in and enriches with Oracle ERC-8004 credentials and optional Shield fleet.
    """
    import os

    ident = integrity_client.get_agent_identity()
    tenant_id = os.environ.get("PCA_TENANT_ID", "heritage-health-services")
    operator_id = os.environ.get("PCA_OPERATOR_ID", tenant_id)
    graph = ontology.fleet_membership_graph(
        agent_did=ident["agent_id"],
        tenant_id=tenant_id,
        operator_id=operator_id,
        subject_id=os.environ.get("PCA_AGENT_SUBJECT_ID", "pca-os-agency-backend"),
        host_name=os.environ.get("PCA_HOST_NAME", "pca-os-render"),
        deployment_scope=os.environ.get("PCA_AGENT_DEPLOYMENT_SCOPE", "SharedCloud"),
        agent_role=os.environ.get("PCA_AGENT_ROLE", "DomainAgent"),
    )
    validation = ontology.validate_fleet_projection(graph)
    raw_erc = _fetch_oracle_erc8004(ident["agent_id"])
    norm_erc = ontology.normalize_erc8004_credential(raw_erc, source="oracle") if raw_erc else None
    erc_validation = (
        ontology.validate_erc8004_binding(norm_erc, subject_did=ident["agent_id"])
        if norm_erc is not None
        else None
    )
    subject_id = os.environ.get("PCA_AGENT_SUBJECT_ID", "pca-os-agency-backend")
    local_agent = {
        "did": ident["agent_id"],
        "did_class": ontology.classify_did(ident["agent_id"]),
        "display_name": "Nurse Rachel",
        "subject_id": subject_id,
        "deployment_scope": os.environ.get("PCA_AGENT_DEPLOYMENT_SCOPE", "SharedCloud"),
        "key_store": ident.get("key_store"),
        "erc8004_identities": [norm_erc] if norm_erc else [],
        "erc8004": norm_erc,
        "erc8004_validation": erc_validation,
    }
    shield_agents, shield_source = _fetch_shield_fleet(
        os.environ.get("SHIELD_TENANT_ID") or tenant_id
    )
    # PCA OS fleet = PCA agents only. Shield's account fleet also contains
    # workstation/dev agents from other UIs; never surface those here.
    fleet_agents = _scope_pca_fleet(shield_agents, local_agent, subject_id)
    return {
        "status": "OK",
        "ontology_version": ontology.ontology_version(),
        "agent": local_agent,
        "tenant_id": tenant_id,
        "operator_id": operator_id,
        "membership_count": len(fleet_agents),
        "validation": validation,
        "fleet_agents": fleet_agents,
        "fleet_source": f"pca-os (scoped from {shield_source})",
        "fleet_scope": "pca-os",
    }


@router.get("/status")
def status():
    """Live harness layers (model engine, Super-Cortex, Shield, Integrity) and MongoDB."""
    harness_status = harness.status()
    layers = harness_status.get("layers", {})
    engine_online = bool((layers.get("model_engine") or {}).get("online"))
    backend = "agent_engine" if engine_online else (
        "local-model" if layers.get("local_model_configured") else None
    )
    mh = mongo_health()
    return {
        "status": "CONFIGURED" if backend else "NOT_CONFIGURED",
        "agent": harness_status.get("agent"),
        "harness": harness_status.get("harness"),
        "backend": backend,
        "layers": layers,
        "mongodb": mh,
        "agents_count": mh.get("agents_count", 0),
    }


@router.get("/history")
def history(
    session_id: Optional[str] = None,
    agent_id: Optional[str] = None,
    limit: int = 50,
    db: sqlite3.Connection = Depends(get_db),
):
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            query = {}
            if session_id:
                query["session_id"] = session_id
            if agent_id:
                query["agent_id"] = agent_id
            docs = list(mdb["agent_messages"].find(query).sort("created_at", -1).limit(limit))
            if docs:
                return {"source": "mongodb", "messages": serialize_docs(docs)}

    cur = db.cursor()
    if session_id:
        cur.execute(
            "SELECT * FROM nurse_rachel_chat_log WHERE session_id = ? ORDER BY created_at DESC LIMIT ?",
            (session_id, limit),
        )
    else:
        cur.execute(
            "SELECT * FROM nurse_rachel_chat_log ORDER BY created_at DESC LIMIT ?",
            (limit,),
        )
    return {"source": "sqlite", "messages": [dict(r) for r in cur.fetchall()]}


@router.get("/integrity")
def get_agent_integrity(limit: int = 25, db: sqlite3.Connection = Depends(get_db)):
    """Return live Integrity Protocol BCC Middleware status, policy pack controls, spool status, and recent commitments."""
    st = integrity_client.get_integrity_status()
    st["policy_pack"] = integrity_client.get_policy_pack_summary()
    st["spool"] = integrity_client.get_spool_status()
    cur = db.cursor()
    cur.execute(
        "SELECT id, timestamp, actor, action, resource_id, details_json "
        "FROM audit_logs WHERE resource_type = 'integrity_bcc' ORDER BY timestamp DESC LIMIT ?",
        (limit,),
    )
    recent = [dict(r) for r in cur.fetchall()]
    st["recent_commitments"] = recent
    agent_did = str(st.get("agent_did") or "")
    st["ontology_version"] = ontology.ontology_version()
    st["did_class"] = ontology.classify_did(agent_did) if agent_did else None
    raw_erc = _fetch_oracle_erc8004(agent_did) if agent_did else None
    st["erc8004"] = ontology.normalize_erc8004_credential(raw_erc, source="oracle") if raw_erc else None
    return st


@router.post("/integrity/anchor-flush")
def anchor_flush(db: sqlite3.Connection = Depends(get_db)):
    """Force-flush pending BCC commitments into an anchored Merkle batch."""
    return integrity_client.flush_merkle_anchor(db=db)


class GuardrailTestPayload(BaseModel):
    scenario: str = Field("allow_cms485_sign", description="allow_cms485_sign | deny_unauthorized_rx | deny_inpatient_claim")


@router.post("/integrity/guardrail-test")
def test_clinical_guardrail(payload: GuardrailTestPayload, db: sqlite3.Connection = Depends(get_db)):
    """Demonstrate live Wisconsin DHS 105.17 / HIPAA guardrail evaluation + signed BCC commitment."""
    return integrity_client.evaluate_clinical_guardrail(scenario=payload.scenario, db=db)


class CortexNotePayload(BaseModel):
    thought: str = Field(..., min_length=2)
    category: str = Field("clinical_observation", description="clinical_observation | compliance | care_plan | safety")


@router.get("/cortex-telemetry")
def get_cortex_telemetry(limit: int = 30, db: sqlite3.Connection = Depends(get_db)):
    """Simplified Cortex Telemetry Plugin feed combining Super-Cortex provenance.db + Nurse Rachel live telemetry."""
    import hashlib
    import json
    import os

    ident = integrity_client.get_agent_identity()
    did = ident["agent_id"]

    # 1. Summary from the deployed Super-Cortex API; local provenance file only as dev fallback.
    cortex_summary: Dict[str, Any] = super_cortex.status()
    if cortex_summary.get("status") != "OK":
        cortex_summary = {
            "status": cortex_summary.get("status"),
            "connected": False,
            "agents_count": 0,
            "facts_count": 0,
            "event_log_count": 0,
            "smt_nodes_count": 0,
        }
        prov_path = os.path.expanduser("~/.super-cortex/provenance.db")
        if os.path.exists(prov_path):
            try:
                pconn = sqlite3.connect(f"file:{prov_path}?mode=ro", uri=True, timeout=2.0)
                pcur = pconn.cursor()
                cortex_summary.update({
                    "connected": True,
                    "agents_count": int(pcur.execute("SELECT COUNT(*) FROM agents").fetchone()[0]),
                    "facts_count": int(pcur.execute("SELECT COUNT(*) FROM cortex_facts").fetchone()[0]),
                    "event_log_count": int(pcur.execute("SELECT COUNT(*) FROM cortex_event_log").fetchone()[0]),
                    "smt_nodes_count": int(pcur.execute("SELECT COUNT(*) FROM cortex_smt_nodes").fetchone()[0]),
                })
                pconn.close()
            except Exception:
                pass

    # 2. Nurse Rachel live clinical telemetry from clinical_core.db
    cur = db.cursor()
    cur.execute(
        "SELECT id, timestamp, action, resource_id, details_json "
        "FROM audit_logs WHERE resource_type = 'integrity_bcc' ORDER BY timestamp DESC LIMIT ?",
        (limit,),
    )
    bcc_rows = [dict(r) for r in cur.fetchall()]

    cur.execute(
        "SELECT id, form_number, title, client_name, status, sha256_seal, created_at "
        "FROM forms ORDER BY created_at DESC LIMIT 12"
    )
    form_rows = [dict(r) for r in cur.fetchall()]

    cur.execute(
        "SELECT id, client_name, screener_name, total_weekly_hours, total_weekly_units, sha256_seal, created_at "
        "FROM pcst_screens ORDER BY created_at DESC LIMIT 10"
    )
    pcst_rows = [dict(r) for r in cur.fetchall()]

    cur.execute(
        "SELECT id, module_context, user_message, status, created_at "
        "FROM nurse_rachel_chat_log ORDER BY created_at DESC LIMIT 10"
    )
    chat_rows = [dict(r) for r in cur.fetchall()]

    # Build simplified 2D provenance graph (Hub = Nurse Rachel DID -> Satellite telemetry nodes)
    nodes: List[Dict[str, Any]] = [
        {
            "id": "hub-nurse-rachel",
            "label": "Nurse Rachel DID",
            "kind": "agent_hub",
            "hash": did,
            "summary": f"Isolated Ed25519 Agent · Heritage Health Services LLC",
            "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        }
    ]
    edges: List[Dict[str, str]] = []
    timeline: List[Dict[str, Any]] = []

    for r in bcc_rows[:8]:
        det: Dict[str, Any] = {}
        try:
            det = json.loads(r["details_json"]) if r.get("details_json") else {}
        except Exception:
            pass
        nid = f"bcc-{r['id']}"
        nodes.append(
            {
                "id": nid,
                "label": r["action"].replace("BCC_CLINICAL_", "").replace("BCC_", "")[:26],
                "kind": "bcc_intent",
                "hash": det.get("intended_state_hash") or r["resource_id"],
                "summary": f"Status: {det.get('status', 'COMMITTED')} · Nonce #{det.get('nonce', 0)} · Batch #{det.get('batch_index', '-')}",
                "timestamp": r["timestamp"],
            }
        )
        edges.append({"source": "hub-nurse-rachel", "target": nid, "relation": "COMMITS_INTENT"})
        timeline.append(
            {
                "id": nid,
                "kind": "bcc_intent",
                "title": r["action"],
                "detail": f"Authorized={det.get('authorized', True)} · Batch #{det.get('batch_index', '-')} · Nonce #{det.get('nonce', 0)}",
                "hash": det.get("intended_state_hash") or r["resource_id"],
                "timestamp": r["timestamp"],
            }
        )

    for f in form_rows[:5]:
        nid = f"frm-{f['id']}"
        nodes.append(
            {
                "id": nid,
                "label": f"{f['form_number']} ({f['client_name']})",
                "kind": "document_seal",
                "hash": f.get("sha256_seal") or "0xunsigned",
                "summary": f"{f['title']} · Status: {f['status']}",
                "timestamp": f["created_at"],
            }
        )
        edges.append({"source": "hub-nurse-rachel", "target": nid, "relation": "SEALS_DOCUMENT"})
        timeline.append(
            {
                "id": nid,
                "kind": "document_seal",
                "title": f"{f['form_number']} — {f['client_name']}",
                "detail": f"{f['title']} ({f['status']})",
                "hash": f.get("sha256_seal") or "0xunsigned",
                "timestamp": f["created_at"],
            }
        )

    for p in pcst_rows[:4]:
        nid = f"pcst-{p['id']}"
        nodes.append(
            {
                "id": nid,
                "label": f"IA/PCST {p['client_name']}",
                "kind": "clinical_ia",
                "hash": p.get("sha256_seal") or p["id"],
                "summary": f"{p['total_weekly_hours']} hrs/wk ({p['total_weekly_units']} T1019 units) · RN: {p['screener_name']}",
                "timestamp": p["created_at"],
            }
        )
        edges.append({"source": "hub-nurse-rachel", "target": nid, "relation": "ASSESSES_ADL"})
        timeline.append(
            {
                "id": nid,
                "kind": "clinical_ia",
                "title": f"PCST / IA — {p['client_name']}",
                "detail": f"{p['total_weekly_hours']} hrs/wk ({p['total_weekly_units']} units) by {p['screener_name']}",
                "hash": p.get("sha256_seal") or p["id"],
                "timestamp": p["created_at"],
            }
        )

    for c_row in chat_rows[:4]:
        timeline.append(
            {
                "id": f"chat-{c_row['id']}",
                "kind": "chat_turn",
                "title": f"Nurse Rachel Chat ({c_row.get('module_context') or 'General'})",
                "detail": (c_row.get("user_message") or "")[:90],
                "hash": "sha256:" + hashlib.sha256((c_row.get("user_message") or "").encode()).hexdigest()[:14],
                "timestamp": c_row["created_at"],
            }
        )

    timeline.sort(key=lambda x: str(x.get("timestamp") or ""), reverse=True)

    return {
        "agent_did": did,
        "agency": "Heritage Health Services LLC",
        "cortex": cortex_summary,
        "counts": {
            "bcc_commitments": len(bcc_rows),
            "sealed_forms": len(form_rows),
            "pcst_assessments": len(pcst_rows),
            "chat_turns": len(chat_rows),
            "graph_nodes": len(nodes),
            "graph_edges": len(edges),
        },
        "graph": {"nodes": nodes, "edges": edges},
        "timeline": timeline[:limit],
    }


@router.post("/cortex-telemetry/note")
def record_cortex_telemetry_note(payload: CortexNotePayload, db: sqlite3.Connection = Depends(get_db)):
    """Record a Nurse Rachel clinical telemetry note as a signed BCC provenance edge."""
    bcc = integrity_client.commit_intent(
        intent_type=f"clinical.cortex.{payload.category}",
        intent_payload={"category": payload.category, "thought": payload.thought[:400]},
        rationale=f"Nurse Rachel Cortex telemetry note ({payload.category})",
        db=db,
    )
    return {"status": "RECORDED", "category": payload.category, "thought": payload.thought, "integrity": bcc}


class IntegrityCommitPayload(BaseModel):
    intent_type: str = Field("clinical.agent.verify", min_length=1)
    rationale: str = Field("Manual Integrity Protocol BCC commitment verification")
    payload: Dict[str, Any] = Field(default_factory=dict)


@router.post("/integrity/commit")
def manual_integrity_commit(payload: IntegrityCommitPayload, db: sqlite3.Connection = Depends(get_db)):
    """Issue a live Ed25519-signed BCC commitment from Nurse Rachel's DID."""
    return integrity_client.commit_intent(
        intent_type=payload.intent_type,
        intent_payload=payload.payload or {"source": "manual_check"},
        rationale=payload.rationale,
        db=db,
    )

