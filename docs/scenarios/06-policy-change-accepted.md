# 06 — Policy change accepted

**What this proves:** the real policy rulebook (Cedar) passes a real validation check before it's trusted.

## Steps

```sh
docker run --rm \
  -v "$(pwd)/policies:/policies:ro" \
  -v "$(pwd)/infra/scripts:/scripts:ro" \
  custodian-policy-service:latest python3 /scripts/validate-cedar-policies.py /policies
```
This checks the real `policies/*.cedar` files: do they parse correctly, are any of them dangerously wide-open, and do they produce the right allow/deny answers for a small set of real test cases.

## What you'll see

```
ACCEPTED: 5 policy file(s), schema-valid, no unconstrained rules, authorization matrix (5 cases) matches expected outcomes.
```
Exit code `0`.
