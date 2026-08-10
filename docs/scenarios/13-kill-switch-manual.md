# 13 — Operations governance: kill switch, manual trip

**Goal:** Prove an operator can manually trip the fleet-wide kill switch
and have it genuinely override what Cedar policy would otherwise allow —
not a separate, weaker check, but one `policy-service` consults on every
single authorization call.

**Prerequisites:** `custodian-control-plane` and `custodian-policy-service`
healthy.

## Steps

1. Confirm a call Cedar itself allows:
   ```sh
   curl -X POST http://localhost:8091/authorize -H "Content-Type: application/json" -d '{
     "principal": {"type":"Agent","id":"approval","attrs":{"trustTier":"read-and-flag"}},
     "action": "ApprovePayment",
     "resource": {"type":"Payment","id":"kill-switch-test-1","attrs":{"amount":100,"vendorFirstSeen":false,"vendor":"acme-corp","approvalCount":0}},
     "context": {}
   }'
   ```
2. Trip the global kill switch:
   ```sh
   curl -X POST http://localhost:8095/kill-switch/trip -H "Content-Type: application/json" -d '{
     "scope":"global","target":"*","reason":"manual verification test","triggered_by":"manual-test"
   }'
   ```
3. Repeat the identical call from step 1.
4. Reset:
   ```sh
   curl -X POST http://localhost:8095/kill-switch/reset -H "Content-Type: application/json" -d '{
     "scope":"global","target":"*","reset_by":"manual-test"
   }'
   ```

## Expected result

- Step 1: `"decision":"Allow"` — Cedar's `policy2` genuinely permits this.
- Step 3, same call, after the trip: `"decision":"Deny"`,
  `"cedar_decision":"Allow"`, `"temporal_denial_reason":"global kill-switch
  is tripped"` — Cedar's own verdict is unchanged (still `Allow`), but the
  kill-switch check that runs after it overrides the final decision.
- `GET http://localhost:8095/status` shows `"global_stop": true` between
  steps 2 and 4.

## How to verify

Every trip and reset is itself a real audit-log entry
(`event_type: kill_switch_trip` / `kill_switch_reset`), hash-chained like
every other event:
```sh
curl "http://localhost:8094/entries?limit=5"
```
Look for `"automatic": false` on the trip entry — this distinguishes a
human-triggered trip from the automatic ones in scenario 14.

## Why this matters

`custodian-policy-service/app/main.py`'s `_kill_switch_denial()` runs
*after* Cedar's own decision on every single `/authorize` call — the kill
switch isn't a separate code path an agent could route around, it's a
strictly-more-restrictive final check layered on top of whatever Cedar
would otherwise allow. `cedar_decision` staying `Allow` in the response
while the overall `decision` flips to `Deny` is the proof that these are
two independent, composable layers, not one replacing the other.
