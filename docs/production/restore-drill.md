# Restore Drill Runbook

**Script:** `scripts/restore_drill.py`
**Purpose:** Prove that the SQLite working copy can be rebuilt from the MongoDB
mirror after a Render disk loss, without ever touching production data.

## Safety model

- The drill **refuses to run** if `--mongo-db` equals the configured production
  `MONGODB_DB_NAME` (default `pca_os_clinical`), the agent memory/store
  databases, or a reserved MongoDB database (`admin`, `local`, `config`).
- It only drops collections inside the throwaway drill database, in a `finally`
  block, and always restores the previous `MONGODB_DB_NAME`.
- It never prints `MONGODB_URI`.
- `--dry-run` performs the guard and prints the plan without connecting to
  MongoDB, writing, or dropping anything.

## Prerequisites

- Run from the repository root of a worktree (never the read-only base checkout).
- The workspace virtualenv (`.venv`) with `pymongo` installed.
- `MONGODB_URI` pointing at a **non-production** MongoDB for a real run.
  `MONGODB_URI` is not needed for `--dry-run`.

## Commands

Show the plan (safe anywhere, including CI):

```bash
cd /mnt/storage/xibalba/Projects/worktrees/pca-os/production-pilot
.venv/bin/python scripts/restore_drill.py --dry-run
```

Confirm the guard refuses the production database:

```bash
MONGODB_DB_NAME=pca_os_restore_drill \
  .venv/bin/python scripts/restore_drill.py --dry-run
# REFUSING: drill target 'pca_os_restore_drill' is MONGODB_DB_NAME (production)...
```

Run the drill against a throwaway database:

```bash
MONGODB_URI='<non-production URI>' \
  .venv/bin/python scripts/restore_drill.py --mongo-db pca_os_restore_drill
```

Keep the drill database and SQLite copy for investigation:

```bash
MONGODB_URI='<non-production URI>' \
  .venv/bin/python scripts/restore_drill.py --mongo-db pca_os_restore_drill --keep
```

> Do **not** point a real run at the Atlas production cluster. In this pilot the
> drill is verified with `--dry-run` only.

## What the drill does

1. `init_db()` creates a temporary SQLite database with the real pca-os schema
   and seed data.
2. `mirror_sqlite_to_mongo()` copies every table into the drill MongoDB
   database (the `_mirror_state` collection records what was mirrored).
3. The drill snapshots each mirrored table as `(row_count, sha256)`, where the
   checksum is over the sorted canonical JSON of every row.
4. Every mirrored table is emptied in SQLite.
5. `restore_sqlite_from_mongo()` rebuilds the tables from MongoDB. Only tables
   recorded as fully mirrored are touched.
6. Row counts and checksums are compared with the snapshots.
7. The drill collections are dropped and the temporary directory removed.

## Pass criteria

- Process exits `0`.
- Every table prints `PASS <table>: rows N->N, sha256 <same>-><same>`.
- Final line: `DRILL PASSED: <N> tables restored with identical row counts and checksums.`
- `Dropped drill collections in <db>` is printed (unless `--keep`).

## Fail criteria

- Any `FAIL` table or `DRILL FAILED` line (exit `1`).
- Mirror status other than `OK` (for example `PARTIAL`), or an empty mirror.
- `restore_sqlite_from_mongo()` returns anything other than `OK`.
- `REFUSING` guard message (exit `2`) - the target was not a throwaway DB.

## Evidence to capture

Store these with the pilot evidence pack:

- the full console output;
- the command line used (with the URI redacted);
- date/time and the MongoDB database name;
- the exit code.

## Exit codes

| Code | Meaning |
|------|---------|
| 0 | Drill passed |
| 1 | Verification failed (or mirror/restore incomplete) |
| 2 | Unsafe target or missing configuration |
