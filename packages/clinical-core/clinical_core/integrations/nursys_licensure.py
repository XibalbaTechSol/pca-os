"""RN/LPN license verification -- honest about what is and isn't a real API here.

Confirmed during API-access research: NCSBN's Nursys e-Notify has a real
credentialed API, but it is not self-serve -- credentials are issued by
phone (312-525-3780 / nursysenotify@ncsbn.org) to an eligible US-registered
healthcare institution, there is no public signup flow or published
endpoint spec, and the scope explicitly excludes full discipline/violation
history and APRN data.

This module does NOT fabricate a Nursys API client against a spec nobody
has published -- that would repeat the exact mistake already fixed
elsewhere in this codebase (the NPI synthesized-fallback bug). Instead it:

1. Reports the e-Notify API's real status (NOT_CONFIGURED, with the real
   contact info) so the product can show staff an honest path forward.
2. Points to Nursys QuickConfirm (https://www.nursys.com/), NCSBN's free
   public single-license lookup web page -- no login, no API, but a real
   verification path a human can use today.
3. Tracks manually-performed verifications in MongoDB, so "has this
   RN's license been checked, by whom, and when" is answerable even before
   any API integration exists.
"""

import os
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from pymongo import DESCENDING
from pymongo.database import Database

from clinical_core.db.database import clean_doc, clean_docs

NURSYS_QUICKCONFIRM_URL = "https://www.nursys.com/"
NURSYS_E_NOTIFY_CONTACT_PHONE = "312-525-3780"
NURSYS_E_NOTIFY_CONTACT_EMAIL = "nursysenotify@ncsbn.org"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def e_notify_api_status() -> Dict[str, Any]:
    """Report whether a real Nursys e-Notify API integration is configured.
    There is no self-serve signup -- this is always NOT_CONFIGURED unless
    someone has actually called NCSBN and received credentials."""
    username = os.environ.get("NURSYS_E_NOTIFY_USERNAME")
    if not username:
        return {
            "status": "NOT_CONFIGURED",
            "detail": "No self-serve Nursys e-Notify API signup exists. Call NCSBN directly "
                      f"({NURSYS_E_NOTIFY_CONTACT_PHONE} / {NURSYS_E_NOTIFY_CONTACT_EMAIL}) to "
                      "request institutional API credentials.",
            "manual_alternative": {
                "name": "Nursys QuickConfirm",
                "url": NURSYS_QUICKCONFIRM_URL,
                "note": "Free, public, single-license lookup. No API -- a human checks one "
                        "license at a time and records the result via POST /api/licensure/verify.",
            },
            "known_scope_limits_once_configured": [
                "Does not return Advanced Practice (APRN) data",
                "Does not return full license discipline/violation history",
            ],
        }
    return {
        "status": "CONFIGURED",
        "detail": "NURSYS_E_NOTIFY_USERNAME is set, but no API "
                  "client is implemented against it -- the endpoint spec was never published by NCSBN. "
                  "Contact NCSBN for integration documentation before building against real credentials.",
    }


def record_manual_verification(
    db: Database,
    staff_name: str,
    license_type: str,
    license_number: Optional[str],
    license_state: str,
    status: str,
    verified_by: str,
    expiration_date: Optional[str] = None,
    staff_id: Optional[str] = None,
    notes: Optional[str] = None,
) -> Dict[str, Any]:
    """Record a human-performed verification (e.g. via Nursys QuickConfirm or a state board site)."""
    vid = str(uuid.uuid4())
    now = _now()
    db["license_verifications"].insert_one({
        "id": vid,
        "staff_id": staff_id,
        "staff_name": staff_name,
        "license_type": license_type,
        "license_number": license_number,
        "license_state": license_state,
        "verification_source": "MANUAL_QUICKCONFIRM_OR_STATE_BOARD",
        "verified_by": verified_by,
        "status": status,
        "expiration_date": expiration_date,
        "source_url": NURSYS_QUICKCONFIRM_URL,
        "notes": notes,
        "verified_at": now,
        "created_at": now,
    })
    return {"verification_id": vid, "staff_name": staff_name, "status": status, "verified_at": now}


def get_latest_verification(db: Database, staff_id: str) -> Dict[str, Any]:
    row = db["license_verifications"].find_one(
        {"staff_id": staff_id},
        sort=[("verified_at", DESCENDING)],
    )
    if not row:
        return {
            "staff_id": staff_id,
            "status": "NEVER_VERIFIED",
            "note": "No verification on record. Use Nursys QuickConfirm and POST the result "
                    "to /api/licensure/verify.",
        }
    return clean_doc(row) or {}


def list_verifications(db: Database) -> List[Dict[str, Any]]:
    cursor = db["license_verifications"].find({}).sort("verified_at", DESCENDING)
    return clean_docs(cursor)
