"""Personal Care Agency OS Modular Backend API Server.

Serves all 24 clinical, administrative, and field modules via FastAPI backed by MongoDB.
Runs on Port 7005 (proxied by prototypes/serve-apps.mjs).
"""

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
import uvicorn

from clinical_core.db.database import get_database, init_db
from clinical_core.api.routers import (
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
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: ensure MongoDB collections, indexes, and baseline seed data are ready
    init_db()
    yield


app = FastAPI(
    title="Personal Care Agency OS — Modular Clinical & Administrative API",
    description="Unified MongoDB-backed services powering Desktop OS, Clinical Dark UI, RN Field Companion, PCW Field Portal, and Client Portal.",
    version="4.2.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

_CORS_ENV = os.environ.get("CORS_ALLOW_ORIGINS", "*").strip()
_ALLOW_ORIGINS = [o.strip() for o in _CORS_ENV.split(",") if o.strip()] if _CORS_ENV != "*" else ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_ALLOW_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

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


@app.get("/api/health")
def api_health():
    """Root API health check."""
    db = get_database()
    return {
        "status": "HEALTHY",
        "service": "Personal Care Agency OS Backend API",
        "database": "MongoDB",
        "db_name": db.name,
        "port": int(os.environ.get("PORT", os.environ.get("NURSE_RACHEL_API_PORT", 7005))),
        "modules_active": 24,
    }


PROTOTYPES_DIR = Path(__file__).resolve().parents[4] / "prototypes"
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


def _redirect_to_dark(request: Request) -> RedirectResponse:
    qs = f"?{request.url.query}" if request.url.query else ""
    return RedirectResponse(url=f"/stitch-clinical-dark/{qs}", status_code=302)


@app.get("/", include_in_schema=False)
def root_redirect(request: Request):
    return _redirect_to_dark(request)


@app.get("/dark", include_in_schema=False)
def dark_redirect(request: Request):
    return _redirect_to_dark(request)


@app.get("/clinical-dark", include_in_schema=False)
def clinical_dark_redirect(request: Request):
    return _redirect_to_dark(request)


for _route, _filename in (
    ("/hub", "index.html"),
    ("/agency", "desktop-os.html"),
    ("/rn", "rn-mobile.html"),
    ("/pcw", "pcw-mobile.html"),
    ("/client", "client-mobile.html"),
):
    _target = PROTOTYPES_DIR / _filename

    def _make_handler(fp: Path):
        def _handler():
            if not fp.exists():
                return Response(status_code=404, content=f"Not found: {fp.name}")
            return FileResponse(fp)
        return _handler

    app.get(_route, include_in_schema=False)(_make_handler(_target))


if PROTOTYPES_DIR.exists():
    app.mount("/", StaticFiles(directory=str(PROTOTYPES_DIR), html=True), name="prototypes")


def main():
    render_port = os.environ.get("PORT")
    port = int(render_port or os.environ.get("NURSE_RACHEL_API_PORT", 7005))
    default_host = "0.0.0.0" if render_port else "127.0.0.1"
    host = os.environ.get("NURSE_RACHEL_API_HOST", default_host)
    print(f"Starting Personal Care Agency OS Backend Server on http://{host}:{port}...")
    uvicorn.run("clinical_core.api.server:app", host=host, port=port, reload=False)


if __name__ == "__main__":
    main()
