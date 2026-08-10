# 10 — Agent runtime governance: A2A delegation stays inside the policy boundary

**Goal:** Prove that when the Approval agent delegates a second opinion to
another agent (a real dual-agent critic check, using a different LLM
provider, before any high-trust action executes), the delegated agent
never inherits privilege it wasn't independently granted — delegation
doesn't escalate trust.

**Prerequisites:** `custodian-backend` healthy.

## Steps

1. Submit an invoice clean enough to reach real auto-approval (no human
   escalation), so the critic hand-off actually executes:
   ```sh
   curl -X POST http://localhost:8000/runs -H "Content-Type: application/json" -d '{
     "invoice_id": "scenario-10-a2a-boundary",
     "ocr_text": "STAPLES BUSINESS SUPPLY\n200 Corporate Pkwy, Dallas TX\nDate: 2026-08-07\nTotal: 45.99",
     "source": "manual",
     "vendor_first_seen": false,
     "vendor_payment_count": 137
   }'
   ```
2. Inspect the audit trail for the `critic_review` step and its `agent`
   label.
3. Independently confirm the capability boundary each agent in the chain
   is bound to, regardless of who invoked whom:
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

## Expected result

1. `task_state: "settled"` — a real low-risk score (0.12, `vendor_payment_count: 137`
   genuinely dropped the risk assessment) let this one clear auto-approval.
2. A real `critic_review` step, `"agent": "critic(groq)"`, result
   `{"agrees": true, "concerns": [], "confidence": 0.99}` —
   `custodian-backend/app/nodes/approval.py` runs this using
   `get_client("risk-scoring")`: the critic is deliberately invoked through
   the **Risk-Scoring agent's own scoped LiteLLM virtual key**, not
   Approval's, and on Groq rather than the OpenAI route Approval itself
   just used — a genuinely different provider forms the second opinion,
   not the same model re-asked.
3. All three checks return `DENIED` — even though the critic ran *inside*
   Approval's turn and effectively contributed to a payment being
   approved, neither the critic (bound to Risk-Scoring's manifest) nor
   Approval itself ever gains `CreateLedgerEntry`, and Payment-Execution
   (which does have `CreateLedgerEntry`) never gains `ApprovePayment`.

## How to verify

The three command outputs above. The delegation itself is also visible
directly in code: `custodian-backend/app/nodes/approval.py`'s
`critic_client = get_client("risk-scoring")` line is the one place this
hand-off happens — it's a one-line, auditable fact about which identity's
credentials the critic call runs under.

## Why this matters

A2A delegation is a real privilege-escalation surface: if a high-trust
agent could delegate a sub-task to a lower-trust agent and have that
delegate's output treated as if the high-trust agent produced it directly,
delegation becomes a laundering path around the capability boundary. Here
that can't happen structurally — the critic call is authenticated as
Risk-Scoring, not Approval, so anything it did that exceeded Risk-Scoring's
own manifest would be denied on its own merits, independent of who asked
it to run. Payment-Execution and Approval's separation (create vs.
approve) is the same principle applied to the two agents that jointly make
a payment happen: neither one alone holds both capabilities, so
compromising either one in isolation isn't enough to move money
unsupervised.
