# Vendored wheels

These wheels exist because the production Docker build uses `uv pip install`,
which does **not** honour `[tool.uv.sources]`. Any dependency that is not on a
public package index has to be installed from a wheel here.

| Wheel | Source | Pinned at |
|---|---|---|
| `xibalba_auth0-0.1.0` | `XibalbaTechSol/xibalba-auth0` | `cb5fd23ef6ce6c11841a424ada276adb5e3b16e1` |
| `xibalba_ontology-0.8.0` | `XibalbaTechSol/xibalba-ontology` | `abc96056fab11420ed23bcc5db66c2f0d90da10d` (v0.8.0 tag; same rev as the root `pyproject.toml` git pin) |
| `integrity_sdk-0.1.0` | `XibalbaTechSol/integrity-core` → `integrity-sdk/` | `origin/main` at build time |
| `xibalba_shield-0.0.1` | `XibalbaTechSol/xibalba-shield` | `8cb9a23c079664206eac0f1e63207532f6086ff3` |

## Rebuild

```bash
mkdir -p /tmp/wheels /tmp/src
git -C ~/Projects/<repo> archive origin/main <subdir?> | tar -x -C /tmp/src
cd /tmp/src && uv build --wheel -o /tmp/wheels
cp /tmp/wheels/*.whl vendor/wheels/
```

Rebuild whenever a `pyproject.toml` pin changes; the Dockerfile installs these
files explicitly.
