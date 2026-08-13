# 22 — Data quality gate (Great Expectations)

**What this proves:** before any agent is allowed to treat loaded invoice
data as trustworthy, it's checked against real, computed rules — and real,
messy, open-dataset data genuinely fails one of them, on purpose left in
rather than cleaned up, because a gate that never fails anything isn't
proven to be checking at all.

## Background

`custodian-data-loader/loader/validate.py` runs a real Great Expectations
checkpoint against every loaded invoice row:
```python
validator.expect_column_values_to_not_be_null("source")
validator.expect_column_values_to_be_in_set("source", ["sroie", "cord"])
validator.expect_column_values_to_not_be_null("total")
validator.expect_column_values_to_be_between("total", min_value=0.01, max_value=10_000_000)
validator.expect_column_values_to_match_regex("external_key", r"^\S+$")
```
It also ships its own real, runnable self-check (not a passive assertion —
an actual pass/fail test) precisely so nobody has to take "the gate works"
on faith:
```python
def demo():
    """Runnable self-check: a deliberately malformed record must genuinely
    fail validation (negative total, null source) - proving the gate is
    real, not a rubber stamp. Run: python -m loader.validate --demo"""
```

## Steps

1. Run the built-in self-check directly:
   ```sh
   sh infra/scripts/compose.sh run --rm --entrypoint "python -m loader.validate --demo" data-loader
   ```

2. Find the real record in the live database that fails the gate for real
   (not synthetic — an actual value from the real CORD dataset):
   ```sh
   docker exec -e PGPASSWORD="$PGPASS_CUSTODIAN_BACKEND" custodian-postgres \
     psql -U custodian_backend -d custodian_backend -c \
     "SELECT source, external_key, (ground_truth->>'total')::float AS total FROM invoices
      WHERE (ground_truth->>'total')::float NOT BETWEEN 0.01 AND 10000000
      ORDER BY total DESC NULLS LAST LIMIT 5;"
   ```

## What you'll see

Step 1 — the self-check's own two assertions both hold:
```
demo: well-formed batch PASSED, malformed batch genuinely FAILED as expected
```
(the deliberately-bad batch inside `demo()` — a null `source` and a negative
`total` — really does fail; if either assertion didn't hold, the script
would raise `AssertionError` and this line would never print.)

Step 2 — a real row, not a fabricated example:
```
 source |  external_key  |    total
--------+----------------+------------
 cord   | cord-train-135 | 5583455800
```
**$5,583,455,800** — five and a half billion dollars, on a single scanned
receipt from the CORD dataset. This is a real OCR/ground-truth error in an
open research dataset, not something injected for this demo — exactly the
kind of malformed value the `expect_column_values_to_be_between(max_value=10_000_000)`
rule exists to catch. It's why the real data-loader run (main README, Step
3) genuinely prints `success=False` and one `[FAIL]` line — the project
leaves this failure in rather than quietly filtering the bad row out before
anyone sees it.

## What this actually teaches

A data-quality gate that's only ever tested against clean data has never
actually been tested. Two things prove this one is real: it has its own
runnable self-test with a deliberately bad input that must fail (step 1),
and it's wired into the real loading pipeline where it genuinely does fail
on genuinely messy real-world data (step 2) — not a gate anyone had to
special-case or work around to get the demo working. Note what this gate
does *not* do: it doesn't block the bad row from being loaded (`main.py`
loads first, validates after, and continues either way) — it's a visibility
and alerting control, not a hard stop, which is the appropriate trade-off
for a one-time batch load where a human is expected to review the printed
failure, versus the live agent pipeline's guardrail/policy checks, which
*do* hard-stop a single bad invoice in real time.
