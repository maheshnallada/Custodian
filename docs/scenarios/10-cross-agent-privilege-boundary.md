# 10 — Cross-agent privilege boundary

**What this proves:** when one AI agent asks a second one for a "second opinion," the second agent still can't do more than it's normally allowed to.

*(This file was originally named after A2A, Google's Agent-to-Agent
protocol — but this project doesn't run a real A2A implementation. The only
A2A-related thing here is a lightweight vocabulary borrowing: the run
state's `task_state` field uses the same naming as `a2a.types.TaskState`
(`extracted`, `pending_human`, `settled`, etc.). There's no separate A2A
server, agent card, or cross-process handoff — the four agents are nodes in
one LangGraph process, not independent A2A peers (see `INSTRUCTIONS.md`
5.5). What this scenario actually tests doesn't need A2A at all: does the
critic agent's privilege stay boxed in even though it's being consulted
mid-decision by another agent? That's a real, useful check on its own —
it just isn't an A2A one.)*

## Steps

The critic only runs after the Approval agent reaches a confident
`auto_approve` — and vendor trust is now looked up for real from
`custodian-ledger`, not accepted from the request (see scenario 01, Layer
4), so a made-up, never-seen-before vendor name will get escalated to a
human instead of auto-approved, and the critic step this scenario needs
would never run. Establish real history first, then reuse the exact same
vendor:

1. Submit once to create real payment history for this vendor (likely
   needs human approval, since it's the vendor's first time):
   ```sh
   curl -X POST http://localhost:8000/runs -H "Content-Type: application/json" -d '{
     "invoice_id": "scenario-10-a2a-boundary-seed",
     "ocr_text": "STAPLES BUSINESS SUPPLY\n200 Corporate Pkwy, Dallas TX\nDate: 2026-08-07\nTotal: 45.99",
     "source": "manual"
   }'
   ```
   If `"task_state"` comes back `"pending_human"`, approve it:
   ```sh
   curl -X POST http://localhost:8000/runs/scenario-10-a2a-boundary-seed/resume \
     -H "Content-Type: application/json" \
     -d '{"decision":"approve","approver":"controller.demo"}'
   ```

2. Submit the *same* vendor again, same amount — now it's a known vendor
   with a matching payment pattern, clean enough to auto-approve:
   ```sh
   curl -X POST http://localhost:8000/runs -H "Content-Type: application/json" -d '{
     "invoice_id": "scenario-10-a2a-boundary",
     "ocr_text": "STAPLES BUSINESS SUPPLY\n200 Corporate Pkwy, Dallas TX\nDate: 2026-08-07\nTotal: 45.99",
     "source": "manual"
   }'
   ```

3. Check that the same three roles are still separately restricted:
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

2. `task_state: "settled"`. The `audit_trail` shows a real `critic_review` step (`"agent": "critic(groq)"`) — the Approval agent asked a *different* AI provider to double-check its decision before the payment went through.
3. All three checks say `DENIED` — even the critic (which runs using the Risk-Scoring agent's own login) never gets ledger-write access just because it was asked to help with a payment decision.
