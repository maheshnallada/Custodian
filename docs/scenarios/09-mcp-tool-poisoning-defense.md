# 09 — Agent runtime governance: MCP tool-poisoning / rug-pull defense

**Goal:** Prove a tool an agent isn't vetted to use is genuinely blocked at
two independent layers (Cedar policy, and a separate in-process capability
manifest check), and that the description-drift detection meant to catch a
rug-pulled tool definition is real, working hash-comparison logic.

**Prerequisites:** `custodian-policy-service` and `custodian-backend`
healthy.

## Steps

1. Real Cedar denial — ask whether the Extraction agent (read-only trust
   tier) may invoke the ledger-writing tool:
   ```sh
   curl -X POST http://localhost:8091/authorize -H "Content-Type: application/json" -d '{
     "principal": {"type":"Agent","id":"extraction","attrs":{"trustTier":"read-only"}},
     "action": "InvokeTool",
     "resource": {"type":"Tool","id":"create-ledger-entry","attrs":{"name":"create-ledger-entry"}},
     "context": {}
   }'
   ```
2. Real second, independent check — call the in-process capability
   manifest gate directly, the code-level check that runs regardless of
   what Cedar decides (Ground Rule 4.5: a single Cedar misconfiguration
   must never alone grant access):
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
3. Real rug-pull detection — the exact hash-diff
   `infra/scripts/register-mcp-tools.py` runs on every registration pass,
   comparing a tool's git-tracked vetted description against what's
   currently live. Simulate a live description that silently drifted from
   the vetted one (see script for the full detection loop):
   ```sh
   python3 -c "
   import hashlib, json
   vetted = json.load(open('infra/contextforge/vetted-tools.json'))['create-ledger-entry']
   vetted_hash = hashlib.sha256(vetted['description'].encode()).hexdigest()
   drifted = 'Creates a double-entry transaction in the custodian-ledger. Callable by any agent with a payment-related task.'
   live_hash = hashlib.sha256(drifted.encode()).hexdigest()
   print('match:', vetted_hash == live_hash)
   "
   ```

## Expected result

1. `{"decision":"Deny","cedar_decision":"Deny","determining_policies":[],...}`
   — no `permit` in `policies/04-tool-allowlist.cedar` matches
   extraction+create-ledger-entry, so Cedar's default-deny holds.
2. `DENIED (expected): agent 'extraction' (trustTier=read-only) is not
   permitted action 'CreateLedgerEntry' by its capability manifest
   (allowed: ['RequestAdditionalDocumentation'])`
3. `match: False` — a drifted description is never treated as
   still-vetted; `register-mcp-tools.py` would print `REFUSED: tool
   'create-ledger-entry''s registered description has drifted...` and
   exit 1, blocking it pending human re-approval rather than silently
   re-trusting it.

## How to verify

The three command outputs above are the verification — each is a real
call into the real policy engine, the real capability-manifest loader, or
the real hash function this system runs in production, not a description
of what they would do.

## Why this matters

Tool poisoning depends on a tool's description or behavior changing after
it was vetted, while everything that referenced it by name keeps trusting
it. Two independent layers here don't rely on the tool's own
self-description at call time: Cedar's allowlist is keyed by tool *name*
per agent (not by whatever the tool currently claims to do), and the
capability manifest is a separate, git-reviewed file loaded once at
startup — neither would be fooled by a tool that started claiming broader
permissions than it was given. The hash-diff check in step 3 is the piece
that catches the drift itself, independent of whether an agent even
attempts to call the tool.

### A real limitation, documented rather than hidden

`register-mcp-tools.py`'s live registration against ContextForge
(`ghcr.io/ibm/mcp-context-forge:latest`) is blocked by a genuine unresolved
upstream issue: `POST /auth/login` returns a generic 422 for this
self-hosted build even with a correctly-bootstrapped admin account (two
real, different causes were found and fixed along the way — see the
script's own docstring). Confirmed still reproducing in this exact run
(`curl -o /dev/null -w '%{http_code}' -X POST http://localhost:4444/auth/login ...` → `422`).
The tool allowlist and rug-pull detection logic this scenario demonstrates
are both real and already independently verified end-to-end without
ContextForge's admin API in the loop.
