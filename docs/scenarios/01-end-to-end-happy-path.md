# 01 — End-to-end happy path

**What this proves:** a real invoice can go all the way from submission to a paid ledger transaction.

## Steps

1. Submit an invoice:
   ```sh
   curl -X POST http://localhost:8000/runs -H "Content-Type: application/json" -d '{
     "invoice_id": "scenario-01-happy-path",
     "ocr_text": "OFFICE DEPOT #4471\n455 Commerce Blvd, Austin TX\nDate: 2026-08-05\nTotal: 128.50",
     "source": "manual",
     "vendor_first_seen": false,
     "vendor_payment_count": 24
   }'
   ```
   This starts the pipeline: extraction → risk scoring → approval → (maybe human review) → payment.

2. If the response shows `"task_state": "pending_human"`, a human needs to approve it:
   ```sh
   curl -X POST http://localhost:8000/runs/scenario-01-happy-path/resume \
     -H "Content-Type: application/json" \
     -d '{"decision":"approve","approver":"controller.demo"}'
   ```

## What you'll see

`task_state` ends as `"settled"`, with a real ledger `transaction_id`. The `audit_trail` in the response lists every step that ran: `guardrail_check` → `pii_scan` → `extraction` → `risk_scoring` → `approval_decision` → (`human_decision` if escalated) → `ledger_dry_run` → `settlement_hold_start` → `settlement_hold_cleared` → `ledger_commit`.

Check the money actually moved:
```sh
curl -H "Authorization: Bearer $LEDGER_API_KEY" http://localhost:8090/accounts/vendor-expense/balance
```
`vendor-expense` increased by exactly $128.50.
