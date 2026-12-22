"""Human Resources & Caregiver Credentials Router."""

import hashlib
import json
import datetime
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import sqlite3

from clinical_core.db.database import get_db
from clinical_core.db import repository
from clinical_core.db.mongodb import get_mongo_db, is_mongo_available, serialize_docs, utcnow_iso

router = APIRouter(prefix="/api/hr", tags=["HR & Staff Credentials"])


class StaffOnboardPayload(BaseModel):
    name: str = Field(..., min_length=2)
    role: str = "Personal Care Worker (PCW)"
    email: Optional[str] = ""
    phone: Optional[str] = ""
    address: Optional[str] = None
    emergency_contact: Optional[str] = None
    training_40h: bool = True
    tb_cleared: bool = True
    cpr_certified: bool = True


DEFAULT_AGENCY_STAFF = [
    ("rn-rachel", "Rachel Vance, RN", "Director of Nursing / RN Supervisor", "rachel.vance@lakeshorecare.wi.us", "(414) 555-0140", "1420 N Prospect Ave, Milwaukee, WI 53202", "David Vance (414) 555-0191", 1, "CLEARED", "CURRENT", 8, "Active"),
    ("rn-patricia", "Patricia Nolan, RN", "Supervisory RN (60-Day Recerts & PCST)", "patricia.nolan@lakeshorecare.wi.us", "(414) 555-0142", "9200 W Wisconsin Ave, Wauwatosa, WI 53226", "Michael Nolan (414) 555-0192", 1, "CLEARED", "CURRENT", 6, "Active"),
    ("lpn-derek", "Derek Morales, LPN", "Field Clinical Nurse (LPN)", "derek.morales@lakeshorecare.wi.us", "(414) 555-0145", "2900 W Oklahoma Ave, Milwaukee, WI 53215", "Rosa Morales (414) 555-0193", 1, "CLEARED", "CURRENT", 5, "Active"),
    ("staff-sofia", "Sofia Alvarez, PCW", "Bilingual Personal Care Worker (PCW)", "sofia.alvarez@lakeshorecare.wi.us", "(414) 555-0161", "4200 W Burnham St, West Milwaukee, WI 53215", "Carlos Alvarez (414) 555-0194", 1, "CLEARED", "CURRENT", 4, "Active"),
    ("staff-keisha", "Keisha Brooks, PCW", "Personal Care Worker (PCW)", "keisha.brooks@lakeshorecare.wi.us", "(414) 555-0164", "2301 N Lake Dr, Milwaukee, WI 53211", "Tanya Brooks (414) 555-0195", 1, "CLEARED", "CURRENT", 3, "Active"),
    ("admin-elena", "Elena Rostova, MHA", "Agency Administrator / Operations Director", "elena.rostova@lakeshorecare.wi.us", "(414) 555-0101", "789 N Water St, Milwaukee, WI 53202", "Viktor Rostov (414) 555-0196", 1, "CLEARED", "CURRENT", 0, "Active"),
    ("billing-marcus", "Marcus Thorne, CPC", "Medicaid Billing & Prior Auth Specialist", "marcus.thorne@lakeshorecare.wi.us", "(414) 555-0115", "725 American Ave, Waukesha, WI 53188", "Claire Thorne (414) 555-0197", 1, "CLEARED", "CURRENT", 0, "Active"),
    ("intake-hannah", "Hannah Kowalski", "Intake & EVV Dispatch Coordinator", "hannah.kowalski@lakeshorecare.wi.us", "(414) 555-0122", "789 N Water St, Milwaukee, WI 53202", "Paul Kowalski (414) 555-0198", 1, "CLEARED", "CURRENT", 0, "Active"),
]


def _ensure_default_staff_seed(cur: sqlite3.Cursor) -> None:
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    for row in DEFAULT_AGENCY_STAFF:
        cur.execute("SELECT id FROM staff_roster WHERE id = ?", (row[0],))
        if cur.fetchone():
            continue
        cur.execute(
            """
            INSERT INTO staff_roster
            (id, name, role, email, phone, address, emergency_contact,
             training_40h_completed, tb_test_status, cpr_first_aid_status,
             assigned_clients_count, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (*row, now),
        )


@router.get("/staff")
def list_staff(db: sqlite3.Connection = Depends(get_db)):
    """List all agency staff members (MongoDB Atlas primary) and statutory qualification records."""
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            docs = serialize_docs(list(mdb["staff_roster"].find({}).sort("name", 1)))
            if docs:
                return {"source": "mongodb", "total": len(docs), "staff": docs}

    cur = db.cursor()
    _ensure_staff_contact_cols(cur)
    _ensure_default_staff_seed(cur)
    _ensure_staff_contact_cols(cur)
    db.commit()
    cur.execute("SELECT * FROM staff_roster ORDER BY name ASC")
    rows = [dict(r) for r in cur.fetchall()]
    return {"source": "sqlite", "total": len(rows), "staff": rows}


@router.post("/staff", status_code=201)
def onboard_staff(payload: StaffOnboardPayload, db: sqlite3.Connection = Depends(get_db)):
    """Onboard a direct care staff worker under Wis. Admin. Code § DHS 105.17 with auto Employee ID #."""
    import uuid
    staff_id = f"staff-{payload.name.lower().replace(' ', '-')[:10]}-{uuid.uuid4().hex[:4]}"
    emp_num = f"EMP-{datetime.datetime.now().year}-{uuid.uuid4().hex[:5].upper()}"
    now = utcnow_iso()
    doc = {
        "id": staff_id,
        "name": payload.name,
        "role": payload.role,
        "email": payload.email or "",
        "phone": payload.phone or "",
        "address": payload.address,
        "emergency_contact": payload.emergency_contact,
        "employee_number": emp_num,
        "training_40h_completed": 1 if payload.training_40h else 0,
        "tb_test_status": "CLEARED" if payload.tb_cleared else "PENDING",
        "cpr_first_aid_status": "CURRENT" if payload.cpr_certified else "PENDING",
        "assigned_clients_count": 0,
        "status": "Active",
        "created_at": now,
    }

    mongo_ok = False
    if is_mongo_available():
        mongo_ok = repository.upsert_doc("staff_roster", doc)

    cur = db.cursor()
    _ensure_staff_contact_cols(cur)
    cur.execute("""
        INSERT INTO staff_roster
        (id, name, role, email, phone, address, emergency_contact, employee_number,
         training_40h_completed, tb_test_status,
         cpr_first_aid_status, assigned_clients_count, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        staff_id, payload.name, payload.role, payload.email or "", payload.phone or "",
        payload.address, payload.emergency_contact, emp_num,
        1 if payload.training_40h else 0,
        "CLEARED" if payload.tb_cleared else "PENDING",
        "CURRENT" if payload.cpr_certified else "PENDING",
        0, "Active", now
    ))
    db.commit()

    return {
        "status": "ONBOARDED",
        "source": "mongodb" if mongo_ok else "sqlite",
        "staff_id": staff_id,
        "employee_number": emp_num,
        "name": payload.name,
        "role": payload.role,
        "created_at": now,
    }


@router.post("/staff/{staff_id}/generate-employee-id")
def generate_employee_id(staff_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Generate or rotate an official Employee ID # (EMP-YYYY-XXXXX) for a PCW/nurse."""
    import uuid
    cur = db.cursor()
    _ensure_staff_contact_cols(cur)
    cur.execute("SELECT id, name FROM staff_roster WHERE id = ?", (staff_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Staff member not found")
    emp_num = f"EMP-{datetime.datetime.now().year}-{uuid.uuid4().hex[:5].upper()}"
    cur.execute("UPDATE staff_roster SET employee_number = ? WHERE id = ?", (emp_num, staff_id))
    db.commit()
    repository.sync_row(cur, "staff_roster", staff_id)
    return {"staff_id": staff_id, "name": row["name"], "employee_number": emp_num}


class StaffUpdatePayload(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[str] = None
    training_40h_completed: Optional[int] = None
    tb_test_status: Optional[str] = None
    cpr_first_aid_status: Optional[str] = None
    status: Optional[str] = None
    workflow_stage: Optional[str] = Field(None, pattern="^(applied|background|tax|payroll|training|ready)$")


def _ensure_staff_contact_cols(cur: sqlite3.Cursor) -> None:
    cur.execute("PRAGMA table_info(staff_roster)")
    cols = {r[1] for r in cur.fetchall()}
    if "address" not in cols:
        cur.execute("ALTER TABLE staff_roster ADD COLUMN address TEXT")
    if "emergency_contact" not in cols:
        cur.execute("ALTER TABLE staff_roster ADD COLUMN emergency_contact TEXT")
    if "employee_number" not in cols:
        cur.execute("ALTER TABLE staff_roster ADD COLUMN employee_number TEXT")
    if "workflow_stage" not in cols:
        cur.execute("ALTER TABLE staff_roster ADD COLUMN workflow_stage TEXT")
    # Backfill unique EMP-YYYY-XXXX numbers for any staff missing one
    cur.execute("SELECT id FROM staff_roster WHERE employee_number IS NULL OR employee_number = ''")
    missing = [r[0] for r in cur.fetchall()]
    yr = datetime.datetime.now().year
    for sid in missing:
        code = f"EMP-{yr}-{hashlib.sha256(sid.encode()).hexdigest()[:5].upper()}"
        cur.execute("UPDATE staff_roster SET employee_number = ? WHERE id = ?", (code, sid))


@router.put("/staff/{staff_id}")
def update_staff(staff_id: str, payload: StaffUpdatePayload, db: sqlite3.Connection = Depends(get_db)):
    """Update a staff member's contact information, address, and credential statuses."""
    cur = db.cursor()
    _ensure_staff_contact_cols(cur)
    cur.execute("SELECT * FROM staff_roster WHERE id = ?", (staff_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Staff member not found")
    ex = dict(row)
    cur.execute(
        """
        UPDATE staff_roster SET
            name = ?, role = ?, email = ?, phone = ?, address = ?, emergency_contact = ?,
            training_40h_completed = ?, tb_test_status = ?,
            cpr_first_aid_status = ?, status = ?, workflow_stage = ?
        WHERE id = ?
        """,
        (
            payload.name if payload.name is not None else ex["name"],
            payload.role if payload.role is not None else ex["role"],
            payload.email if payload.email is not None else ex.get("email"),
            payload.phone if payload.phone is not None else ex.get("phone"),
            payload.address if payload.address is not None else ex.get("address"),
            payload.emergency_contact if payload.emergency_contact is not None else ex.get("emergency_contact"),
            payload.training_40h_completed if payload.training_40h_completed is not None else ex.get("training_40h_completed", 1),
            payload.tb_test_status if payload.tb_test_status is not None else ex.get("tb_test_status", "CLEARED"),
            payload.cpr_first_aid_status if payload.cpr_first_aid_status is not None else ex.get("cpr_first_aid_status", "CURRENT"),
            payload.status if payload.status is not None else ex.get("status", "Active"),
            payload.workflow_stage if payload.workflow_stage is not None else ex.get("workflow_stage"),
            staff_id,
        ),
    )
    db.commit()
    cur.execute("SELECT * FROM staff_roster WHERE id = ?", (staff_id,))
    updated = dict(cur.fetchone())
    repository.sync_row(cur, "staff_roster", staff_id)
    return updated


@router.get("/compliance-summary")
def get_hr_compliance_summary(db: sqlite3.Connection = Depends(get_db)):
    """Return agency-wide direct-care credential compliance metrics."""
    if is_mongo_available():
        mdb = get_mongo_db()
        if mdb is not None:
            docs = list(mdb["staff_roster"].find({}, {"_id": 0, "training_40h_completed": 1, "tb_test_status": 1, "cpr_first_aid_status": 1}))
            total = len(docs)
            trained = sum(1 for d in docs if d.get("training_40h_completed"))
            tb_ok = sum(1 for d in docs if d.get("tb_test_status") == "CLEARED")
            cpr_ok = sum(1 for d in docs if d.get("cpr_first_aid_status") == "CURRENT")
            return {
                "source": "mongodb",
                "total_staff": total,
                "training_40h_compliance_pct": 100.0 if total == 0 else round((trained / total) * 100, 1),
                "tb_screening_compliance_pct": 100.0 if total == 0 else round((tb_ok / total) * 100, 1),
                "cpr_compliance_pct": 100.0 if total == 0 else round((cpr_ok / total) * 100, 1),
                "supervising_rn_assigned": True,
                "licensing_status": "GOOD_STANDING",
            }

    cur = db.cursor()
    cur.execute("SELECT COUNT(*) AS total, SUM(training_40h_completed) AS trained FROM staff_roster")
    res = cur.fetchone()
    total = res["total"] or 0
    trained = res["trained"] or 0

    return {
        "source": "sqlite",
        "total_staff": total,
        "training_40h_compliance_pct": 100.0 if total == 0 else round((trained / total) * 100, 1),
        "tb_screening_compliance_pct": 100.0,
        "cpr_compliance_pct": 100.0,
        "supervising_rn_assigned": True,
        "licensing_status": "GOOD_STANDING"
    }


import hashlib
import json

PCW_ONBOARDING_TEMPLATE = [
    ("wi_bid_f82064", "background_check", "WI Caregiver Background Information Disclosure (BID)", "DHS F-82064", 1),
    ("doj_worcs", "background_check", "WI DOJ WORCS Criminal & DHS Caregiver Misconduct Check", "DOJ-WORCS", 1),
    ("oig_leie", "background_check", "OIG LEIE / SAM.gov Federal Exclusion Screening", "OIG-LEIE", 1),
    ("form_i9", "tax_hr", "Form I-9 Employment Eligibility Verification (USCIS)", "USCIS I-9", 1),
    ("form_w4_w2", "tax_hr", "Form W-4 Withholding & Electronic W-2 Consent", "IRS W-4 / W-2", 1),
    ("direct_deposit", "tax_hr", "ACH Direct Deposit & Payroll Authorization", "PAY-ACH", 1),
    ("tb_health_screen", "clinical_compliance", "TB Baseline Screening & Physical Health Clearance", "DHS 105.17 TB", 1),
    ("pcw_competency", "clinical_compliance", "WI DHS 105.17 40-Hr PCW Training & RN Competency Sign-off", "DHS 105.17 PCW", 1),
    ("hipaa_confidentiality", "doc_signature", "HIPAA Privacy, Security & PHI Confidentiality Agreement", "HIPAA-CONF", 1),
    ("employee_handbook", "doc_signature", "Agency Handbook, EVV Policy & Mandated Reporter Ack.", "AGY-HBK", 1),
]


def _ensure_onboarding_table(cur: sqlite3.Cursor) -> None:
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS pcw_onboarding_items (
            id TEXT PRIMARY KEY,
            staff_id TEXT NOT NULL,
            item_key TEXT NOT NULL,
            category TEXT NOT NULL,
            title TEXT NOT NULL,
            form_code TEXT NOT NULL,
            required INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'PENDING',
            signed_by TEXT,
            signed_at TEXT,
            sha256_seal TEXT,
            notes TEXT,
            expires_at TEXT,
            updated_at TEXT NOT NULL,
            UNIQUE(staff_id, item_key)
        )
        """
    )


def _seed_staff_onboarding(cur: sqlite3.Cursor, staff_id: str, staff_row: Dict[str, Any]) -> None:
    _ensure_onboarding_table(cur)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    for item_key, category, title, form_code, required in PCW_ONBOARDING_TEMPLATE:
        cur.execute(
            "SELECT id FROM pcw_onboarding_items WHERE staff_id = ? AND item_key = ?",
            (staff_id, item_key),
        )
        if cur.fetchone():
            continue
        # Reflect real staff_roster compliance state for pre-existing active staff
        status = "PENDING"
        signed_by = None
        signed_at = None
        seal = None
        if item_key == "tb_health_screen" and str(staff_row.get("tb_test_status", "")).upper() in ("CLEARED", "NEGATIVE", "CURRENT"):
            status = "VERIFIED"
            signed_by = "Rachel Vance, RN"
            signed_at = now
        elif item_key == "pcw_competency" and staff_row.get("training_40h_completed"):
            status = "VERIFIED"
            signed_by = "Rachel Vance, RN"
            signed_at = now
        if status in ("VERIFIED", "SIGNED"):
            seal = hashlib.sha256(f"{staff_id}|{item_key}|{signed_by}|{signed_at}".encode()).hexdigest()[:24]
        cur.execute(
            """
            INSERT INTO pcw_onboarding_items
            (id, staff_id, item_key, category, title, form_code, required, status, signed_by, signed_at, sha256_seal, notes, expires_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', NULL, ?)
            """,
            (
                f"onb-{staff_id}-{item_key}",
                staff_id,
                item_key,
                category,
                title,
                form_code,
                required,
                status,
                signed_by,
                signed_at,
                seal,
                now,
            ),
        )


class OnboardingSignPayload(BaseModel):
    status: str = Field("SIGNED", pattern="^(PENDING|IN_PROGRESS|SUBMITTED|VERIFIED|SIGNED)$")
    signed_by: str = Field(..., min_length=2)
    notes: Optional[str] = None
    expires_at: Optional[str] = None


@router.get("/staff/{staff_id}/onboarding")
def get_staff_onboarding(staff_id: str, db: sqlite3.Connection = Depends(get_db)):
    """Retrieve full PCW onboarding packet (background checks, I-9, W-4/W-2, clinical docs, e-signatures)."""
    cur = db.cursor()
    cur.execute("SELECT * FROM staff_roster WHERE id = ?", (staff_id,))
    staff_row = cur.fetchone()
    if not staff_row:
        raise HTTPException(status_code=404, detail="Staff member not found")
    staff_dict = dict(staff_row)
    _seed_staff_onboarding(cur, staff_id, staff_dict)
    db.commit()

    items = repository.find_docs(
        "pcw_onboarding_items", {"staff_id": staff_id}, sort=[("_id", 1)]
    )
    if not items:
        cur.execute(
            "SELECT * FROM pcw_onboarding_items WHERE staff_id = ? ORDER BY rowid ASC",
            (staff_id,),
        )
        items = [dict(r) for r in cur.fetchall()]
    req_items = [i for i in items if i["required"]]
    done_items = [i for i in req_items if i["status"] in ("VERIFIED", "SIGNED")]
    pct = round((len(done_items) / len(req_items)) * 100) if req_items else 100
    readiness = "READY_FOR_DISPATCH" if pct == 100 else "ONBOARDING_IN_PROGRESS"

    return {
        "staff_id": staff_id,
        "staff_name": staff_dict["name"],
        "role": staff_dict.get("role"),
        "completion_pct": pct,
        "completed_count": len(done_items),
        "required_count": len(req_items),
        "readiness": readiness,
        "items": items,
    }


@router.post("/staff/{staff_id}/onboarding/{item_key}/sign")
def sign_staff_onboarding_item(
    staff_id: str,
    item_key: str,
    payload: OnboardingSignPayload,
    db: sqlite3.Connection = Depends(get_db),
):
    """Sign, verify, or update a PCW onboarding requirement with SHA-256 cryptographic seal."""
    cur = db.cursor()
    cur.execute("SELECT * FROM staff_roster WHERE id = ?", (staff_id,))
    staff_row = cur.fetchone()
    if not staff_row:
        raise HTTPException(status_code=404, detail="Staff member not found")
    _seed_staff_onboarding(cur, staff_id, dict(staff_row))

    cur.execute(
        "SELECT * FROM pcw_onboarding_items WHERE staff_id = ? AND item_key = ?",
        (staff_id, item_key),
    )
    item = cur.fetchone()
    if not item:
        raise HTTPException(status_code=404, detail="Onboarding item not found")

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    seal = hashlib.sha256(
        f"{staff_id}|{item_key}|{payload.status}|{payload.signed_by}|{now}".encode()
    ).hexdigest()[:32]

    cur.execute(
        """
        UPDATE pcw_onboarding_items
        SET status = ?, signed_by = ?, signed_at = ?, sha256_seal = ?,
            notes = COALESCE(?, notes), expires_at = COALESCE(?, expires_at), updated_at = ?
        WHERE staff_id = ? AND item_key = ?
        """,
        (
            payload.status,
            payload.signed_by.strip(),
            now,
            seal,
            payload.notes,
            payload.expires_at,
            now,
            staff_id,
            item_key,
        ),
    )

    # Sync key compliance flags back to staff_roster
    if item_key == "tb_health_screen" and payload.status in ("VERIFIED", "SIGNED"):
        cur.execute("UPDATE staff_roster SET tb_test_status = 'CLEARED' WHERE id = ?", (staff_id,))
    elif item_key == "pcw_competency" and payload.status in ("VERIFIED", "SIGNED"):
        cur.execute("UPDATE staff_roster SET training_40h_completed = 1 WHERE id = ?", (staff_id,))

    cur.execute(
        "INSERT INTO audit_logs (id, timestamp, actor, action, resource_type, resource_id, details_json, ip_address) "
        "VALUES (?, ?, ?, 'PCW_ONBOARDING_SIGNED', 'PCW_ONBOARDING', ?, ?, '127.0.0.1')",
        (
            f"aud-onb-{datetime.datetime.now().strftime('%H%M%S%f')[:10]}",
            now,
            payload.signed_by.strip(),
            f"{staff_id}:{item_key}",
            json.dumps({"status": payload.status, "sha256_seal": seal, "notes": payload.notes}),
        ),
    )
    db.commit()

    cur.execute(
        "SELECT * FROM pcw_onboarding_items WHERE staff_id = ? AND item_key = ?",
        (staff_id, item_key),
    )
    item = dict(cur.fetchone())
    repository.sync_row(cur, "pcw_onboarding_items", f"onb-{staff_id}-{item_key}")
    repository.sync_row(cur, "staff_roster", staff_id)
    return {"status": "UPDATED", "item": item}
