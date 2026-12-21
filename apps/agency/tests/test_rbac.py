"""Server-side authorization: authentication alone is not permission."""

import datetime
import os
import tempfile

import pytest
from fastapi.testclient import TestClient

from clinical_core.api.server import app
from clinical_core.api.routers import auth as auth_router
from clinical_core.db.database import init_db


@pytest.fixture()
def client(monkeypatch):
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp:
        db_path = tmp.name
    monkeypatch.setenv("NURSE_RACHEL_DB_PATH", db_path)
    monkeypatch.setenv("PCA_REQUIRE_AUTH", "true")
    init_db(db_path)
    with TestClient(app) as tc:
        yield tc
    if os.path.exists(db_path):
        os.unlink(db_path)


def _token(role: str, *, client_scope: str | None = None) -> str:
    exp = int(datetime.datetime.now(datetime.timezone.utc).timestamp()) + 600
    return auth_router._sign_token(
        {
            "sub": "usr-oauth-test",
            "email": f"{role.lower()}@example.com",
            "name": role.title(),
            "role": role,
            "client_scope": client_scope,
            "exp": exp,
        }
    )


def _auth(role: str, *, client_scope: str | None = None) -> dict:
    return {"Authorization": f"Bearer {_token(role, client_scope=client_scope)}"}


def test_unauthenticated_request_is_401(client):
    assert client.get("/api/auth/users").status_code == 401


def test_pcw_cannot_reach_admin_routes(client):
    assert client.get("/api/auth/users", headers=_auth("PCW")).status_code == 403
    assert client.get("/api/system/audit-logs", headers=_auth("PCW")).status_code == 403


def test_admin_can_reach_admin_routes(client):
    assert client.get("/api/auth/users", headers=_auth("ADMIN")).status_code == 200


def test_billing_cannot_reach_hr(client):
    assert client.get("/api/hr/staff", headers=_auth("BILLING")).status_code == 403


def test_client_family_is_confined_to_its_portal(client):
    assert client.get("/api/ehr/c-arthur", headers=_auth("CLIENT_FAMILY", client_scope="c-arthur")).status_code == 403

    own = client.get("/api/client/portal-view/c-arthur", headers=_auth("CLIENT_FAMILY", client_scope="c-arthur"))
    assert own.status_code == 200, own.text

    other = client.get("/api/client/portal-view/c-ellie", headers=_auth("CLIENT_FAMILY", client_scope="c-arthur"))
    assert other.status_code == 403


def test_client_family_without_scope_is_denied(client):
    response = client.get("/api/client/portal-view/c-arthur", headers=_auth("CLIENT_FAMILY"))
    assert response.status_code == 403


def test_client_cannot_message_another_client(client):
    response = client.post(
        "/api/client/message-care-team",
        headers=_auth("CLIENT_FAMILY", client_scope="c-arthur"),
        json={"client_id": "c-ellie", "sender_name": "x", "subject": "x", "message_text": "x"},
    )
    assert response.status_code == 403


def test_role_query_parameter_is_not_trusted(client, monkeypatch):
    class _FakeVerifier:
        def get_authorization_url(self, provider, *, redirect_to, nonce, state, code_challenge):
            return f"https://tenant.example/authorize?state={state}"

    monkeypatch.setattr(auth_router, "_auth0_verifier", lambda: _FakeVerifier())
    response = client.get(
        "/api/auth/oauth/google/authorize",
        params={"role": "ADMIN"},
        follow_redirects=False,
    )
    assert response.status_code == 302
    state = response.headers["location"].split("state=", 1)[1].split("&", 1)[0]
    claims = auth_router._verify_token(state)
    assert claims is not None
    assert "role" not in claims


def test_billing_cannot_sign_or_seal_forms(client):
    payload = {"signer_name": "Billing User", "signer_role": "billing"}
    response = client.post("/api/forms/any-record/sign", headers=_auth("BILLING"), json=payload)
    assert response.status_code == 403


def test_rn_can_reach_the_form_signing_handler(client):
    payload = {"signer_name": "Patricia Nolan", "signer_role": "supervising_rn"}
    response = client.post("/api/forms/any-record/sign", headers=_auth("RN_SUPERVISOR"), json=payload)
    # Authorization passed; the handler rejects the unknown record.
    assert response.status_code == 404
