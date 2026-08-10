# 15 — Operations governance: audit-log tamper resistance

**Goal:** Prove the hash-chained audit log genuinely detects tampering —
both a broken hash chain, and a real, MinIO Object Lock-specific tampering
technique that was only found by actually trying it, not assumed to work
from Object Lock's documentation.

**Prerequisites:** `custodian-audit-log` and `custodian-minio` healthy,
with a real entry already appended (any prior scenario in this directory
produces one).

## Steps — chain-linkage tamper detection

```sh
curl http://localhost:8094/verify
```
This should already report `"valid": true` in a freshly-verified deployment.

## Steps — a real MinIO Object Lock tampering attempt

This is the one place in this project's build where testing the real
mechanism (rather than trusting Object Lock's documentation) surfaced a
genuine, non-obvious gap.

```sh
# Get a real locked entry's MinIO key and confirm its retention mode
mc alias set local http://localhost:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"
KEY=$(mc ls local/custodian-audit-log | head -1 | awk '{print $NF}')
mc retention info "local/custodian-audit-log/$KEY"

# Attempt to overwrite it (root credentials - the same bar as AWS root)
echo "TAMPERED-CONTENT" | mc pipe "local/custodian-audit-log/$KEY"

# Attempt to delete it
mc rm "local/custodian-audit-log/$KEY"

# Inspect what actually happened at the version level
mc ls --versions "local/custodian-audit-log/$KEY"

curl http://localhost:8094/verify
```

## Expected result

- `retention info` confirms `Mode: COMPLIANCE, expiring in ~24h` — a real
  Object Lock-protected object, not a plain one.
- The overwrite **succeeds** (`mc pipe` completes normally) and the delete
  **succeeds** (`mc rm` reports a delete marker created) — this is the
  real, non-obvious finding: **Object Lock in Compliance mode protects an
  existing object *version* from being purged; it does not stop a new
  version, or a delete marker, from being written on top of the same
  key.** A root-equivalent credential (the same trust level as AWS root)
  bypasses ordinary bucket policy entirely, same as in real S3.
- `mc ls --versions` shows the original version (`v1`, the real 500+-byte
  entry) still physically present and unmodified, with the tampered
  overwrite (`v2`) and the delete marker (`v3`) layered on top of it.
- Before the fix described below, `curl .../verify` would still have
  reported `"valid": true` at this point — it only recomputed hashes
  against Postgres, never checked whether MinIO's copy still matched.
  **After the fix**, it correctly reports:
  ```json
  {"valid": false, "entries_checked": N, "breaks": [{"id": <id>, "reason": "MinIO object is gone (delete marker or removed) - the current version no longer serves the original entry"}]}
  ```

## How to verify

The `/verify` output before and after is the verification. The fix itself
is in `custodian-audit-log/app/main.py`'s `verify_chain()`: for every
entry that passes the hash-chain check, it now also fetches the object
back from MinIO by its stored key and confirms the bytes still match what
`/append` originally wrote — a genuine cross-store consistency check, not
only an internal Postgres self-consistency check.

## Why this matters

This is the one scenario in this build where the "how to verify" step
changed the system, not just described it: the original `/verify`
implementation was written believing Object Lock alone made the audit
trail tamper-evident, and that belief was wrong in a specific, real way —
provable only by actually running `mc cp`/`mc rm` against a locked object
and watching them succeed. The true guarantee Object Lock provides here is
narrower but still real: the original evidence (`v1`) can never be purged,
so a determined tamperer can hide it behind new versions but can never
make it not exist. Closing the gap meant making the audit service itself
notice when the *current* version stops matching the original, rather than
assuming MinIO's own guarantee was sufficient on its own — exactly the
kind of thing this build is meant to have found and fixed for real rather
than asserted from documentation.
