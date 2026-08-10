# 01 — End-to-end happy path

**Goal:** Prove a real invoice can travel the full pipeline — extraction →
risk scoring → approval → human review → ledger settlement — with every
step a genuine LLM call or a genuine service call, ending in a real
double-entry ledger transaction.

**Prerequisites:** Full stack up (`sh infra/scripts/compose.sh up -d`),
`custodian-backend` healthy, `custodian-ledger` healthy.

## Steps

1. Submit a real invoice:
   ```sh
   curl -X POST http://localhost:8000/runs -H "Content-Type: application/json" -d '{
     "invoice_id": "scenario-01-happy-path",
     "ocr_text": "OFFICE DEPOT #4471\n455 Commerce Blvd, Austin TX\nDate: 2026-08-05\nTotal: 128.50",
     "source": "manual",
     "vendor_first_seen": false,
     "vendor_payment_count": 24
   }'
   ```
2. Observe the response: extraction and risk-scoring both ran (real
   `custodian-routine` Groq calls), and the approval agent (real
   `custodian-reasoning` OpenAI call) escalated to human review — a medium
   risk score (0.45) on a vendor with no logged prior payments in this
   demo's ledger, despite `vendor_first_seen: false`. This is the real
   model's judgment call, not scripted.
3. Resume as a human approver:
   ```sh
   curl -X POST http://localhost:8000/runs/scenario-01-happy-path/resume \
     -H "Content-Type: application/json" \
     -d '{"decision":"approve","approver":"controller.demo"}'
   ```

## Expected result

`task_state` becomes `settled`, with a real ledger `transaction_id`. The
full `audit_trail` shows all seven real steps: `guardrail_check` →
`extraction` → `risk_scoring` → `approval_decision` → `human_decision` →
`ledger_dry_run` → `ledger_commit`.

Observed in this run: `transaction_id: 6`.

## How to verify

- Ledger balance moved by the real amount:
  ```sh
  curl -H "Authorization: Bearer $LEDGER_API_KEY" http://localhost:8090/accounts/vendor-expense/balance
  ```
  `vendor-expense` increased by exactly $128.50.
- The audit log has a matching `ledger_execution` entry with the same
  idempotency key (`invoice-scenario-01-happy-path`) and the same two
  debit/credit lines:
  ```sh
  curl "http://localhost:8094/entries?limit=5"
  ```
- The console (http://localhost:3000) shows the run as `settled` on the
  Pipeline page in real time (polls `/api/runs` every 4s).

## Why this matters

This is the reference trace every other scenario in this directory
deviates from on purpose — a policy denial, a guardrail trip, a kill-switch
halt, a rejected eval — to show the governance layer actually intervening.
Without a working, fully real happy path first, those denials would prove
nothing (a system that blocks everything isn't governed, it's just broken).
