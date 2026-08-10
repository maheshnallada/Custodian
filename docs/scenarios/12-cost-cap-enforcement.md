# 12 — Model governance: cost-cap and model-scope enforcement

**Goal:** Prove each agent's LiteLLM virtual key genuinely enforces two
independent real limits: which models it may call, and how much it may
spend — both real LiteLLM-side checks, not something `custodian-backend`
has to self-police.

**Prerequisites:** `custodian-litellm` healthy, per-agent virtual keys
provisioned (`infra/scripts/provision-litellm-keys.py`).

## Steps — model scoping

The Extraction agent's key is scoped to `custodian-routine` and
`custodian-guardrail` only (it never needs the reasoning-tier model).
Attempt to use it for `custodian-reasoning` anyway:

```sh
curl -X POST http://localhost:4000/chat/completions \
  -H "Authorization: Bearer $LITELLM_KEY_AGENT_EXTRACTION" -H "Content-Type: application/json" \
  -d '{"model":"custodian-reasoning","messages":[{"role":"user","content":"hi"}],"max_tokens":5}'
```

## Steps — budget cap

Check the real accumulated spend on this key, then temporarily lower its
`max_budget` below that real number (the same admin call an operator would
use to *raise* a cap, used here in reverse to force the boundary without
waiting for real spend to organically cross a $2.00 cap):

```sh
curl -H "Authorization: Bearer $LITELLM_MASTER_KEY" "http://localhost:4000/key/info?key=$LITELLM_KEY_AGENT_EXTRACTION"

curl -X POST http://localhost:4000/key/update -H "Authorization: Bearer $LITELLM_MASTER_KEY" -H "Content-Type: application/json" \
  -d "{\"key\": \"$LITELLM_KEY_AGENT_EXTRACTION\", \"max_budget\": 0.10}"

curl -X POST http://localhost:4000/chat/completions \
  -H "Authorization: Bearer $LITELLM_KEY_AGENT_EXTRACTION" -H "Content-Type: application/json" \
  -d '{"model":"custodian-routine","messages":[{"role":"user","content":"hi"}],"max_tokens":5}'

# restore
curl -X POST http://localhost:4000/key/update -H "Authorization: Bearer $LITELLM_MASTER_KEY" -H "Content-Type: application/json" \
  -d "{\"key\": \"$LITELLM_KEY_AGENT_EXTRACTION\", \"max_budget\": 2.0}"
```

## Expected result

- **Model scoping:** `HTTP 403`,
  `"key_model_access_denied" ... "This key can only access
  models=['custodian-routine', 'custodian-guardrail']. Tried to access
  custodian-reasoning"`.
- **Budget cap:** with real accumulated spend of `$0.3688` on this key
  (from every real invoice run in this session's other scenarios) and
  `max_budget` lowered to `$0.10`, the next real call returns `HTTP 429`,
  `"budget_exceeded" ... "Current cost: 0.36884914199999996, Max budget:
  0.1"` — a real number LiteLLM computed from real completions, checked
  against a real configured ceiling.
- After restoring `max_budget` to `2.0`, a normal call succeeds again
  (`HTTP 200`) — the cap is a live, adjustable gate, not a one-time
  rejection.

## How to verify

The HTTP status codes and error bodies above are the verification — real
responses from the real LiteLLM proxy every agent in this system routes
every LLM call through (`custodian-backend/app/llm_clients.py`: no agent
code holds a raw provider SDK or API key, only its own LiteLLM virtual
key).

## Why this matters

A cost-anomaly kill-switch signal (the Grafana alert in
`infra/grafana/provisioning/alerting/rules.yml`, `llm-cost-anomaly`) is
only meaningful if spend can't blow through a cap between alert
evaluations. LiteLLM enforces the budget at the point of the call itself,
synchronously, per-request — not as an out-of-band monitor that notices
after the fact. Model-scoping is the companion control: even an agent with
budget to spare can't reach for a more expensive or more capable model
than its role was provisioned for, which is what stops a compromised
low-trust agent (Extraction, which only ever handles untrusted OCR text)
from escalating its own cost ceiling or capability by simply asking a
different model for a decision Approval or Payment-Execution should be
making.
