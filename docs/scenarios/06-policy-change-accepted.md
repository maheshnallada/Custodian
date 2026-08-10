# 06 — Policy governance: a policy change is genuinely accepted

**Goal:** Prove the CI-style Cedar validation gate genuinely accepts the
real shipped policy set — real parse, real schema validation, and a real
authorization-outcome test matrix, not a rubber stamp.

**Prerequisites:** `custodian-policy-service` image built (any deployed
stack has this).

## Steps

```sh
docker run --rm \
  -v "$(pwd)/policies:/policies:ro" \
  -v "$(pwd)/infra/scripts:/scripts:ro" \
  custodian-policy-service:latest python3 /scripts/validate-cedar-policies.py /policies
```

## Expected result

```
ACCEPTED: 4 policy file(s), schema-valid, no unconstrained rules, authorization matrix (3 cases) matches expected outcomes.
```
Exit code 0.

## How to verify

The command's own exit code is the verification (`echo $?`), and the same
script is what a CI pipeline would run on every pull request touching
`policies/*.cedar` (see `CODEOWNERS`/PR-template intent in
`INSTRUCTIONS.md` §4.4). Three real things happen, in order, any of which
can fail:
1. Every `.cedar` file parses as valid Cedar and contains no fully
   unconstrained `permit`/`forbid` (the exact shape of "everyone can do
   everything").
2. `cedarpy.validate_policies()` runs real Cedar schema validation against
   `schema.cedarschema.json`.
3. A real authorization test matrix (agent auto-approves a routine
   payment; agent is denied approving one above threshold; a tier-2 human
   is allowed to approve the same large payment) is evaluated against the
   real policy text and must match the documented, expected outcome for
   each case.

## Why this matters

A validator that only checks "does it parse" would accept a policy that
parses fine but does the wrong thing — see scenario 07, where a
one-character-class typo (`5000` → `500000`) parses and schema-validates
perfectly but silently inverts who can approve a large payment. Step 3's
real authorization matrix is what actually catches that; steps 1-2 alone
would have let it through.
