"""Auth0 session regression tests.

Two failure modes are pinned here:

1. A stale Bearer token in localStorage must never shadow a valid HttpOnly
   session cookie (the "sign-in completed but /me 401" symptom).
2. Authorize and callback must derive the same redirect_uri behind Render's
   TLS-terminating proxy, or Auth0 rejects the code exchange.
"""

import datetime
import os
import tempfile

import pytest
from fastapi.testclient import TestClient

from clinical_core.api.server import app
from clinical_core.api.routers import auth as auth_router
from clinical_core.db.database import init_db

SESSION_COOKIE = auth_router.SESSION_COOKIE_NAME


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


def _session_token(role="ADMIN"):
    exp = int(datetime.datetime.now(datetime.timezone.utc).timestamp()) + 600
    return auth_router._sign_token(
        {
            "sub": "usr-oauth-test",
            "email": "jacob.v.universe@gmail.com",
            "name": "Jacob Vickers",
            "role": role,
            "exp": exp,
        }
    )


class _FakeVerifier:
    def __init__(self):
        self.authorize_redirect_uri = None
        self.exchange_redirect_uri = None

    def get_authorization_url(self, provider, *, redirect_to, nonce, state, code_challenge):
        from urllib.parse import quote

        self.authorize_redirect_uri = redirect_to
        return (
            f"https://tenant.example/authorize?redirect_uri={quote(redirect_to, safe='')}"
            f"&state={state}"
        )

    def exchange_code(self, code, *, redirect_uri, code_verifier, expected_nonce):
        self.exchange_redirect_uri = redirect_uri
        return {
            "sub": "google-oauth2|117243760855395503838",
            "email": "jacob.v.universe@gmail.com",
            "name": "Jacob Vickers",
        }


def test_me_prefers_cookie_over_stale_bearer(client):
    good = _session_token()
    response = client.get(
        "/api/auth/me",
        cookies={SESSION_COOKIE: good},
        headers={"Authorization": "Bearer stale-and-invalid"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["email"] == "jacob.v.universe@gmail.com"


def test_me_falls_back_to_bearer_without_cookie(client):
    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {_session_token('RN_SUPERVISOR')}"},
    )
    assert response.status_code == 200
    assert response.json()["role"] == "RN_SUPERVISOR"


def test_me_rejects_when_nothing_valid(client):
    response = client.get(
        "/api/auth/me",
        cookies={SESSION_COOKIE: "garbage.signature"},
        headers={"Authorization": "Bearer also-garbage"},
    )
    assert response.status_code == 401


def test_authorize_and_callback_agree_on_redirect_uri(client, monkeypatch):
    fake = _FakeVerifier()
    monkeypatch.setattr(auth_router, "_auth0_verifier", lambda: fake)

    proxied = {
        "host": "personal-care-agency-os.onrender.com",
        "x-forwarded-proto": "https",
    }
    authorize = client.get(
        "/api/auth/oauth/google/authorize",
        params={"redirect_to": "/"},
        headers=proxied,
        follow_redirects=False,
    )
    assert authorize.status_code == 302
    assert fake.authorize_redirect_uri == (
        "https://personal-care-agency-os.onrender.com/api/auth/oauth/callback"
    )

    # Recover the signed state the authorize call produced.
    location = authorize.headers["location"]
    state = location.split("state=", 1)[1].split("&", 1)[0]

    callback = client.get(
        "/api/auth/oauth/callback",
        params={"code": "test-code", "state": state},
        headers=proxied,
        follow_redirects=False,
    )
    assert callback.status_code == 302
    assert fake.exchange_redirect_uri == fake.authorize_redirect_uri
    assert "auth0=complete" in callback.headers["location"]
    assert SESSION_COOKIE in callback.headers.get("set-cookie", "")


def test_callback_exchange_failure_is_reported_not_hidden(client, monkeypatch):
    class _Failing(_FakeVerifier):
        def exchange_code(self, *args, **kwargs):
            from xibalba_auth0 import Auth0Error

            raise Auth0Error("redirect_uri mismatch")

    fake = _Failing()
    monkeypatch.setattr(auth_router, "_auth0_verifier", lambda: fake)

    authorize = client.get(
        "/api/auth/oauth/google/authorize",
        params={"redirect_to": "/"},
        headers={"host": "example.onrender.com", "x-forwarded-proto": "https"},
        follow_redirects=False,
    )
    state = authorize.headers["location"].split("state=", 1)[1].split("&", 1)[0]

    callback = client.get(
        "/api/auth/oauth/callback",
        params={"code": "test-code", "state": state},
        headers={"host": "example.onrender.com", "x-forwarded-proto": "https"},
        follow_redirects=False,
    )
    assert "auth0_error=login_failed" in callback.headers["location"]
    assert SESSION_COOKIE not in callback.headers.get("set-cookie", "")
