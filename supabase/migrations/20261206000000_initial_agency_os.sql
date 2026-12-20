-- Personal Care Agency OS — Production Supabase (PostgreSQL 16) Schema
-- Apply via: supabase db push (or psql "$SUPABASE_DB_URL" -f supabase/migrations/20261206000000_initial_agency_os.sql)

CREATE TABLE IF NOT EXISTS public.agency_profile (
    id TEXT PRIMARY KEY DEFAULT 'default',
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
    branches_json JSONB DEFAULT '[]'::jsonb,
    integrations_json JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.agency_users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('ADMIN', 'RN_SUPERVISOR', 'BILLING', 'PCW')),
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    mfa_enabled BOOLEAN NOT NULL DEFAULT true,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.clients (
    id TEXT PRIMARY KEY,
    mrn TEXT UNIQUE,
    name TEXT NOT NULL,
    dob TEXT,
    medicaid_id TEXT,
    phone TEXT,
    address TEXT,
    emergency_contact TEXT,
    physician TEXT,
    diagnoses_json JSONB DEFAULT '[]'::jsonb,
    medical_profile_json JSONB DEFAULT '{}'::jsonb,
    status TEXT DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.staff_roster (
    id TEXT PRIMARY KEY,
    employee_number TEXT UNIQUE,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    address TEXT,
    emergency_contact TEXT,
    training_40h_completed BOOLEAN DEFAULT true,
    tb_test_status TEXT DEFAULT 'CLEARED',
    cpr_first_aid_status TEXT DEFAULT 'CURRENT',
    status TEXT DEFAULT 'Active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pcw_onboarding_items (
    id TEXT PRIMARY KEY,
    staff_id TEXT NOT NULL REFERENCES public.staff_roster(id) ON DELETE CASCADE,
    item_key TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    form_code TEXT NOT NULL,
    required BOOLEAN NOT NULL DEFAULT true,
    status TEXT NOT NULL DEFAULT 'PENDING',
    signed_by TEXT,
    signed_at TIMESTAMPTZ,
    sha256_seal TEXT,
    notes TEXT,
    expires_at TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (staff_id, item_key)
);

CREATE TABLE IF NOT EXISTS public.evv_shifts (
    id TEXT PRIMARY KEY,
    shift_id TEXT UNIQUE NOT NULL,
    client_id TEXT NOT NULL REFERENCES public.clients(id),
    client_name TEXT NOT NULL,
    caregiver_id TEXT NOT NULL,
    caregiver_name TEXT NOT NULL,
    service_code TEXT DEFAULT 'T1019',
    verification_method TEXT DEFAULT 'Mobile GPS',
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ,
    adjusted_start_time TIMESTAMPTZ,
    adjusted_end_time TIMESTAMPTZ,
    duration_minutes INTEGER,
    units INTEGER,
    clock_in_lat DOUBLE PRECISION,
    clock_in_lng DOUBLE PRECISION,
    clock_out_lat DOUBLE PRECISION,
    clock_out_lng DOUBLE PRECISION,
    distance_ft DOUBLE PRECISION,
    geofence_status TEXT,
    adls_completed_json JSONB DEFAULT '[]'::jsonb,
    reason_code TEXT,
    reconciliation_note TEXT,
    reconciled_by TEXT,
    reconciled_at TIMESTAMPTZ,
    client_verified BOOLEAN DEFAULT true,
    is_omitted BOOLEAN DEFAULT false,
    status TEXT DEFAULT 'ACTIVE',
    sandata_sync_status TEXT DEFAULT 'PENDING_CLOCKOUT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pcw_shifts_schedule (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES public.clients(id),
    client_name TEXT NOT NULL,
    staff_id TEXT,
    staff_name TEXT,
    shift_date DATE NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    service_code TEXT NOT NULL DEFAULT 'T1019',
    recurrence TEXT NOT NULL DEFAULT 'Weekly',
    status TEXT NOT NULL DEFAULT 'SCHEDULED',
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.era_remittances (
    id TEXT PRIMARY KEY,
    claim_id TEXT NOT NULL,
    payer_name TEXT NOT NULL,
    check_eft_number TEXT NOT NULL,
    billed_amount NUMERIC(10, 2) NOT NULL,
    paid_amount NUMERIC(10, 2) NOT NULL,
    adjustment_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
    carc_code TEXT,
    rarc_code TEXT,
    status TEXT NOT NULL DEFAULT 'POSTED',
    posted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.incident_reports (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES public.clients(id),
    client_name TEXT NOT NULL,
    staff_id TEXT,
    staff_name TEXT,
    incident_type TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'MODERATE',
    description TEXT NOT NULL,
    immediate_action TEXT,
    rn_notified BOOLEAN NOT NULL DEFAULT true,
    dhs_reportable BOOLEAN NOT NULL DEFAULT false,
    status TEXT NOT NULL DEFAULT 'OPEN',
    escalation_deadline TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.interoffice_messages (
    id TEXT PRIMARY KEY,
    room_type TEXT NOT NULL DEFAULT 'channel',
    room_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    sender_role TEXT NOT NULL,
    recipient_id TEXT,
    recipient_name TEXT,
    client_id TEXT,
    client_name TEXT,
    body TEXT NOT NULL,
    is_urgent BOOLEAN NOT NULL DEFAULT false,
    is_pinned BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
    id TEXT PRIMARY KEY,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    details_json JSONB DEFAULT '{}'::jsonb,
    ip_address TEXT
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_ts ON public.audit_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_evv_shifts_client ON public.evv_shifts (client_id, start_time DESC);
CREATE INDEX IF NOT EXISTS idx_interoffice_room ON public.interoffice_messages (room_id, created_at ASC);

-- Enable Row-Level Security (RLS) on all PHI & operational tables (service_role bypasses for backend API)
ALTER TABLE public.agency_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_roster ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pcw_onboarding_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evv_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pcw_shifts_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.era_remittances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interoffice_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
