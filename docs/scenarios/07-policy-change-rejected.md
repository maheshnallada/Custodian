# 07 — Policy change rejected

**What this proves:** the same validator genuinely blocks a bad policy change — both an obvious mistake and a subtle one.

## Steps — an obviously bad rule

Copy the real policies somewhere else, add one rule with no restrictions at all:
```sh
cp policies/*.cedar policies/*.cedarschema.json /tmp/bad-policy-a/
cat >> /tmp/bad-policy-a/99-overly-permissive.cedar <<'EOF'
permit (principal, action, resource);
EOF
docker run --rm -v /tmp/bad-policy-a:/policies:ro -v "$(pwd)/infra/scripts:/scripts:ro" \
  custodian-policy-service:latest python3 /scripts/validate-cedar-policies.py /policies
```

## Steps — a subtle bad change

Copy the real policies again, change one number (looks like a harmless typo):
```sh
sed -i 's/5000/500000/g' /tmp/bad-policy-b/01-agent-approval-threshold.cedar
docker run --rm -v /tmp/bad-policy-b:/policies:ro -v "$(pwd)/infra/scripts:/scripts:ro" \
  custodian-policy-service:latest python3 /scripts/validate-cedar-policies.py /policies
```

## What you'll see

**Case A** — rejected immediately for being wide open:
```
REJECTED:
  /policies/99-overly-permissive.cedar:3: unconstrained permit ...
```

**Case B** — this one *parses fine* (it's valid Cedar), but changing the threshold from $5,000 to $500,000 secretly lets an AI agent auto-approve payments a human should have to approve. The validator catches it anyway, because it actually re-checks real approve/deny outcomes, not just syntax:
```
REJECTED: policy set does not produce the expected authorization outcomes:
  expected Decision.Deny but got Decision.Allow for: agent may NOT auto-approve a payment above threshold
```

Both exit with code `1`.
