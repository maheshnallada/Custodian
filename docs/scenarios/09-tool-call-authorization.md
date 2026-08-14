# 09 — Tool-call authorization

**What this proves:** an AI agent can't use a tool it wasn't given permission to use — checked two independent ways.

*(This file was originally named after MCP tool-poisoning — the name of the
*attack category* this scenario defends against, not a claim that this
project runs MCP. It previously also checked a third, real
`mcp_trust_proxy`-based gate named after that same category. After live
testing, that gate was found to be fully redundant with the two checks
below — it never once caught anything they didn't already independently
catch — and was removed. See `INSTRUCTIONS.md` 5.5 for the full reasoning.
Its one non-redundant capability, scanning tool-call arguments for a
handful of fixed injection patterns, was removed with it as a deliberate,
tested trade-off, not an oversight.)*

## Steps

1. Ask the policy rulebook whether the Extraction agent may use the ledger-writing tool:
   ```sh
   curl -X POST http://localhost:8091/authorize -H "Content-Type: application/json" -d '{
     "principal": {"type":"Agent","id":"extraction","attrs":{"trustTier":"read-only"}},
     "action": "InvokeTool",
     "resource": {"type":"Tool","id":"create-ledger-entry","attrs":{"name":"create-ledger-entry"}},
     "context": {}
   }'
   ```

2. Check the second, independent gate (plain code, not the rulebook):
   ```sh
   docker exec custodian-backend python3 -c "
   from app.capability import require_capability, CapabilityDenied
   try:
       require_capability('extraction', 'CreateLedgerEntry')
       print('UNEXPECTED: allowed')
   except CapabilityDenied as e:
       print('DENIED (expected):', e)
   "
   ```

## What you'll see

Both deny it — `"decision":"Deny"` from the rulebook, and `DENIED (expected): ...`
from the capability check. Two separate, independent locks on the same
door, so one misconfigured rule alone can't accidentally grant access.
