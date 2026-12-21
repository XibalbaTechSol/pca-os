#!/usr/bin/env python3
"""Restore drill: prove the SQLite working copy can be rebuilt from MongoDB.

The drill is deliberately destructive only to throwaway data:

1. Create a throwaway SQLite database with the real pca-os schema.
2. Mirror it into a **drill** MongoDB database (``--mongo-db``).
3. Wipe the SQLite copy.
4. Restore it from MongoDB with ``clinical_core.db.mirror``.
5. Verify every table's row count and a content checksum.
6. Drop the drill collections.

Safety rail: the drill refuses to run when the target database equals the
configured production database (``MONGODB_DB_NAME``) or any reserved /
agent-store database. It never touches production data.

Usage (from the repository root, with the workspace virtualenv):

    # Show the plan without connecting to MongoDB.
    .venv/bin/python scripts/restore_drill.py --dry-run

    # Run the drill against a non-production MongoDB.
    MONGODB_URI=... .venv/bin/python scripts/restore_drill.py \
        --mongo-db pca_os_restore_drill

Exit codes: 0 = drill passed, 1 = verification failed, 2 = unsafe or
misconfigured target.
"""

from __future__ import annotations

import argparse
import contextlib
import hashlib
import json
import os
import shutil
import sqlite3
import sys
import tempfile
from typing import Dict, Iterator, Tuple

DEFAULT_DRILL_DB = "pca_os_restore_drill"
RESERVED_DATABASES = {"admin", "local", "config"}


# ---------------------------------------------------------------------------
# Safety guard
# ---------------------------------------------------------------------------


def protected_databases() -> Dict[str, str]:
    """Databases this drill must never drop, with the source of the name."""
    protected = {
        os.environ.get("MONGODB_DB_NAME", "pca_os_clinical"): "MONGODB_DB_NAME (production)",
        os.environ.get("MONGODB_AGENT_MEMORY_DB", "mdb_memory_nurse_rachel"): "MONGODB_AGENT_MEMORY_DB",
        os.environ.get("MONGODB_AGENT_STORE_DB", "mdb_store_agent_nurse_rachel_local"): "MONGODB_AGENT_STORE_DB",
    }
    for name in RESERVED_DATABASES:
        protected[name] = "reserved MongoDB database"
    return protected


def check_target(target: str) -> None:
    """Raise SystemExit(2) unless ``target`` is a safe throwaway database."""
    if not target or not target.strip():
        print("ERROR: --mongo-db must not be empty", file=sys.stderr)
        raise SystemExit(2)
    protected = protected_databases()
    if target in protected:
        print(
            f"REFUSING: drill target {target!r} is {protected[target]}. "
            f"Choose a distinct throwaway name such as {DEFAULT_DRILL_DB}_<date>.",
            file=sys.stderr,
        )
        raise SystemExit(2)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


@contextlib.contextmanager
def _target_database(name: str) -> Iterator[None]:
    """Point the mirror module at the drill database for the duration.

    ``clinical_core.db.mirror`` reads ``MONGODB_DB_NAME`` on every call, so the
    drill temporarily overrides it. ``check_target`` has already proven the
    name is not production; the previous value is always restored.
    """
    previous = os.environ.get("MONGODB_DB_NAME")
    os.environ["MONGODB_DB_NAME"] = name
    try:
        yield
    finally:
        if previous is None:
            os.environ.pop("MONGODB_DB_NAME", None)
        else:
            os.environ["MONGODB_DB_NAME"] = previous


def table_snapshot(conn: sqlite3.Connection, table: str) -> Tuple[int, str]:
    """Return (row_count, sha256) over the table's rows, order-independent."""
    cur = conn.execute(f"SELECT * FROM {table}")
    columns = [d[0] for d in cur.description]
    rows = [
        json.dumps({c: row[c] for c in columns}, sort_keys=True, default=str)
        for row in cur.fetchall()
    ]
    rows.sort()
    digest = hashlib.sha256("\n".join(rows).encode("utf-8")).hexdigest()
    return len(rows), digest


def _print_plan(target: str, dry_run: bool) -> None:
    protected = protected_databases()
    print("Restore drill plan")
    print(f"  target MongoDB database : {target}")
    print(f"  production database     : {protected.get(os.environ.get('MONGODB_DB_NAME', 'pca_os_clinical'))} "
          f"({os.environ.get('MONGODB_DB_NAME', 'pca_os_clinical')})")
    print(f"  MONGODB_URI configured  : {'yes' if os.environ.get('MONGODB_URI') else 'no'}")
    print("  steps                   : create temp SQLite -> mirror -> wipe -> restore -> verify -> drop")
    if dry_run:
        print("  DRY RUN: no MongoDB connection, no writes, no drops.")


# ---------------------------------------------------------------------------
# Drill
# ---------------------------------------------------------------------------


def run_drill(target: str, *, keep: bool) -> int:
    from pymongo import MongoClient

    from clinical_core.db.database import init_db
    from clinical_core.db.mirror import (
        mirror_sqlite_to_mongo,
        restore_sqlite_from_mongo,
    )

    uri = os.environ.get("MONGODB_URI")
    if not uri:
        print("ERROR: MONGODB_URI is not set; the drill needs a non-production MongoDB.", file=sys.stderr)
        return 2

    workdir = tempfile.mkdtemp(prefix="pca-os-restore-drill-")
    db_path = os.path.join(workdir, "drill.db")
    client = MongoClient(
        uri,
        serverSelectionTimeoutMS=5000,
        connectTimeoutMS=5000,
        socketTimeoutMS=10000,
        appname="pca-os-restore-drill",
    )
    conn = None
    verified = False
    try:
        client.admin.command("ping")
        print(f"Connected to MongoDB; drill database = {target}")

        conn = init_db(db_path)
        print(f"Created throwaway SQLite database at {db_path}")

        with _target_database(target):
            mirror_result = mirror_sqlite_to_mongo(conn, client)

        if mirror_result.get("status") == "NOT_CONFIGURED":
            print("ERROR: MongoDB was not configured for the mirror.", file=sys.stderr)
            return 2
        if mirror_result.get("status") != "OK":
            print(f"ERROR: mirror did not complete cleanly: {mirror_result}", file=sys.stderr)
            return 1

        mirrored = mirror_result.get("mirrored") or {}
        if not mirrored:
            print("ERROR: nothing was mirrored; refusing to wipe the SQLite copy.", file=sys.stderr)
            return 1
        print(f"Mirrored {len(mirrored)} tables ({sum(mirrored.values())} rows)")

        before = {table: table_snapshot(conn, table) for table in mirrored}

        with conn:
            for table in mirrored:
                conn.execute(f"DELETE FROM {table}")
        remaining = sum(conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in mirrored)
        if remaining != 0:
            print("ERROR: SQLite copy was not fully wiped.", file=sys.stderr)
            return 1
        print("Wiped the SQLite copy")

        with _target_database(target):
            restore_result = restore_sqlite_from_mongo(conn, client)

        if restore_result.get("status") != "OK":
            print(f"ERROR: restore did not complete cleanly: {restore_result}", file=sys.stderr)
            return 1
        print(f"Restored from MongoDB (source synced at {restore_result.get('source_synced_at')})")

        failures = []
        for table, (count_before, digest_before) in sorted(before.items()):
            count_after, digest_after = table_snapshot(conn, table)
            ok = (count_before, digest_before) == (count_after, digest_after)
            print(
                f"  {'PASS' if ok else 'FAIL'} {table}: "
                f"rows {count_before}->{count_after}, sha256 {digest_before[:12]}->{digest_after[:12]}"
            )
            if not ok:
                failures.append(table)

        if failures:
            print(f"DRILL FAILED: {len(failures)} table(s) differ after restore: {', '.join(failures)}", file=sys.stderr)
            return 1

        verified = True
        print(f"DRILL PASSED: {len(before)} tables restored with identical row counts and checksums.")
        return 0
    finally:
        if conn is not None:
            conn.close()
        if keep:
            print(f"Keeping drill data in {target} and SQLite at {db_path} (--keep).")
        else:
            try:
                for name in client[target].list_collection_names():
                    client[target].drop_collection(name)
                print(f"Dropped drill collections in {target}")
            except Exception as exc:  # noqa: BLE001
                print(f"WARNING: could not drop drill collections: {exc}", file=sys.stderr)
            shutil.rmtree(workdir, ignore_errors=True)
        client.close()
        if not verified and keep:
            print("Drill did not pass; kept artifacts for inspection.", file=sys.stderr)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="SQLite <- MongoDB restore drill (non-production only)")
    parser.add_argument("--mongo-db", default=DEFAULT_DRILL_DB, help=f"throwaway drill database (default: {DEFAULT_DRILL_DB})")
    parser.add_argument("--dry-run", action="store_true", help="validate the target and print the plan; no connection or writes")
    parser.add_argument("--keep", action="store_true", help="keep the drill database and SQLite copy for inspection")
    args = parser.parse_args(argv)

    check_target(args.mongo_db)
    _print_plan(args.mongo_db, args.dry_run)
    if args.dry_run:
        return 0
    return run_drill(args.mongo_db, keep=args.keep)


if __name__ == "__main__":
    sys.exit(main())
