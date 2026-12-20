"""MongoDB connection, indexing, telemetry, and repository helpers for Personal Care Agency OS.

Supports MongoDB Atlas (via ``MONGODB_URI``) and seamlessly falls back to the
local Docker MongoDB instance when ``MONGODB_URI`` is unset:
    mongodb://127.0.0.1:43485/pca_os?directConnection=true
"""

from __future__ import annotations

import datetime
import json
import os
from typing import Any, Dict, Iterable, List, Optional
from urllib.parse import urlparse

from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database

DEFAULT_LOCAL_MONGO_URI = "mongodb://127.0.0.1:43485/pca_os?directConnection=true"
DEFAULT_DB_NAME = "pca_os"
DEFAULT_DB_PATH = DEFAULT_LOCAL_MONGO_URI  # Back-compat export

ALL_COLLECTIONS: List[str] = [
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
    "governance_audits",
    "audit_logs",
    "payer_contracts",
    "exclusion_entries",
    "exclusion_sync_log",
    "exclusion_screens",
    "nurse_rachel_chat_log",
    "license_verifications",
    "agency_settings",
    "ui_screens",
]

_CLIENTS: Dict[str, MongoClient] = {}


def get_mongo_uri(override: Optional[str] = None) -> str:
    """Resolve the active MongoDB URI (Atlas or local Docker fallback)."""
    return (
        override
        or os.environ.get("MONGODB_URI")
        or os.environ.get("NURSE_RACHEL_MONGO_URI")
        or DEFAULT_LOCAL_MONGO_URI
    )


def get_db_name(override: Optional[str] = None) -> str:
    """Resolve the active MongoDB database name."""
    if override and not override.endswith(".db") and "/" not in override and override != ":memory:":
        return override
    return os.environ.get("MONGODB_DB_NAME") or DEFAULT_DB_NAME


def get_mongo_client(uri: Optional[str] = None) -> MongoClient:
    """Return a cached PyMongo client for the given URI."""
    target_uri = get_mongo_uri(uri)
    client = _CLIENTS.get(target_uri)
    if client is None:
        client = MongoClient(
            target_uri,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=5000,
            socketTimeoutMS=15000,
        )
        _CLIENTS[target_uri] = client
    return client


def get_database(db_name: Optional[str] = None, uri: Optional[str] = None) -> Database:
    """Return the configured PyMongo Database instance."""
    client = get_mongo_client(uri)
    return client[get_db_name(db_name)]


def get_connection(db_name: Optional[str] = None) -> Database:
    """Compatibility alias returning the active PyMongo Database."""
    return get_database(db_name=db_name)


def clean_doc(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Strip MongoDB's internal ``_id`` field and normalize JSON-friendly values."""
    if doc is None:
        return None
    out: Dict[str, Any] = {}
    for k, v in doc.items():
        if k == "_id":
            continue
        if isinstance(v, datetime.datetime):
            out[k] = v.isoformat()
        else:
            out[k] = v
    return out


def clean_docs(docs: Iterable[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Strip ``_id`` from an iterable/cursor of MongoDB documents."""
    return [cleaned for d in docs if (cleaned := clean_doc(d)) is not None]


def maybe_parse_json(value: Any, default: Any = None) -> Any:
    """Handle both native MongoDB lists/dicts and legacy ``*_json`` strings."""
    if value is None:
        return default
    if isinstance(value, (list, dict)):
        return value
    if isinstance(value, str):
        try:
            return json.loads(value)
        except Exception:
            return default
    return default


def ensure_indexes(db: Database) -> None:
    """Idempotently create unique and query indexes across all collections."""
    unique_id_collections = [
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
        "governance_audits",
        "audit_logs",
        "payer_contracts",
        "exclusion_entries",
        "exclusion_sync_log",
        "exclusion_screens",
        "nurse_rachel_chat_log",
        "license_verifications",
        "agency_settings",
    ]
    for col in unique_id_collections:
        db[col].create_index([("id", ASCENDING)], unique=True, name=f"uq_{col}_id")

    db["ui_screens"].create_index([("slug", ASCENDING)], unique=True, name="uq_ui_screens_slug")
    db["claims"].create_index([("claim_number", ASCENDING)], unique=True, name="uq_claims_claim_number")
    db["roi_esign_requests"].create_index([("token", ASCENDING)], unique=True, name="uq_roi_token")
    db["payer_contracts"].create_index([("code", ASCENDING)], unique=True, name="uq_payer_code")

    db["referrals"].create_index([("stage", ASCENDING), ("created_at", DESCENDING)], name="idx_referrals_stage_created")
    db["evv_shifts"].create_index([("client_id", ASCENDING), ("start_time", DESCENDING)], name="idx_evv_client_start")
    db["vault_documents"].create_index([("client_id", ASCENDING), ("created_at", DESCENDING)], name="idx_vault_client_created")
    db["communications"].create_index([("channel", ASCENDING), ("created_at", DESCENDING)], name="idx_comms_channel_created")
    db["exclusion_entries"].create_index([("last_name", ASCENDING), ("first_name", ASCENDING)], name="idx_excl_name")
    db["exclusion_entries"].create_index([("npi", ASCENDING)], name="idx_excl_npi")
    db["nurse_rachel_chat_log"].create_index([("session_id", ASCENDING), ("created_at", ASCENDING)], name="idx_chat_session")
    db["license_verifications"].create_index([("staff_id", ASCENDING), ("verified_at", DESCENDING)], name="idx_licensure_staff")


def init_db(db_name: Optional[str] = None) -> Database:
    """Initialize MongoDB collections, indexes, and idempotent baseline seed data."""
    db = get_database(db_name=db_name)
    ensure_indexes(db)

    from clinical_core.db.seed_data import seed_agency_settings, seed_default_data, seed_forms_and_licensure, seed_ui_screens

    if db["clients"].count_documents({}) == 0:
        seed_default_data(db)
    seed_forms_and_licensure(db)
    if db["agency_settings"].count_documents({}) == 0:
        seed_agency_settings(db)
    else:
        db["agency_settings"].update_one(
            {"id": "default", "phone": {"$exists": False}},
            {"$set": {"phone": "(414) 555-0140", "fax": "(414) 555-0180"}},
        )
    if db["ui_screens"].count_documents({}) == 0:
        seed_ui_screens(db)

    return db


def get_db():
    """FastAPI dependency yielding the active PyMongo Database."""
    yield get_database()


def get_mongo_metadata(db: Optional[Database] = None) -> Dict[str, Any]:
    """Ping MongoDB and return sanitized connection info plus collection counts."""
    target_db = db if db is not None else get_database()
    uri = get_mongo_uri()
    parsed = urlparse(uri)
    host_only = parsed.hostname or "127.0.0.1"
    if parsed.port:
        host_display = f"{host_only}:{parsed.port}"
    else:
        host_display = host_only

    target_type = "atlas" if (uri.startswith("mongodb+srv://") or ".mongodb.net" in host_only) else "local"

    ping_ok = False
    error_detail: Optional[str] = None
    try:
        target_db.command("ping")
        ping_ok = True
    except Exception as exc:
        error_detail = str(exc)

    counts: Dict[str, int] = {}
    if ping_ok:
        for col in ALL_COLLECTIONS:
            counts[col] = target_db[col].count_documents({})

    return {
        "ok": ping_ok,
        "engine": "MongoDB",
        "target": target_type,
        "host": host_display,
        "database": target_db.name,
        "collections_expected": len(ALL_COLLECTIONS),
        "collections_populated": sum(1 for v in counts.values() if v > 0),
        "total_documents": sum(counts.values()),
        "counts": counts,
        "error": error_detail,
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    }
