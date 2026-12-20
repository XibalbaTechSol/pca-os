"""Personal Care Agency OS Modular Backend API Server.

Serves all 24 clinical, administrative, and field modules via FastAPI backed by MongoDB.
Runs on Port 7005 (proxied by prototypes/serve-apps.mjs).
"""

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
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

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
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
        "port": 7005,
        "modules_active": 24,
    }


def main():
    port = int(os.environ.get("NURSE_RACHEL_API_PORT", 7005))
    host = os.environ.get("NURSE_RACHEL_API_HOST", "127.0.0.1")
    print(f"Starting Personal Care Agency OS Backend Server on http://{host}:{port}...")
    uvicorn.run("clinical_core.api.server:app", host=host, port=port, reload=False)


if __name__ == "__main__":
    main()
