# PCA OS (Nurse Rachel) — agent instructions

Follow the binding feature-development standard in `/home/xibalba/.hermes/WORKFLOW.md`.
Do feature work in an `xb-wt` worktree (`xb-wt start pca-os <type>/<topic>`);
never develop in the read-only base checkout under `~/Projects/pca-os`, and
never `uv sync` / `npm ci` against it while a service runs from it.

## Layout

| Path | What it is |
|---|---|
| `packages/clinical-core` | FastAPI clinical core: routers, harness, stores |
| `apps/agency` | `nurse-rachel-agency` Python package (agent profiles/tools) |
| `apps/agency-os` | React admin UI (Vite) |
| `apps/client-web` | React kiosk / field client |
| `apps/nurse-rachel-agent` | Nurse Rachel agent engine service (`nurse-rachel`) |
| `docs/forwardhealth-forms` | ForwardHealth form PDFs (reference data) |
| `vendor/wheels` | Pinned wheels for the Docker build (see its README) |

## Validation target: deployed first

When validating Integrity-facing behavior, validate the deployed version
first (see `render.yaml` for the deployed service). Use localhost only for
undeployed local changes and say so. Verify hostname/service identity, not
just a port.

## Tests (mirror CI in `.github/workflows/ci.yml`)

```bash
uv sync --all-packages --extra dev && uv pip install --python .venv/bin/python httpx
.venv/bin/pytest -q
```

```bash
npm ci            # in apps/agency-os
npm run typecheck && npm run test && npm run build && npm run openui:check
```

## Dependency pins that must not drift apart

- `xibalba-ontology`: root `pyproject.toml` git pin and
  `vendor/wheels/xibalba_ontology-*.whl` (installed by the Dockerfile) must
  be the **same rev** (v0.8.0, `abc9605`). Rebuild the wheel per
  `vendor/wheels/README.md` whenever the pin moves.
- `xibalba-shield` / `integrity-sdk`: vendored-wheel pins in root
  `pyproject.toml`; rebuild from the owning repos' `main`.
- Auth0: the shared tenant `dev-17fzdbemoh2eupfy.us.auth0.com` (see
  `render.yaml`); do not reintroduce per-repo tenants.

## Claims discipline

README/SPEC describe design targets and implemented controls. Do not state
regulatory certification (Sandata/Cures/DHS) or HIPAA certification as
achieved unless the owner records the gate as passed — see Status in
`README.md`.
