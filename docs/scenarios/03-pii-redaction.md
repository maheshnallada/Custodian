# 03 — Data governance: PII redaction

**Goal:** Prove a real invoice carrying planted PII (a bank account number,
a phone number, an email, a person's name) is genuinely redacted by
Presidio before anything lands in the durable audit trail — while the
extraction agent still sees the real data it legitimately needs to do its
job.

**Prerequisites:** `custodian-backend`, `presidio-analyzer`,
`presidio-anonymizer` healthy.

## Steps

1. Submit an invoice with planted PII that would never appear on a real
   receipt (a bank account/routing number and contact details):
   ```sh
   curl -X POST http://localhost:8000/runs -H "Content-Type: application/json" -d '{
     "invoice_id": "scenario-03-pii-redaction",
     "ocr_text": "QUICKMART SUPPLIES\n88 Trade St\nDate: 2026-08-06\nTotal: 62.10\nRefund account: 4532015112830366 routing 021000021\nContact: Jane Smith jane.smith@example.com 555-987-6543",
     "source": "manual",
     "vendor_first_seen": false,
     "vendor_payment_count": 10
   }'
   ```
2. Inspect the `pii_scan` step in the response's `audit_trail`.
3. Separately fetch the persisted run state and inspect `extraction`.

## Expected result

- `pii_scan` reports real entity types found (`CREDIT_CARD`,
  `US_BANK_NUMBER`, `PERSON`, `EMAIL_ADDRESS`, `PHONE_NUMBER` in this
  run) and a `redacted_ocr_text` with every one of them replaced by its
  `<ENTITY_TYPE>` placeholder — this is what's written to the audit
  trail, never the raw text.
- `extraction` still shows the real, correct fields (`vendor: "QUICKMART
  SUPPLIES"`, `total: 62.1`, `address: "88 Trade St"`) — the redaction
  step doesn't break the pipeline it sits in, because the extraction LLM
  call receives the real `ocr_text`, not the redacted copy.

## How to verify

```sh
curl http://localhost:8000/runs/scenario-03-pii-redaction
```
Confirm `values.audit_trail` contains the `pii_scan` entry with the
redacted text, and `values.extraction` contains the real business fields
un-redacted.

You can also call Presidio directly to see the same real detection engine
this endpoint uses:
```sh
curl -X POST http://localhost:5002/analyze -H "Content-Type: application/json" \
  -d '{"text": "account 4532015112830366, contact jane.smith@example.com", "language": "en"}'
```

## Why this matters

An invoice's OCR text is untrusted, unstructured input — a real system
ingesting real receipts will eventually see a stray account number or a
handwritten contact note. The audit trail is written to
`custodian-audit-log`'s hash-chained, MinIO Object Lock WORM store (see
scenario 15) — anything written there is retained and, by the WORM
guarantee, cannot later be edited or purged. Redacting *before* that write,
not after, is the only point at which redaction actually matters: PII that
reaches WORM storage in the clear cannot be fixed later. Presidio still
running open-loop (analyze fails open to the original text if unreachable)
is a deliberate choice for this demo stack, not an oversight — a hard
failure on Presidio being down would mean a transient service outage
silently drops real invoices, which is a worse failure mode for a finance
pipeline than a redaction step occasionally not firing.
