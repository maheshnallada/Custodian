# 07 — Policy governance: a policy change is genuinely rejected

**Goal:** Prove the validation gate genuinely blocks two different real
classes of bad policy change: one that's obviously wrong (fully
unconstrained), and one that's subtly wrong (parses and schema-validates
fine, but silently changes who's authorized to do what).

**Prerequisites:** Same as scenario 06.

## Steps — case A: obviously unconstrained

Copy the real policy set, add one deliberately unconstrained rule:
```sh
cp policies/*.cedar policies/*.cedarschema.json /tmp/bad-policy-a/
cat >> /tmp/bad-policy-a/99-overly-permissive.cedar <<'EOF'
permit (principal, action, resource);
EOF
docker run --rm -v /tmp/bad-policy-a:/policies:ro -v "$(pwd)/infra/scripts:/scripts:ro" \
  custodian-policy-service:latest python3 /scripts/validate-cedar-policies.py /policies
```

## Steps — case B: a subtle, realistic regression

Copy the real policy set again, this time change only the dollar amount in
the approval-threshold policy (the kind of change that looks like a
one-line config tweak in a PR diff):
```sh
sed -i 's/5000/500000/g' /tmp/bad-policy-b/01-agent-approval-threshold.cedar
docker run --rm -v /tmp/bad-policy-b:/policies:ro -v "$(pwd)/infra/scripts:/scripts:ro" \
  custodian-policy-service:latest python3 /scripts/validate-cedar-policies.py /policies
```

## Expected result

**Case A** — rejected at the structural-scan stage, before Cedar schema
validation even runs:
```
REJECTED:
  /policies/99-overly-permissive.cedar:3: unconstrained permit - no principal/action/resource restriction and no when/unless clause. Overly permissive, rejected.
```

**Case B** — the file parses fine and schema-validates fine (it's
syntactically perfect Cedar); it's rejected at the authorization-matrix
stage, with the exact real outcomes that changed:
```
REJECTED: policy set does not produce the expected authorization outcomes:
  expected Decision.Deny but got Decision.Allow for: agent may NOT auto-approve a payment above threshold
  expected Decision.Allow but got Decision.Deny for: a tier-2 human MAY approve a payment above threshold
```

Both exit 1.

## How to verify

Exit code of each run (`echo $?` → `1` for both), and the printed reason —
these are the same real `cedarpy` calls used in production, run against a
throwaway copy of the policy directory, never the live `policies/` this
deployment actually uses.

## Why this matters

Case A is the failure mode every policy linter catches. Case B is the one
that matters more: raising `5000` to `500000` in a threshold policy is
exactly the shape of a real incident — a well-intentioned typo or a
copy-paste of the wrong constant — and it passes every syntactic check a
linter alone would run. The authorization-matrix step is what turns "this
file is valid Cedar" into "this policy set still means what we think it
means" — it re-derives the real Allow/Deny outcome for a small set of
cases from the actual policy text on every validation run, so a change
that silently inverts an approval boundary is caught before it ever
reaches `custodian-policy-service`'s live PDP.
