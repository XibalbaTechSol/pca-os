"""MongoDB-first reads for the routers migrated in the partial-Mongo pass.

Each test injects a mongomock database through the shared repository helpers so
the endpoint must answer from MongoDB, never from the SQLite fallback.
"""

import os
import tempfile

import mongomock
import pytest
from fastapi.testclient import TestClient

from clinical_core.api.server import app
from clinical_core.db import repository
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


@pytest.fixture()
def mdb(monkeypatch):
    database = mongomock.MongoClient()["pca_os_clinical_test"]
    monkeypatch.setattr(repository, "is_mongo_available", lambda *a, **k: True)
    monkeypatch.setattr(repository, "get_mongo_db", lambda: database)
    return database


def test_fax_covers_read_from_mongo(client, mdb):
    mdb["fax_cover_pages"].insert_one({
        "id": "cov-mongo",
        "label": "Mongo Cover",
        "agency_header": "Header",
        "subject": "Subject",
        "body": "Body",
        "confidentiality_footer": "Footer",
        "created_at": "2026-01-01T00:00:00+00:00",
    })

    res = client.get("/api/comms/fax/covers")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 1
    assert [c["id"] for c in data["covers"]] == ["cov-mongo"]


def test_interoffice_room_stats_read_from_mongo(client, mdb):
    mdb["interoffice_messages"].insert_many([
        {"id": "m1", "room_id": "general", "created_at": "2026-01-01T00:00:00", "is_urgent": 1},
        {"id": "m2", "room_id": "general", "created_at": "2026-01-02T00:00:00", "is_urgent": 0},
    ])
    mdb["staff_roster"].insert_one({
        "id": "staff-mongo", "name": "Xavier Mongo", "role": "RN", "status": "ACTIVE",
    })

    res = client.get("/api/comms/interoffice/rooms")
    assert res.status_code == 200
    data = res.json()
    general = next(c for c in data["channels"] if c["id"] == "general")
    assert general["message_count"] == 2
    assert general["urgent_count"] == 1
    assert general["last_activity"] == "2026-01-02T00:00:00"
    employee = next(e for e in data["employees"] if e["id"] == "staff-mongo")
    assert employee["room_id"] == "dm:staff-mongo"
    assert employee["name"] == "Xavier Mongo"


def test_suggest_names_reads_all_sources_from_mongo(client, mdb):
    mdb["clients"].insert_one({
        "id": "c-mongo-z", "name": "Zelda Mongo", "medicaid_id": "WI-1",
        "email": "z@example.com", "phone": "555", "address": "A",
    })
    mdb["staff_roster"].insert_one({
        "id": "staff-mongo-z", "name": "Zane Mongo", "role": "RN",
        "email": "zane@example.com", "phone": "556", "address": "B",
    })
    mdb["contacts"].insert_one({
        "id": "cont-mongo-z", "name": "Zuri Mongo", "category": "Physician",
        "organization": "Mongo Clinic", "email": "zuri@example.com",
        "phone": "557", "fax": "558", "address": "C",
    })

    res = client.get("/api/contacts/suggest-names?q=mongo")
    assert res.status_code == 200
    suggestions = res.json()["suggestions"]
    by_type = {s["entity_type"]: s for s in suggestions}
    assert by_type["client"]["id"] == "c-mongo-z"
    assert by_type["staff"]["id"] == "staff-mongo-z"
    assert by_type["contact"]["id"] == "cont-mongo-z"


def test_contact_label_and_link_hydration_read_from_mongo(client, mdb):
    created = client.post("/api/contacts", json={
        "name": "Dr. Mongo Hydration",
        "category": "Physician",
        "organization": "Mongo Clinic",
    })
    assert created.status_code == 201
    contact_id = created.json()["id"]

    lbl = client.post(
        f"/api/contacts/{contact_id}/labels",
        json={"label": "Mongo Label", "color": "emerald"},
    )
    assert lbl.status_code == 201
    lnk = client.post(
        f"/api/contacts/{contact_id}/links",
        json={
            "target_type": "client",
            "target_id": "c-arthur",
            "target_name": "Arthur Kowalski",
            "relationship": "Primary Care Physician",
        },
    )
    assert lnk.status_code == 201

    res = client.get("/api/contacts?label=Mongo%20Label")
    assert res.status_code == 200
    contacts = res.json()["contacts"]
    assert len(contacts) == 1
    assert contacts[0]["labels"][0]["label"] == "Mongo Label"
    assert contacts[0]["links"][0]["relationship"] == "Primary Care Physician"


def test_calendar_visits_read_from_mongo(client, mdb):
    mdb["nurse_visit_schedules"].insert_one({
        "id": "nv-mongo",
        "client_id": "c-mongo",
        "client_name": "Mongo Client",
        "rn_name": "Rachel Vance, RN",
        "visit_type": "RN Supervisory (50/60-Day)",
        "scheduled_date": "2030-01-01",
        "scheduled_time": "09:00",
        "status": "SCHEDULED",
        "notes": "From Mongo",
        "created_at": "2026-01-01T00:00:00+00:00",
    })

    res = client.get("/api/openui/calendar/visits")
    assert res.status_code == 200
    data = res.json()
    assert [v["id"] for v in data["visits"]] == ["nv-mongo"]
    assert data["reminder_settings"]["enabled"] is True


def test_pa_walkthrough_reads_from_mongo(client, mdb):
    mdb["clients"].insert_one({
        "id": "c-mongo-pa",
        "name": "Mongo Only Client",
        "created_at": "2026-01-01T00:00:00+00:00",
        "medicaid_id": "WI-MONGO",
    })

    res = client.get("/api/openui/pa-walkthrough")
    assert res.status_code == 200
    data = res.json()
    assert data["client_name"] == "Mongo Only Client"
    assert data["client_id"] == "c-mongo-pa"
    assert len(data["steps"]) == 7


def test_data_fabric_introspection_and_query_read_from_mongo(client, mdb):
    mdb["widgets"].insert_many([
        {"id": "w1", "name": "Alpha", "status": "Active"},
        {"id": "w2", "name": "Beta", "status": "Paused"},
    ])

    res = client.get("/api/openui/data-fabric")
    assert res.status_code == 200
    table = next(t for t in res.json()["tables"] if t["name"] == "widgets")
    assert table["row_count"] == 2
    assert set(table["columns"]) == {"id", "name", "status"}

    limited = client.get("/api/openui/data-fabric/table/widgets?limit=1")
    assert limited.status_code == 200
    assert limited.json()["count"] == 1

    filtered = client.get("/api/openui/data-fabric/table/widgets?limit=1&q=beta")
    assert filtered.status_code == 200
    rows = filtered.json()["rows"]
    assert len(rows) == 1
    assert rows[0]["id"] == "w2"


def test_onboarding_packet_items_read_from_mongo(client, mdb):
    staff = client.get("/api/hr/staff").json()["staff"]
    staff_id = staff[0]["id"]
    mdb["pcw_onboarding_items"].insert_one({
        "id": "onb-mongo-1",
        "staff_id": staff_id,
        "item_key": "mongo_only_item",
        "category": "background_check",
        "title": "Mongo Only Item",
        "form_code": "MONGO-1",
        "required": 1,
        "status": "SIGNED",
        "signed_by": "Rachel Vance, RN",
        "signed_at": "2026-01-01T00:00:00+00:00",
        "sha256_seal": "abc123",
        "notes": "",
        "expires_at": None,
        "updated_at": "2026-01-01T00:00:00+00:00",
    })

    res = client.get(f"/api/hr/staff/{staff_id}/onboarding")
    assert res.status_code == 200
    data = res.json()
    assert [i["item_key"] for i in data["items"]] == ["mongo_only_item"]
    assert data["required_count"] == 1
    assert data["completion_pct"] == 100
    assert data["readiness"] == "READY_FOR_DISPATCH"
