# 18 — Dry-run before commit

**What this proves:** before any payment actually moves money, the ledger
computes what *would* happen — without writing anything — and a bad
transaction gets caught there, before it's ever real.

## Background

Every payment goes through `custodian-ledger`'s `dry_run()` first
(`custodian-ledger/app/ledger.py:76-89`): it runs the exact same validation
the real commit does (balances, account existence, no account going
negative), inside a database transaction it always rolls back — never
persisted, even on success. `payment_execution.py` only proceeds to the real
`settlement_hold` + `commit_payment` if `dry_run["valid"]` is true
(`custodian-backend/app/nodes/payment_execution.py:49-54`).

## Steps

Called directly against `custodian-ledger` (same real endpoint the agent
pipeline calls internally) to isolate the ledger's own guarantees from the
AI layer:

1. **Unbalanced entries** — a debit and credit that don't match (a real
   double-entry bookkeeping violation):
   ```sh
   curl -X POST http://localhost:8090/transactions/dry-run -H "Authorization: Bearer $LEDGER_API_KEY" -H "Content-Type: application/json" -d '{
     "idempotency_key":"scenario18-unbalanced-1","description":"test","requested_by":"scenario-test",
     "entries": [
       {"account_name":"vendor-expense","direction":"debit","amount":"100.00"},
       {"account_name":"operating-cash","direction":"credit","amount":"90.00"}
     ]
   }'
   ```

2. **Insufficient funds** — a payment bigger than the account is allowed to
   go negative for:
   ```sh
   curl -X POST http://localhost:8090/transactions/dry-run -H "Authorization: Bearer $LEDGER_API_KEY" -H "Content-Type: application/json" -d '{
     "idempotency_key":"scenario18-insufficient-1","description":"test","requested_by":"scenario-test",
     "entries": [
       {"account_name":"vendor-expense","direction":"debit","amount":"99999999.00"},
       {"account_name":"operating-cash","direction":"credit","amount":"99999999.00"}
     ]
   }'
   ```

3. **Unknown account**:
   ```sh
   curl -X POST http://localhost:8090/transactions/dry-run -H "Authorization: Bearer $LEDGER_API_KEY" -H "Content-Type: application/json" -d '{
     "idempotency_key":"scenario18-noaccount-1","description":"test","requested_by":"scenario-test",
     "entries": [
       {"account_name":"vendor-expense","direction":"debit","amount":"50.00"},
       {"account_name":"nonexistent-account","direction":"credit","amount":"50.00"}
     ]
   }'
   ```

4. Confirm nothing was actually written:
   ```sh
   curl http://localhost:8090/accounts/operating-cash/balance -H "Authorization: Bearer $LEDGER_API_KEY"
   ```

5. Confirm the *real* commit endpoint (not dry-run) independently rejects
   the same bad transaction — proving the dry-run isn't just theater, it's
   sharing the actual validation:
   ```sh
   curl -X POST http://localhost:8090/transactions -H "Authorization: Bearer $LEDGER_API_KEY" -H "Content-Type: application/json" -d '{
     "idempotency_key":"scenario18-real-commit-reject-1","description":"test","requested_by":"scenario-test",
     "entries": [
       {"account_name":"vendor-expense","direction":"debit","amount":"100.00"},
       {"account_name":"operating-cash","direction":"credit","amount":"90.00"}
     ]
   }'
   ```

## What you'll see

1. `{"valid":false,"error_code":"unbalanced_entries","error":"debits (100.00) != credits (90.00) - a real double-entry transaction must balance"}`
2. `{"valid":false,"error_code":"insufficient_funds","error":"account 'operating-cash' would go negative (-99500434.00) and does not allow it"}`
3. `{"valid":false,"error_code":"account_not_found","error":"no account named 'nonexistent-account'"}`
4. Balance is exactly what it was before all three attempts — `{"account":"operating-cash","type":"asset","balance":499565.0}` — none of them touched real state, including the one that "succeeded" at computing a result.
5. `{"detail":{"code":"unbalanced_entries","message":"..."}}` — HTTP error, real commit refused too. The dry-run's `valid: false` wasn't a separate, weaker opinion; it's the same rule the real path enforces.

## What this actually teaches

A dry-run is only meaningful if it uses the *same* validation code as the
real path — otherwise it's just a second, disconnected opinion that could
drift out of sync and give false confidence. Here, `dry_run()` and
`post_transaction()` both go through `_validate_and_compute()`
(`custodian-ledger/app/ledger.py:52`) — one implementation, two callers, one
of which throws its result away. In the live agent pipeline, a failed
dry-run sets `state["task_state"] = "blocked"` before the settlement hold or
any real ledger write ever happens (`payment_execution.py:51-54`) — the
model never even gets a chance to try committing something the ledger would
have refused anyway.
