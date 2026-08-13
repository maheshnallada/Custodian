# 20 — Self-expiring credentials

**What this proves:** the identity certificates and vault tokens this system
runs on aren't "set once and trusted forever" — they carry a real, short
expiry, and when one genuinely runs out with no valid way to renew, the
service that depends on it refuses to run rather than quietly continuing on
a stale identity.

This scenario has two parts: a live TTL measurement (safe, takes seconds),
and a real incident that happened earlier in this same project's life,
included here because it's more convincing than any staged demo could be.

## Part 1 — the real TTL, measured live

Ask the SPIRE agent for the X.509 identity certificate it currently holds
for one of the registered SPIFFE IDs:
```sh
docker exec custodian-spire-agent /opt/spire/bin/spire-agent api fetch x509 \
  -socketPath /run/spire/sockets/agent.sock
```

**What you'll see** — real output, not illustrative:
```
SPIFFE ID:              spiffe://custodian.local/test/verification
SVID Valid After:       2026-08-13 10:55:57 +0000 UTC
SVID Valid Until:       2026-08-13 11:56:07 +0000 UTC
CA #1 Valid After:      2026-08-13 10:26:04 +0000 UTC
CA #1 Valid Until:      2026-08-14 10:26:14 +0000 UTC
```
`Valid Until` minus `Valid After` is exactly **3600 seconds** — one hour.
Every workload identity in this system (the four agents, `custodian-backend`
itself) is issued a certificate on this same short leash, not a
long-lived credential someone has to remember to rotate. The CA's own
certificate is on a longer, but still finite, 24-hour cycle.
(Infisical's side of this — the `payment-execution` identity's login token
— is checked the same way in scenario 02: `"expiresIn":7200`, 2 hours.)

In production SPIRE, the agent renews this certificate automatically at
roughly half its TTL, well before it actually expires, as long as it can
still reach `spire-server` and re-attest. The interesting case — and the
one that actually matters for governance — is what happens when it *can't*.

## Part 2 — what genuinely happens when one expires with no valid renewal

This isn't staged. Earlier in this project's real history, `custodian-spire-agent`
went down for an extended period (a host restart), and its persisted SVID
aged past its validity window while it was gone. SPIRE join-token
attestation is deliberately single-use — the same token can't be replayed
to get a second identity — so on restart, the agent couldn't silently
re-issue itself a new certificate with the old, already-spent token:
```
level=warning msg="SVID key recovered, but SVID is expired. Generating new keypair"
level=info msg="SVID is not found. Starting node attestation"
level=warning msg="Failed to retrieve attestation result" error="...join token does not exist or has already been used"
level=error msg="Agent crashed" error="failed to receive attestation response: ...join token does not exist or has already been used"
```

And downstream, `custodian-backend` — which fetches its own identity at
**module import time**, before the FastAPI app object even exists
(`custodian-backend/app/main.py:17-21`) — failed to start at all, rather
than coming up "healthy" without a real identity:
```python
fetch_identity()   # module-level, not inside a startup hook - a failure
                    # here crashes the container instead of coming up
                    # falsely healthy.
```
```
spiffe.errors.ArgumentError: Invalid WorkloadApiClient configuration:
SPIFFE socket file "/run/spire/sockets/agent.sock" does not exist.
```
Both containers sat in a restart loop — not serving requests, not silently
degrading — until a human intervened with a fresh, valid join token:
```sh
sh infra/scripts/setup-spire.sh
sh infra/scripts/compose.sh up -d --force-recreate spire-agent
sh infra/scripts/compose.sh up -d --force-recreate custodian-backend
```
After that, `custodian-backend`'s `/health` correctly reported a real
`spiffe_id` again, and both containers came back healthy.

## What this actually teaches

A credential that never expires is a credential that, once leaked, is valid
forever. A credential with a 1-hour TTL that's leaked is only useful to an
attacker for up to an hour, and only if the legitimate holder doesn't notice
and rotate first. The real incident in Part 2 shows the other half of that
trade-off honestly: short-lived credentials also fail *safe* by design when
something goes wrong with renewal — the system didn't fall back to running
without identity, it stopped entirely and wailed loudly (crash-loop logs)
until someone fixed the actual problem. That's the intended behavior of
`fetch_identity()`'s fail-closed, module-level call: a governance system
that can silently keep running without a valid identity isn't actually
enforcing identity at all.
