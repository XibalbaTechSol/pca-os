# Contributing to pca-os

Thank you for helping improve Nurse Rachel. This repository values small,
reviewable changes backed by reproducible evidence. It is MIT-licensed
(see `LICENSE` and `NOTICE.md` for third-party material).

## Before you start

1. Read the repository `README.md`, `SPECIFICATION.md`, and
   `IMPLEMENTATION_PLAN.md`.
2. Search open issues and discussions before proposing duplicate work.
3. For a substantial change, open an issue or discussion first so scope and
   design are visible.
4. Do not include credentials, private keys, real connection strings, real
   PHI, personal data, or copied proprietary material. Demo/seed data must
   stay fictional.
5. Security, identity, cryptography, deployment, database, and
   protocol-boundary changes require maintainer review before implementation.

## Good first issues

Issues labeled `good first issue` are intentionally bounded. Ask questions in
the issue before coding if the acceptance criteria are unclear. Do not broaden
the task without agreement.

## Development workflow

All repos in this ecosystem share one command contract:

| Command | Purpose |
|---|---|
| `make setup` | Install Python deps (`uv sync --all-packages --extra dev` + httpx, mirrors CI) |
| `make test` | Backend test suite (`.venv/bin/pytest -q`) |
| `make check` | CI-equivalent gate (today: `make test`; no Python linter configured at repo root yet) |
| `make help` | List targets |

Repo extras: `make test-frontend` / `make build-frontend` (apps/agency-os:
`npm ci`, `npm run test`, `npm run build`, `npm run typecheck`).

```text
1. Fork or create a branch from the default branch.
2. Use a descriptive branch: feat/<short-name>, fix/<short-name>, docs/<short-name>,
   test/<short-name>, chore/<short-name>, or refactor/<short-name>.
3. Make the smallest complete change.
4. Add or update real tests and documentation.
5. Run `make check` (and frontend checks when you touch the UI) before opening the PR.
6. Open a focused pull request using the template.
```

Prerequisites: Python 3.12+ with [uv](https://docs.astral.sh/uv/), Node 22
for the web apps. Validate against deployed behavior first for
Integrity-facing changes (see `render.yaml`); localhost is for undeployed
local changes — say which target you used in the PR.

## Documentation

`SPECIFICATION.md` is the single spec and `IMPLEMENTATION_PLAN.md` the single
plan for this repo. Cross-product boundaries live in
[integrity-core's ecosystem authority](https://github.com/XibalbaTechSol/integrity-core/blob/main/docs/ecosystem/ECOSYSTEM.md);
local docs must not redefine them. Dependency pins (ontology git pin vs
vendored Docker wheel) must move together — see `vendor/wheels/README.md`.
