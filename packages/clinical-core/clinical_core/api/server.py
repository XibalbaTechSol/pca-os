"""Personal Care Agency OS Modular Backend API Server.

Serves all 24 clinical, administrative, and field modules via FastAPI.
Runs on Port 7005 (proxied by prototypes/serve-apps.mjs).
"""

import datetime
import json
import os
import pathlib
import time
import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
import uvicorn

from clinical_core.db.database import get_connection, get_db, init_db
from clinical_core.db.mongodb import init_mongo_from_sqlite, mongo_health
from clinical_core.api.routers import (
    agents,
    referrals,
    care_maximizer,
    pcst,
    forms,
    ehr,
    crm,
    vault,
    roi_esign,
    contacts,
    communications,
    billing,
    evv,
    background,
    hr,
    governance,
    field_rn,
    field_pcw,
    client_portal,
    system,
    npi,
    exclusions,
    icd10,
    licensure,
    geocoding,
    nurse_rachel_ai,
    calendar,
    assessments,
    supervision,
    payroll,
    openui,
    auth,
    agency_settings,
    scheduling_payroll,
    era_incidents,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Fail closed in production if default HMAC secret is still set
    if os.environ.get("PCA_ENV", "development").lower() == "production":
        secret = os.environ.get("PCA_AUTH_SECRET", "")
        if not secret or secret == "pca-agency-os-dev-hmac-secret-2026" or len(secret) < 24:
            raise RuntimeError("PCA_AUTH_SECRET (>=24 chars) must be set when PCA_ENV=production.")
    # Startup: ensure DB and default seed data are ready, then idempotently seed MongoDB Atlas
    init_db()
    try:
        gen = get_db()
        conn = next(gen)
        try:
            init_mongo_from_sqlite(conn)
        finally:
            gen.close()
    except Exception:
        init_mongo_from_sqlite(None)
    yield
    # Shutdown logic if needed


app = FastAPI(
    title="Personal Care Agency OS — Modular Clinical & Administrative API",
    description="Unified backend services powering Desktop OS, RN Field Companion, PCW Field Portal, and Client Portal.",
    version="4.2.0",
    lifespan=lifespan,
    docs_url="/docs" if os.environ.get("PCA_ENV", "development").lower() != "production" else None,
    redoc_url="/redoc" if os.environ.get("PCA_ENV", "development").lower() != "production" else None,
)

# Restrict CORS origins in production; permissive in local dev
_cors_env = os.environ.get("PCA_CORS_ORIGINS", "").strip()
_allow_origins = [o.strip() for o in _cors_env.split(",") if o.strip()] if _cors_env else ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


PUBLIC_API_PATHS = (
    "/api/health",
    "/api/system/ui-screens",
    "/api/system/mongo-status",
    "/api/auth/logout",
    "/api/auth/providers",
    "/api/auth/contact",
    "/api/auth/oauth/callback",
    "/api/auth/oauth/",
    "/api/roi-esign/verify/",
    "/api/roi-esign/sign/",
)


@app.middleware("http")
async def hipaa_auth_and_security_headers_middleware(request: Request, call_next):
    """Enforce Bearer token auth when PCA_REQUIRE_AUTH=true (default in production) & add HIPAA security headers."""
    path = request.url.path
    require_auth = os.environ.get(
        "PCA_REQUIRE_AUTH",
        "true" if os.environ.get("PCA_ENV", "development").lower() == "production" else "false",
    ).lower() == "true"

    if require_auth and path.startswith("/api/") and request.method.upper() != "OPTIONS":
        is_public = path in PUBLIC_API_PATHS or any(path.startswith(p) for p in PUBLIC_API_PATHS if p.endswith("/"))
        if not is_public:
            auth_hdr = request.headers.get("Authorization") or ""
            cookie_tok = request.cookies.get(auth.SESSION_COOKIE_NAME) or ""
            raw_tok = auth_hdr.split(" ", 1)[1].strip() if auth_hdr.lower().startswith("bearer ") else cookie_tok.strip()
            if not raw_tok:
                return JSONResponse(status_code=401, content={"detail": "Authentication required"})
            claims = auth._verify_token(raw_tok)
            if not claims:
                return JSONResponse(status_code=401, content={"detail": "Invalid or expired session token"})
            request.state.auth_user = claims

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "no-referrer"
    if os.environ.get("PCA_ENV", "development").lower() == "production":
        response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload"
    return response


PHI_READ_PREFIXES = (
    "/api/ehr",
    "/api/vault",
    "/api/evv",
    "/api/billing",
    "/api/client",
    "/api/comms",
    "/api/contacts",
    "/api/hr",
    "/api/referrals",
)


@app.middleware("http")
async def hipaa_user_action_audit_middleware(request: Request, call_next):
    """Automatically log every mutating API action and PHI read into immutable SQLite audit_logs."""
    t0 = time.perf_counter()
    response = await call_next(request)
    path = request.url.path
    method = request.method.upper()

    should_log = (
        path.startswith("/api/")
        and path != "/api/system/audit-logs/client-event"
        and path != "/api/system/audit-logs"
        and path != "/api/health"
        and (method in ("POST", "PUT", "PATCH", "DELETE") or path.startswith(PHI_READ_PREFIXES))
    )
    if should_log:
        latency_ms = round((time.perf_counter() - t0) * 1000, 1)
        actor = request.headers.get("X-Agency-Actor") or "Agency User"
        ip = request.client.host if request.client else "127.0.0.1"
        segments = [s for s in path.split("/") if s]
        resource_type = segments[1].upper() if len(segments) > 1 else "API"
        resource_id = segments[2] if len(segments) > 2 else path
        action = f"API_{method}_{resource_type}"
        now = datetime.datetime.now(datetime.timezone.utc).isoformat()
        try:
            conn = get_connection()
            conn.execute(
                """
                INSERT INTO audit_logs
                (id, timestamp, actor, action, resource_type, resource_id, details_json, ip_address)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    f"aud-req-{uuid.uuid4().hex[:10]}",
                    now,
                    actor,
                    action,
                    resource_type,
                    resource_id,
                    json.dumps({
                        "method": method,
                        "path": path,
                        "query": str(request.url.query or ""),
                        "status_code": response.status_code,
                        "latency_ms": latency_ms,
                    }),
                    ip,
                ),
            )
            conn.commit()
            conn.close()
        except Exception:
            pass

    return response

# Mount all modular routers
app.include_router(agents.router)
app.include_router(referrals.router)
app.include_router(care_maximizer.router)
app.include_router(pcst.router)
app.include_router(forms.router)
app.include_router(ehr.router)
app.include_router(crm.router)
app.include_router(vault.router)
app.include_router(roi_esign.router)
app.include_router(contacts.router)
app.include_router(communications.router)
app.include_router(billing.router)
app.include_router(evv.router)
app.include_router(background.router)
app.include_router(hr.router)
app.include_router(governance.router)
app.include_router(field_rn.router)
app.include_router(field_pcw.router)
app.include_router(client_portal.router)
app.include_router(system.router)
app.include_router(npi.router)
app.include_router(exclusions.router)
app.include_router(icd10.router)
app.include_router(licensure.router)
app.include_router(geocoding.router)
app.include_router(nurse_rachel_ai.router)
app.include_router(calendar.router)
app.include_router(assessments.router)
app.include_router(supervision.router)
app.include_router(payroll.router)
app.include_router(openui.router)
app.include_router(auth.router)
app.include_router(agency_settings.router)
app.include_router(scheduling_payroll.router)
app.include_router(era_incidents.router)


@app.get("/api/health")
def api_health():
    """Root API health check including live MongoDB Atlas status."""
    mh = mongo_health()
    return {
        "status": "HEALTHY",
        "service": "Personal Care Agency OS Backend API",
        "port": int(os.environ.get("PORT", os.environ.get("NURSE_RACHEL_API_PORT", "7005"))),
        "modules_active": 35,
        "env": os.environ.get("PCA_ENV", "development"),
        "database": "mongodb_atlas" if mh.get("connected") else "sqlite_fallback",
        "mongodb": {
            "connected": mh.get("connected", False),
            "cluster": mh.get("cluster"),
            "database": mh.get("database"),
            "agents_count": mh.get("agents_count", 0),
            "agent_memories_count": mh.get("agent_memories_count", 0),
            "agent_engine_memory_docs": mh.get("agent_engine_memory_docs", 0),
        },
    }


# Serve the Stitch Clinical Dark UI suite (static prototypes) alongside the API.
_PROTOTYPES_DIR = pathlib.Path(__file__).resolve().parents[4] / "prototypes"
_CLINICAL_DARK_DIR = _PROTOTYPES_DIR / "stitch-clinical-dark"


@app.get("/dark", include_in_schema=False)
@app.get("/clinical-dark", include_in_schema=False)
def clinical_dark_redirect(request: Request):
    qs = f"?{request.url.query}" if request.url.query else ""
    return RedirectResponse(url=f"/stitch-clinical-dark/{qs}", status_code=302)


if _CLINICAL_DARK_DIR.is_dir():
    app.mount(
        "/stitch-clinical-dark",
        StaticFiles(directory=str(_CLINICAL_DARK_DIR), html=True),
        name="stitch-clinical-dark",
    )

_FAVICON_SVG = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    '<rect width="32" height="32" fill="#080B0F" stroke="#38BDF8" stroke-width="2"/>'
    '<text x="16" y="21" font-family="monospace" font-size="14" font-weight="700" '
    'fill="#38BDF8" text-anchor="middle">RX</text></svg>'
)


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return Response(
        content=_FAVICON_SVG,
        media_type="image/svg+xml",
        headers={"Cache-Control": "public, max-age=86400"},
    )


for _route, _filename in (
    ("/hub", "index.html"),
    ("/agency", "desktop-os.html"),
    ("/rn", "rn-mobile.html"),
    ("/pcw", "pcw-mobile.html"),
    ("/client", "client-mobile.html"),
):
    def _make_prototype_handler(fp: pathlib.Path):
        def _handler():
            if not fp.exists():
                return Response(status_code=404, content=f"Not found: {fp.name}")
            return FileResponse(fp)

        return _handler

    app.get(_route, include_in_schema=False)(_make_prototype_handler(_PROTOTYPES_DIR / _filename))


# Serve compiled Vite SPA when PCA_SERVE_SPA=true (production single-container mode)
_spa_dir = pathlib.Path(
    os.environ.get(
        "PCA_SPA_DIST_DIR",
        str(pathlib.Path(__file__).resolve().parents[4] / "apps" / "agency-os" / "dist"),
    )
)
if os.environ.get("PCA_SERVE_SPA", "false").lower() == "true" and _spa_dir.is_dir():
    _assets_dir = _spa_dir / "assets"
    if _assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(_assets_dir)), name="spa-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        candidate = _spa_dir / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(_spa_dir / "index.html"))


def main():
    render_port = os.environ.get("PORT")
    port = int(render_port or os.environ.get("NURSE_RACHEL_API_PORT", 7005))
    default_host = "0.0.0.0" if render_port else "127.0.0.1"
    host = os.environ.get("NURSE_RACHEL_API_HOST", default_host)
    print(f"Starting Personal Care Agency OS Backend Server on http://{host}:{port}...")
    uvicorn.run("clinical_core.api.server:app", host=host, port=port, reload=False)


if __name__ == "__main__":
    main()
