# Governance Scenarios

These scenarios demonstrate Custodian's invoice workflow and governance
controls against the running stack. Each guide describes the relevant control,
commands to exercise it, and expected results.

Complete the [project setup](../../README.md) before running them. Results may
vary with the configured data, service state, model responses, and credentials.
Review each guide before running it: some scenarios change system state or
write ledger, policy, or audit records.

Scenarios 13-15 and 19 include kill-switch or audit-log changes; follow their
cleanup instructions. Scenarios 16, 18, and 20 can write payment or policy
history. Scenario 15 uses the MinIO `mc` client; its commands can also be run
from a container connected to `custodian-net`, using `http://minio:9000` as
the endpoint instead of the host's `localhost:9000`.

| # | Scenario | Area |
|---|---|---|
| 01 | [End-to-end happy path](01-end-to-end-happy-path.md) | Invoice workflow |
| 02 | [Credential brokering](02-credential-brokering.md) | Identity |
| 03 | [PII redaction](03-pii-redaction.md) | Data |
| 04 | [Evaluation gate: passing prompt](04-eval-gate-real-pass.md) | Model |
| 05 | [Evaluation gate: failing prompt](05-eval-gate-real-failure.md) | Model |
| 06 | [Policy change accepted](06-policy-change-accepted.md) | Policy |
| 07 | [Policy change rejected](07-policy-change-rejected.md) | Policy |
| 08 | [Prompt injection defense](08-prompt-injection-defense.md) | Agent runtime |
| 09 | [Tool-call authorization](09-tool-call-authorization.md) | Agent runtime |
| 10 | [Cross-agent privilege boundary](10-cross-agent-privilege-boundary.md) | Agent runtime |
| 11 | [Sandbox isolation](11-sandbox-isolation.md) | Agent runtime |
| 12 | [Cost-cap enforcement](12-cost-cap-enforcement.md) | Model / operations |
| 13 | [Manual kill switch](13-kill-switch-manual.md) | Operations |
| 14 | [Automatic kill-switch triggers](14-kill-switch-automatic.md) | Operations |
| 15 | [Audit log tamper resistance](15-audit-log-tamper-resistance.md) | Operations |
| 16 | [Dual-agent critic verification](16-dual-agent-critic.md) | Agent runtime |
| 17 | [Confidence-gated execution](17-confidence-gated-execution.md) | Agent runtime |
| 18 | [Dry-run before commit](18-dry-run-before-commit.md) | Agent runtime |
| 19 | [Settlement hold and kill switch](19-settlement-hold-kill-switch.md) | Agent runtime / operations |
| 20 | [Vendor approval rate limiting](20-temporal-rate-limiting.md) | Policy |

For a walkthrough, start with scenario 01, then follow an invoice through the
guardrail, tool authorization, critic, confidence gate, dry-run, and settlement
hold in scenarios 08, 09, 16, 17, 18, and 19. Scenarios 02-07 and 10-15
provide additional coverage of the governance layers.
