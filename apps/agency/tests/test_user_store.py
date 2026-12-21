"""MongoDB is the system of record for agency users; SQLite is the fallback."""

import mongomock

from clinical_core.db import user_store


def _client():
    return mongomock.MongoClient()


def test_first_oauth_identity_bootstraps_admin():
    client = _client()
    user = user_store.find_or_create_oauth_user(
        "First@Example.com",
        "First User",
        valid_roles=("ADMIN", "RN_SUPERVISOR", "PCW"),
        client=client,
    )
    assert user["role"] == "ADMIN"
    assert user["email"] == "First@Example.com"
    assert user["status"] == "ACTIVE"


def test_case_insensitive_lookup_and_idempotent_create():
    client = _client()
    first = user_store.find_or_create_oauth_user("rn@example.com", "RN", client=client)
    again = user_store.find_or_create_oauth_user("RN@example.com", "RN", client=client)
    assert first["id"] == again["id"]
    assert user_store.count_users(client=client) == 1
    assert user_store.find_by_email("rn@EXAMPLE.com", client=client)["id"] == first["id"]


def test_role_assignment_after_bootstrap():
    client = _client()
    user_store.find_or_create_oauth_user("admin@example.com", "Admin", client=client)
    rn = user_store.find_or_create_oauth_user(
        "rn@example.com", "RN", role="RN_SUPERVISOR",
        valid_roles=("ADMIN", "RN_SUPERVISOR", "PCW"), client=client,
    )
    assert rn["role"] == "RN_SUPERVISOR"
    pcw = user_store.find_or_create_oauth_user("pcw@example.com", "PCW", client=client)
    assert pcw["role"] == "PCW"


def test_last_login_and_listing():
    client = _client()
    user = user_store.find_or_create_oauth_user("a@example.com", "A", client=client)
    user_store.touch_last_login(user["id"], "2026-12-20T12:00:00+00:00", client=client)
    listed = user_store.list_users(client=client)
    assert len(listed) == 1
    assert listed[0]["last_login_at"] == "2026-12-20T12:00:00+00:00"
    assert "email_lower" not in listed[0]
