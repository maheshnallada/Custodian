"""Real MCP tool-call gateway, replacing IBM ContextForge (removed - its own
admin login API has an unresolved upstream 422 bug that blocked every real
registration attempt, and no code in this project ever actually routed a
call through it even when it was deployed - see README.md's "MCP gateway"
note for the full story).

Uses Microsoft's open-source Agent Governance Toolkit's mcp-trust-proxy
(https://github.com/microsoft/agent-governance-toolkit), a real, tested,
in-process Python library, not a separate network service - no Docker
socket, no extra container, no login page that can go down. This is the
third independent check alongside Cedar (policy_client.authorize) and the
capability manifest (capability.require_capability) at every real tool
call site: sandbox-ocr, create-ledger-entry, flag-for-review.

Adds one real capability neither of the other two checks has: it scans the
actual tool call arguments for prompt-injection patterns before the call
goes out, not just the invoice text on the way in.
"""
from mcp_trust_proxy import AuthResult, ToolPolicy, TrustProxy

# Numeric trust score per capability-manifest trustTier - same tiers
# already used in custodian-backend/app/capability-manifests/*.json.
_TRUST_SCORES = {
    "read-only": 100,
    "read-and-flag": 300,
    "write-ledger": 900,
}

_AGENT_TRUST_TIER = {
    "extraction": "read-only",
    "risk-scoring": "read-and-flag",
    "approval": "read-and-flag",
    "payment-execution": "write-ledger",
}

# Per-tool minimum trust, matching the real allowlist already enforced by
# the capability manifests and policies/04-tool-allowlist.cedar.
_proxy = TrustProxy(default_min_trust=1_000_000, scan_arguments=True)
_proxy.set_tool_policy("sandbox-ocr", ToolPolicy(min_trust=100, max_calls_per_minute=30))
_proxy.set_tool_policy("request-additional-documentation", ToolPolicy(min_trust=100, max_calls_per_minute=30))
_proxy.set_tool_policy("flag-for-review", ToolPolicy(min_trust=300, max_calls_per_minute=30))
_proxy.set_tool_policy("update-vendor-record", ToolPolicy(min_trust=300, max_calls_per_minute=10))
_proxy.set_tool_policy("create-ledger-entry", ToolPolicy(min_trust=900, max_calls_per_minute=10))


class TrustDenied(Exception):
    pass


def authorize_tool_call(agent: str, tool_name: str, tool_args: dict | None = None) -> AuthResult:
    tier = _AGENT_TRUST_TIER.get(agent)
    if tier is None:
        raise TrustDenied(f"unknown agent {agent!r}")
    result = _proxy.authorize(
        agent_did=f"did:custodian:{agent}",
        agent_trust_score=_TRUST_SCORES[tier],
        tool_name=tool_name,
        tool_args=tool_args,
    )
    if not result.allowed:
        raise TrustDenied(f"MCP trust proxy denied {agent!r} calling {tool_name!r}: {result.reason}")
    return result
