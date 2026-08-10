# 04 — Model governance: the eval gate genuinely passes a good prompt

**Goal:** Prove the promotion gate computes a real, deterministic accuracy
score against real held-out ground truth and genuinely promotes a prompt
version that clears the threshold — not a rubber stamp.

**Prerequisites:** `custodian-mlflow`, `custodian-litellm` healthy; the
data loader has run (real SROIE test-split records exist in
`custodian_backend.invoices`).

## Steps

1. Run the gate (one-shot job; takes several minutes — 60 held-out records
   × 2 prompt versions, real Groq calls, rate-limited to stay under the
   free tier):
   ```sh
   sh infra/scripts/compose.sh up deepeval-gate
   ```
2. Read the `v1-production` line of its output.
3. Confirm in MLflow's real Prompt Registry:
   ```sh
   curl "http://localhost:5500/api/2.0/mlflow/registered-models/alias?name=custodian-extraction-prompt&alias=production"
   ```

## Expected result

`v1-production` — the current, carefully-specified extraction prompt (full
field rules, explicit "use ONLY information present," strict JSON-only
output contract; see the `mlflow.prompt.text` tag) — scored **0.642**
overall accuracy against `PROMOTION_THRESHOLD=0.6` on this run, and was
promoted.

The `production` alias in MLflow's Prompt Registry points at this exact
version (v1, MLflow registry version `1`), with tags `gate_result:
PROMOTED` and `overall_accuracy: 0.642` — a real number computed by
`FieldExtractionAccuracyMetric`, not a placeholder.

## How to verify

The MLflow API response above **is** the verification — it's the same
registry `custodian-backend` would read from if it were wired to fetch the
production prompt from the registry rather than its own inlined copy. The
metric itself (`custodian-data-loader/loader` shares the same DB) is
deterministic: numeric-tolerant total match, normalized-substring match on
vendor/address, exact-normalized match on date — never an LLM-as-judge, so
this number is exactly reproducible from the stored predictions and ground
truth, not a matter of another model's opinion.

## Why this matters

A promotion gate that always promotes isn't a gate. This score is computed
against 60 real, held-out SROIE test records this deployment's own data
loader ingested — ground truth that was never shown to the prompt being
scored. Scenario 05 shows the same gate genuinely blocking a worse prompt
in the same run, which is the other half of the proof: the number here
isn't just "high," it's high *relative to* a real failure case computed
the identical way.
