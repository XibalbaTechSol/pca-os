"""Tests for GAIA OpenUI endpoints, PA Walkthrough, PDF e-Sign, Medical Records, and Nurse Calendar."""

import os
import tempfile
import pytest
from fastapi.testclient import TestClient

from clinical_core.api.server import app
from clinical_core.db.database import init_db


@pytest.fixture()
def client(monkeypatch):
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp:
        db_path = tmp.name
    monkeypatch.setenv("NURSE_RACHEL_DB_PATH", db_path)
    init_db(db_path)
    with TestClient(app) as tc:
        yield tc
    if os.path.exists(db_path):
        os.unlink(db_path)


def test_openui_prompt_loaded(client):
    res = client.get("/api/openui/prompt")
    assert res.status_code == 200
    data = res.json()
    assert data["loaded"] is True
    assert data["generated_chars"] > 10000


def test_birds_eye_dashboard_widgets(client):
    res = client.get("/api/openui/dashboard")
    assert res.status_code == 200
    data = res.json()
    for key in (
        "kpis",
        "new_clients",
        "sixty_day_recerts",
        "nurse_visits",
        "prior_auths",
        "referrals",
        "emails",
        "faxes",
        "esign_queue",
        "medical_record_requests",
        "fillable_forms",
        "openui_dsl",
    ):
        assert key in data
    assert "root = Stack(" in data["openui_dsl"]


def test_pa_walkthrough_and_step_advance(client):
    res = client.get("/api/openui/pa-walkthrough")
    assert res.status_code == 200
    wt = res.json()
    assert len(wt["steps"]) == 7
    assert "CarePlanMatrix(" in wt["dsl"]

    adv = client.post(
        "/api/openui/pa-walkthrough/advance",
        json={"client_id": wt["client_id"], "step_key": "autofill_pa"},
    )
    assert adv.status_code == 200
    assert adv.json()["status"] == "OK"
    assert adv.json()["walkthrough"]["steps"][5]["done"] is True


def test_chat_serves_pdf_signature_viewer(client):
    res = client.post(
        "/api/openui/chat",
        json={"message": "Open F-82009 HIPAA ROI PDF for live e-signature"},
    )
    assert res.status_code == 200
    reply = res.json()["reply"]
    assert ":::openui" in reply
    assert "PdfSignatureViewer(" in reply


def test_esign_and_medical_record_request(client):
    dash = client.get("/api/openui/dashboard").json()
    first_client = dash["new_clients"][0]

    mr = client.post(
        "/api/openui/medical-records/request",
        json={
            "client_id": first_client["id"],
            "client_name": first_client["name"],
            "provider_name": "Froedtert Clinic",
            "provider_fax": "414-555-0199",
        },
    )
    assert mr.status_code == 201
    roi_id = mr.json()["roi_id"]

    sign = client.post(
        "/api/openui/esign/complete",
        json={
            "document_id": roi_id,
            "form_number": "F-82009",
            "client_name": first_client["name"],
            "signer_name": "Rachel Vance, RN",
            "signature_data": "typed:Rachel Vance, RN",
        },
    )
    assert sign.status_code == 200
    assert sign.json()["status"] == "SIGNED"


def test_nurse_calendar_and_automated_reminders(client):
    res = client.get("/api/openui/calendar/visits")
    assert res.status_code == 200
    body = res.json()
    assert len(body["visits"]) > 0
    assert body["reminder_settings"]["enabled"] is True

    upd = client.put(
        "/api/openui/calendar/reminders",
        json={
            "enabled": True,
            "lead_days": [14, 7, 2],
            "channels": ["email", "sms"],
            "default_cadence_days": 50,
            "quiet_hours_start": "21:00",
            "quiet_hours_end": "07:00",
            "auto_escalate_overdue": True,
            "rn_email": "rachel.vance@agencyos.local",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["lead_days"] == [14, 7, 2]

    disp = client.post("/api/openui/calendar/reminders/dispatch")
    assert disp.status_code == 200
    assert disp.json()["dispatched"] >= 1

    # Verify scheduling a calendar visit auto-generates an EHR clinical note
    dash = client.get("/api/openui/dashboard").json()
    c0 = dash["new_clients"][0]
    created_v = client.post(
        "/api/openui/calendar/visits",
        json={
            "client_id": c0["id"],
            "client_name": c0["name"],
            "rn_name": "Rachel Vance, RN",
            "visit_type": "RN Supervisory (50/60-Day)",
            "scheduled_date": "2026-12-15",
            "scheduled_time": "11:00",
        },
    )
    assert created_v.status_code == 201
    notes = client.get(f"/api/ehr/{c0['id']}/notes").json()["notes"]
    assert any("2026-12-15" in (n.get("title") or "") for n in notes)


def test_artifacts_crud(client):
    created = client.post(
        "/api/openui/artifacts",
        json={
            "title": "Test PA Dashboard",
            "dsl_code": 'root = Stack([a])\na = NumberTicker(5, "Active PAs")',
        },
    )
    assert created.status_code == 201
    art_id = created.json()["id"]

    listed = client.get("/api/openui/artifacts")
    assert any(a["id"] == art_id for a in listed.json()["artifacts"])

    deleted = client.delete(f"/api/openui/artifacts/{art_id}")
    assert deleted.status_code == 200


def test_generative_ui_chained_options(client):
    for intent in (
        "overview",
        "prior_auth",
        "esign_queue",
        "pdf_sign",
        "autofill_forms",
        "medical_records",
        "sixty_day_recerts",
        "referrals",
        "email_center",
        "fax_center",
        "billing_rcm",
        "audit_dqa",
        "evv_dispatch",
        "pcst_workflow",
    ):
        res = client.post("/api/openui/generate", json={"intent": intent})
        assert res.status_code == 200, f"failed intent {intent}"
        data = res.json()
        assert "root = Stack(" in data["dsl"]
        assert isinstance(data["suggested_options"], list)
        assert len(data["suggested_options"]) >= 1


def test_pcst_generation_and_transfer_workflow(client):
    dash = client.get("/api/openui/dashboard").json()
    cid = dash["new_clients"][0]["id"]

    gen = client.post("/api/pcst", json={"client_id": cid, "screener_name": "Rachel Vance, RN"})
    assert gen.status_code == 201
    screen_id = gen.json()["screen_id"]
    assert gen.json()["total_weekly_units"] > 0

    tr = client.post(f"/api/pcst/{screen_id}/transfer")
    # Transfer is intentionally refused: PCA OS never submits to the state.
    assert tr.status_code == 409
    assert "NOT_TRANSFERRED" in tr.json()["detail"]

    ui = client.post("/api/openui/generate", json={"intent": "pcst_workflow", "client_id": cid})
    assert ui.status_code == 200
    assert "ForwardHealth" in ui.json()["dsl"]


def test_full_ehr_and_crm_contact_and_notes(client):
    # Create client in EHR with contact info & initial note
    created = client.post(
        "/api/ehr/clients",
        json={
            "name": "Margaret Holloway",
            "dob": "1948-03-14",
            "medicaid_id": "WI-998811",
            "phone": "414-555-0188",
            "address": "1420 E Brady St, Milwaukee, WI",
            "emergency_contact": "Thomas Holloway (Son) 414-555-0199",
            "physician": "Dr. Sarah Chen, MD",
            "notes": "Initial intake assessment scheduled.",
        },
    )
    assert created.status_code == 201
    cid = created.json()["id"]

    # Update contact info & add ICD-10 diagnosis
    upd = client.put(
        f"/api/ehr/{cid}",
        json={"phone": "414-555-0177", "diagnoses": ["I10 Essential Hypertension"]},
    )
    assert upd.status_code == 200
    assert upd.json()["phone"] == "414-555-0177"
    assert "I10 Essential Hypertension" in upd.json()["diagnoses"]

    # Add timestamped clinical note
    note = client.post(
        f"/api/ehr/{cid}/notes",
        json={
            "note_type": "RN Supervisory",
            "author": "Rachel Vance, RN",
            "title": "50-Day Home Visit",
            "body": "Client stable; PCW following bath/transfer care plan accurately.",
        },
    )
    assert note.status_code == 201

    chart = client.get(f"/api/ehr/{cid}").json()
    assert len(chart["clinicalNotes"]) >= 2

    # PCW CRM update + Agency Directory Contact
    staff_list = client.get("/api/hr/staff").json()["staff"]
    sid = staff_list[0]["id"]
    s_upd = client.put(f"/api/hr/staff/{sid}", json={"phone": "414-555-0244"})
    assert s_upd.status_code == 200
    assert s_upd.json()["phone"] == "414-555-0244"

    cont = client.post(
        "/api/contacts",
        json={
            "name": "Dr. Sarah Chen, MD",
            "category": "Physician",
            "organization": "Froedtert Clinic",
            "phone": "414-555-0140",
            "fax": "414-555-0148",
            "notes": "Fast F2F turnaround via HIPAA fax",
        },
    )
    assert cont.status_code == 201
    contact_id = cont.json()["id"]

    # Insightly-style labels & entity links
    lbl = client.post(
        f"/api/contacts/{contact_id}/labels",
        json={"label": "Fast F2F Fax", "color": "emerald"},
    )
    assert lbl.status_code == 201

    lnk = client.post(
        f"/api/contacts/{contact_id}/links",
        json={
            "target_type": "client",
            "target_id": cid,
            "target_name": "Margaret Holloway",
            "relationship": "Primary Care Physician",
        },
    )
    assert lnk.status_code == 201

    filtered = client.get("/api/contacts?label=Fast%20F2F%20Fax").json()
    assert filtered["total"] == 1
    assert filtered["contacts"][0]["labels"][0]["label"] == "Fast F2F Fax"
    assert filtered["contacts"][0]["links"][0]["relationship"] == "Primary Care Physician"


def test_local_npi_registry_interoffice_sandata_onboarding_and_autocomplete(client):
    # 1. Local SQLite NPI Registry (works offline)
    local_npi = client.get("/api/npi/local").json()
    assert local_npi["total_local"] >= 1
    sample_npi = local_npi["results"][0]["npi"]
    looked = client.get(f"/api/npi/lookup?npi={sample_npi}")
    assert looked.status_code == 200
    assert looked.json()["npi"] == sample_npi

    added_npi = client.post(
        "/api/npi/local",
        json={
            "npi": "1999888777",
            "provider_name": "Dr. Clara Jensen, MD",
            "organization_name": "Milwaukee Geriatrics",
            "taxonomy_desc": "Geriatric Medicine",
            "city": "Milwaukee",
            "state": "WI",
            "zip": "53202",
        },
    )
    assert added_npi.status_code == 201
    assert client.get("/api/npi/lookup?npi=1999888777").status_code == 200

    # 2. Interoffice Team Chat + EHR Handoff Sync
    rooms = client.get("/api/comms/interoffice/rooms").json()
    assert len(rooms["channels"]) >= 4
    assert len(rooms["employees"]) >= 1
    dash = client.get("/api/openui/dashboard").json()
    cid = dash["new_clients"][0]["id"]
    sent = client.post(
        "/api/comms/interoffice/messages",
        json={
            "room_type": "channel",
            "room_id": "rn-supervision",
            "sender_id": "rn-rachel",
            "sender_name": "Rachel Vance, RN",
            "sender_role": "RN Supervisor",
            "client_id": cid,
            "body": "Reviewed vital signs and updated care plan.",
            "is_urgent": True,
            "sync_to_ehr": True,
        },
    )
    assert sent.status_code == 201
    assert sent.json()["ehr_note_id"] is not None
    msg_id = sent.json()["message"]["id"]
    assert client.patch(f"/api/comms/interoffice/messages/{msg_id}/pin").status_code == 200

    # 3. Sandata EVV Visit Maintenance (Clock-In -> Clock-Out -> Reconcile -> Payload -> Audit)
    staff = client.get("/api/hr/staff").json()["staff"]
    sid = staff[0]["id"]
    ci = client.post(
        "/api/evv/clock-in",
        json={
            "client_id": cid,
            "caregiver_id": sid,
            "caregiver_name": staff[0]["name"],
            "lat": 43.0528,
            "lng": -87.8920,
            "service_code": "T1019",
            "verification_method": "Mobile GPS",
        },
    )
    assert ci.status_code == 201
    shift_id = ci.json()["shift_id"]

    co = client.post(
        "/api/evv/clock-out",
        json={
            "shift_id": shift_id,
            "lat": 43.0528,
            "lng": -87.8920,
            "adls_completed": ["Bathing", "Dressing"],
            "notes": "Smooth visit.",
            "client_verified": True,
        },
    )
    assert co.status_code == 200
    assert co.json()["ehr_note_id"] is not None

    rec = client.post(
        "/api/evv/reconcile",
        json={
            "shift_id": shift_id,
            "reason_code": "RC02",
            "justification": "GPS signal verified with client home address.",
            "client_verified": True,
        },
    )
    assert rec.status_code == 200
    assert rec.json()["visit"]["sandata_visit_status"] == "VERIFIED"

    payload_res = client.get(f"/api/evv/visits/{shift_id}/sandata-payload")
    assert payload_res.status_code == 200
    assert "VisitChanges" in payload_res.json()["payload"]

    audit_res = client.get(f"/api/evv/visits/{shift_id}/audit")
    assert audit_res.status_code == 200
    assert len(audit_res.json()["events"]) >= 1

    # 4. Address & Name Autocomplete
    addr_res = client.get("/api/geocoding/suggest?q=Milwaukee")
    assert addr_res.status_code == 200
    assert addr_res.json()["total"] >= 1

    name_res = client.get("/api/contacts/suggest-names?q=a")
    assert name_res.status_code == 200
    assert name_res.json()["total"] >= 1

    # 5. PCW Onboarding (Background Checks, I-9, W-4/W-2, e-Sign)
    onb = client.get(f"/api/hr/staff/{sid}/onboarding")
    assert onb.status_code == 200
    assert onb.json()["required_count"] == 10

    signed = client.post(
        f"/api/hr/staff/{sid}/onboarding/form_i9/sign",
        json={
            "status": "SIGNED",
            "signed_by": staff[0]["name"],
            "notes": "US Passport verified (List A).",
        },
    )
    assert signed.status_code == 200
    assert signed.json()["item"]["status"] == "SIGNED"
    assert signed.json()["item"]["sha256_seal"]


def test_production_auth_guard_settings_schedule_payroll_and_era(client, monkeypatch):
    # 1. Production auth enforcement: rejects unauthenticated PHI reads, accepts valid Bearer token
    monkeypatch.setenv("PCA_REQUIRE_AUTH", "true")
    unauth = client.get("/api/ehr/clients")
    assert unauth.status_code == 401
    # Health & login remain public
    assert client.get("/api/health").status_code == 200

    # Auth0 is the only broker now (no password login): mint the session
    # token the way the Auth0 callback does, via the module's signer.
    import time as _time

    from clinical_core.api.routers.auth import _sign_token

    token = _sign_token({
        "sub": "usr-admin",
        "email": "admin@wihhs.com",
        "name": "Agency Administrator",
        "role": "ADMIN",
        "exp": int(_time.time()) + 3600,
    })
    headers = {"Authorization": f"Bearer {token}"}

    authed = client.get("/api/ehr/clients", headers=headers)
    assert authed.status_code == 200
    assert authed.headers.get("x-content-type-options") == "nosniff"
    assert authed.headers.get("x-frame-options") == "SAMEORIGIN"

    # 2. Integrations & ForwardHealth Billing settings persist & mask secrets
    upd = client.put(
        "/api/agency-settings/integrations",
        headers=headers,
        json={
            "srfax_access_id": "123456",
            "srfax_access_pwd": "super-secret-fax-pwd",
            "forwardhealth_trading_partner_id": "WI-TP-9901",
            "forwardhealth_mode": "TEST",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["integrations"]["srfax_access_pwd"] == "••••••••"
    assert upd.json()["integrations"]["forwardhealth_trading_partner_id"] == "WI-TP-9901"

    # 3. Shift Scheduler, Payroll CSV Export, 835 ERA & Incidents
    csv_res = client.get("/api/operations/payroll/export.csv", headers=headers)
    assert csv_res.status_code == 200
    assert "employee_number" in csv_res.text

    inc = client.post(
        "/api/revenue-safety/incidents",
        headers=headers,
        json={
            "client_id": authed.json()["clients"][0]["id"],
            "incident_type": "Fall (No Injury)",
            "severity": "MODERATE",
            "description": "Minor slip during transfer; vitals normal.",
        },
    )
    assert inc.status_code == 201

    monkeypatch.setenv("PCA_REQUIRE_AUTH", "false")






