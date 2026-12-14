"""Contact form relays via the shared Gmail SMTP credential (GMAIL_SMTP_*)."""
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


class _FakeSMTP:
    sent = []
    logged_in = None

    def __init__(self, host, port, timeout=None):
        self.host, self.port = host, port

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return None

    def ehlo(self):
        return self

    def starttls(self, context=None):
        return self

    def login(self, username, password):
        type(self).logged_in = (username, password)

    def send_message(self, msg):
        type(self).sent.append(msg)


def test_contact_sends_via_shared_gmail(client, monkeypatch):
    monkeypatch.setenv("GMAIL_SMTP_USERNAME", "shared@gmail.example")
    monkeypatch.setenv("GMAIL_SMTP_PASSWORD", "app-password")
    monkeypatch.setenv("GMAIL_SMTP_FROM", "shared@gmail.example")
    monkeypatch.setenv("CONTACT_INBOX", "inbox@example.com")
    _FakeSMTP.sent, _FakeSMTP.logged_in = [], None
    monkeypatch.setattr("clinical_core.api.routers.auth.smtplib.SMTP", _FakeSMTP)

    resp = client.post("/api/auth/contact", json={
        "name": "Jane Visitor", "email": "jane@example.com",
        "organization": "Acme Care", "message": "Interested in PCA OS.",
    })
    assert resp.status_code == 200
    assert resp.json()["ok"] is True
    assert _FakeSMTP.logged_in == ("shared@gmail.example", "app-password")
    assert len(_FakeSMTP.sent) == 1
    msg = _FakeSMTP.sent[0]
    assert msg["To"] == "inbox@example.com"
    assert msg["Reply-To"] == "jane@example.com"
    assert "Interested in PCA OS." in msg.get_content()


def test_contact_honeypot_short_circuits(client):
    resp = client.post("/api/auth/contact", json={
        "name": "Bot", "email": "bot@example.com", "message": "spam", "website": "http://x",
    })
    assert resp.status_code == 200
