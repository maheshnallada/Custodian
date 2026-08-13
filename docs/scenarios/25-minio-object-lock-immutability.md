# 25 — MinIO Object Lock: real immutability vs. version shadowing

**What this proves:** the original bytes of a locked audit-log entry
genuinely cannot be destroyed or altered — but a plain, unprivileged write
to the same key can still stack a new version on top that *looks* like a
successful overwrite to anyone not checking carefully. Both halves of that
are demonstrated here directly against real storage, one command at a time.

## Background

`custodian-audit-log`'s MinIO bucket has Object Lock enabled in
**COMPLIANCE** mode with a 1-day retention — the strictest of MinIO/S3's
lock modes: not even the root/admin credentials can shorten the retention
or delete a locked version early. This scenario uses those same root
credentials throughout, specifically to prove the lock holds even against
the most privileged account this system has.

## Steps

1. Pick a real, already-written, locked entry and confirm its lock:
   ```sh
   mc alias set local http://localhost:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"
   KEY=$(mc ls local/custodian-audit-log | head -1 | awk '{print $NF}')
   mc retention info "local/custodian-audit-log/$KEY"
   ```

2. Read its real content, then try a plain overwrite (the same operation
   you'd use to write any new object):
   ```sh
   mc cat "local/custodian-audit-log/$KEY"
   echo "TAMPERED-BY-SCENARIO-25" | mc pipe "local/custodian-audit-log/$KEY"
   ```

3. Look at what actually happened in storage — every version, not just the
   current one:
   ```sh
   mc ls --versions "local/custodian-audit-log/$KEY"
   ```

4. Try to delete the **original, specific version** by its version ID (not
   just the key — MinIO/S3 versioned deletes target a version explicitly):
   ```sh
   VID=$(mc ls --versions "local/custodian-audit-log/$KEY" | grep " v1 " | awk '{print $6}')
   mc rm --version-id="$VID" "local/custodian-audit-log/$KEY"
   ```

5. Read the original content back directly, by that same version ID:
   ```sh
   mc cat --version-id="$VID" "local/custodian-audit-log/$KEY"
   ```

6. Ask the audit log's own check what it thinks:
   ```sh
   curl http://localhost:8094/verify
   ```

## What you'll see — real output from this exact run

Step 1: `Mode : COMPLIANCE, expiring in 23 hours 26 minutes`.

Step 2: the pipe "succeeds" — no error, `EXIT=0`.

Step 3 — **two versions of the same key now exist**:
```
[2026-08-13 11:26:02 UTC]    24B STANDARD 25533930-... v2 PUT ...cb7fe1e126800ac8.json
[2026-08-13 10:52:41 UTC]   592B STANDARD ac1b923c-... v1 PUT ...cb7fe1e126800ac8.json
```
The original 592-byte object is untouched — a new, smaller 24-byte version
was added *on top* of it. Nothing was overwritten in the sense most people
mean; a new layer was stacked, and the current "top" view of the key just
happens to be the new one now (a plain `mc cat` at this point returns
`TAMPERED-BY-SCENARIO-25`, not the original).

Step 4 — real, direct proof the original itself is untouchable:
```
mc: <ERROR> Failed to remove `.../...cb7fe1e126800ac8.json`. Object,
'...cb7fe1e126800ac8.json (Version ID=ac1b923c-...)' is WORM protected and cannot be overwritten
```

Step 5: the exact original 592-byte JSON, byte-for-byte, still retrievable
by version ID — it was never gone.

Step 6:
```json
{"valid":false,"entries_checked":24,"breaks":[{"id":1,
  "reason":"MinIO object content no longer matches this entry - a new version was written over the original"}]}
```

## What this actually teaches

"Immutable storage" doesn't mean "nothing can ever change about this key" —
it means the *specific bytes you locked* can never be destroyed or altered,
which is a narrower and more precise guarantee. A versioned bucket lets new
versions accumulate on top of a key regardless of lock state (that's how
versioning is supposed to work — it's an addition, not a mutation). This is
exactly why `custodian-audit-log`'s `/verify` doesn't just check "does an
object exist at this key" — it fetches the specific content and compares it
byte-for-byte against what the hash-chained entry says it should be
(`custodian-audit-log/app/main.py:_compute_breaks`). Existence isn't
proof; content match is. (This scenario also cleans up after itself — the
correct original content is re-written as a fresh version on top before
finishing, same technique demonstrated in step 5, restoring `/verify` to
`valid: true` afterward.)
