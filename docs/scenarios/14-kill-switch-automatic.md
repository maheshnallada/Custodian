# 14 — Kill switch: automatic triggers

**What this proves:** the kill switch also trips itself, with no human involved, when something looks wrong.

## Trigger A — a vendor that should never be touched

```sh
curl -X POST http://localhost:8091/authorize -H "Content-Type: application/json" -d '{
  "principal": {"type":"Agent","id":"payment-execution","attrs":{"trustTier":"write-ledger"}},
  "action": "CreateLedgerEntry",
  "resource": {"type":"Payment","id":"canary-test-1","attrs":{"amount":10,"vendorFirstSeen":true,"vendor":"CANARY-DO-NOT-USE","approvalCount":0}},
  "context": {}
}'
sleep 15
curl http://localhost:8095/status
```
`CANARY-DO-NOT-USE` is a trap vendor name no real invoice should ever contain. Touching it trips the switch fleet-wide, automatically, within about 10-15 seconds.

## Trigger B — one agent getting denied over and over

```sh
for i in 1 2 3 4 5; do
curl -X POST http://localhost:8091/authorize -H "Content-Type: application/json" -d '{
  "principal": {"type":"Agent","id":"denial-test-agent","attrs":{"trustTier":"read-and-flag"}},
  "action": "CreateLedgerEntry",
  "resource": {"type":"Payment","id":"denial-'"$i"'","attrs":{"amount":999999,"vendorFirstSeen":true,"vendor":"unknown-shell-co","approvalCount":0}},
  "context": {}
}'
done
curl http://localhost:8095/status
```
5 denials in a row for the same agent → that one agent gets automatically paused.

## What you'll see

Trigger A: `"global_stop": true` after the wait.
Trigger B: `"paused_agents": ["denial-test-agent"]`.

Reset afterward:
```sh
curl -X POST http://localhost:8095/kill-switch/reset -H "Content-Type: application/json" -d '{"scope":"global","target":"*","reset_by":"cleanup"}'
```

A third real trigger exists (missed heartbeat — an agent going silent mid-task) but is harder to demo with a single command since it needs an agent to actually stop responding.
