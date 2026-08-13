# 26 — Observability: OpenTelemetry + Langfuse tracing

**What this proves:** every real AI call this project makes leaves a real,
inspectable trace — not a log line you have to grep for, but a structured
span with standard attributes, automatically shipped to a real tracing
backend, for every single agent step.

## Background

`custodian-backend/app/tracing.py` sets up a real OpenTelemetry
`TracerProvider` that exports spans over OTLP/HTTP directly to the
self-hosted Langfuse instance, using OpenTelemetry's own **GenAI semantic
conventions** — an actual open standard for naming AI-related span
attributes (`gen_ai.system`, `gen_ai.request.model`, `gen_ai.agent.name`,
`gen_ai.usage.input_tokens`, etc.), not project-specific naming. Every
`llm_span(agent, model)` call in `extraction.py`, `risk_scoring.py`,
`approval.py` (both the decision and the critic call), and
`payment_execution.py`'s dependencies wraps one real AI call this way.

## Steps

1. Query Langfuse's real API for the AI-call spans (`GENERATION` type) it
   actually received:
   ```sh
   curl -u "$LANGFUSE_INIT_PROJECT_PUBLIC_KEY:$LANGFUSE_INIT_PROJECT_SECRET_KEY" \
     "http://localhost:3010/api/public/v2/observations?limit=100&type=GENERATION"
   ```

2. Open the same data visually — this is the way you'd actually use this
   day to day — at **http://localhost:3010**, log in, and open any trace
   from this session's testing.

## What you'll see

Step 1 — real output from this exact session, 26 real generation spans,
each one a real AI call this project made while testing other scenarios:
```
chat custodian-routine   | latency: 0.95
chat custodian-reasoning | latency: 2.615
chat custodian-routine   | latency: 0.74
...
```
The span names (`chat custodian-routine`, `chat custodian-reasoning`) are
exactly this project's internal LiteLLM route names — proof these are real
spans from real calls made through `llm_span()`, not synthetic test data.

Step 2 — inside the UI, opening any one of these traces shows the full
picture the list API above doesn't return: the real `gen_ai.*` attributes
set by `tracing.py` (agent name, model, real token counts pulled from the
provider's actual response — `record_usage(completion)` reads
`usage.prompt_tokens`/`usage.completion_tokens` off the real API response,
never estimated), and — because this stack runs Langfuse in **v4
events_only mode** — the richer per-span detail (inputs/outputs, full
attribute list) is only available there, not through the older
`/api/public/observations/{id}` REST endpoint, which now returns
`"This endpoint is not available on deployments running in Langfuse v4
events_only mode"` (a real, current API response — Langfuse is honest about
its own deprecation here, and this project surfaces that instead of hiding
it behind a workaround).

**A known, already-documented gap, worth showing students directly:** open
one trace's cost/pricing fields in the UI (or note `"inputPrice":null,
"outputPrice":null,"totalPrice":null` in the step 1 output) — Langfuse's
built-in cost calculator doesn't recognize this project's internal model
route names (`custodian-routine`, `custodian-reasoning`,
`custodian-guardrail`) against its own pricing table, so cost stays
unpriced even though real token counts are captured correctly. This is a
real limitation of the current setup, not something worth quietly working
around in a teaching project — it's a good, concrete example of an
observability integration that's *real and working* for latency/attribution
but *incomplete* for cost, and why "is telemetry flowing" and "is telemetry
complete" are two different questions worth checking separately.

## What this actually teaches

Tracing that only shows up as text in `docker logs` doesn't scale past one
person debugging one request at a time. Standardizing on OpenTelemetry's
GenAI conventions means this project's spans would mean the same thing in
*any* OTel-compatible backend, not just Langfuse — the attribute names
aren't invented by this project. And showing the real, current gap (cost
pricing) alongside the real, working part (latency, token counts, agent
attribution) is more honest — and more useful to a student — than only ever
demonstrating the parts that work perfectly.
