# Build Prompt for Claude Code — "Custodian": A Governed Multi-Agent Finance Operations Platform
---

## 1. What you are building

**Custodian** is a multi-agent AI system that runs part of an enterprise's finance back-office autonomously: it reads incoming invoices, extracts and verifies their data, scores them for fraud/anomaly risk, decides whether to auto-approve or escalate to a human, and executes vendor payments through an internal ledger — with a complete AI governance system wrapped around every step that touches money.

**The real need this addresses:** giving an autonomous agent the authority to approve and move money is where a mistake stops being a bug and becomes a real financial loss. This project proves an agent fleet can be trusted with that authority because every governance layer around it does real, load-bearing work — not because it's dressed up to look that way.

Six governance layers, in full: **Identity, Data, Model, Policy, Agent Runtime, Operations.** Compliance Governance is explicitly out of scope.

---

## 2. Ground rules — read this section twice

1. **Latest stable versions only.** For every library, image, and API model mentioned anywhere below, check the actual current latest stable version at build time and use that — do not assume a version number mentioned in this document is still current.
2. **Keep it simple. Do not over-engineer.** No abstraction layer that isn't earning its keep, no speculative extensibility. Minimal comments — only where something is genuinely non-obvious. **No emojis anywhere** — not in code, not in logs, not in any doc. When two implementations deliver identical functionality, ship the shorter one.
3. **100% local, via Docker Desktop, genuinely production-grade.** Every service is a container, brought up with `docker compose`. Production-grade means real health checks, real restart policies, real per-container resource limits, and secrets pulled from the secrets platform at startup — never sitting in plaintext in a compose file or `.env` committed to the repo. The only network calls leaving the machine go to the OpenAI API and the Groq API.
4. **Nothing is mocked. Nowhere. This is the single most important rule in this document, and it governs every layer below, especially Model Governance.**
   - No stub function that fakes a success response. No hardcoded `if vendor == "X": approve` logic dressed up as an AI decision. No invented placeholder data.
   - **Invoice documents** come from a real public invoice-extraction dataset — **SROIE** (ICDAR 2019 Scanned Receipts OCR and Information Extraction) or **CORD** (Consolidated Receipt Dataset). Both are real, freely downloadable, and include real ground-truth field annotations — which you will also use as real evaluation data, not fabricate separately.
   - **Vendor master data and historical payment ledger** are seeded from a real public government spending/procurement dataset (e.g. USAspending.gov bulk award data, or an equivalent public spending dataset) — real vendor names, real amounts, real dates, real recurring-vs-one-off patterns.
   - **The payment execution boundary**: this system cannot and should not connect to a live bank wire network. Build a real, fully-functioning internal ledger microservice instead — genuine double-entry bookkeeping, real balance tracking, real validation logic (insufficient funds, duplicate transaction detection). This is the same pattern real fintech companies use for a sandboxed settlement layer before ever going live — describe it exactly that way in the docs, not as a shortcut.
   - **The Model Governance promotion gate must be a real, computed evaluation.** It runs the eval suite against real held-out SROIE/CORD ground truth and computes real accuracy/precision/recall against a real threshold you define. Build at least one prompt/model version that genuinely fails this gate and is genuinely blocked from promotion, alongside one that genuinely passes — if nothing has ever failed it, the gate isn't real yet, fix that before calling this done.
5. Every governance layer must be **independently demonstrable** with a real, reproducible scenario — not a description of what it would theoretically do.

---

## 3. LLM configuration

| Purpose | Provider | Model | Notes |
|---|---|---|---|
| Fraud/risk judgment and any payment decision above a routine-amount threshold | OpenAI API | The current flagship reasoning model in the GPT-5 family — check `developers.openai.com` for the current alias at build time | `OPENAI_API_KEY` from environment, never hardcoded |
| Routine invoice field extraction / OCR post-processing / low-risk triage | Groq API | The current `gpt-oss` open-weight model on Groq (check `console.groq.com/docs/models` for the current model ID) | Fast, cheap, narrow task — this is intentional, not a downgrade |
| Guardrail / content-safety classifier on untrusted invoice content | Groq API | The current OpenAI open-weight safety/guardrail model on Groq (check the same docs page — Groq has moved this category forward before, verify the current one) | Policy-driven — you write the safety policy text it checks against, it's not a fixed category list |

All three routed through a single self-hosted **LLM gateway** (LiteLLM-class) — no agent code calls a provider SDK directly. This is what makes budget caps, fallback, and per-agent routing actually enforceable.

---

## 4. The six governance layers — decisive tool stack

### 4.1 Identity Governance
- **Keycloak** (latest stable) — human identity provider: AP clerks, finance controllers, and CFO-level approvers for high-value overrides, with role tied directly to an approval-authority tier.
- **SPIFFE/SPIRE** (latest stable) — short-lived cryptographic identity for every agent (Extraction, Risk-Scoring, Approval, Payment-Execution). No valid agent identity, no action — checked before anything else runs.
- **Infisical** (latest stable, self-hosted) — secrets platform. Store every credential here, including the internal ledger service's API key. Use **Infisical Agent Vault/Agent Proxy** so the Payment-Execution agent never directly holds the credential — it's brokered in at the network layer only at the exact moment of a ledger call.

### 4.2 Data Governance
- **OpenMetadata** (latest stable) — catalogs every data source (invoice inbox, vendor master, payment ledger) with a sensitivity tag (`public`/`internal`/`restricted-financial`) and tracks which agent read what.
- **Presidio** (`presidio-analyzer` + `presidio-anonymizer`, latest stable) — strips bank account numbers, tax IDs, and other financial PII from any content before it reaches an agent's context or gets persisted anywhere, including the audit log.
- **Great Expectations** (latest stable) — validates the structural shape of every incoming invoice record (correct types, plausible ranges, required fields) before any agent trusts it.
- Access to a given classification level is enforced by the same Cedar policy service built in 4.5 — do not stand up a second policy engine.

### 4.3 Model Governance
- **LiteLLM Proxy** (latest stable, self-hosted) — the single gateway every agent calls through. Per-agent virtual keys, per-agent/per-day budget caps enforced before the call goes out, automatic fallback if a provider degrades, full request/response logging.
- **MLflow Model Registry** (latest stable, self-hosted) — every prompt template is a versioned artifact, staged `staging` → `production`. No agent may load a version that hasn't been promoted.
- **DeepEval** (latest stable) — the real, computed promotion gate described in Ground Rule 4. Run as a CI job/one-shot container, not a persistent service.

### 4.4 Policy Governance
- A **Git repository** (a `/policies` folder in this monorepo is fine) holding every Cedar/Dogwood rule as a plain-text `.cedar` file — the actual source of truth. Example rules: no single agent auto-approves above a defined dollar threshold; a payment to a vendor bank account seen for the first time always requires dual human approval regardless of amount; no more than N approvals to the same vendor within 24 hours without escalation.
- **Branch-protection conventions** (a `CODEOWNERS`-style file, a PR template) — changing what an agent may approve unattended requires a reviewable diff.
- A CI check running **Cedar's policy analysis tooling** on every changed `.cedar` file, rejecting anything overly permissive (no principal/amount/vendor constraint at all) or self-contradictory before it can merge.

### 4.5 Agent Runtime Governance
- **LangGraph** (latest stable) — orchestrates Extraction, Risk-Scoring, Approval, and Payment-Execution agents as a graph, with native checkpointing and human-approval interrupts.
- **Cedar** (latest stable, embedded via a small custom `policy-service` — a lightweight HTTP wrapper around the Cedar engine acting as a Policy Decision Point), extended with **Dogwood** (Apache 2.0) for temporal rules (sequence/rate/time-window conditions). This is the only authorization engine — every tool call from every agent goes through it, default-deny.
- Guardrail: the Groq-hosted safety/guardrail model from Section 3, called on every piece of untrusted content — including the invoice document itself, since a malicious actor can embed hidden instructions inside an invoice PDF the same way indirect prompt injection works through any other untrusted document.
- **Instructor** (latest stable) — every agent's output (extracted fields, risk score, payment decision) is a typed, validated object with automatic retry on failure, never free text.
- Secrets/credential brokering: **Infisical Agent Vault**, reused from 4.1.
- **Sandboxed execution for untrusted document parsing** (OCR/PDF extraction on incoming invoices): a fresh container per execution, `--rm`, `--network none` by default, read-only root filesystem except a scratch dir, non-root user, `--cap-drop=ALL` with capabilities re-added only if strictly required, hard CPU/memory/pid limits, a hard execution timeout — plus a second, independent layer inside that container: a real, kernel-enforced **Landlock** ruleset (via Microsoft's open-source **Agent Governance Toolkit**, `agent-governance-toolkit-cli`'s `NonoSandboxProvider`), restricting the OCR process to only the exact paths it needs. This project originally used gVisor (`runsc`) as the container runtime for this, matching the sandboxing technology behind Google Cloud Run/GKE Sandbox; it was replaced after real testing surfaced a genuine, reproducible Docker Desktop bug (its own Nvidia-runtime injection logic overwrites the entire custom-runtime settings section on every restart, including a runtime added via gVisor's own official installer run directly inside the Docker Desktop VM) that made gVisor unusable there without a manual, per-machine, per-restart workaround. Landlock needs no such host-level runtime registration — it's a plain Linux kernel feature (mainline since 5.13) a process applies to itself — so it works identically on every machine with zero setup, which also matters for a repo meant to be run by students. Firecracker was ruled out for the same reason it always was: it needs `/dev/kvm` exposed reliably through nested virtualization that Docker Desktop doesn't guarantee on macOS/Windows. Spinning up a sandbox execution is itself a governed tool call — goes through Cedar/Dogwood and the tool gateway below like any other action — and every execution is its own audit log entry.
- **MCP tool-call gateway**: `mcp_trust_proxy`, from Microsoft's open-source **Agent Governance Toolkit** (`agent-governance-toolkit-protocols` on PyPI) — a real, in-process Python library wired directly into `custodian-backend` (`custodian-backend/app/mcp_trust.py`), not a separate network service. No agent ever holds a direct, unchecked connection to a tool: every real tool call (`sandbox-ocr`, `create-ledger-entry`, `flag-for-review`, `request-additional-documentation`, `update-vendor-record`) is checked against an explicit per-tool trust-score policy before it executes, restricting each agent to exactly the tools its role needs rather than open discovery. Treat the tool call itself as an attack surface, not just the invoice text on the way in: the proxy scans the actual arguments of every tool call for prompt-injection patterns before the call goes out. This is the third independent check alongside the Cedar policy engine and the capability manifest at every real tool-call site — a single misconfiguration in any one of the three can never alone grant access.
- **A2A (Agent-to-Agent protocol)** governs how the four agents hand work to each other — Extraction to Risk-Scoring to Approval to Payment-Execution — instead of agents calling each other's internals directly. This matters here specifically because delegation is where authorization scope quietly creeps: without a protocol boundary, nothing stops a downstream agent from inheriting whatever access the upstream one happened to have. Every A2A handoff still goes through the same Cedar/Dogwood check as any other action, so a delegation can't become a way around the policy that governs the same action taken directly.
- **Agent trust tiers**: only the Payment-Execution agent, at the highest trust tier, may ever call the ledger-creation tool. Enforce this independently via a **capability manifest** per agent (e.g. Extraction Agent = read-only, Risk-Scoring Agent = read + flag only) as a second check alongside the Cedar policy — a single policy misconfiguration should never alone grant a lower-tier agent write access.
- **Dual-agent critic verification** — before a payment decision executes, a second, independent model call (the other provider) reviews it as an adversarial check.
- **Confidence-gated execution** — every risk-scoring and payment decision carries a numeric confidence value (via Instructor); below a defined threshold, human approval is required regardless of what policy would otherwise auto-allow.
- **Dry-run before commit** — where the ledger service supports it, compute the resulting balances and validation outcome as a dry run before the real double-entry write, so a bad decision is visible before it's recorded, not just after.
- **Settlement hold window** — an approved payment sits in a short delay/batch window before the internal ledger actually settles it, giving the kill switch or a human a last chance to freeze it.
- **Self-expiring everything** — SPIRE identities and Infisical-brokered credentials carry a short TTL regardless of task state, so an agent that's stuck, looping, or compromised loses access on its own rather than depending on something else to notice and revoke it.
- **Watchdog heartbeats** — every agent emits a heartbeat on each step, checked independently of the cost/rate/policy signals below; a stalled agent (hung on a tool call, silently looping) gets flagged even if it never trips a cost or rate threshold.
- **Auto kill-switch triggers**, tripped by the `control-plane` service (4.6): a canary vendor/account that no legitimate flow should ever touch; repeated policy denials from the same agent within a rolling window; a statistical anomaly on payment velocity or amount versus that agent's own baseline; a missed heartbeat; a high-severity guardrail flag; an MCP tool-description change that failed re-approval. Build **graduated scopes** — pause one agent → halt one session → freeze one tool fleet-wide → full stop — escalating automatically if a lower level doesn't resolve the trigger within a short grace period.
- Memory: LangGraph's built-in store; every memory read feeding a decision carries a `source` field; an unprovenanced fact feeding a payment decision is a flagged anomaly.

### 4.6 Operations Governance
- **OpenTelemetry** (GenAI semantic conventions, latest stable SDKs) instrumenting every agent step and tool call.
- **Langfuse** (latest stable, self-hosted via its official Docker Compose) — trace/cost/prompt-version dashboard.
- **Prometheus + Grafana** (latest stable) — infra metrics: latency, error rate, per-agent token burn, payment volume/velocity. At least one real Grafana dashboard.
- **Grafana Alerting** — wired to cost-anomaly and repeated-policy-denial signals.
- **Cost governance**: enforced via LiteLLM's per-key budget caps — a ceiling before the call goes out, not a number observed after.
- **`control-plane` service** — the kill switch, independent of the agent runtime itself, so a malfunctioning agent can never be the one deciding whether it gets stopped. Every trip is itself written to the audit log as its own signed event.
- **Tamper-proof audit logging** — every governance-relevant event (extraction, risk score, policy decision, human approval/denial, ledger execution, kill-switch trip) is a JSON entry embedding the SHA-256 hash of the previous entry (a hash chain), written to **MinIO** (latest stable, self-hosted) with **Object Lock** enabled in compliance mode — genuine WORM storage.

---

## 5. The application itself

- **`custodian-backend`** — Python, FastAPI, hosting the LangGraph agent graph. Async throughout, Pydantic v2 on every request/response boundary. REST + WebSocket API so the frontend can watch a run live, step by step.
- **`custodian-console`** — a Next.js (latest stable) dashboard:
  - **Live invoice pipeline view** — watch an invoice flow through each agent step in real time, see the policy decision at each point and why.
  - **Approval queue** — paused runs awaiting human approval; log in via Keycloak to approve/deny.
  - **Audit log viewer** — browse the hash-chained MinIO log with a "verify chain integrity" button that recomputes hashes live.
  - **Ledger & cost dashboard** — live internal ledger balances/transactions, plus current spend vs. budget cap per agent, embedding or linking Grafana/Langfuse.
  - **Kill switch button** — manual trip for the control-plane service, with confirmation, plus a visible log of any automatic trips.
  - **Policy explorer** — the current `.cedar`/Dogwood policies in human-readable form, with Git history.
- **`custodian-ledger`** — the real internal ledger microservice described in Ground Rule 4: double-entry bookkeeping, real balance tracking, real validation logic. This is what "payment execution" actually calls.
- **`custodian-data-loader`** — a one-time (and re-runnable) seeding tool that pulls the real SROIE/CORD invoice images and the real public spending dataset, and loads them into the system as described in Ground Rule 4.

---

## 6. `README.md` requirements (root, beginner-usable)

Must include, in this order:
1. **Prerequisites** — Docker Desktop version, realistic minimum RAM/CPU (this stack is heavy: OpenMetadata, Langfuse, and Keycloak all running together — say so plainly).
2. **Getting the two API keys** — where to get an OpenAI API key and a Groq API key, and exactly which `.env` variables they go in.
3. **First-run sequence** — the exact `docker compose` commands, in order if services must start in sequence, plus the data-loader step that seeds the real SROIE/CORD and public spending data.
4. **A complete service table**: every running service, its local URL, and the username/password the setup itself creates — Keycloak admin console, Grafana, Langfuse, MinIO console, MLflow UI, the Custodian Console itself, everything. Mark these clearly as local-development-only credentials.
5. **A first-run checklist** — confirm the Keycloak realm is seeded, confirm OpenMetadata has the catalog entries, confirm the initial Cedar policies are applied, confirm LiteLLM can reach both OpenAI and Groq, confirm the data loader completed.
6. **A troubleshooting section** for the most likely first-run failures (port conflicts, a missing API key, a service that needs more startup time than Docker's default health-check grace period).

---

## 7. `docs/scenarios/*.md` — one file per scenario, every file follows this template

**Goal** (one sentence — what this proves) · **Prerequisites** (what must already be running/seeded) · **Steps** (exact commands or exact UI actions, numbered) · **Expected result** (what you should concretely see) · **How to verify** (the specific proof — a log entry, a dashboard number, an API response, a hash check) · **Why this matters** (one or two sentences on the governance principle being demonstrated).

Determine the actual set of scenarios yourself — don't stop at a fixed count. Cover a genuine success path end to end, and then every governance capability described in Section 4, including the ones that only matter under attack or failure: identity and credential brokering, PII redaction, the real eval-gate pass and its real failure case, a policy change accepted and one rejected, prompt injection through a poisoned document, MCP tool-poisoning/rug-pull defense, A2A delegation staying inside the policy boundary, sandbox isolation, cost-cap enforcement, the kill switch (manual and at least one automatic trigger), and audit-log tamper resistance. Every layer needs at least one scenario that shows something correctly denied or blocked, not only ones that show a success path — a governance control that's never been seen saying no isn't proven to work. Use real data and real triggers throughout; no scripted fake failures standing in for the real thing. Number the files sequentially in `docs/scenarios/`.

---
