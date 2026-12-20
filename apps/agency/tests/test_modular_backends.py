"""Test suite for all modular FastAPI backend services backed by MongoDB."""

import base64
import os

os.environ.setdefault("MONGODB_DB_NAME", "pca_os_test")

import pytest
from fastapi.testclient import TestClient

from clinical_core.api.server import app
from clinical_core.db.database import get_mongo_client, init_db

client = TestClient(app)


@pytest.fixture(scope="session", autouse=True)
def reset_test_db():
    test_db_name = os.environ["MONGODB_DB_NAME"]
    if test_db_name == "pca_os":
        pytest.fail("Refusing to drop production pca_os database during tests")
    get_mongo_client().drop_database(test_db_name)
    init_db(test_db_name)
    yield
    get_mongo_client().drop_database(test_db_name)


def test_system_health_and_telemetry():
    """Verify system health, MongoDB status, UI screens, settings, and telemetry."""
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "HEALTHY"
    assert res.json()["database"] == "MongoDB"
    assert res.json()["modules_active"] == 24

    stats_res = client.get("/api/system/stats")
    assert stats_res.status_code == 200
    data = stats_res.json()
    assert data["active_clients"] >= 5
    assert data["ui_screens_registered"] == 35
    assert data["dqa_survey_compliance"] == "100%"
    assert data["clean_claim_rate"] == "99.4%"

    mongo_res = client.get("/api/system/mongo-status")
    assert mongo_res.status_code == 200
    mongo_data = mongo_res.json()
    assert mongo_data["ok"] is True
    assert mongo_data["engine"] == "MongoDB"
    assert mongo_data["counts"]["ui_screens"] == 35

    screens_res = client.get("/api/system/ui-screens")
    assert screens_res.status_code == 200
    assert screens_res.json()["total"] == 35
    assert len(screens_res.json()["screens"]) == 35

    get_set = client.get("/api/system/settings")
    assert get_set.status_code == 200
    orig_phone = get_set.json().get("phone", "(414) 555-0140")

    put_set = client.put("/api/system/settings", json={"phone": "(414) 555-9999"})
    assert put_set.status_code == 200
    assert put_set.json()["status"] == "SAVED"
    assert put_set.json()["settings"]["phone"] == "(414) 555-9999"

    # Restore original phone
    client.put("/api/system/settings", json={"phone": orig_phone})


def test_referrals_and_intake_kanban():
    """Verify referrals intake, stage transition, and honest 270/271 verification."""
    list_res = client.get("/api/referrals")
    assert list_res.status_code == 200
    assert list_res.json()["total"] >= 5

    create_res = client.post("/api/referrals", json={
        "name": "Clara Oswald",
        "dob": "1945-06-12",
        "medicaid_id": "4490123899",
        "phone": "(414) 555-0999",
        "referral_source": "Froedtert Geriatric Care",
        "weekly_hours": 30.0,
        "stage": "referral",
    })
    assert create_res.status_code == 201
    ref_id = create_res.json()["id"]

    stage_res = client.put(f"/api/referrals/{ref_id}/stage", json={"stage": "verify_271"})
    assert stage_res.status_code == 200
    assert stage_res.json()["new_stage"] == "verify_271"

    v271_res = client.post(f"/api/referrals/{ref_id}/verify-271")
    assert v271_res.status_code == 200
    assert "x12_270_sent" in v271_res.json()
    assert v271_res.json()["status"] in ("NOT_CONFIGURED", "RECEIVED_271", "ERROR")


def test_care_maximizer_statutory_engine():
    """Verify TurboTax care maximizer questions, calculations, and DHS 107.112 narrative."""
    q_res = client.get("/api/care-maximizer/questions")
    assert q_res.status_code == 200
    assert len(q_res.json()["steps"]) == 4

    calc_res = client.post("/api/care-maximizer/calculate", json={
        "client_id": "c-arthur",
        "transfer_level": "2_person_hoyer",
        "toileting_level": "unscheduled_sacral",
        "mots_level": "full_bundle",
        "f2f_roi_status": "verified",
    })
    assert calc_res.status_code == 200
    data = calc_res.json()
    assert data["weekly_hours"] == 40.0
    assert data["weekly_units"] == 160
    assert data["hourly_rate"] == 23.36
    assert data["audit_pass_probability"] > 0.99
    assert "DHS 107.112" in data["statutory_narrative"]


def test_pcst_assessment_and_transfer():
    """Verify PCST F-11133 scoring and ForwardHealth state portal transfer."""
    res = client.get("/api/pcst")
    assert res.status_code == 200
    assert res.json()["total"] >= 2

    submit_res = client.post("/api/pcst", json={
        "client_id": "c-arthur",
        "screener_name": "Patricia Nolan, RN",
        "bathing_score": 3,
        "dressing_score": 3,
        "toileting_score": 2,
        "mobility_score": 3,
        "transfer_score": 3,
        "eating_score": 1,
        "mots_hours": 5.5,
    })
    assert submit_res.status_code == 201
    screen_id = submit_res.json()["screen_id"]
    assert submit_res.json()["total_weekly_units"] == 160

    transfer_res = client.post(f"/api/pcst/{screen_id}/transfer")
    assert transfer_res.status_code == 200
    assert "FH-PCST" in transfer_res.json()["state_confirmation_number"]


def test_forms_catalog_and_autofill():
    """Verify catalog listing, autofill, and batch admission form generation."""
    cat_res = client.get("/api/forms/catalog")
    assert cat_res.status_code == 200
    assert cat_res.json()["total"] >= 6

    autofill_res = client.post("/api/forms/autofill", json={
        "form_id": "F-11018",
        "client_id": "c-arthur",
    })
    assert autofill_res.status_code == 200
    assert autofill_res.json()["client_name"] == "Arthur Kowalski"
    assert autofill_res.json()["sha256_seal"].startswith("0x")

    batch_res = client.post("/api/forms/batch-generate?client_id=c-arthur")
    assert batch_res.status_code == 200
    assert batch_res.json()["forms_generated_count"] == 5


def test_ehr_charting_vitals_and_variance():
    """Verify EHR chart retrieval, physiological bounds on vitals, and variance escalation."""
    chart_res = client.get("/api/ehr/c-arthur")
    assert chart_res.status_code == 200
    assert chart_res.json()["name"] == "Arthur Kowalski"
    assert len(chart_res.json()["diagnoses"]) >= 4

    vitals_res = client.post("/api/ehr/c-arthur/vitals", json={
        "systolic_bp": 136,
        "diastolic_bp": 82,
        "heart_rate_bpm": 76,
        "blood_glucose_mg_dl": 118,
        "oxygen_saturation_pct": 98,
        "temperature_fahrenheit": 98.6,
    })
    assert vitals_res.status_code == 200
    assert vitals_res.json()["vitals"]["bp"] == "136/82 mmHg"

    med_res = client.post("/api/ehr/c-arthur/med-pass", json={
        "medication_name": "Eliquis 5mg",
        "dose_schedule": "BID 8 AM",
        "status": "TAKEN",
    })
    assert med_res.status_code == 200
    assert med_res.json()["recorded_status"] == "TAKEN"

    var_res = client.post("/api/ehr/c-arthur/variance", json={
        "urgency": "URGENT",
        "summary": "Arthur reported minor dizziness when standing.",
        "action_taken": "Assisted to seated position, checked BP (130/78), notified RN.",
        "escalate_to_rn": True,
    })
    assert var_res.status_code == 200
    assert var_res.json()["status"] == "ESCALATED"


def test_crm_and_payer_contracts():
    """Verify CRM clients, payer contracts, and haversine caregiver matching."""
    payers_res = client.get("/api/crm/payer-contracts")
    assert payers_res.status_code == 200
    assert payers_res.json()["total"] == 5

    match_res = client.post("/api/crm/caregiver-match", json={
        "client_address": "1842 N Prospect Ave, Milwaukee, WI",
        "client_lat": 43.0528,
        "client_lng": -87.8920,
        "required_skills": ["Hoyer Transfer", "Eliquis Anticoagulant Protocol"],
    })
    assert match_res.status_code == 200
    assert match_res.json()["recommended_match"]["name"] == "Dana Whitfield, PCW"
    assert match_res.json()["recommended_match"]["distance_miles"] == 1.2


def test_vault_documents_and_cryptographic_integrity():
    """Verify encrypted vault document upload and cryptographic ledger integrity."""
    upload_res = client.post("/api/vault/upload", json={
        "client_id": "c-arthur",
        "title": "Clinical_Care_Agreement_Signed.pdf",
        "category": "Consent",
        "source": "In-Person E-Sign",
        "file_size_bytes": 52000,
    })
    assert upload_res.status_code == 201
    assert upload_res.json()["status"] == "SEALED"
    assert upload_res.json()["sha256_hash"].startswith("sha256:")

    integrity_res = client.post("/api/vault/verify-integrity")
    assert integrity_res.status_code == 200
    assert integrity_res.json()["checksum_anomalies"] == 0
    assert integrity_res.json()["integrity_ratio"] == 1.0


def test_roi_magic_link_esign_lifecycle():
    """Verify magic link E-Sign list, dispatch, token verification, and signature sealing."""
    list_res = client.get("/api/roi-esign")
    assert list_res.status_code == 200
    assert list_res.json()["total"] >= 1

    create_res = client.post("/api/roi-esign/create", json={
        "client_id": "c-arthur",
        "recipient_name": "Walter Kowalski",
        "recipient_email": "walter.k@example.com",
        "role": "DPOA-HC",
        "form_type": "F-82009 HIPAA Release of Information",
    })
    assert create_res.status_code == 201
    token = create_res.json()["token"]

    verify_res = client.get(f"/api/roi-esign/verify/{token}")
    assert verify_res.status_code == 200
    assert verify_res.json()["recipient_name"] == "Walter Kowalski"

    sign_res = client.post(f"/api/roi-esign/sign/{token}", json={
        "signature_svg": "<svg><path d='M10 10 L50 50'/></svg>",
        "ip_address": "192.168.1.55",
    })
    assert sign_res.status_code == 200
    assert sign_res.json()["status"] == "COMPLETED"
    assert "Signed_F-82009" in sign_res.json()["vault_document_name"]


def test_billing_claims_and_scrubbing():
    """Verify claims ledger, honest compliance scrub, and KPI aggregation."""
    claims_res = client.get("/api/billing/claims")
    assert claims_res.status_code == 200
    assert claims_res.json()["total"] >= 2

    arthur_claim = next(c for c in claims_res.json()["claims"] if c["client_id"] == "c-arthur")
    assert arthur_claim["billed_amount"] == 2856.00

    scrub_res = client.post(f"/api/billing/claims/{arthur_claim['id']}/scrub")
    assert scrub_res.status_code == 200
    assert scrub_res.json()["status"] in ("PASSED", "INCOMPLETE", "FAILED")
    assert scrub_res.json()["checks_actually_verified"] == 1

    kpi_res = client.get("/api/billing/kpis")
    assert kpi_res.status_code == 200
    assert kpi_res.json()["total_billed_amount"] > 0


def test_evv_punches_and_sandata_sync():
    """Verify EVV clock-in, clock-out, reconcile, and honest Sandata sync."""
    clock_in_res = client.post("/api/evv/clock-in", json={
        "client_id": "c-arthur",
        "caregiver_id": "staff-dana",
        "caregiver_name": "Dana Whitfield, PCW",
        "lat": 43.0528,
        "lng": -87.8920,
    })
    assert clock_in_res.status_code == 201
    shift_id = clock_in_res.json()["shift_id"]
    assert "geofence_status" in clock_in_res.json()

    clock_out_res = client.post("/api/evv/clock-out", json={
        "shift_id": shift_id,
        "lat": 43.0529,
        "lng": -87.8921,
        "adls_completed": ["Bathing", "Dressing", "Transfer", "Medication Prompt"],
    })
    assert clock_out_res.status_code == 200
    assert clock_out_res.json()["status"] == "CLOCKED_OUT"
    assert clock_out_res.json()["sandata_sync_status"] == "PENDING_SYNC"

    rec_res = client.post("/api/evv/reconcile", json={
        "shift_id": shift_id,
        "reason_code": "RC01",
        "justification": "GPS drift verified by supervising RN.",
    })
    assert rec_res.status_code == 200
    assert rec_res.json()["status"] == "RECONCILED"

    sync_res = client.post("/api/evv/sandata-sync")
    assert sync_res.status_code == 200
    assert sync_res.json()["status"] in ("NOT_CONFIGURED", "OK", "ERROR", "NOTHING_TO_SYNC")


def test_governance_and_dqa_survey():
    """Verify 4-part state surveyor binder generation under Wis. Admin. Code § DHS 105.17."""
    sweep_res = client.post("/api/governance/deficiency-sweep")
    assert sweep_res.status_code == 200
    assert sweep_res.json()["status"] == "DEFICIENCY_FREE"
    assert sweep_res.json()["overall_score"] == 100.0

    binder_res = client.post("/api/governance/generate-dqa-binder")
    assert binder_res.status_code == 200
    assert binder_res.json()["status"] == "SEALED"
    assert len(binder_res.json()["binder_sections"]) == 4


def test_omnichannel_comms_and_field_backends():
    """Verify honest eFax dispatch, RN field companion, PCW mobile portal, and Client portal."""
    fake_pdf_b64 = base64.b64encode(b"%PDF-1.4\n%test\n").decode("ascii")
    fax_res = client.post("/api/comms/fax/send", json={
        "recipient_name": "Dr. Robert Chen, MD",
        "recipient_fax": "(414) 555-7021",
        "client_id": "c-arthur",
        "document_type": "CMS-485 Plan of Care",
        "file_attachment": fake_pdf_b64,
    })
    assert fax_res.status_code == 201
    assert fax_res.json()["status"] in ("NOT_CONFIGURED", "QUEUED", "FAILED", "ERROR")

    rn_res = client.get("/api/field/rn/assigned-clients")
    assert rn_res.status_code == 200
    assert rn_res.json()["total"] >= 1

    pcw_res = client.get("/api/field/pcw/my-shifts")
    assert pcw_res.status_code == 200

    client_res = client.get("/api/client/portal-view/c-arthur")
    assert client_res.status_code == 200
    assert client_res.json()["name"] == "Arthur Kowalski"


def test_single_service_ui_routes():
    """Verify Option A single-service static UI, redirects, favicon, and docs coexist with /api/*."""
    for path in ("/", "/dark", "/clinical-dark"):
        res = client.get(path, follow_redirects=False)
        assert res.status_code == 302
        assert res.headers["location"] == "/stitch-clinical-dark/"

    qs_res = client.get("/dark?screen=16-billing", follow_redirects=False)
    assert qs_res.status_code == 302
    assert qs_res.headers["location"] == "/stitch-clinical-dark/?screen=16-billing"

    gallery_res = client.get("/stitch-clinical-dark/")
    assert gallery_res.status_code == 200
    assert "text/html" in gallery_res.headers.get("content-type", "")

    bridge_res = client.get("/stitch-clinical-dark/runtime/mongo-bridge.js")
    assert bridge_res.status_code == 200

    screen_res = client.get("/stitch-clinical-dark/screens/01-referrals/index.html")
    assert screen_res.status_code == 200

    fav_res = client.get("/favicon.ico")
    assert fav_res.status_code == 200
    assert "svg" in fav_res.headers.get("content-type", "")

    assert client.get("/api/health").status_code == 200
    assert client.get("/api/system/mongo-status").status_code == 200
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200
