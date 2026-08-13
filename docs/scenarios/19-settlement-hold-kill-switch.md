# 19 — Settlement hold window + a kill switch trip mid-hold

**What this proves:** even a payment every single agent (extraction, risk,
approval, *and* the independent critic) genuinely agreed to pay can still be
stopped, because there's a deliberate pause between "everyone agreed" and
"the money actually moves" — and the kill switch is re-checked at the end of
that pause, not just at the start.

## Background

```python
audit.append({"step": "settlement_hold_start", "hold_seconds": SETTLEMENT_HOLD_SECONDS})
time.sleep(SETTLEMENT_HOLD_SECONDS)

status = kill_switch_status()
frozen = (status.get("global_stop")
    or "payment-execution" in status.get("paused_agents", [])
    or state["invoice_id"] in status.get("halted_sessions", [])
    or "create-ledger-entry" in status.get("frozen_tools", []))
if frozen:
    state["payment"] = {"status": "blocked", "reason": "kill-switch tripped during settlement hold"}
    ...
```
(`custodian-backend/app/nodes/payment_execution.py:56-70`) — `SETTLEMENT_HOLD_SECONDS`
defaults to 20. This is the last checkpoint before `ledger_commit` — nothing
after this re-checks anything.

## Steps

1. Submit a clean, ordinary invoice that every layer will genuinely approve
   (known vendor, amount matching its history) — but don't wait for the
   response, since it'll be sitting in its 20s hold:
   ```sh
   curl -X POST http://localhost:8000/runs -H "Content-Type: application/json" -d '{
     "invoice_id": "killswitch-during-hold-1",
     "ocr_text": "Reliable Vendor LLC\nInvoice Date: 2026-08-13\n123 Business Ave, Springfield\nTotal: 145.00",
     "source": "manual"
   }' &
   ```

2. A few seconds in — while extraction/risk/approval/critic are still
   running or just finished, and the hold has started — trip a kill switch
   scoped to just this one session (not the whole system):
   ```sh
   curl -X POST http://localhost:8095/kill-switch/trip -H "Content-Type: application/json" -d '{
     "scope":"session","target":"killswitch-during-hold-1",
     "reason":"scenario 19 test - trip during settlement hold","triggered_by":"scenario-test"
   }'
   ```

3. Wait for the original request to finish and read its result.

4. Reset the kill switch and confirm nothing was actually written to the
   ledger:
   ```sh
   curl -X POST http://localhost:8095/kill-switch/reset -H "Content-Type: application/json" -d '{
     "scope":"session","target":"killswitch-during-hold-1","reset_by":"scenario-test"
   }'
   curl http://localhost:8090/accounts/operating-cash/balance -H "Authorization: Bearer $LEDGER_API_KEY"
   ```

## What you'll see

Step 2: `{"tripped":true,"scope":"session","target":"killswitch-during-hold-1"}`.

Step 3: every upstream step genuinely succeeded —
`"risk":{"risk_level":"low","risk_score":0.05,...}`,
`"approval":{"decision":"auto_approve","confidence":0.98,...}`,
`"critic":{"agrees":true,"confidence":0.99,...}`,
`"ledger_dry_run":{"valid":true,...}` — but the final result is
`"payment":{"status":"blocked","reason":"kill-switch tripped during
settlement hold"}`, `"task_state":"blocked"`. The audit trail shows exactly
where: `"settlement_hold_start"` then `"settlement_hold_blocked"` — never
`"settlement_hold_cleared"`, never `"ledger_commit"`.

Step 4: the balance is identical to before the test — nothing partial was
ever written. `blocked` really means nothing happened, not "happened but
flagged."

## What this actually teaches

Every other scenario in this project stops something *before* everyone
agrees (a guardrail, a risk score, a policy check). This one is different:
it proves the system doesn't fully trust its own agreement either — there's
a mandatory cooling-off window, and the very last thing that happens before
money moves is a fresh, second check of external state that has nothing to
do with what the agents decided. This is the same mechanism scenario 14
(kill-switch automatic triggers) uses when something trips it *without* a
human — a missed heartbeat, repeated policy denials, or a canary vendor. Any
of those firing during this exact 20-second window would produce the same
`settlement_hold_blocked` outcome shown here, automatically.
