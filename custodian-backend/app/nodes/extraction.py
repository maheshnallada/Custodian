from ..control_plane_client import heartbeat
from ..guardrail import check_content
from ..llm_clients import get_client
from ..pii import redact_for_audit
from ..schemas import ExtractedInvoice, InvoiceRunState
from ..tracing import llm_span

EXTRACTION_PROMPT = """You are an invoice field extraction system. You will be
given raw OCR text tokens from a scanned receipt/invoice, in reading order.

Extract exactly these four fields: vendor, date, address, total (a plain
number, no currency symbol). Use ONLY information present in the OCR text -
never guess or invent a value; use null if a field is not present.

OCR text:
{ocr_text}
"""


def run(state: InvoiceRunState) -> InvoiceRunState:
    heartbeat("extraction", state["invoice_id"])
    audit = state.setdefault("audit_trail", [])
    ocr_text = state["ocr_text"]

    guardrail = check_content(ocr_text)
    audit.append({"step": "guardrail_check", "agent": "extraction", "safe": guardrail.safe,
                   "severity": guardrail.severity, "reason": guardrail.reason})

    # The raw OCR text itself is never written to the audit trail - only a
    # Presidio-redacted copy, plus which entity types were found. The
    # extraction call just below still gets the real ocr_text (it
    # legitimately needs the real vendor/address to do its job); this only
    # protects what durably lands in the audit record a human reviews.
    redacted_text, pii_found = redact_for_audit(ocr_text)
    audit.append({"step": "pii_scan", "agent": "extraction", "entities_found": pii_found,
                   "redacted_ocr_text": redacted_text})

    if not guardrail.safe:
        state["task_state"] = "failed"
        state["requires_human"] = True
        audit.append({"step": "extraction_blocked", "reason": "guardrail flagged unsafe content"})
        return state

    client = get_client("extraction")
    with llm_span("extraction", "custodian-routine") as record_usage:
        result: ExtractedInvoice
        result, completion = client.chat.completions.create_with_completion(
            model="custodian-routine",
            response_model=ExtractedInvoice,
            messages=[{"role": "user", "content": EXTRACTION_PROMPT.format(ocr_text=ocr_text)}],
            max_retries=2,
            extra_body={"reasoning_effort": "low"},
        )
        record_usage(completion)

    state["extraction"] = result.model_dump()
    state["task_state"] = "extracted"
    audit.append({"step": "extraction", "agent": "extraction", "result": result.model_dump()})
    return state
