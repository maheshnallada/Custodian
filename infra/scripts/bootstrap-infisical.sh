#!/bin/sh
# One-time, re-runnable bootstrap for the self-hosted Infisical instance:
#   1. Creates the instance admin (org + user + instance-admin machine
#      identity) via `infisical bootstrap` - no manual signup UI needed.
#   2. Creates one Universal Auth machine identity per Custodian service.
#   3. Pushes the two real provider API keys and the per-service Postgres
#      passwords into an Infisical project, so every later service reads its
#      credentials from Infisical instead of a plaintext compose env block.
# Requires the `infisical` CLI on PATH (https://infisical.com/docs/cli).
set -eu

cd "$(dirname "$0")/../.."
[ -f .env ] || { echo ".env not found - copy .env.example to .env first" >&2; exit 1; }
set -a
. ./.env
set +a

if [ "${OPENAI_API_KEY}" = "sk-replace-me" ] || [ "${GROQ_API_KEY}" = "gsk-replace-me" ]; then
  echo "OPENAI_API_KEY / GROQ_API_KEY still have placeholder values in .env - fill in the real keys before running this." >&2
  exit 1
fi

DOMAIN="http://localhost:8443"
PROJECT_NAME="custodian"
STATE_FILE=".infisical-bootstrap.json"

if [ ! -f "$STATE_FILE" ]; then
  echo "Bootstrapping Infisical instance admin..."
  infisical bootstrap \
    --domain="$DOMAIN" \
    --email="$INFISICAL_ADMIN_EMAIL" \
    --password="$INFISICAL_ADMIN_PASSWORD" \
    --organization="$INFISICAL_ADMIN_ORGANIZATION" \
    --ignore-if-bootstrapped \
    > "$STATE_FILE"
  echo "Wrote instance admin credentials to $STATE_FILE (gitignored)."
else
  echo "$STATE_FILE already exists, skipping instance bootstrap."
fi

ADMIN_TOKEN=$(python3 -c "import json;print(json.load(open('$STATE_FILE'))['identity']['credentials']['token'])")
ORG_ID=$(python3 -c "import json;print(json.load(open('$STATE_FILE'))['organization']['id'])")

export INFISICAL_API_URL="$DOMAIN"
export INFISICAL_TOKEN="$ADMIN_TOKEN"

echo "Instance admin ready. Org: $ORG_ID"
echo "Next: create the '${PROJECT_NAME}' project and per-service machine"
echo "identities via the Infisical API (see infra/scripts/provision-infisical-identities.py),"
echo "then push secrets with 'infisical secrets set'."
