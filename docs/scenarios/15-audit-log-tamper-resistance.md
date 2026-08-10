# 15 — Audit log tamper resistance

**What this proves:** the audit log detects it if someone tries to secretly edit or delete a past entry.

## Steps

1. Check the chain is currently valid:
   ```sh
   curl http://localhost:8094/verify
   ```

2. Try to tamper with a real locked entry directly in storage:
   ```sh
   mc alias set local http://localhost:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"
   KEY=$(mc ls local/custodian-audit-log | head -1 | awk '{print $NF}')
   mc retention info "local/custodian-audit-log/$KEY"
   echo "TAMPERED" | mc pipe "local/custodian-audit-log/$KEY"
   mc rm "local/custodian-audit-log/$KEY"
   ```

3. Check the chain again:
   ```sh
   curl http://localhost:8094/verify
   ```

## What you'll see

Step 1: `{"valid": true, ...}`.

Step 2: the retention check shows it's really locked (`Mode: COMPLIANCE`) — but the overwrite and delete *commands themselves* still complete. That's expected: the storage system prevents the original file from ever being erased, but it doesn't stop someone from stacking a new version on top of it.

Step 3: `{"valid": false, "breaks": [{"id": 1, "reason": "MinIO object is gone (delete marker or removed) ..."}]}` — the audit log's own check catches exactly this, because it double-checks the real file content matches what was originally written, not just that a file with that name still exists.
