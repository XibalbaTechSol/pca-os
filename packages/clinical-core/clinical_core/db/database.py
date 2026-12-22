"""Database connection, schema migration, and repository layer for Nurse Rachel.

Uses SQLite with WAL mode, foreign keys, and JSON serialization.
Stores database by default in <repo>/data/clinical_core.db
(or a path configured via environment variable NURSE_RACHEL_DB_PATH).
"""

import os
import json
import sqlite3
import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

_REPO_DATA_DB = str(Path(__file__).resolve().parents[4] / "data" / "clinical_core.db")
DEFAULT_DB_PATH = os.environ.get("NURSE_RACHEL_DB_PATH", _REPO_DATA_DB)

SCHEMA_SQL = """
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS clients (
    id TEXT PRIMARY KEY,
    mrn TEXT,
    name TEXT NOT NULL,
    dob TEXT,
    medicaid_id TEXT,
    phone TEXT,
    address TEXT,
    emergency_contact TEXT,
    physician TEXT,
    payer_id TEXT,
    payer_name TEXT,
    assigned_pcw TEXT,
    assigned_rn TEXT,
    status TEXT DEFAULT 'Active',
    program TEXT,
    referral_source TEXT,
    f2f_date TEXT,
    f2f_status TEXT,
    diagnoses_json TEXT DEFAULT '[]',
    medications_json TEXT DEFAULT '[]',
    vitals_json TEXT DEFAULT '{}',
    medical_profile_json TEXT DEFAULT '{}',
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS referrals (
    id TEXT PRIMARY KEY,
    client_id TEXT,
    name TEXT NOT NULL,
    dob TEXT,
    medicaid_id TEXT,
    phone TEXT,
    referral_source TEXT,
    stage TEXT DEFAULT 'referral',
    insurance_271_status TEXT,
    initial_assessment_date TEXT,
    f2f_status TEXT,
    roi_status TEXT,
    pa_number TEXT,
    pa_status TEXT,
    pa_submitted_date TEXT,
    pa_approved_date TEXT,
    pa_effective_date TEXT,
    pa_expiry_date TEXT,
    pa_approved_units INTEGER,
    pa_approved_hours REAL,
    weekly_hours REAL DEFAULT 0.0,
    weekly_units INTEGER DEFAULT 0,
    assigned_pcw TEXT,
    assigned_rn TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS care_plans (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    weekly_hours REAL NOT NULL,
    weekly_units INTEGER NOT NULL,
    t1019_hourly_rate REAL DEFAULT 23.36,
    adls_json TEXT DEFAULT '[]',
    mots_json TEXT DEFAULT '[]',
    supervising_rn TEXT,
    justification_narrative TEXT,
    effective_date TEXT,
    status TEXT DEFAULT 'Active',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pcst_screens (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    screener_name TEXT NOT NULL,
    screen_date TEXT NOT NULL,
    answers_json TEXT DEFAULT '{}',
    bathing_score INTEGER DEFAULT 0,
    dressing_score INTEGER DEFAULT 0,
    toileting_score INTEGER DEFAULT 0,
    mobility_score INTEGER DEFAULT 0,
    transfer_score INTEGER DEFAULT 0,
    eating_score INTEGER DEFAULT 0,
    mots_hours REAL DEFAULT 0.0,
    total_weekly_hours REAL DEFAULT 0.0,
    total_weekly_units INTEGER DEFAULT 0,
    status TEXT DEFAULT 'Submitted',
    sha256_seal TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS forms (
    id TEXT PRIMARY KEY,
    form_number TEXT NOT NULL,
    title TEXT NOT NULL,
    authority TEXT,
    category TEXT,
    client_id TEXT,
    client_name TEXT,
    status TEXT DEFAULT 'Draft',
    file_path TEXT,
    data_json TEXT DEFAULT '{}',
    sha256_seal TEXT,
    signed_by TEXT,
    signed_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evv_shifts (
    id TEXT PRIMARY KEY,
    shift_id TEXT,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    caregiver_id TEXT NOT NULL,
    caregiver_name TEXT NOT NULL,
    service_code TEXT DEFAULT 'T1019',
    start_time TEXT NOT NULL,
    end_time TEXT,
    duration_minutes INTEGER DEFAULT 0,
    units INTEGER DEFAULT 0,
    clock_in_lat REAL,
    clock_in_lng REAL,
    clock_out_lat REAL,
    clock_out_lng REAL,
    distance_ft REAL DEFAULT 0.0,
    geofence_status TEXT DEFAULT 'IN_GEOFENCE',
    status TEXT DEFAULT 'COMPLETED',
    reason_code TEXT,
    notes TEXT,
    adls_completed_json TEXT DEFAULT '[]',
    sandata_sync_status TEXT DEFAULT 'SYNCED',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claims (
    id TEXT PRIMARY KEY,
    claim_number TEXT NOT NULL UNIQUE,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    payer_id TEXT NOT NULL,
    payer_name TEXT,
    service_code TEXT DEFAULT 'T1019',
    service_date TEXT NOT NULL,
    units INTEGER NOT NULL,
    rate REAL NOT NULL,
    billed_amount REAL NOT NULL,
    status TEXT DEFAULT 'SUBMITTED',
    scrub_status TEXT DEFAULT 'PASSED',
    scrub_errors_json TEXT DEFAULT '[]',
    edi_837p TEXT,
    paid_amount REAL DEFAULT 0.0,
    check_number TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vault_documents (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    name TEXT NOT NULL,
    doc_type TEXT NOT NULL,
    source TEXT,
    file_hash TEXT NOT NULL,
    file_size INTEGER DEFAULT 0,
    mime_type TEXT DEFAULT 'application/pdf',
    metadata_json TEXT DEFAULT '{}',
    file_data_base64 TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS roi_esign_requests (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    recipient_name TEXT NOT NULL,
    recipient_email TEXT,
    recipient_phone TEXT,
    role TEXT,
    form_type TEXT NOT NULL,
    status TEXT DEFAULT 'PENDING',
    token TEXT NOT NULL UNIQUE,
    signed_at TEXT,
    signature_svg TEXT,
    ip_address TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    role TEXT,
    organization TEXT,
    phone TEXT,
    fax TEXT,
    email TEXT,
    address TEXT,
    notes TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS communications (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL,
    direction TEXT NOT NULL,
    client_id TEXT,
    client_name TEXT,
    sender TEXT NOT NULL,
    recipient TEXT NOT NULL,
    subject TEXT,
    body TEXT NOT NULL,
    metadata_json TEXT DEFAULT '{}',
    status TEXT DEFAULT 'DELIVERED',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS background_clearances (
    id TEXT PRIMARY KEY,
    staff_id TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    bid_date TEXT,
    doj_status TEXT DEFAULT 'CLEARED',
    oig_status TEXT DEFAULT 'CLEARED',
    sam_status TEXT DEFAULT 'CLEARED',
    caregiver_registry_status TEXT DEFAULT 'CLEARED',
    overall_status TEXT DEFAULT 'CLEARED',
    cleared_date TEXT,
    notes TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff_roster (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    training_40h_completed INTEGER DEFAULT 1,
    tb_test_status TEXT DEFAULT 'CLEARED',
    cpr_first_aid_status TEXT DEFAULT 'CURRENT',
    assigned_clients_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'Active',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS governance_audits (
    id TEXT PRIMARY KEY,
    audit_type TEXT NOT NULL,
    title TEXT NOT NULL,
    statutory_citation TEXT,
    status TEXT DEFAULT 'COMPLIANT',
    score REAL DEFAULT 100.0,
    findings_json TEXT DEFAULT '[]',
    packet_hash TEXT,
    generated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    details_json TEXT DEFAULT '{}',
    ip_address TEXT
);

CREATE TABLE IF NOT EXISTS payer_contracts (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    contract_number TEXT,
    effective_dates TEXT,
    t1019_rate TEXT,
    hourly_rate REAL DEFAULT 23.36,
    unit_rate REAL DEFAULT 5.84,
    clearinghouse TEXT,
    payer_id TEXT,
    pa_form_required TEXT,
    status TEXT DEFAULT 'Active In-Network',
    managed_care INTEGER DEFAULT 0,
    contacts_json TEXT DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS exclusion_entries (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    last_name TEXT,
    first_name TEXT,
    mid_name TEXT,
    business_name TEXT,
    npi TEXT,
    upin TEXT,
    dob TEXT,
    exclusion_type TEXT,
    exclusion_date TEXT,
    reinstated_date TEXT,
    general_desc TEXT,
    specialty TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    zip TEXT,
    raw_json TEXT,
    synced_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_exclusion_entries_name ON exclusion_entries (last_name, first_name);
CREATE INDEX IF NOT EXISTS idx_exclusion_entries_npi ON exclusion_entries (npi);

CREATE TABLE IF NOT EXISTS exclusion_sync_log (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    status TEXT NOT NULL,
    record_count INTEGER DEFAULT 0,
    error_detail TEXT,
    started_at TEXT NOT NULL,
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS exclusion_screens (
    id TEXT PRIMARY KEY,
    staff_name TEXT NOT NULL,
    first_name TEXT,
    last_name TEXT,
    dob TEXT,
    leie_status TEXT NOT NULL,
    leie_match_count INTEGER DEFAULT 0,
    leie_matches_json TEXT DEFAULT '[]',
    sam_status TEXT NOT NULL,
    sam_matches_json TEXT DEFAULT '[]',
    overall_status TEXT NOT NULL,
    screened_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clinical_notes (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL DEFAULT '',
    note_type TEXT NOT NULL DEFAULT 'Progress Note',
    author TEXT NOT NULL DEFAULT 'Rachel Vance, RN',
    author_name TEXT NOT NULL DEFAULT '',
    author_role TEXT,
    title TEXT DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    subjective TEXT DEFAULT '',
    objective TEXT DEFAULT '',
    assessment TEXT DEFAULT '',
    plan TEXT DEFAULT '',
    visit_date TEXT,
    pinned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_clinical_notes_client ON clinical_notes (client_id);
CREATE INDEX IF NOT EXISTS idx_clinical_notes_author ON clinical_notes (author_name);

CREATE TABLE IF NOT EXISTS nurse_rachel_chat_log (
    id TEXT PRIMARY KEY,
    session_id TEXT,
    module_context TEXT,
    user_message TEXT NOT NULL,
    status TEXT NOT NULL,
    reply TEXT,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_nurse_rachel_chat_session ON nurse_rachel_chat_log (session_id);

CREATE TABLE IF NOT EXISTS license_verifications (
    id TEXT PRIMARY KEY,
    staff_id TEXT,
    staff_name TEXT NOT NULL,
    license_type TEXT NOT NULL,
    license_number TEXT,
    license_state TEXT DEFAULT 'WI',
    verification_source TEXT NOT NULL,
    verified_by TEXT,
    status TEXT NOT NULL,
    expiration_date TEXT,
    source_url TEXT,
    notes TEXT,
    verified_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_license_verifications_staff ON license_verifications (staff_id);

CREATE TABLE IF NOT EXISTS openui_artifacts (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'dashboard',
    summary TEXT,
    dsl_code TEXT NOT NULL,
    source_prompt TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS nurse_visit_schedules (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    rn_name TEXT NOT NULL,
    visit_type TEXT NOT NULL DEFAULT 'RN Supervisory (50/60-Day)',
    scheduled_date TEXT NOT NULL,
    scheduled_time TEXT DEFAULT '10:00',
    status TEXT NOT NULL DEFAULT 'SCHEDULED',
    notes TEXT,
    reminder_sent_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reminder_settings (
    id TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 1,
    lead_days_json TEXT NOT NULL DEFAULT '[14, 7, 3, 1]',
    channels_json TEXT NOT NULL DEFAULT '["email", "sms", "in_app"]',
    default_cadence_days INTEGER NOT NULL DEFAULT 50,
    quiet_hours_start TEXT DEFAULT '20:00',
    quiet_hours_end TEXT DEFAULT '07:00',
    auto_escalate_overdue INTEGER NOT NULL DEFAULT 1,
    rn_email TEXT DEFAULT 'rachel.vance@agencyos.local',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_labels (
    id TEXT PRIMARY KEY,
    contact_id TEXT NOT NULL,
    label TEXT NOT NULL,
    color TEXT DEFAULT 'cyan',
    created_at TEXT NOT NULL,
    UNIQUE(contact_id, label)
);
CREATE INDEX IF NOT EXISTS idx_contact_labels_contact ON contact_labels (contact_id);

CREATE TABLE IF NOT EXISTS contact_links (
    id TEXT PRIMARY KEY,
    contact_id TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    target_name TEXT NOT NULL,
    relationship TEXT NOT NULL DEFAULT 'Related To',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contact_links_contact ON contact_links (contact_id);
"""

def get_connection(db_path: Optional[str] = None) -> sqlite3.Connection:
    """Return a configured SQLite connection with row factory and WAL mode."""
    target_path = db_path or os.environ.get("NURSE_RACHEL_DB_PATH", DEFAULT_DB_PATH)
    if target_path != ":memory:":
        parent = Path(target_path).parent
        parent.mkdir(parents=True, exist_ok=True)
    
    conn = sqlite3.connect(target_path, check_same_thread=False, timeout=30)
    conn.row_factory = sqlite3.Row
    # Concurrent UI actions write audit rows in parallel; wait for the writer
    # instead of raising "database is locked" immediately.
    conn.execute("PRAGMA busy_timeout = 30000")
    return conn

def init_db(db_path: Optional[str] = None) -> sqlite3.Connection:
    """Initialize database schemas and seed initial data if empty."""
    conn = get_connection(db_path)
    with conn:
        conn.executescript(SCHEMA_SQL)

    # Lightweight migration: links a completed EVV shift to the claim it was
    # billed on, so a claim's units can be verified against real worked time
    # instead of accepted as freeform manual entry. CREATE TABLE IF NOT
    # EXISTS above doesn't add columns to an already-existing evv_shifts
    # table, so this runs idempotently on every startup.
    try:
        conn.execute("ALTER TABLE evv_shifts ADD COLUMN claim_id TEXT")
        conn.commit()
    except sqlite3.OperationalError:
        pass  # column already exists

    # Raw X12/XML visibility: the real X12 271 response text from Claim.MD
    # (referrals) and the real X12 837P acknowledgment XML (claims) weren't
    # persisted anywhere -- callers only ever saw a parsed summary string.
    for table, column in [
        ("referrals", "x12_271_raw"),
        ("referrals", "pa_status"),
        ("referrals", "pa_submitted_date"),
        ("referrals", "pa_approved_date"),
        ("referrals", "pa_effective_date"),
        ("referrals", "pa_expiry_date"),
        ("claims", "claim_md_raw_response"),
        ("claims", "claim_md_status"),
    ]:
        try:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} TEXT")
            conn.commit()
        except sqlite3.OperationalError:
            pass  # column already exists

    # Idempotent migration for existing clinical_notes tables created under
    # either the older SOAP schema or the newer progress-note schema.
    for _col, _typ in [("pa_approved_units", "INTEGER"), ("pa_approved_hours", "REAL")]:
        try:
            conn.execute(f"ALTER TABLE referrals ADD COLUMN {_col} {_typ}"); conn.commit()
        except sqlite3.OperationalError:
            pass
    existing_note_cols = {r[1] for r in conn.execute("PRAGMA table_info(clinical_notes)").fetchall()}
    for col_name, col_def in [
        ("client_name", "TEXT NOT NULL DEFAULT ''"),
        ("author", "TEXT NOT NULL DEFAULT 'Rachel Vance, RN'"),
        ("author_name", "TEXT NOT NULL DEFAULT ''"),
        ("author_role", "TEXT"),
        ("title", "TEXT DEFAULT ''"),
        ("body", "TEXT NOT NULL DEFAULT ''"),
        ("subjective", "TEXT DEFAULT ''"),
        ("objective", "TEXT DEFAULT ''"),
        ("assessment", "TEXT DEFAULT ''"),
        ("plan", "TEXT DEFAULT ''"),
        ("visit_date", "TEXT"),
        ("pinned", "INTEGER NOT NULL DEFAULT 0"),
    ]:
        if col_name not in existing_note_cols:
            conn.execute(f"ALTER TABLE clinical_notes ADD COLUMN {col_name} {col_def}")

    existing_staff_cols = {r[1] for r in conn.execute("PRAGMA table_info(staff_roster)").fetchall()}
    for col_name, col_def in [
        ("address", "TEXT"),
        ("emergency_contact", "TEXT"),
        ("employee_number", "TEXT"),
    ]:
        if col_name not in existing_staff_cols:
            conn.execute(f"ALTER TABLE staff_roster ADD COLUMN {col_name} {col_def}")
    conn.commit()

    # Check if clients table is empty, if so, seed
    cur = conn.cursor()
    cur.execute("SELECT COUNT(*) AS count FROM clients")
    row = cur.fetchone()
    if row["count"] == 0:
        from clinical_core.db.seed_data import seed_default_data
        seed_default_data(conn)

    # Idempotent top-up: clearly-labeled demo emails for every mail folder,
    # so existing databases pick them up without a full reseed.
    from clinical_core.db.seed_data import seed_demo_emails
    seed_demo_emails(conn)

    return conn

def get_db():
    """FastAPI dependency yielding database connection."""
    conn = get_connection()
    try:
        yield conn
    finally:
        conn.close()
