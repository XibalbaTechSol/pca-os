"""Auth hardening regression tests: revocation, CSRF and rate limiting.

These pin the three review gaps closed in ``hipaa-rbac-review.md``:

* A6 - logout revokes the session server-side (jti deny-list), not just the cookie.
* A7 - cookie-authenticated mutations need a session-bound CSRF header; bearer
  callers are exempt because browsers do not attach bearer tokens.
* A8 - fixed-window per-IP limits on the Auth0 flows return 429 + Retry-After.
"""

import datetime
import os
import tempfile
import uuid

import pytest
from fastapi.testclient import TestClient

from clinical_core.api.server import app
from clinical_core.api.routers import auth as auth_router
from clinical_core.db.database import init_db

SESSION_COOKIE = auth_router.SESSION_COOKIE_NAME
CSRF_HEADER = auth_router.CSRF_HEADER_NAME


@pytest.fixture()
def client(monkeypatch):
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tmp:
        db_path = tmp.name
    monkeypatch.setenv("NURSE_RACHEL_DB_PATH", db_path)
    monkeypatch.setenv("PCA_REQUIRE_AUTH", "true")
    monkeypatch.delenv("MONGODB_URI", raising=False)
    monkeypatch.delenv("PCA_COOKIE_SAMESITE", raising=False)
    # Keep limits low and deterministic for the rate-limit test.
    monkeypatch.setenv("PCA_AUTH_RATE_LIMIT", "3")
    monkeypatch.setenv("PCA_AUTH_EXCHANGE_RATE_LIMIT", "3")
    monkeypatch.setenv("PCA_AUTH_RATE_WINDOW_SECONDS", "60")
    monkeypatch.setenv("PCA_AUTH_MAX_FAILED_LOGINS", "3")
    auth_router._RATE_LIMIT_MEMORY.clear()
    auth_router._LOGIN_FAILURE_MEMORY.clear()
    init_db(db_path)
    with TestClient(app) as tc:
        yield tc
    if os.path.exists(db_path):
        os.unlink(db_path)


def _token(role: str = "ADMIN", *, jti: str | None = None) -> str:
    exp = int(datetime.datetime.now(datetime.timezone.utc).timestamp()) + 600
    return auth_router._sign_token(
        {
            "sub": "usr-auth-hardening",
            "email": "hardening@example.com",
            "name": "Hardening Test",
            "role": role,
            "client_scope": None,
            "jti": jti or uuid.uuid4().hex,
            "iat": int(datetime.datetime.now(datetime.timezone.utc).timestamp()),
            "exp": exp,
        }
    )


def _csrf(token: str) -> str:
    claims = auth_router._verify_token(token)
    assert claims is not None
    return auth_router._csrf_token_for_claims(claims)


def _mutation_payload() -> dict:
    return {"client_id": "c-arthur", "step_key": "verify_271", "weekly_hours": 20}


# ---------------------------------------------------------------------------
# 1) Session revocation
# ---------------------------------------------------------------------------

def test_logout_revokes_session(client):
    token = _token()

    works = client.get("/api/auth/me", cookies={SESSION_COOKIE: token})
    assert works.status_code == 200, works.text

    logout = client.post("/api/auth/logout", cookies={SESSION_COOKIE: token})
    assert logout.status_code == 200
    assert logout.json()["status"] == "SIGNED_OUT"
    assert SESSION_COOKIE in logout.headers.get("set-cookie", "")

    rejected_cookie = client.get("/api/auth/me", cookies={SESSION_COOKIE: token})
    assert rejected_cookie.status_code == 401

    rejected_bearer = client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {token}"}
    )
    assert rejected_bearer.status_code == 401


def test_revoked_jti_is_enforced_by_middleware(client):
    token = _token()
    claims = auth_router._verify_token(token)
    assert claims is not None
    assert auth_router.revoke_session(claims["jti"], claims["exp"]) is True

    response = client.get(
        "/api/openui/dashboard", headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 401


# ---------------------------------------------------------------------------
# 2) CSRF for cookie-authenticated mutations
# ---------------------------------------------------------------------------

def test_cookie_mutation_without_csrf_header_is_403(client):
    token = _token()
    response = client.post(
        "/api/openui/pa-walkthrough/advance",
        json=_mutation_payload(),
        cookies={SESSION_COOKIE: token},
    )
    assert response.status_code == 403
    assert "CSRF" in response.json()["detail"]


def test_cookie_mutation_with_csrf_header_succeeds(client):
    token = _token()
    response = client.post(
        "/api/openui/pa-walkthrough/advance",
        json=_mutation_payload(),
        cookies={SESSION_COOKIE: token},
        headers={CSRF_HEADER: _csrf(token)},
    )
    assert response.status_code == 200, response.text


def test_bearer_mutation_without_csrf_header_is_allowed(client):
    token = _token()
    response = client.post(
        "/api/openui/pa-walkthrough/advance",
        json=_mutation_payload(),
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200, response.text


def test_csrf_works_with_samesite_none(client, monkeypatch):
    monkeypatch.setenv("PCA_COOKIE_SAMESITE", "none")
    token = _token()

    me = client.get("/api/auth/me", cookies={SESSION_COOKIE: token})
    assert me.status_code == 200
    set_cookie = me.headers.get("set-cookie", "")
    assert auth_router.CSRF_COOKIE_NAME in set_cookie
    assert "SameSite=none" in set_cookie
    assert "Secure" in set_cookie

    response = client.post(
        "/api/openui/pa-walkthrough/advance",
        json=_mutation_payload(),
        cookies={SESSION_COOKIE: token},
        headers={CSRF_HEADER: _csrf(token)},
    )
    assert response.status_code == 200, response.text


# ---------------------------------------------------------------------------
# 3) Rate limiting / lockout
# ---------------------------------------------------------------------------

class _FakeVerifier:
    def get_authorization_url(self, provider, *, redirect_to, nonce, state, code_challenge):
        return f"https://tenant.example/authorize?state={state}"


def test_oauth_rate_limit_returns_429_with_retry_after(client, monkeypatch):
    monkeypatch.setattr(auth_router, "_auth0_verifier", lambda: _FakeVerifier())

    for _ in range(3):
        response = client.get("/api/auth/oauth/google/authorize", follow_redirects=False)
        assert response.status_code != 429

    limited = client.get("/api/auth/oauth/google/authorize", follow_redirects=False)
    assert limited.status_code == 429
    assert int(limited.headers["retry-after"]) > 0


def test_identity_lockout_after_repeated_failures(client, monkeypatch):
    monkeypatch.setenv("PCA_AUTH_MAX_FAILED_LOGINS", "3")
    identity = "email:locked@example.com"

    locked, _ = auth_router.is_login_locked(identity)
    assert locked is False

    for _ in range(3):
        auth_router.record_login_failure(identity)

    locked, retry_after = auth_router.is_login_locked(identity)
    assert locked is True
    assert retry_after > 0

    auth_router.clear_login_failures(identity)
    locked, _ = auth_router.is_login_locked(identity)
    assert locked is False
