# 05 — Model governance: the eval gate genuinely blocks a bad prompt

**Goal:** Prove the promotion gate genuinely refuses to promote a prompt
version that scores below threshold — the negative case every promotion
gate needs and most demos skip.

**Prerequisites:** Same run as scenario 04 — both prompt versions are
evaluated together in one `deepeval-gate` invocation.

## Steps

Same invocation as scenario 04. This scenario reads the `v2-candidate`
half of the same real run.

```sh
curl "http://localhost:5500/api/2.0/mlflow/model-versions/get?name=custodian-extraction-prompt&version=2"
```

## Expected result

`v2-candidate` is a real, deliberately weaker prompt
(`infra/deepeval/prompts/extraction_v2_candidate.txt`):

```
Look at this receipt text and tell me about the purchase - who sold it, when,
where, and how much it cost. Make your best guess if something's unclear.

{ocr_text}
```

No output-format contract, no "use only what's present" rule, no field
names specified. Against the identical 60 held-out records and the
identical deterministic metric as scenario 04, it scored **0.000** overall
accuracy — the model's free-form responses didn't parse into the
`{vendor, date, address, total}` shape the metric checks against, so every
record failed. `gate_result` tag: `BLOCKED`. It received an MLflow
registry version (2) — every submitted version is recorded, promoted or
not — but never an alias, and `set_prompt_alias(..., "production", ...)`
was never called for it.

## How to verify

```sh
curl "http://localhost:5500/api/2.0/mlflow/registered-models/alias?name=custodian-extraction-prompt&alias=production"
```
Confirms `production` still resolves to version 1 (scenario 04), never
version 2 — the block is real and durable, not a one-time console message.

`infra/deepeval/eval_gate.py`'s own `main()` asserts this at the end of
every run and exits non-zero if it's ever wrong:
```python
if outcomes["v2-candidate"]["promoted"]:
    print("FAIL: expected v2-candidate to be genuinely blocked by the gate", file=sys.stderr)
    sys.exit(1)
```

## Why this matters

This is the scenario a purely-decorative "eval gate" skips: showing the
gate actually saying no. `0.000` is not a synthetic failure planted to look
good in a demo — it's what a real, deterministic, ground-truth-based metric
computes for a genuinely worse prompt run against the same real records and
the same real model calls as the passing version. The gap between 0.642
and 0.000 is large by design (to make the pass/fail line unambiguous for
this demonstration) but the mechanism that draws the line — compare a real
computed number to `PROMOTION_THRESHOLD`, promote only above it — is the
same mechanism that would catch a much subtler regression in a real
production prompt change.
