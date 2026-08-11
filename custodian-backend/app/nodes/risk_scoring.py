from ..capability import require_capability
from ..control_plane_client import heartbeat
from ..llm_clients import get_client
from ..mcp_trust import TrustDenied, authorize_tool_call
from ..policy_client import PolicyDenied, authorize
from ..schemas import InvoiceRunState, RiskScore
from ..tracing import llm_span

ROUTINE_AMOUNT_THRESHOLD = 5000

RISK_PROMPT = """You are a fraud/anomaly risk-scoring system for vendor
invoice payments. Given the extracted invoice fields and vendor history,
assess the risk of this being fraudulent, duplicated, or anomalous.

Extracted invoice: {extraction}
Vendor first seen: {vendor_first_seen}
Vendor historical payment count: {vendor_payment_count}

Return a risk_level (low/medium/high), a 0-1 risk_score, your reasons, and
your confidence.
"""


def run(state: InvoiceRunState) -> InvoiceRunState:
    heartbeat("risk-scoring", state["invoice_id"])
    audit = state["audit_trail"]
    extraction = state["extraction"]
    amount = extraction.get("total") or 0

    # Above the routine-amount threshold uses the reasoning-tier model;
    # routine amounts use the fast/cheap route.
    model = "custodian-reasoning" if amount > ROUTINE_AMOUNT_THRESHOLD else "custodian-routine"

    vendor_first_seen = state.get("vendor_first_seen", False)
    vendor_payment_count = state.get("vendor_payment_count", 0)

    # gpt-5.6-sol rejects function-tool calls with reasoning_effort != "none";
    # the Groq gpt-oss route needs "low" to leave room in max_tokens after
    # its reasoning trace.
    reasoning_effort = "none" if model == "custodian-reasoning" else "low"

    client = get_client("risk-scoring")
    with llm_span("risk-scoring", model) as record_usage:
        result: RiskScore
        result, completion = client.chat.completions.create_with_completion(
            model=model,
            response_model=RiskScore,
            messages=[{"role": "user", "content": RISK_PROMPT.format(
                extraction=extraction, vendor_first_seen=vendor_first_seen,
                vendor_payment_count=vendor_payment_count,
            )}],
            max_retries=2,
            extra_body={"reasoning_effort": reasoning_effort},
        )
        record_usage(completion)
    result_dict = result.model_dump()
    result_dict["vendor_first_seen"] = vendor_first_seen
    state["risk"] = result_dict
    audit.append({"step": "risk_scoring", "agent": "risk-scoring", "model": model, "result": result_dict})

    if result.risk_level == "high":
        require_capability("risk-scoring", "FlagForReview")
        try:
            authorize(
                {"type": "Agent", "id": "risk-scoring", "attrs": {"trustTier": "read-and-flag"}},
                "FlagForReview",
                {"type": "Payment", "id": state["invoice_id"], "attrs": {
                    "amount": amount, "vendorFirstSeen": vendor_first_seen,
                    "vendor": state["extraction"].get("vendor") or "unknown", "approvalCount": 0,
                }},
            )
            authorize_tool_call("risk-scoring", "flag-for-review", tool_args={"reasons": result.reasons})
            audit.append({"step": "flag_for_review", "agent": "risk-scoring", "reason": "high risk score"})
            state["requires_human"] = True
        except (PolicyDenied, TrustDenied) as e:
            audit.append({"step": "flag_for_review_denied", "reason": str(e)})

    state["task_state"] = "risk_scored"
    return state
