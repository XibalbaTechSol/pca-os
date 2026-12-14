"""Agency Profile, Multi-Branch Tenancy & Vendor Integration Readiness Router."""

import datetime
import json
import os
import sqlite3
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from clinical_core.db.database import get_db

router = APIRouter(prefix="/api/agency-settings", tags=["Agency Profile & Settings"])


def _ensure_settings_table(cur: sqlite3.Cursor) -> None:
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS agency_profile (
            id TEXT PRIMARY KEY,
            legal_name TEXT NOT NULL,
            dba_name TEXT,
            npi TEXT NOT NULL,
            ein_tax_id TEXT,
            medicaid_provider_id TEXT,
            taxonomy_code TEXT DEFAULT '253Z00000X',
            phone TEXT,
            hipaa_fax TEXT,
            email TEXT,
            address TEXT,
            idle_timeout_minutes INTEGER DEFAULT 15,
            branches_json TEXT DEFAULT '[]',
            integrations_json TEXT DEFAULT '{}',
            updated_at TEXT NOT NULL
        )
        """
    )
    cur.execute("PRAGMA table_info(agency_profile)")
    cols = {r[1] for r in cur.fetchall()}
    if "integrations_json" not in cols:
        cur.execute("ALTER TABLE agency_profile ADD COLUMN integrations_json TEXT DEFAULT '{}'")
    cur.execute("SELECT COUNT(*) FROM agency_profile")
    if cur.fetchone()[0] == 0:
        now = datetime.datetime.now(datetime.timezone.utc).isoformat()
        cur.execute(
            """
            INSERT INTO agency_profile
            (id, legal_name, dba_name, npi, ein_tax_id, medicaid_provider_id, taxonomy_code,
             phone, hipaa_fax, email, address, idle_timeout_minutes, branches_json, updated_at)
            VALUES ('default', 'Lakeshore Personal Care Services LLC', 'Lakeshore Care WI',
                    '1942008811', '88-4120991', '100084920', '253Z00000X',
                    '(414) 555-0100', '(414) 555-0199', 'admin@lakeshorecare.wi.us',
                    '789 N Water St, Suite 400, Milwaukee, WI 53202', 15, ?, ?)
            """,
            (
                json.dumps([
                    {"id": "br-mke", "name": "Milwaukee HQ", "county": "Milwaukee County", "address": "789 N Water St, Milwaukee, WI 53202"},
                    {"id": "br-wau", "name": "Waukesha Branch", "county": "Waukesha County", "address": "725 American Ave, Waukesha, WI 53188"},
                ]),
                now,
            ),
        )


class AgencyProfileUpdate(BaseModel):
    legal_name: Optional[str] = None
    dba_name: Optional[str] = None
    npi: Optional[str] = None
    ein_tax_id: Optional[str] = None
    medicaid_provider_id: Optional[str] = None
    taxonomy_code: Optional[str] = None
    phone: Optional[str] = None
    hipaa_fax: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    idle_timeout_minutes: Optional[int] = None
    branches: Optional[List[Dict[str, Any]]] = None


def _vendor_readiness() -> List[Dict[str, Any]]:
    checks = [
        ("Sandata Alt-EVV v2.6 (WI DHS)", ["SANDATA_USERNAME", "SANDATA_PASSWORD", "SANDATA_ACCOUNT"], "EVV Aggregator"),
        ("SRFax HIPAA eFax", ["SRFAX_ACCESS_ID", "SRFAX_ACCESS_PWD"], "Clinical eFax"),
        ("HIPAA SMTP Email", ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"], "Encrypted Email"),
        ("Twilio SIP / VoIP & SMS", ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN"], "Voice & SMS"),
        ("Waystar / ForwardHealth 837P/835", ["CLEARINGHOUSE_API_KEY", "CLEARINGHOUSE_SFTP_HOST"], "Claims & ERA"),
        ("LiveKit / WebRTC Telehealth", ["LIVEKIT_URL", "LIVEKIT_API_KEY"], "HIPAA Video"),
    ]
    out = []
    for name, env_vars, category in checks:
        present = [k for k in env_vars if os.environ.get(k)]
        out.append({
            "vendor": name,
            "category": category,
            "configured": len(present) == len(env_vars),
            "status": "CONFIGURED" if len(present) == len(env_vars) else "NOT_CONFIGURED",
            "required_env_vars": env_vars,
            "present_count": len(present),
        })
    return out


class IntegrationsConfigPayload(BaseModel):
    srfax_access_id: Optional[str] = None
    srfax_access_pwd: Optional[str] = None
    srfax_caller_id: Optional[str] = None
    srfax_sender_email: Optional[str] = None
    smtp_host: Optional[str] = None
    smtp_port: Optional[int] = 587
    smtp_encryption: Optional[str] = "STARTTLS"
    smtp_user: Optional[str] = None
    smtp_pass: Optional[str] = None
    smtp_from_email: Optional[str] = None
    voip_provider: Optional[str] = "Twilio Elastic SIP"
    voip_sip_domain: Optional[str] = None
    voip_sip_port: Optional[int] = 5061
    voip_account_sid: Optional[str] = None
    voip_auth_token: Optional[str] = None
    voip_caller_id: Optional[str] = None
    sandata_account: Optional[str] = None
    sandata_username: Optional[str] = None
    sandata_password: Optional[str] = None
    sandata_env: Optional[str] = "SANDBOX"
    clearinghouse_provider: Optional[str] = "Waystar / ForwardHealth"
    clearinghouse_host: Optional[str] = None
    clearinghouse_api_key: Optional[str] = None
    forwardhealth_trading_partner_id: Optional[str] = None
    forwardhealth_submitter_id: Optional[str] = None
    forwardhealth_receiver_id: Optional[str] = "WIMEDICAID"
    forwardhealth_sftp_host: Optional[str] = "sftp.forwardhealth.wi.gov"
    forwardhealth_sftp_user: Optional[str] = None
    forwardhealth_billing_npi: Optional[str] = "1942008811"
    forwardhealth_taxonomy: Optional[str] = "253Z00000X"
    forwardhealth_mode: Optional[str] = "TEST"


def _mask_secrets(cfg: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(cfg)
    for k in ("srfax_access_pwd", "smtp_pass", "voip_auth_token", "sandata_password", "clearinghouse_api_key"):
        if out.get(k):
            out[f"{k}_set"] = True
            out[k] = "••••••••"
        else:
            out[f"{k}_set"] = False
    return out


@router.get("")
def get_agency_settings(db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_settings_table(cur)
    db.commit()
    cur.execute("SELECT * FROM agency_profile WHERE id = 'default'")
    row = dict(cur.fetchone())
    row["branches"] = json.loads(row.get("branches_json") or "[]")
    raw_int = json.loads(row.get("integrations_json") or "{}")
    return {
        "profile": row,
        "integrations": _mask_secrets(raw_int),
        "vendor_readiness": _vendor_readiness(),
    }


@router.put("/integrations")
def update_integrations(payload: IntegrationsConfigPayload, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_settings_table(cur)
    cur.execute("SELECT integrations_json FROM agency_profile WHERE id = 'default'")
    ex = json.loads((cur.fetchone()["integrations_json"] or "{}"))
    updates = payload.model_dump(exclude_none=True)
    for k, v in updates.items():
        if isinstance(v, str) and v.strip() == "••••••••":
            continue
        ex[k] = v

    # Propagate configured values into live process env so vendor clients pick them up immediately
    env_map = {
        "srfax_access_id": "SRFAX_ACCESS_ID",
        "srfax_access_pwd": "SRFAX_ACCESS_PWD",
        "srfax_caller_id": "SRFAX_CALLER_ID",
        "srfax_sender_email": "SRFAX_SENDER_EMAIL",
        "smtp_host": "SMTP_HOST",
        "smtp_user": "SMTP_USER",
        "smtp_pass": "SMTP_PASS",
        "voip_account_sid": "TWILIO_ACCOUNT_SID",
        "voip_auth_token": "TWILIO_AUTH_TOKEN",
        "sandata_account": "SANDATA_ACCOUNT",
        "sandata_username": "SANDATA_USERNAME",
        "sandata_password": "SANDATA_PASSWORD",
        "clearinghouse_host": "CLEARINGHOUSE_SFTP_HOST",
        "clearinghouse_api_key": "CLEARINGHOUSE_API_KEY",
    }
    for field_key, env_name in env_map.items():
        val = ex.get(field_key)
        if val and str(val).strip():
            os.environ[env_name] = str(val).strip()

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        "UPDATE agency_profile SET integrations_json = ?, updated_at = ? WHERE id = 'default'",
        (json.dumps(ex), now),
    )
    db.commit()
    return get_agency_settings(db)


@router.put("")
def update_agency_settings(payload: AgencyProfileUpdate, db: sqlite3.Connection = Depends(get_db)):
    cur = db.cursor()
    _ensure_settings_table(cur)
    cur.execute("SELECT * FROM agency_profile WHERE id = 'default'")
    ex = dict(cur.fetchone())
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cur.execute(
        """
        UPDATE agency_profile SET
            legal_name = ?, dba_name = ?, npi = ?, ein_tax_id = ?, medicaid_provider_id = ?,
            taxonomy_code = ?, phone = ?, hipaa_fax = ?, email = ?, address = ?,
            idle_timeout_minutes = ?, branches_json = ?, updated_at = ?
        WHERE id = 'default'
        """,
        (
            payload.legal_name if payload.legal_name is not None else ex["legal_name"],
            payload.dba_name if payload.dba_name is not None else ex["dba_name"],
            payload.npi if payload.npi is not None else ex["npi"],
            payload.ein_tax_id if payload.ein_tax_id is not None else ex["ein_tax_id"],
            payload.medicaid_provider_id if payload.medicaid_provider_id is not None else ex["medicaid_provider_id"],
            payload.taxonomy_code if payload.taxonomy_code is not None else ex["taxonomy_code"],
            payload.phone if payload.phone is not None else ex["phone"],
            payload.hipaa_fax if payload.hipaa_fax is not None else ex["hipaa_fax"],
            payload.email if payload.email is not None else ex["email"],
            payload.address if payload.address is not None else ex["address"],
            payload.idle_timeout_minutes if payload.idle_timeout_minutes is not None else ex["idle_timeout_minutes"],
            json.dumps(payload.branches) if payload.branches is not None else ex["branches_json"],
            now,
        ),
    )
    db.commit()
    return get_agency_settings(db)
