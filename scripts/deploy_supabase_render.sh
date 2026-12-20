#!/usr/bin/env bash
# Deploy Personal Care Agency OS to Supabase + Render via CLI
# Prerequisites:
#   1. npx supabase login   (or export SUPABASE_ACCESS_TOKEN=...)
#   2. render login         (or export RENDER_API_KEY=...)
set -euo pipefail

PROJECT_NAME="personal-care-agency-os"
REGION="us-east-2" # Ohio (matches render.yaml)

echo "=== 1. Supabase: Create or Link Project '${PROJECT_NAME}' ==="
ORG_ID="${SUPABASE_ORG_ID:-$(npx --yes supabase orgs list --output json | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d[0]["id"] if d else "")')}"
if [[ -z "${ORG_ID}" ]]; then
  echo "ERROR: Not logged into Supabase CLI. Run: npx supabase login"
  exit 1
fi

EXISTING_REF=$(npx --yes supabase projects list --output json | python3 -c "import json,sys; d=json.load(sys.stdin); m=[p['id'] for p in d if p.get('name')=='${PROJECT_NAME}']; print(m[0] if m else '')")
if [[ -z "${EXISTING_REF}" ]]; then
  DB_PASS="${SUPABASE_DB_PASSWORD:-$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)}"
  echo "Creating Supabase project '${PROJECT_NAME}' in org ${ORG_ID} (${REGION})..."
  npx --yes supabase projects create "${PROJECT_NAME}" \
    --org-id "${ORG_ID}" \
    --db-password "${DB_PASS}" \
    --region "${REGION}"
  EXISTING_REF=$(npx --yes supabase projects list --output json | python3 -c "import json,sys; d=json.load(sys.stdin); m=[p['id'] for p in d if p.get('name')=='${PROJECT_NAME}']; print(m[0] if m else '')")
  echo "Created project ref: ${EXISTING_REF} (save DB password securely)"
else
  echo "Using existing Supabase project ref: ${EXISTING_REF}"
fi

echo "=== 2. Supabase: Link & Push Production Schema + RLS ==="
npx --yes supabase link --project-ref "${EXISTING_REF}"
npx --yes supabase db push

echo "=== 3. Render: Validate Blueprint & Trigger Deploy ==="
render blueprints validate render.yaml
echo "Blueprint render.yaml validated for service '${PROJECT_NAME}'."
echo "Create or sync the Blueprint in Render (or run: render deploys create <service-id>)."
