# Multi-stage production Dockerfile for Personal Care Agency OS
# Builds React + OpenUI frontend and serves both SPA and FastAPI Clinical Core from one hardened container.

# Stage 1: Build Vite + React + GAIA OpenUI SPA
FROM node:22-slim AS frontend-builder
WORKDIR /build/apps/agency-os
COPY apps/agency-os/package.json apps/agency-os/package-lock.json* ./
RUN npm ci
COPY apps/agency-os ./
RUN npm run build

# Stage 2: Production Python 3.12 Runtime
FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PCA_ENV=production \
    PCA_REQUIRE_AUTH=true \
    PCA_SERVE_SPA=true \
    PCA_SPA_DIST_DIR=/app/apps/agency-os/dist \
    NURSE_RACHEL_DB_PATH=/data/db/clinical_core.db \
    PCA_BACKUP_DIR=/data/backups \
    PORT=8080

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates git && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir uv

COPY pyproject.toml uv.lock ./
COPY vendor ./vendor
COPY packages/clinical-core ./packages/clinical-core
COPY docs/forwardhealth-forms ./docs/forwardhealth-forms
COPY --from=frontend-builder /build/apps/agency-os/dist ./apps/agency-os/dist

RUN uv pip install --system --no-cache \
        ./vendor/wheels/xibalba_auth0-0.1.0-py3-none-any.whl \
        ./vendor/wheels/xibalba_ontology-0.8.0-py3-none-any.whl \
        ./vendor/wheels/integrity_sdk-0.1.0-py3-none-any.whl \
        ./vendor/wheels/xibalba_shield-0.0.1-py3-none-any.whl \
    && uv pip install --system --no-cache -e ./packages/clinical-core fastapi uvicorn pydantic reportlab pypdf python-multipart httpx cryptography pillow

RUN useradd --create-home --shell /bin/bash agency \
    && mkdir -p /data/db /data/backups \
    && chown -R agency:agency /app /data

USER agency
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8080/api/healthz || exit 1

CMD ["sh", "-c", "uvicorn clinical_core.api.server:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1 --proxy-headers"]
