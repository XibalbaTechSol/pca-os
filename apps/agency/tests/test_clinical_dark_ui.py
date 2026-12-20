"""Tests for the Stitch Clinical Dark UI served by the FastAPI backend."""

from fastapi.testclient import TestClient

from clinical_core.api.server import app

client = TestClient(app)


def test_dark_ui_redirects():
    for path in ("/dark", "/clinical-dark"):
        res = client.get(path, follow_redirects=False)
        assert res.status_code == 302
        assert res.headers["location"] == "/stitch-clinical-dark/"

    res = client.get("/dark?screen=16-billing", follow_redirects=False)
    assert res.status_code == 302
    assert res.headers["location"] == "/stitch-clinical-dark/?screen=16-billing"


def test_dark_ui_static_assets():
    gallery = client.get("/stitch-clinical-dark/")
    assert gallery.status_code == 200
    assert "text/html" in gallery.headers.get("content-type", "")

    bridge = client.get("/stitch-clinical-dark/runtime/mongo-bridge.js")
    assert bridge.status_code == 200

    screen = client.get("/stitch-clinical-dark/screens/01-referrals/index.html")
    assert screen.status_code == 200


def test_ui_screens_and_mongo_status_endpoints():
    screens = client.get("/api/system/ui-screens")
    assert screens.status_code == 200
    payload = screens.json()
    assert payload["total"] >= 35
    assert payload["source"] in ("mongodb", "manifest")

    status = client.get("/api/system/mongo-status")
    assert status.status_code == 200
    body = status.json()
    assert "ok" in body
    assert "counts" in body
