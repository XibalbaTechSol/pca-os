# Surveyor Evidence Export

**Script:** `scripts/surveyor_export.py`

Packages a DQA / surveyor evidence bundle from a running pca-os backend into a
timestamped ZIP with a SHA-256 manifest. Use it before a state survey, or when
a surveyor asks for the governance binder, audit log, and sealed forms.

## What is collected

| Bundle file | Source endpoint | Contents |
|---|---|---|
| `governance_binder.json` | `GET /api/governance/status` | Latest sealed DQA governance binder |
| `audit_logs.json` | `GET /api/system/audit-logs?limit=N` | HIPAA audit log (Mongo first, SQLite fallback) |
| `forms_seals.json` | `GET /api/forms` | Managed forms, including `sha256_seal` |
| `pcst_seals.json` | `GET /api/pcst` | PCST F-11133 screens, including `sha256_seal` |
| `forms_seals_summary.json` | derived | id / form number / status / seal projection |
| `pcst_seals_summary.json` | derived | id / status / seal projection |
| `metadata.json` | generated | Base URL, timestamp, counts, handling notice |
| `manifest.json` | generated | Per-file endpoint, timestamp, byte size and SHA-256 |

## Usage

```bash
cd /mnt/storage/xibalba/Projects/worktrees/pca-os/production-pilot

.venv/bin/python scripts/surveyor_export.py \
  --base-url https://agency.example.com \
  --token "$PCA_API_TOKEN" \
  --output ~/Documents/surveyor
```

Options:

| Flag | Default | Meaning |
|---|---|---|
| `--base-url` | required | Backend origin (`http://` or `https://`) |
| `--token` | `PCA_API_TOKEN` | Bearer token; never written into the bundle |
| `--output` | `.` | Directory for the ZIP |
| `--audit-limit` | `1000` | Maximum audit rows |
| `--timeout` | `30` | Per-request timeout in seconds |

The ZIP is named `surveyor-evidence-YYYYMMDDTHHMMSSZ.zip`. The script prints the
path and the SHA-256 of the ZIP itself.

## Secret handling

- The bearer token is never written to the bundle, manifest, metadata, or
  console output.
- Fields named `token`, `password`, `secret`, `api_key`, `authorization`,
  `mongo_uri`, ... are replaced with `[REDACTED]` recursively.
- Values that look like MongoDB/Postgres connection strings are redacted.

## Failure behaviour

- `401`/`403` from any endpoint: prints `AUTH FAILED`, exits `3`, writes **no**
  bundle.
- Backend unreachable or non-JSON/5xx response: prints `EXPORT FAILED`, exits
  `4`, writes no bundle.
- The bundle is only opened after every endpoint has been fetched, so a
  partial or unauthenticated bundle is never left on disk.

## Verification

```bash
unzip -l surveyor-evidence-*.zip
unzip -p surveyor-evidence-*.zip manifest.json | python -m json.tool
# Recompute one file's digest and compare with the manifest:
unzip -p surveyor-evidence-*.zip governance_binder.json | sha256sum
```

## Handling

The bundle contains PHI. Store it on encrypted media, share it only over a BAA
covered channel, and record who received it. The manifest is evidence of
integrity, not of authorization.

## Exit codes

| Code | Meaning |
|------|---------|
| 0 | Bundle written |
| 2 | Bad arguments |
| 3 | Authentication failed |
| 4 | Backend unreachable or returned an error |
