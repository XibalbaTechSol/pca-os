#!/usr/bin/env python3
"""Encrypt existing plaintext PHI rows with the application-level key.

Idempotent by design: values already carrying the ``enc:v1:`` prefix are
skipped, so running this twice never double-encrypts.

By default only ``vault_documents.file_data_base64`` is migrated, because the
vault router is the read path that decrypts it transparently.  Clinical note
bodies (``clinical_notes.body``) are migrated only with ``--include-notes``:
every read path of that table must call ``phi_crypto.decrypt_note_body`` first,
so enable it only once the EHR router has been updated.

Usage::

    PCA_PHI_KEY=... python scripts/phi_encrypt_migrate.py --db-path data/clinical_core.db
    PCA_PHI_KEY=... python scripts/phi_encrypt_migrate.py --include-notes --dry-run
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import sqlite3
import sys
from pathlib import Path
from typing import Any, Dict, Optional

from clinical_core.security import phi_crypto

_REPO_ROOT = Path(__file__).resolve().parents[1]
_DEFAULT_DB = os.environ.get("NURSE_RACHEL_DB_PATH", str(_REPO_ROOT / "data" / "clinical_core.db"))


def _column_exists(conn: sqlite3.Connection, table: str, column: str) -> bool:
    return column in {row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}


def _encrypt_vault_rows(conn: sqlite3.Connection, dry_run: bool) -> Dict[str, int]:
    stats = {"scanned": 0, "encrypted": 0, "already_encrypted": 0, "empty": 0, "errors": 0}
    if not _column_exists(conn, "vault_documents", "file_data_base64"):
        return stats
    rows = conn.execute("SELECT id, file_data_base64 FROM vault_documents").fetchall()
    for doc_id, value in rows:
        stats["scanned"] += 1
        if not value:
            stats["empty"] += 1
            continue
        if phi_crypto.is_encrypted(value):
            stats["already_encrypted"] += 1
            continue
        try:
            try:
                raw = base64.b64decode(value, validate=True)
            except Exception:  # noqa: BLE001 - non-base64 text payloads
                raw = str(value).encode("utf-8")
            token = phi_crypto.encrypt_bytes(raw, aad=phi_crypto.AAD_VAULT_FILE_DATA)
            if not dry_run:
                conn.execute(
                    "UPDATE vault_documents SET file_data_base64 = ? WHERE id = ?",
                    (token, doc_id),
                )
            stats["encrypted"] += 1
        except Exception as exc:  # noqa: BLE001
            stats["errors"] += 1
            print(f"  vault_documents/{doc_id}: {exc}", file=sys.stderr)
    return stats


def _encrypt_note_rows(conn: sqlite3.Connection, dry_run: bool) -> Dict[str, int]:
    stats = {"scanned": 0, "encrypted": 0, "already_encrypted": 0, "empty": 0, "errors": 0}
    if not _column_exists(conn, "clinical_notes", "body"):
        return stats
    rows = conn.execute("SELECT id, body FROM clinical_notes").fetchall()
    for note_id, body in rows:
        stats["scanned"] += 1
        if body is None or body == "":
            stats["empty"] += 1
            continue
        if phi_crypto.is_encrypted(body):
            stats["already_encrypted"] += 1
            continue
        try:
            token = phi_crypto.encrypt_note_body(body)
            if not dry_run:
                conn.execute("UPDATE clinical_notes SET body = ? WHERE id = ?", (token, note_id))
            stats["encrypted"] += 1
        except Exception as exc:  # noqa: BLE001
            stats["errors"] += 1
            print(f"  clinical_notes/{note_id}: {exc}", file=sys.stderr)
    return stats


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--db-path", default=_DEFAULT_DB, help="SQLite database to migrate")
    parser.add_argument("--include-notes", action="store_true", help="Also encrypt clinical_notes.body (read paths must decrypt)")
    parser.add_argument("--dry-run", action="store_true", help="Report what would change without writing")
    args = parser.parse_args(argv)

    if not os.path.exists(args.db_path):
        print(f"Database not found: {args.db_path}", file=sys.stderr)
        return 2
    if not phi_crypto.phi_key_configured() and phi_crypto.is_production():
        print("PCA_PHI_KEY is required in production.", file=sys.stderr)
        return 3

    conn = sqlite3.connect(args.db_path)
    try:
        report: Dict[str, Any] = {"db_path": args.db_path, "dry_run": args.dry_run}
        report["vault_documents"] = _encrypt_vault_rows(conn, args.dry_run)
        if args.include_notes:
            report["clinical_notes"] = _encrypt_note_rows(conn, args.dry_run)
        if args.dry_run:
            conn.rollback()
        else:
            conn.commit()
        print(json.dumps(report, indent=2))
        errors = sum(section.get("errors", 0) for section in report.values() if isinstance(section, dict))
        return 1 if errors else 0
    finally:
        conn.close()


if __name__ == "__main__":
    raise SystemExit(main())
