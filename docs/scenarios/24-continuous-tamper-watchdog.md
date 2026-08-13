# 24 — Continuous audit-log tamper watchdog

**What this proves:** scenario 15 shows `/verify` catching a tamper *when
someone calls it*. This scenario proves the harder case — a tamper that's
fixed again before anyone ever thinks to check — still leaves a permanent,
undeletable trace, because something is checking automatically, all the
time, without being asked.

## Background — why this exists

`/verify` alone is a point-in-time check. If someone tampers with a row in
Postgres and puts it back to the exact original value before the next time
a human happens to call `/verify`, the two-stage check would show clean —
correctly, since the data really is back to its original state at the
moment it's asked. That's a real, honest gap, not a hypothetical one (it's
exactly the scenario that motivated this feature).

`custodian-audit-log` closes it with a background thread
(`_verify_watchdog_loop`, `VERIFY_INTERVAL_SECONDS`, default 30s) that runs
the same real check **on its own schedule**, and the moment it finds a *new*
break, writes that finding as a normal entry into the same tamper-proof
hash chain — `audit_log_tamper_detected`. When the break later clears
(because it was fixed, or reverted), it writes `audit_log_tamper_resolved`.
Both go through the exact same append path as every other event
(`_append_internal`), so they're just as hash-chained and MinIO-backed as
anything else in the log. Reverting the tampered *data* can't erase the
*fact that a check caught it* without also breaking the hash chain itself —
which is exactly what `/verify` is built to detect.

## Steps — real, live, on this fresh build

1. Tamper a real entry directly in Postgres — **do not call `/verify`**:
   ```sh
   docker exec -e PGPASSWORD="$PGPASS_CUSTODIAN_BACKEND" custodian-postgres \
     psql -U custodian_backend -d custodian_backend -c \
     "UPDATE audit_log_chain SET payload = payload || '{\"tampered_by\":\"scenario-24-live-test\"}'::jsonb WHERE id = 1;"
   ```

2. Wait about 35 seconds (longer than one watchdog cycle) without touching
   anything, then just look at the log:
   ```sh
   curl "http://localhost:8094/entries?limit=3"
   ```

3. Revert the tamper back to its exact original value:
   ```sh
   docker exec -e PGPASSWORD="$PGPASS_CUSTODIAN_BACKEND" custodian-postgres \
     psql -U custodian_backend -d custodian_backend -c \
     "UPDATE audit_log_chain SET payload = payload - 'tampered_by' WHERE id = 1;"
   ```

4. Wait another ~35 seconds, then check both the log and `/verify`:
   ```sh
   curl "http://localhost:8094/entries?limit=2"
   curl "http://localhost:8094/verify"
   ```

## What you'll see — real output from this exact run

Step 2 — a brand-new entry appeared **without anyone calling `/verify`**:
```json
{"id":22,"event_type":"audit_log_tamper_detected","source_service":"audit-log-watchdog",
 "payload":{"reason":"entry_hash does not match recomputed hash - payload or prev_hash was modified after the fact",
            "entry_id":1,"detected_at":"2026-08-13T11:23:45.275955+00:00"}, ...}
```

Step 4 — a second automatic entry, and the chain now reports clean:
```json
{"id":23,"event_type":"audit_log_tamper_resolved","source_service":"audit-log-watchdog",
 "payload":{"entry_id":1,"resolved_at":"2026-08-13T11:24:46.003050+00:00"}, ...}
```
```json
{"valid":true,"entries_checked":23,"breaks":[]}
```

Read that last line carefully: `/verify` genuinely says everything is valid
right now — because it is, the tamper really was reverted. But entries `#22`
and `#23` are permanently sitting in the log, forever proving that a tamper
happened and was caught, even though nothing about the *current* state shows
it. That's the actual "memory" this feature adds.

## What this actually teaches

A tamper-proof log that only checks itself when asked is only as strong as
the diligence of whoever remembers to ask. This shows the difference between
"tamper-evident" (proves it if you look) and "tamper-evident with memory"
(proves it happened even if you never looked while it was broken). The fix
here isn't a stronger lock on the data — it's a second, independent process
that keeps looking on its own and writes down what it sees, using the same
guarantees as everything else it's watching.
