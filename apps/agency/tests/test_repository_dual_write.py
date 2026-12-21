"""Focused tests for the shared MongoDB-first repository/dual-write helpers."""

import sqlite3

import mongomock
import pytest

from clinical_core.db import repository
from clinical_core.db.repository import (
    MONGO_UNAVAILABLE,
    count_docs,
    delete_doc,
    find_docs,
    find_one,
    row_to_doc,
    sync_row,
    upsert_doc,
    upsert_many,
)


@pytest.fixture()
def mdb():
    return mongomock.MongoClient()["pca_os_clinical_test"]


@pytest.fixture()
def sqlite_conn():
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.execute(
        "CREATE TABLE widgets (id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT DEFAULT 'Active')"
    )
    conn.execute("INSERT INTO widgets (id, name, status) VALUES ('w-1', 'First', 'Active')")
    conn.execute("INSERT INTO widgets (id, name, status) VALUES ('w-2', 'Second', 'Paused')")
    conn.commit()
    return conn


def test_row_to_doc_handles_sqlite_row(sqlite_conn):
    row = sqlite_conn.execute("SELECT * FROM widgets WHERE id = 'w-1'").fetchone()
    assert row_to_doc(row) == {"id": "w-1", "name": "First", "status": "Active"}
    assert row_to_doc(None) == {}


def test_upsert_is_idempotent_and_keyed_by_id(mdb):
    doc = {"id": "w-1", "name": "First", "status": "Active"}
    assert upsert_doc("widgets", doc, mdb=mdb) is True
    assert upsert_doc("widgets", {**doc, "status": "Paused"}, mdb=mdb) is True
    assert mdb["widgets"].count_documents({}) == 1
    stored = mdb["widgets"].find_one({"id": "w-1"})
    assert stored["status"] == "Paused"


def test_upsert_requires_stable_key(mdb):
    assert upsert_doc("widgets", {"name": "no id"}, mdb=mdb) is False
    assert mdb["widgets"].count_documents({}) == 0


def test_find_docs_returns_none_when_mongo_unavailable(monkeypatch):
    monkeypatch.setattr(repository, "is_mongo_available", lambda *a, **k: False)
    assert find_docs("widgets") is None
    assert find_one("widgets", {"id": "w-1"}) is MONGO_UNAVAILABLE
    assert count_docs("widgets") is None


def test_find_one_distinguishes_missing_from_unavailable(mdb):
    assert find_one("widgets", {"id": "w-1"}, mdb=mdb) is None
    upsert_doc("widgets", {"id": "w-1", "name": "First"}, mdb=mdb)
    found = find_one("widgets", {"id": "w-1"}, mdb=mdb)
    assert found["name"] == "First"
    assert "_id" not in found


def test_find_docs_sort_and_limit(mdb):
    upsert_many("widgets", [{"id": "a", "name": "A"}, {"id": "b", "name": "B"}, {"id": "c", "name": "C"}], mdb=mdb)
    docs = find_docs("widgets", sort=[("name", -1)], limit=2, mdb=mdb)
    assert [d["id"] for d in docs] == ["c", "b"]


def test_delete_doc(mdb):
    upsert_doc("widgets", {"id": "w-1", "name": "First"}, mdb=mdb)
    assert delete_doc("widgets", "w-1", mdb=mdb) is True
    assert mdb["widgets"].count_documents({}) == 0


def test_sync_row_dual_writes_after_sqlite_update(sqlite_conn, mdb):
    cur = sqlite_conn.cursor()
    sqlite_conn.execute("UPDATE widgets SET status = 'Paused' WHERE id = 'w-1'")
    sqlite_conn.commit()
    assert sync_row(cur, "widgets", "w-1", mdb=mdb) is True
    doc = mdb["widgets"].find_one({"id": "w-1"})
    assert doc["status"] == "Paused"
    # SQLite remains the source of truth and is unchanged by the helper.
    assert sqlite_conn.execute("SELECT status FROM widgets WHERE id = 'w-1'").fetchone()[0] == "Paused"


def test_sync_row_missing_row_returns_false(sqlite_conn, mdb):
    cur = sqlite_conn.cursor()
    assert sync_row(cur, "widgets", "does-not-exist", mdb=mdb) is False
