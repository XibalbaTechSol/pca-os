"""MongoDB Atlas connection, seeding, and persistent Nurse Rachel agent store.

Connects to Atlas cluster (`ShieldCloudCluster0`) using credentials loaded from
environment variables (or `/home/xibalba/Projects/pca-os/.env` via python-dotenv).
Never logs or returns `MONGODB_URI` credentials.
"""

from __future__ import annotations

import datetime
import json
import os
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional

try:
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover
    load_dotenv = None

try:
    from pymongo import ASCENDING, DESCENDING, MongoClient
    from pymongo.database import Database
    from pymongo.errors import PyMongoError
except ImportError:  # pragma: no cover
    MongoClient = None
    Database = Any
    PyMongoError = Exception
    ASCENDING = 1
    DESCENDING = -1

# Load workspace .env once when MONGODB_URI is not already set
if load_dotenv is not None and not os.environ.get("MONGODB_URI"):
    _repo_env = Path(__file__).resolve().parents[4] / ".env"
    if _repo_env.exists():
        load_dotenv(_repo_env, override=False)

DEFAULT_DB_NAME = os.environ.get("MONGODB_DB_NAME", "pca_os_clinical")
DEFAULT_AGENT_MEMORY_DB = os.environ.get("MONGODB_AGENT_MEMORY_DB", "mdb_memory_nurse_rachel")
DEFAULT_AGENT_STORE_DB = os.environ.get("MONGODB_AGENT_STORE_DB", "mdb_store_agent_nurse_rachel_local")
DEFAULT_CLUSTER_NAME = os.environ.get("MONGODB_CLUSTER_NAME", "ShieldCloudCluster0")

_client: Optional[Any] = None
_mongo_disabled_until: Optional[datetime.datetime] = None

# Bidirectional scope aliases between CRM IDs and Wisconsin LTC IDs
SCOPE_ALIAS_GROUPS = {
    "WI_LTC_9901": ["WI_LTC_9901", "c-ellie"],
    "c-ellie": ["WI_LTC_9901", "c-ellie"],
    "WI_LTC_9902": ["WI_LTC_9902", "c-arthur"],
    "c-arthur": ["WI_LTC_9902", "c-arthur"],
    "WI_LTC_9903": ["WI_LTC_9903", "c-maria"],
    "c-maria": ["WI_LTC_9903", "c-maria"],
}

SQLITE_COLLECTIONS_TO_SEED = [
    "clients",
    "referrals",
    "care_plans",
    "pcst_screens",
    "forms",
    "evv_shifts",
    "claims",
    "vault_documents",
    "roi_esign_requests",
    "contacts",
    "communications",
    "background_clearances",
    "staff_roster",
    "audit_logs",
    "payer_contracts",
    "nurse_rachel_chat_log",
]

DEFAULT_AGENTS = [
    {
        "id": "nurse-rachel-clinical",
        "name": "Nurse Rachel — Clinical Operations",
        "role": "RN Clinical Supervisor",
        "access_boundary": "STAFF_ACTIVE_CLIENT",
        "description": "Primary RN Clinical Operations & DHS 105.17 Supervisory Copilot with persistent client-scoped context.",
        "capabilities": [
            "dhs_105_17_audit",
            "care_plan_review",
            "soap_guidance",
            "client_scope_switching",
            "memory_recall",
        ],
        "memory_db": DEFAULT_AGENT_MEMORY_DB,
        "store_db": DEFAULT_AGENT_STORE_DB,
        "status": "active",
    },
    {
        "id": "nurse-rachel-compliance",
        "name": "Nurse Rachel — Compliance & EVV Auditor",
        "role": "Compliance & QA Auditor",
        "access_boundary": "AGENCY_COMPLIANCE",
        "description": "Agency Compliance, Sandata Alt-EVV v3.4, ForwardHealth 837P/271 & DQA Survey Auditor.",
        "capabilities": [
            "evv_cures_act_audit",
            "cms_485_tracking",
            "forwardhealth_837p_scrub",
            "dqa_survey_prep",
            "memory_recall",
        ],
        "memory_db": DEFAULT_AGENT_MEMORY_DB,
        "store_db": DEFAULT_AGENT_STORE_DB,
        "status": "active",
    },
    {
        "id": "nurse-rachel-client-portal",
        "name": "Nurse Rachel — Client Care Companion",
        "role": "Client & Guardian Companion",
        "access_boundary": "CLIENT_SELF_ONLY",
        "description": "Plain-English Client & Family Care Companion strictly locked to the authenticated client record (CLIENT_SELF_ONLY).",
        "capabilities": [
            "plain_english_care_plan",
            "visit_reminders",
            "client_rights_f11049",
            "fall_safety_guidance",
        ],
        "memory_db": DEFAULT_AGENT_MEMORY_DB,
        "store_db": DEFAULT_AGENT_STORE_DB,
        "status": "active",
    },
]

DEFAULT_MEMORIES = [
    {
        "id": "mem-dhs-105-17-policy",
        "agent_id": "nurse-rachel-clinical",
        "client_scope": "ALL",
        "category": "policy",
        "importance": "high",
        "title": "DHS 105.17 60-Day RN Supervisory Rule",
        "content": "Under Wis. Admin. Code § DHS 105.17(2)(b), supervising RNs must conduct an on-site supervisory visit every 60 days to evaluate PCW care delivery and reassess client needs. Flag Day 50+ as DUE_SOON and Day 61+ as OVERDUE_AUDIT_RISK.",
        "created_by": "system_seed",
    },
    {
        "id": "mem-arthur-day61-watch",
        "agent_id": "nurse-rachel-clinical",
        "client_scope": "WI_LTC_9902",
        "category": "supervisory_watch",
        "importance": "high",
        "title": "Arthur Kowalski — Day 61 Supervisory Watch",
        "content": "Arthur Kowalski (c-arthur / WI_LTC_9902) is in the 60-day RN supervisory watch window with 1 triage alert pending review. Confirm walker transfer safety and schedule co-visit before billing hold.",
        "created_by": "system_seed",
    },
    {
        "id": "mem-eleanor-eliquis-safety",
        "agent_id": "nurse-rachel-client-portal",
        "client_scope": "WI_LTC_9901",
        "category": "safety_reminder",
        "importance": "high",
        "title": "Eleanor Jenkins — Eliquis & Fall Safety Reminder",
        "content": "Eleanor Jenkins (c-ellie / WI_LTC_9901) takes Eliquis (blood thinner). Remind caregiver and family to use electric razor only, soft toothbrush, and gait belt on every transfer. Report dizziness or bruising immediately to RN.",
        "created_by": "system_seed",
    },
]

DEFAULT_CALENDAR_SESSIONS = [
    {
        "id": "ses-101",
        "client_id": "c-arthur",
        "client_name": "Arthur Kowalski",
        "caregiver_id": "staff-dana",
        "caregiver_name": "Dana Whitfield, PCW",
        "title": "Morning Personal Care & Mobility",
        "service_code": "T1019",
        "date": "2026-12-20",
        "start_time": "09:00",
        "end_time": "12:00",
        "status": "Scheduled",
        "location": "2418 N Prospect Ave, Milwaukee, WI",
        "notes": "Walker transfers and low-sodium breakfast.",
    },
    {
        "id": "ses-102",
        "client_id": "c-ellie",
        "client_name": "Eleanor Jenkins",
        "caregiver_id": "staff-leon",
        "caregiver_name": "Leon Portis, PCW",
        "title": "Daily Hygiene & Meal Prep",
        "service_code": "T1019",
        "date": "2026-12-20",
        "start_time": "09:00",
        "end_time": "11:00",
        "status": "Completed",
        "location": "1840 E Kenwood Blvd, Milwaukee, WI",
        "notes": "Eliquis bleeding & fall-safety precautions observed.",
    },
    {
        "id": "ses-103",
        "client_id": "c-arthur",
        "client_name": "Arthur Kowalski",
        "caregiver_id": "staff-patricia",
        "caregiver_name": "Patricia Nolan, RN, BSN",
        "title": "60-Day RN Supervisory Co-Visit",
        "service_code": "RN_SUP",
        "date": "2026-12-21",
        "start_time": "14:00",
        "end_time": "15:00",
        "status": "Confirmed",
        "location": "2418 N Prospect Ave, Milwaukee, WI",
        "notes": "Wis. DHS 105.17(2)(b) direct observation & plan review.",
    },
]


def utcnow_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def serialize_doc(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Return a JSON-safe shallow copy of a MongoDB document without `_id`."""
    if doc is None:
        return None
    out = dict(doc)
    out.pop("_id", None)
    return out


def serialize_docs(docs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    return [serialize_doc(d) for d in docs if d is not None]


def expand_scope_values(client_scope: Optional[str]) -> List[str]:
    scope = (client_scope or "ALL").strip()
    if not scope or scope.upper() == "ALL":
        return ["ALL"]
    return SCOPE_ALIAS_GROUPS.get(scope, [scope])


def get_mongo_client() -> Optional[Any]:
    """Return singleton MongoClient when MONGODB_URI is configured."""
    global _client
    if MongoClient is None:
        return None
    uri = os.environ.get("MONGODB_URI")
    if not uri:
        return None
    if _client is None:
        _client = MongoClient(
            uri,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=5000,
            socketTimeoutMS=10000,
            appname="pca-os-clinical-core",
        )
    return _client


def get_mongo_db() -> Optional[Database]:
    client = get_mongo_client()
    if client is None:
        return None
    db_name = os.environ.get("MONGODB_DB_NAME", DEFAULT_DB_NAME)
    return client[db_name]


def get_agent_memory_db() -> Optional[Database]:
    client = get_mongo_client()
    if client is None:
        return None
    db_name = os.environ.get("MONGODB_AGENT_MEMORY_DB", DEFAULT_AGENT_MEMORY_DB)
    return client[db_name]


def get_agent_store_db() -> Optional[Database]:
    client = get_mongo_client()
    if client is None:
        return None
    db_name = os.environ.get("MONGODB_AGENT_STORE_DB", DEFAULT_AGENT_STORE_DB)
    return client[db_name]


def is_mongo_available(force_check: bool = False) -> bool:
    """Fast ping check with brief negative cache so offline fallback stays snappy."""
    global _mongo_disabled_until
    now = datetime.datetime.now(datetime.timezone.utc)
    if not force_check and _mongo_disabled_until and now < _mongo_disabled_until:
        return False
    client = get_mongo_client()
    if client is None:
        return False
    try:
        client.admin.command("ping")
        _mongo_disabled_until = None
        return True
    except PyMongoError:
        _mongo_disabled_until = now + datetime.timedelta(seconds=20)
        return False


def mongo_health() -> Dict[str, Any]:
    """Return live Atlas MongoDB health and collection counts (never exposes secrets)."""
    db_name = os.environ.get("MONGODB_DB_NAME", DEFAULT_DB_NAME)
    cluster_name = os.environ.get("MONGODB_CLUSTER_NAME", DEFAULT_CLUSTER_NAME)
    mem_db_name = os.environ.get("MONGODB_AGENT_MEMORY_DB", DEFAULT_AGENT_MEMORY_DB)
    store_db_name = os.environ.get("MONGODB_AGENT_STORE_DB", DEFAULT_AGENT_STORE_DB)

    client = get_mongo_client()
    if client is None:
        return {
            "connected": False,
            "reason": "MONGODB_URI not configured or pymongo unavailable",
            "cluster": cluster_name,
            "database": db_name,
        }
    try:
        info = client.server_info()
        db = client[db_name]
        coll_names = sorted(db.list_collection_names())
        collections = {name: int(db[name].estimated_document_count()) for name in coll_names}

        ae_mem_docs = 0
        try:
            mem_db = client[mem_db_name]
            for cname in ("memory_semantic", "memory_episodic", "memory_short_term", "memory_user_context", "memory_procedural"):
                ae_mem_docs += int(mem_db[cname].estimated_document_count())
        except PyMongoError:
            ae_mem_docs = 0

        ae_sessions = 0
        try:
            store_db = client[store_db_name]
            ae_sessions = int(store_db["sessions"].estimated_document_count())
        except PyMongoError:
            ae_sessions = 0

        return {
            "connected": True,
            "cluster": cluster_name,
            "database": db_name,
            "server_version": info.get("version"),
            "collections": collections,
            "agents_count": collections.get("agents", 0),
            "agent_memories_count": collections.get("agent_memories", 0),
            "agent_sessions_count": collections.get("agent_sessions", 0),
            "agent_engine_memory_db": mem_db_name,
            "agent_engine_memory_docs": ae_mem_docs,
            "agent_engine_store_db": store_db_name,
            "agent_engine_sessions": ae_sessions,
        }
    except PyMongoError as exc:
        return {
            "connected": False,
            "cluster": cluster_name,
            "database": db_name,
            "error": str(exc)[:240],
        }



# Index registry for the clinical collections. Until now only the agent
# collections (seed_default_agents) and agency_users had indexes, so every
# clinical list/detail query -- clients by name, referrals by stage, claims
# and EVV shifts by client, vault documents by client, audit logs by seq --
# was a collection scan (Atlas query-targeting scanned/returned >> 1).
# Keys mirror the actual router query/sort patterns; names are stable so
# re-running is idempotent. Non-unique throughout: mirrored SQLite rows can
# legitimately repeat an ``id`` during dual-write reconciliation, and a
# unique index that fails to build would leave the collection unindexed.
CLINICAL_INDEXES: Dict[str, List[List[Any]]] = {
    "clients": [
        [("id", ASCENDING)],
        [("name", ASCENDING)],
        [("status", ASCENDING), ("name", ASCENDING)],
        [("medicaid_id", ASCENDING)],
        [("assigned_rn", ASCENDING)],
        [("assigned_pcw", ASCENDING)],
    ],
    "referrals": [
        [("id", ASCENDING)],
        [("stage", ASCENDING), ("created_at", DESCENDING)],
        [("created_at", DESCENDING)],
        [("medicaid_id", ASCENDING)],
        [("client_id", ASCENDING)],
    ],
    "care_plans": [[("id", ASCENDING)], [("client_id", ASCENDING)]],
    "pcst_screens": [[("id", ASCENDING)], [("client_id", ASCENDING)]],
    "clinical_notes": [
        [("id", ASCENDING)],
        [("client_id", ASCENDING), ("pinned", DESCENDING), ("created_at", DESCENDING)],
    ],
    "forms": [
        [("id", ASCENDING)],
        [("client_id", ASCENDING), ("created_at", DESCENDING)],
        [("created_at", DESCENDING)],
        [("status", ASCENDING), ("created_at", DESCENDING)],
    ],
    "evv_shifts": [
        [("id", ASCENDING)],
        [("client_id", ASCENDING), ("start_time", ASCENDING)],
        [("caregiver_id", ASCENDING), ("start_time", ASCENDING)],
        [("status", ASCENDING), ("start_time", ASCENDING)],
        [("start_time", ASCENDING)],
    ],
    "claims": [
        [("id", ASCENDING)],
        [("claim_number", ASCENDING)],
        [("client_id", ASCENDING), ("created_at", DESCENDING)],
        [("status", ASCENDING), ("created_at", DESCENDING)],
        [("created_at", DESCENDING)],
    ],
    "vault_documents": [
        [("id", ASCENDING)],
        [("client_id", ASCENDING), ("created_at", DESCENDING)],
        [("created_at", DESCENDING)],
        [("doc_type", ASCENDING), ("created_at", DESCENDING)],
        [("file_hash", ASCENDING)],
    ],
    "roi_esign_requests": [
        [("id", ASCENDING)],
        [("client_id", ASCENDING), ("created_at", DESCENDING)],
        [("status", ASCENDING), ("created_at", DESCENDING)],
    ],
    "contacts": [
        [("id", ASCENDING)],
        [("name", ASCENDING)],
        [("category", ASCENDING), ("name", ASCENDING)],
        [("client_id", ASCENDING)],
    ],
    "contact_labels": [[("contact_id", ASCENDING), ("label", ASCENDING)]],
    "contact_links": [[("contact_id", ASCENDING), ("created_at", DESCENDING)]],
    "communications": [
        [("id", ASCENDING)],
        [("client_id", ASCENDING), ("created_at", DESCENDING)],
        [("channel", ASCENDING), ("created_at", DESCENDING)],
        [("created_at", DESCENDING)],
    ],
    "interoffice_messages": [
        [("id", ASCENDING)],
        [("created_at", DESCENDING)],
        [("channel", ASCENDING), ("created_at", DESCENDING)],
    ],
    "fax_cover_pages": [[("id", ASCENDING)], [("created_at", DESCENDING)]],
    "background_clearances": [[("id", ASCENDING)], [("staff_id", ASCENDING)]],
    "staff_roster": [
        [("id", ASCENDING)],
        [("name", ASCENDING)],
        [("status", ASCENDING), ("name", ASCENDING)],
    ],
    "pcw_onboarding_items": [[("staff_id", ASCENDING)], [("id", ASCENDING)]],
    "audit_logs": [
        [("id", ASCENDING)],
        [("seq", ASCENDING)],
        [("timestamp", DESCENDING)],
        [("action", ASCENDING), ("timestamp", DESCENDING)],
    ],
    "payer_contracts": [[("id", ASCENDING)], [("code", ASCENDING)]],
    "nurse_rachel_chat_log": [
        [("id", ASCENDING)],
        [("created_at", DESCENDING)],
    ],
    "calendar_sessions": [
        [("id", ASCENDING)],
        [("client_id", ASCENDING)],
        [("provider_id", ASCENDING)],
    ],
    "nurse_visit_schedules": [
        [("id", ASCENDING)],
        [("client_id", ASCENDING), ("scheduled_date", ASCENDING)],
        [("scheduled_date", ASCENDING), ("scheduled_time", ASCENDING)],
    ],
    "openui_artifacts": [[("id", ASCENDING)], [("updated_at", DESCENDING)]],
    "reminder_settings": [[("id", ASCENDING)]],
    "ui_screens": [[("group", ASCENDING), ("order", ASCENDING)], [("id", ASCENDING)]],
    "integrity_outbox": [
        [("status", ASCENDING), ("created_at", ASCENDING)],
    ],
    "agent_identities": [[("id", ASCENDING)]],
}


def _index_name(collection: str, keys: List[Any]) -> str:
    parts = [collection] + [
        f"{field}_{'desc' if direction == DESCENDING else 'asc'}"
        for field, direction in keys
    ]
    return "idx_" + "_".join(parts).replace(".", "_")[:120]


def ensure_clinical_indexes(db: Database) -> Dict[str, Any]:
    """Create the clinical-collection indexes (idempotent, fail-soft).

    Called from ``init_mongo_from_sqlite`` on every startup; ``create_index``
    with the same name/keys is a no-op when the index already exists. One
    failing index is logged and skipped rather than blocking startup or the
    remaining indexes.
    """
    import logging

    logger = logging.getLogger(__name__)
    created: List[str] = []
    failed: List[str] = []
    for collection, index_list in CLINICAL_INDEXES.items():
        for keys in index_list:
            name = _index_name(collection, keys)
            try:
                db[collection].create_index(keys, name=name)
            except Exception as exc:  # noqa: BLE001 - startup must stay up
                failed.append(name)
                logger.warning("could not ensure index %s: %s", name, exc)
            else:
                created.append(name)
    return {"created": created, "failed": failed}


def seed_default_agents(db: Database) -> None:
    """Idempotently ensure default Nurse Rachel agents & initial context memories exist."""
    now = utcnow_iso()
    db["agents"].create_index([("id", ASCENDING)], unique=False)
    db["agent_sessions"].create_index([("session_id", ASCENDING)], unique=False)
    db["agent_sessions"].create_index([("agent_id", ASCENDING), ("client_scope", ASCENDING), ("updated_at", DESCENDING)])
    db["agent_messages"].create_index([("session_id", ASCENDING), ("created_at", ASCENDING)])
    db["agent_memories"].create_index([("agent_id", ASCENDING), ("client_scope", ASCENDING), ("updated_at", DESCENDING)])

    if db["agents"].estimated_document_count() == 0:
        docs = [{**a, "created_at": now, "updated_at": now} for a in DEFAULT_AGENTS]
        db["agents"].insert_many(docs)

    if db["agent_memories"].estimated_document_count() == 0:
        docs = [{**m, "created_at": now, "updated_at": now} for m in DEFAULT_MEMORIES]
        db["agent_memories"].insert_many(docs)


def init_mongo_from_sqlite(sqlite_conn: Optional[sqlite3.Connection] = None) -> Dict[str, Any]:
    """Idempotently initialize Atlas MongoDB collections & seed empty ones from SQLite."""
    if not is_mongo_available(force_check=True):
        return {"connected": False, "seeded": {}}

    db = get_mongo_db()
    if db is None:
        return {"connected": False, "seeded": {}}

    seeded: Dict[str, int] = {}
    try:
        seed_default_agents(db)
        ensure_clinical_indexes(db)

        if sqlite_conn is not None:
            cur = sqlite_conn.cursor()
            cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
            existing_tables = {row[0] for row in cur.fetchall()}

            for table_name in SQLITE_COLLECTIONS_TO_SEED:
                if table_name not in existing_tables:
                    continue
                coll = db[table_name]
                if coll.estimated_document_count() > 0:
                    continue
                cur.execute(f"SELECT * FROM {table_name}")
                rows = [dict(r) for r in cur.fetchall()]
                if rows:
                    coll.insert_many(rows)
                    seeded[table_name] = len(rows)

        if db["calendar_sessions"].estimated_document_count() == 0:
            now = utcnow_iso()
            db["calendar_sessions"].insert_many(
                [{**ses, "created_at": now, "updated_at": now} for ses in DEFAULT_CALENDAR_SESSIONS]
            )
            seeded["calendar_sessions"] = len(DEFAULT_CALENDAR_SESSIONS)

        return {"connected": True, "seeded": seeded}
    except PyMongoError as exc:
        return {"connected": False, "error": str(exc)[:240], "seeded": seeded}
