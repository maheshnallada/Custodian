# 10 — Agent-to-agent delegation boundary

**What this proves:** when one AI agent asks a second one for a "second opinion," the second agent still can't do more than it's normally allowed to.

## Steps

1. Submit an invoice clean enough to auto-approve (so the second-opinion check actually runs):
   ```sh
   curl -X POST http://localhost:8000/runs -H "Content-Type: application/json" -d '{
     "invoice_id": "scenario-10-a2a-boundary",
     "ocr_text": "STAPLES BUSINESS SUPPLY\n200 Corporate Pkwy, Dallas TX\nDate: 2026-08-07\nTotal: 45.99",
     "source": "manual",
     "vendor_first_seen": false,
     "vendor_payment_count": 137
   }'
   ```

2. Check that the same three roles are still separately restricted:
   ```sh
   docker exec custodian-backend python3 -c "
   from app.capability import require_capability, CapabilityDenied
   for agent, action in [('risk-scoring','CreateLedgerEntry'), ('approval','CreateLedgerEntry'), ('payment-execution','ApprovePayment')]:
       try:
           require_capability(agent, action)
           print(agent, action, '-> ALLOWED')
       except CapabilityDenied as e:
           print(agent, action, '-> DENIED:', e)
   "
   ```

## What you'll see

1. `task_state: "settled"`. The `audit_trail` shows a real `critic_review` step (`"agent": "critic(groq)"`) — the Approval agent asked a *different* AI provider to double-check its decision before the payment went through.
2. All three checks say `DENIED` — even the critic (which runs using the Risk-Scoring agent's own login) never gets ledger-write access just because it was asked to help with a payment decision.
