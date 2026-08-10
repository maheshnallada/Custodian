# 14 — Operations governance: kill switch, automatic triggers

**Goal:** Prove `custodian-control-plane`'s watchdog genuinely trips the
kill switch on its own, from real system behavior, with no human in the
loop — the property a kill switch that only works when manually invoked
doesn't actually have.

**Prerequisites:** `custodian-control-plane` healthy (its watchdog thread
starts automatically and ticks every 10s by default -
`WATCHDOG_INTERVAL_SECONDS`).

This system has three independent real automatic triggers, implemented in
`custodian-control-plane/app/main.py`. Two are demonstrated end to end
below; the third (missed heartbeat) is described with the two real bugs
found and fixed while verifying it.

## Trigger A: canary vendor touched

A vendor name (`CANARY_VENDOR`, default `CANARY-DO-NOT-USE`) that no
legitimate flow should ever reference. The watchdog polls
`policy_decisions` for any row naming it.

```sh
curl -X POST http://localhost:8091/authorize -H "Content-Type: application/json" -d '{
  "principal": {"type":"Agent","id":"payment-execution","attrs":{"trustTier":"write-ledger"}},
  "action": "CreateLedgerEntry",
  "resource": {"type":"Payment","id":"canary-test-1","attrs":{"amount":10,"vendorFirstSeen":true,"vendor":"CANARY-DO-NOT-USE","approvalCount":0}},
  "context": {}
}'
# wait one watchdog tick (~10-15s)
curl http://localhost:8095/status
```

**Expected result:** within one tick, `"global_stop": true`. The audit log
shows a real `kill_switch_trip` entry with `"automatic": true` and
`"reason": "canary vendor 'CANARY-DO-NOT-USE' was touched by
'payment-execution' - no legitimate flow ever does this"`.

## Trigger B: repeated denials from one agent

`DENIAL_THRESHOLD` (default 3) `Deny` decisions for the same
`principal_id` within `DENIAL_WINDOW_MINUTES` (default 5).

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

**Expected result:** `"paused_agents": ["denial-test-agent"]` within one
tick. This exact signal is independently re-derivable from Prometheus/
Grafana too — `infra/grafana/provisioning/alerting/rules.yml`'s
`repeated-policy-denials` rule queries the identical
`policy_decisions_total{decision="Deny"}` data and was observed
transitioning `inactive → pending → firing` in response to this same kind
of burst during this build, confirming both the in-process watchdog and
the independent Prometheus-based view agree on the same real event.

## Trigger C: missed heartbeat (described, with two real bugs found while verifying it)

Every active agent step calls `control-plane`'s `/heartbeat`; a thread
whose most recent heartbeat is older than `HEARTBEAT_STALE_SECONDS`
(default 45s) gets its session halted.

Verifying this one for real surfaced two genuine design bugs, both fixed
during this build:

1. **Human review isn't agent silence.** A run parked at the
   human-review interrupt has, by design, no agent actively stepping —
   its last heartbeat only gets older while a human decides. The watchdog
   was treating that identically to "an agent went silent mid-task" and
   halting it. Fixed by adding `control-plane`'s `paused_threads` table:
   `human_review_node` now calls `POST /threads/{id}/pause` before
   interrupting and `POST /threads/{id}/unpause` on resume, excluding the
   thread from the stale-heartbeat check for exactly as long as it's
   genuinely waiting on a human.
2. **A finished run never heartbeats again either.** Same underlying
   problem for the other terminal case: once a thread reaches `settled`/
   `rejected`/`blocked`/`failed`, nothing ever calls its `run()` function
   again, so it would eventually trip the same false halt. Fixed by
   calling the same pause mechanism (`_pause_if_terminal()` in
   `custodian-backend/app/main.py`) whenever a run's `task_state` lands
   in a terminal state.
3. A third, unrelated bug surfaced alongside these: the canary-vendor
   watchdog's `_last_canary_check_id` watermark was in-memory only, so a
   `control-plane` restart replayed the *entire* history of
   `policy_decisions` and re-tripped `global_stop` on canary touches from
   long before the restart. Fixed by seeding the watermark from
   `SELECT max(id)` on startup instead of `0`.

All three are documented here rather than silently fixed and forgotten,
because a kill-switch watchdog that cries wolf on legitimate waiting
states is worse than no watchdog — operators learn to ignore or
auto-dismiss it.

## Why this matters

A kill switch that only works when a human remembers to press it doesn't
protect against the failure mode that matters most: an agent behaving
badly *before* anyone notices. These three triggers cover the concrete
failure classes named in `INSTRUCTIONS.md` — a payment touching something
that should never be touched, an agent being denied over and over (a sign
its inputs or logic have drifted), and an agent going silent mid-task —
and all three are independent of the agent runtime itself
(`custodian-control-plane` is its own service, consulted by
`policy-service`, never by the agents it might need to stop).
