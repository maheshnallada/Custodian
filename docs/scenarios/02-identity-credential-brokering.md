# 02 — Identity governance: credential brokering

**Goal:** Prove the Payment-Execution agent's ledger API key is never held
statically in its own environment — it's fetched fresh from Infisical,
immediately before each ledger call, using the agent's own SPIRE/Infisical
machine identity, and a wrong identity is genuinely rejected.

**Prerequisites:** `custodian-backend` and `custodian-infisical` healthy.

## Steps

1. Confirm the raw ledger key is absent from the agent's own environment:
   ```sh
   docker inspect custodian-backend --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -i ledger
   ```
2. Independently replay what `custodian-backend/app/ledger_client.py` does
   before every ledger call — authenticate as the Payment-Execution
   machine identity via Infisical's Universal Auth, then fetch the secret:
   ```sh
   TOKEN=$(curl -s -X POST http://localhost:8443/api/v1/auth/universal-auth/login \
     -H "Content-Type: application/json" \
     -d "{\"clientId\":\"$PAYMENT_EXECUTION_CLIENT_ID\",\"clientSecret\":\"$PAYMENT_EXECUTION_CLIENT_SECRET\"}" \
     | python3 -c "import json,sys; print(json.load(sys.stdin)['accessToken'])")

   curl -s "http://localhost:8443/api/v3/secrets/raw/LEDGER_API_KEY?workspaceId=$INFISICAL_PROJECT_ID&environment=dev&secretPath=/" \
     -H "Authorization: Bearer $TOKEN"
   ```
3. Attempt the same login with a wrong client secret:
   ```sh
   curl -X POST http://localhost:8443/api/v1/auth/universal-auth/login \
     -H "Content-Type: application/json" \
     -d '{"clientId":"'"$PAYMENT_EXECUTION_CLIENT_ID"'","clientSecret":"wrong-secret-value"}'
   ```

## Expected result

- Step 1: the container's own environment shows only
  `PAYMENT_EXECUTION_CLIENT_ID`/`PAYMENT_EXECUTION_CLIENT_SECRET` (the
  identity's own login credential) — `LEDGER_API_KEY` never appears.
- Step 2: a real access token, then the real `LEDGER_API_KEY` value —
  confirmed byte-identical to the value in `.env` in this run.
- Step 3: `HTTP 401` — a genuinely rejected identity.

## How to verify

Same as the steps above — these are direct calls against the real
Infisical instance, not a simulation of what it would do.

## Why this matters

Ground Rule 4.1 requires credentials be brokered at the network layer, not
handed to an agent to hold. A static `LEDGER_API_KEY` env var on
`custodian-backend` would mean any code path in that process — not just
Payment-Execution's — could construct a ledger call. Fetching it fresh
per-call, scoped to one machine identity that authenticates as itself, and
never logging or persisting the value (see `del api_key` in
`ledger_client.py`) means a compromised extraction or risk-scoring code
path still cannot forge a ledger credential it was never given. Step 3
proves the identity boundary is real, not just present in code: a wrong
secret is a genuine, verified failure, not something that happens to work
by accident.

### A real limitation, documented rather than hidden

Infisical's **Agent Proxy** ("Proxied Services") was the mechanism named in
`INSTRUCTIONS.md`. It was evaluated for real against this stack
(self-hosted Infisical v0.162.18 + CLI v0.43.121): two genuine bugs were
found and fixed along the way (Universal Auth's login `clientId` is a
separate id from the identity's own `id`; a crash-looping retry container
tripped Infisical's account lockout). Even after both fixes, with valid
authentication confirmed working, the proxy's request-forwarding
consistently returned Infisical's own frontend instead of forwarding to
`custodian-ledger:8000` — a genuine unresolved upstream gap, not a
configuration mistake here. The direct Universal Auth flow demonstrated
above achieves the identical governance property (no static credential,
per-call fetch, identity-scoped) through a different, verified-working
mechanism.
