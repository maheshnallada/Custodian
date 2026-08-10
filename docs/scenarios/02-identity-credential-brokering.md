# 02 — Credential brokering

**What this proves:** the ledger password is never stored inside the agent — it's fetched fresh from Infisical right before each use.

## Steps

1. Check the agent's own environment for the ledger password (it shouldn't be there):
   ```sh
   docker inspect custodian-backend --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -i ledger
   ```

2. Fetch the password the same way the agent does — log in as its identity, then ask Infisical for the secret:
   ```sh
   TOKEN=$(curl -s -X POST http://localhost:8443/api/v1/auth/universal-auth/login \
     -H "Content-Type: application/json" \
     -d "{\"clientId\":\"$PAYMENT_EXECUTION_CLIENT_ID\",\"clientSecret\":\"$PAYMENT_EXECUTION_CLIENT_SECRET\"}" \
     | python3 -c "import json,sys; print(json.load(sys.stdin)['accessToken'])")

   curl -s "http://localhost:8443/api/v3/secrets/raw/LEDGER_API_KEY?workspaceId=$INFISICAL_PROJECT_ID&environment=dev&secretPath=/" \
     -H "Authorization: Bearer $TOKEN"
   ```

3. Try logging in with a wrong password (should fail):
   ```sh
   curl -X POST http://localhost:8443/api/v1/auth/universal-auth/login \
     -H "Content-Type: application/json" \
     -d '{"clientId":"'"$PAYMENT_EXECUTION_CLIENT_ID"'","clientSecret":"wrong-secret-value"}'
   ```

## What you'll see

1. The agent's environment shows only its own login ID/secret — never the raw ledger password.
2. A real login token, then the real `LEDGER_API_KEY` value.
3. `HTTP 401` — a wrong credential is genuinely rejected.
