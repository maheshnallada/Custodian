// Explicit per-agent tool allowlist through the MCP trust proxy
// (custodian-backend/app/mcp_trust.py) - default deny, no open discovery.
// Each permit names exactly the tools that agent's role needs; nothing else.
permit (
    principal == Custodian::Agent::"extraction",
    action == Custodian::Action::"InvokeTool",
    resource
)
when {
    ["request-additional-documentation", "sandbox-ocr"].contains(resource.name)
};

permit (
    principal == Custodian::Agent::"risk-scoring",
    action == Custodian::Action::"InvokeTool",
    resource
)
when {
    ["flag-for-review", "request-additional-documentation"].contains(resource.name)
};

permit (
    principal == Custodian::Agent::"approval",
    action == Custodian::Action::"InvokeTool",
    resource
)
when {
    ["flag-for-review", "request-additional-documentation", "update-vendor-record"].contains(resource.name)
};

permit (
    principal == Custodian::Agent::"payment-execution",
    action == Custodian::Action::"InvokeTool",
    resource
)
when {
    ["create-ledger-entry", "flag-for-review"].contains(resource.name)
};
