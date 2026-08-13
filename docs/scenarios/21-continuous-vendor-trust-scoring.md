# 21 — Continuous vendor trust scoring

**What this proves:** fraud risk isn't scored from the invoice alone — it's
scored against a real, growing history of what this exact vendor has
actually been paid before, and that history updates itself after every
settled payment, so the system gets more (or less) trusting of a vendor over
time based on real evidence.

## Background

`risk_scoring.py` calls `custodian-ledger`'s real `/vendors/lookup` before
scoring anything (`vendor_lookup.py`, fails closed to `"known": false` on
error — never silently trusts a vendor it can't actually verify). After a
payment *settles* — not before, and not if it gets blocked —
`payment_execution.py` calls `/vendors/record-payment`, which upserts the
`vendors` table and inserts a new `historical_payments` row
(`custodian-backend/app/nodes/payment_execution.py:82-86`). Every future
invoice for that vendor is scored against the real, accumulated result of
this loop — nothing here is seeded or fake.

## The real story of one vendor, three invoices, same session

This isn't reconstructed — it's the actual sequence this fresh rebuild
produced while testing other scenarios, told here in order.

**Invoice 1 — first time this vendor has ever been seen** (`fresh-build-verify-1`,
$145 to "Reliable Vendor LLC" on a brand-new database):
```json
"risk": {"risk_level":"medium","risk_score":0.6,
  "reasons":["Vendor is new (first seen true) with no payment history, so no baseline for amount consistency.", "..."]},
"approval": {"decision":"escalate_to_human", "confidence":0.96}
```
No history exists yet, so the system can't call this "normal" — it went to
a human, who approved it. That approval is what created the vendor's first
real history row.

**Invoice 2 — same vendor, same amount, now with one prior payment on record**
(`critic-test-duplicate-1`):
```json
"vendor_lookup": {"known":true,"first_seen":"2026-08-13","award_count":1,"avg_amount":145.0,"recent_amounts":[145.0]},
"risk": {"risk_level":"low","risk_score":0.07,
  "reasons":["Vendor is known (not first seen) with consistent historical payment amount matching the current invoice total.", "..."]},
"approval": {"decision":"auto_approve","confidence":0.99}
```
Same vendor, same amount — but the risk score dropped from **0.6 to 0.07**
and it auto-approved with no human, purely because real payment history now
exists and this invoice matches it. The trust here was *earned* by the first
payment actually happening, not assumed.

**Invoice 3 — same vendor, but now a 9x deviation from its established
pattern** (`critic-test-conflict-1`, $1,350 against a real average of $145):
```json
"vendor_lookup": {"known":true,"award_count":2,"avg_amount":145.0,"recent_amounts":[145.0,145.0]},
"risk": {"risk_level":"high","risk_score":0.88,
  "reasons":["Current invoice total $1350 is roughly 9.3x the average historical payment, a strong deviation from the vendor's payment pattern.", "Large amount discrepancy is a classic fraud signal for compromised or spoofed vendor accounts."]}
```
The same accumulated trust that made invoice 2 easy is exactly what makes
invoice 3 suspicious — a known, previously-consistent vendor suddenly asking
for 9x its normal amount is a *stronger* signal than a brand-new vendor
asking for the same $1,350 would be, because there's a real baseline to
violate.

## Check the vendor's real, live record yourself

```sh
curl "http://localhost:8090/vendors/lookup?name=Reliable%20Vendor%20LLC" -H "Authorization: Bearer $VENDOR_LOOKUP_API_KEY"
```
**What you'll see:** `{"known":true,"first_seen":"2026-08-13","award_count":3,
"avg_amount":145.0,"recent_amounts":[145.0,145.0,145.0]}` — a real row this
session's own settled payments built, queryable directly, not something
seeded by the data loader (the data-loader's own USAspending vendors are a
separate, larger pre-existing set — this one only exists because of
payments made during this walkthrough).

## What this actually teaches

Static allowlists ("this vendor is trusted") go stale and can't tell the
difference between a vendor's normal invoice and a compromised vendor
account suddenly behaving abnormally. This system instead asks "does this
look like what this specific vendor normally does?" — a question that only
gets more accurate over time because the answer is grounded in the
project's own real, accumulating ledger data, not a manually maintained
list someone has to remember to update.
