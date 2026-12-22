"""Drive (Storage): folder taxonomy + automatic filing into the vault.

Every document the system creates or signs should land in Drive without a
manual upload step: envelopes on completion, signed forms/ROI (already
archived by their routers, now folder-tagged), outbound fax attachments,
and billing claim PDFs/837 records. Filing is idempotent per source_ref,
so re-generating a PDF updates the same Drive file instead of duplicating.
"""
import base64
import datetime
import hashlib
import json
import sqlite3
from typing import Any, Dict, Optional

from clinical_core.db import repository
from clinical_core.security import phi_crypto

TAXONOMY: Dict[str, list] = {
    "client": ["Intake & Referral", "Eligibility & Prior Auth", "Assessments & PCST",
               "Plan of Care", "Consents & Release of Information", "EVV & Visits",
               "Billing & Claims", "Correspondence & Fax", "Signed Documents", "Miscellaneous"],
    "staff": ["Onboarding", "Background Checks", "Tax & Payroll",
              "Training & Competency", "Signed Documents", "Miscellaneous"],
    "agency": ["Policies & Compliance", "Billing & Claims", "Correspondence & Fax",
               "Signed Documents", "Miscellaneous"],
}

_RULES = [
    (("i-9", "w-4", "w-2", "w4", "direct deposit", "ach", "payroll", "tax"), "staff", "Tax & Payroll"),
    (("background", "bid", "worcs", "oig", "leie", "exclusion", "f-82064"), "staff", "Background Checks"),
    (("training", "competency", "hipaa training", "tb ", "tuberculosis"), "staff", "Training & Competency"),
    (("onboarding", "handbook", "offer letter"), "staff", "Onboarding"),
    (("referral", "intake"), "client", "Intake & Referral"),
    (("eligib", "270", "271", "prior auth", "pa/rf", "f-11018", "11018", "authorization"), "client", "Eligibility & Prior Auth"),
    (("pcst", "f-11133", "11133", "assessment", "initial assessment"), "client", "Assessments & PCST"),
    (("cms-485", "485", "plan of care", "care plan", "60-day", "60 day", "recert"), "client", "Plan of Care"),
    (("roi", "release of information", "consent", "f-82009", "82009", "rights"), "client", "Consents & Release of Information"),
    (("evv", "visit verification", "sandata"), "client", "EVV & Visits"),
    (("claim", "837", "cms-1500", "1500", "era", "835", "remittance", "billing"), "client", "Billing & Claims"),
    (("fax", "correspondence", "letter"), "client", "Correspondence & Fax"),
    (("envelope", "certificate of completion", "signed", "e-sign", "esign"), "client", "Signed Documents"),
]


def classify(entity_type: str, *texts: Optional[str]) -> str:
    hay = " ".join(t.lower() for t in texts if t)
    for keys, scope, folder in _RULES:
        if scope == entity_type and any(k in hay for k in keys):
            return folder
    if entity_type == "agency" and any(k in hay for k in ("claim", "837", "billing", "era")):
        return "Billing & Claims"
    return "Miscellaneous"


def folder_path(entity_type: str, entity_name: Optional[str], category: Optional[str],
                title: Optional[str] = None, source: Optional[str] = None) -> str:
    folder = classify(entity_type, category, title, source)
    root = {"client": "Clients", "staff": "PCWs & Staff"}.get(entity_type, "Agency")
    return f"{root}/{entity_name or 'Unassigned'}/{folder}" if entity_type in ("client", "staff") else f"Agency/{folder}"


def resolve_entity(db: sqlite3.Connection, entity_type: Optional[str] = None,
                   entity_id: Optional[str] = None, entity_name: Optional[str] = None):
    """Resolve to (entity_type, entity_id, entity_name); agency fallback."""
    cur = db.cursor()
    for etype, table in (("client", "clients"), ("staff", "staff_roster")):
        if entity_type and entity_type != etype:
            continue
        try:
            if entity_id:
                row = cur.execute(f"SELECT id, name FROM {table} WHERE id=?", (entity_id,)).fetchone()
                if row:
                    return etype, row[0], row[1]
            if entity_name:
                row = cur.execute(f"SELECT id, name FROM {table} WHERE lower(name)=lower(?)", (entity_name,)).fetchone()
                if row:
                    return etype, row[0], row[1]
        except Exception:
            pass
    if entity_id:
        return entity_type or "client", entity_id, entity_name or entity_id
    return "agency", "agency", entity_name or "Agency"


def auto_file(db: sqlite3.Connection, *, title: str, category: str, source: str,
              source_ref: str, entity_type: Optional[str] = None,
              entity_id: Optional[str] = None, entity_name: Optional[str] = None,
              pdf_bytes: Optional[bytes] = None, file_data_base64: Optional[str] = None,
              metadata: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    etype, eid, ename = resolve_entity(db, entity_type, entity_id, entity_name)
    path = folder_path(etype, ename, category, title, source)
    raw = pdf_bytes
    if raw is None and file_data_base64:
        try:
            raw = base64.b64decode(file_data_base64)
        except Exception:
            raw = None
    doc_id = "drive-" + hashlib.sha256(source_ref.encode()).hexdigest()[:16]
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    file_hash = "sha256:" + hashlib.sha256(raw).hexdigest() if raw else \
        "sha256:" + hashlib.sha256(f"{source_ref}:{title}:{now}".encode()).hexdigest()
    meta = {"entity_type": etype, "folder_path": path, "source_ref": source_ref,
            "auto_filed": True, "hash_basis": "file_contents" if raw else "metadata",
            **(metadata or {})}
    cur = db.cursor()
    cur.execute(
        "INSERT OR REPLACE INTO vault_documents (id, client_id, client_name, name, doc_type,"
        " source, file_hash, file_size, mime_type, metadata_json, file_data_base64, created_at)"
        " VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
        (doc_id, eid, ename, title, category, source, file_hash,
         len(raw) if raw else 0, "application/pdf", json.dumps(meta),
         phi_crypto.encrypt_bytes(raw, aad=phi_crypto.AAD_VAULT_FILE_DATA) if raw else None, now))
    db.commit()
    try:
        repository.sync_row(cur, "vault_documents", doc_id)
    except Exception:
        pass
    return {"document_id": doc_id, "folder_path": path, "entity_type": etype,
            "entity_id": eid, "entity_name": ename}
