"""SQLite -> MongoDB mirror and disaster-recovery restore."""

import sqlite3

import mongomock

from clinical_core.db.mirror import (
    mirror_sqlite_to_mongo,
    mirror_status,
    restore_sqlite_from_mongo,
)


def _sqlite() -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.execute("CREATE TABLE clients (id TEXT PRIMARY KEY, name TEXT, status TEXT)")
    conn.execute("INSERT INTO clients VALUES ('c-1', 'Arthur', 'Active')")
    conn.execute("INSERT INTO clients VALUES ('c-2', 'Eleanor', 'Active')")
    conn.commit()
    return conn


def test_mirror_upserts_and_propagates_deletes():
    client = mongomock.MongoClient()
    conn = _sqlite()

    result = mirror_sqlite_to_mongo(conn, client, tables=["clients"])
    assert result["status"] == "OK"
    assert result["mirrored"]["clients"] == 2

    mdb = client["pca_os_clinical"]
    assert mdb["clients"].count_documents({}) == 2
    assert mdb["clients"].find_one({"id": "c-1"})["_mirror"] is True

    conn.execute("UPDATE clients SET status='Inactive' WHERE id='c-1'")
    conn.execute("DELETE FROM clients WHERE id='c-2'")
    conn.commit()
    mirror_sqlite_to_mongo(conn, client, tables=["clients"])

    assert mdb["clients"].find_one({"id": "c-1"})["status"] == "Inactive"
    assert mdb["clients"].find_one({"id": "c-2"}) is None
    assert mirror_status(client)["tables"]["clients"] == 1


def test_mirror_never_deletes_router_written_documents():
    client = mongomock.MongoClient()
    conn = _sqlite()
    mdb = client["pca_os_clinical"]
    mdb["clients"].insert_one({"id": "c-direct", "name": "Created in Mongo"})

    mirror_sqlite_to_mongo(conn, client, tables=["clients"])

    assert mdb["clients"].find_one({"id": "c-direct"}) is not None


def test_restore_rebuilds_sqlite_from_mongo():
    client = mongomock.MongoClient()
    conn = _sqlite()
    mirror_sqlite_to_mongo(conn, client, tables=["clients"])
    conn.execute("DELETE FROM clients")
    conn.commit()

    fresh = sqlite3.connect(":memory:")
    fresh.row_factory = sqlite3.Row
    fresh.execute("CREATE TABLE clients (id TEXT PRIMARY KEY, name TEXT, status TEXT)")

    result = restore_sqlite_from_mongo(fresh, client)

    assert result["status"] == "OK"
    assert result["restored"]["clients"] == 2
    rows = {r["id"]: r["name"] for r in fresh.execute("SELECT * FROM clients")}
    assert rows == {"c-1": "Arthur", "c-2": "Eleanor"}


def test_restore_refuses_without_a_completed_mirror():
    client = mongomock.MongoClient()
    fresh = sqlite3.connect(":memory:")
    fresh.execute("CREATE TABLE clients (id TEXT PRIMARY KEY, name TEXT)")

    assert restore_sqlite_from_mongo(fresh, client)["status"] == "NO_MIRROR"
    assert fresh.execute("SELECT COUNT(*) FROM clients").fetchone()[0] == 0
