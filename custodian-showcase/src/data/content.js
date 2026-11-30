import {
  Fingerprint, Database, Cpu, Scale, Bot, Activity,
  ScanText, ShieldAlert, Gavel, Landmark,
} from 'lucide-react'

export const PROJECT = {
  name: 'Custodian',
  tagline: 'Governed multi-agent finance operations',
  oneLiner:
    'A team of AI agents reads invoices, decides whether they are safe to pay, and pays the safe ones automatically, while a separate set of guardrails watches every action and can prove afterwards exactly what happened and why.',
  repo: 'https://github.com/data-guru0/Financial-Agent-with-AI-Governance',
}

export const STATS = [
  { value: '4', label: 'Autonomous agents', hint: 'LangGraph nodes with typed outputs' },
  { value: '6', label: 'Governance layers', hint: 'Identity to Operations' },
  { value: '27', label: 'Live-verified scenarios', hint: 'Every control fails a real test' },
  { value: '30+', label: 'Containerised services', hint: 'Production-grade Docker stack' },
]

export const AGENTS = [
  {
    id: 'extraction',
    name: 'Extraction Agent',
    icon: ScanText,
    model: 'custodian-routine',
    provider: 'Groq · gpt-oss-120b',
    summary: 'Turns a sandboxed OCR transcript into a schema-validated invoice: vendor, date, address, total and confidence.',
    output: 'ExtractedInvoice',
    tools: ['sandbox_ocr', 'guardrail_classify'],
  },
  {
    id: 'risk',
    name: 'Risk-Scoring Agent',
    icon: ShieldAlert,
    model: 'custodian-routine / custodian-reasoning',
    provider: 'Groq or OpenAI (amount > $5,000)',
    summary: 'Scores fraud and anomaly risk against real ledger history, with continuous vendor trust that is earned, not assumed.',
    output: 'RiskScore',
    tools: ['vendor_lookup', 'ledger_history'],
  },
  {
    id: 'approval',
    name: 'Approval Agent',
    icon: Gavel,
    model: 'custodian-reasoning',
    provider: 'OpenAI · GPT-5 family',
    summary: 'Decides auto-approve, escalate or reject. Every decision is checked by Cedar policy and a 0.75 confidence gate.',
    output: 'ApprovalDecision',
    tools: ['policy_check', 'critic_review'],
  },
  {
    id: 'payment',
    name: 'Payment Execution Agent',
    icon: Landmark,
    model: 'deterministic',
    provider: 'Exclusive ledger-write principal',
    summary: 'Dry-runs the transaction, waits through a settlement hold, then posts a balanced double-entry ledger transaction.',
    output: 'PaymentResult',
    tools: ['ledger_dry_run', 'ledger_post'],
  },
]

export const LAYERS = [
  {
    id: 'identity',
    name: 'Identity',
    icon: Fingerprint,
    color: 'sky',
    headline: 'Every human and every workload has a verifiable, short-lived identity.',
    tools: ['Keycloak', 'SPIRE / SPIFFE', 'Infisical'],
    controls: [
      { title: 'Human SSO with approval tiers', body: 'Keycloak OIDC realm with clerk, controller and cfo-approver roles. Approval authority tier is a Cedar attribute.' },
      { title: 'Workload identity (SVIDs)', body: 'SPIRE issues X.509 SVIDs to each agent, with roughly a one-hour certificate lifetime measured live.' },
      { title: 'Credential brokering', body: 'The ledger password is never stored in the agent. It is fetched from Infisical immediately before each use.' },
    ],
  },
  {
    id: 'data',
    name: 'Data',
    icon: Database,
    color: 'emerald',
    headline: 'Sensitive data is classified, redacted and quality-gated before it is trusted.',
    tools: ['Presidio', 'OpenMetadata', 'Great Expectations'],
    controls: [
      { title: 'PII redaction', body: 'Card numbers, routing numbers, emails and phone numbers are redacted before anything reaches the permanent audit log.' },
      { title: 'Data catalog tagging', body: 'OpenMetadata marks invoice and vendor tables as PII-sensitive so downstream consumers inherit the classification.' },
      { title: 'Data quality gate', body: 'A Great Expectations checkpoint caught a real $5.5-billion data error already present in the public dataset.' },
    ],
  },
  {
    id: 'model',
    name: 'Model',
    icon: Cpu,
    color: 'violet',
    headline: 'Every model call is routed, budgeted, typed, traced and evaluated.',
    tools: ['LiteLLM', 'Instructor', 'DeepEval', 'MLflow', 'Langfuse'],
    controls: [
      { title: 'Single LLM gateway', body: 'Three named routes (reasoning, routine, guardrail). Agent code never calls a provider SDK directly.' },
      { title: 'Per-agent budgets', body: 'Each agent has its own virtual key, model allow-list and daily spend cap enforced at the gateway.' },
      { title: 'Eval promotion gate', body: 'Prompt versions are graded against held-out SROIE/CORD ground truth. v2 genuinely fails and is blocked.' },
    ],
  },
  {
    id: 'policy',
    name: 'Policy',
    icon: Scale,
    color: 'amber',
    headline: 'Authorization lives in auditable policy as code, not in prompts.',
    tools: ['Cedar', 'Dogwood (temporal)', 'Policy Decision Point'],
    controls: [
      { title: 'Amount threshold', body: 'No agent may approve a payment above $5,000. Only a human with approval tier 2 or higher can.' },
      { title: 'First-seen vendor dual approval', body: 'A new vendor bank account always needs two distinct human approvers, regardless of amount.' },
      { title: 'Temporal rate limiting', body: 'At most 3 approvals to the same vendor in 24 hours, enforced by Dogwood, which Cedar alone cannot express.' },
    ],
  },
  {
    id: 'runtime',
    name: 'Agent Runtime',
    icon: Bot,
    color: 'rose',
    headline: 'Agents are boxed in at execution time, even when they agree with each other.',
    tools: ['Guardrail model', 'Capability manifests', 'Landlock sandbox', 'Critic model'],
    controls: [
      { title: 'Prompt-injection guardrail', body: 'A policy-driven safety classifier screens untrusted invoice text before any agent acts on it.' },
      { title: 'Dual-agent critic', body: 'A second model from a different provider independently reviews every payment decision before execution.' },
      { title: 'Dry-run and settlement hold', body: 'Payments are validated against ledger rules first, then held for a cooling-off window that can still be cancelled.' },
    ],
  },
  {
    id: 'operations',
    name: 'Operations',
    icon: Activity,
    color: 'cyan',
    headline: 'A safety net under everything: stop, observe and prove.',
    tools: ['Kill switch', 'Hash-chained audit log', 'MinIO Object Lock', 'Prometheus', 'Grafana'],
    controls: [
      { title: 'Kill switch', body: 'Manual operator trip, plus automatic trips on missed heartbeats, repeated policy denials or canary-vendor access.' },
      { title: 'Tamper-evident audit log', body: 'SHA-256 hash chain mirrored to WORM storage. A continuous watchdog catches even tampering that is later reverted.' },
      { title: 'Observability', body: 'OpenTelemetry traces for every LLM call and Prometheus metrics on Grafana dashboards with alert rules.' },
    ],
  },
]

export const LAYER_COLORS = {
  sky: { text: 'text-sky-300', bg: 'bg-sky-400/10', ring: 'ring-sky-400/30', dot: 'bg-sky-400' },
  emerald: { text: 'text-emerald-300', bg: 'bg-emerald-400/10', ring: 'ring-emerald-400/30', dot: 'bg-emerald-400' },
  violet: { text: 'text-violet-300', bg: 'bg-violet-400/10', ring: 'ring-violet-400/30', dot: 'bg-violet-400' },
  amber: { text: 'text-amber-300', bg: 'bg-amber-400/10', ring: 'ring-amber-400/30', dot: 'bg-amber-400' },
  rose: { text: 'text-rose-300', bg: 'bg-rose-400/10', ring: 'ring-rose-400/30', dot: 'bg-rose-400' },
  cyan: { text: 'text-cyan-300', bg: 'bg-cyan-400/10', ring: 'ring-cyan-400/30', dot: 'bg-cyan-400' },
}

export const layerById = (id) => LAYERS.find((l) => l.id === id)

export const SCENARIOS = [
  { n: 1, title: 'End-to-end happy path', proves: 'A real invoice goes from submission to a paid ledger transaction.', layer: 'baseline' },
  { n: 2, title: 'Identity & credential brokering', proves: 'The ledger password is never stored in the agent; it is fetched from a vault right before each use.', layer: 'identity' },
  { n: 3, title: 'PII redaction', proves: 'Personal and financial details are blanked out before reaching the permanent audit log.', layer: 'data' },
  { n: 4, title: 'Eval gate: a good prompt passes', proves: 'A prompt version is graded against real data before going live, and a good one passes.', layer: 'model' },
  { n: 5, title: 'Eval gate: a bad prompt fails', proves: 'The same gate genuinely blocks a worse prompt rather than approving everything.', layer: 'model' },
  { n: 6, title: 'Policy change accepted', proves: 'The Cedar rulebook passes a real validation check before it is trusted.', layer: 'policy' },
  { n: 7, title: 'Policy change rejected', proves: 'The validator blocks both an obvious and a subtle bad policy change.', layer: 'policy' },
  { n: 8, title: 'Prompt injection defense', proves: 'Hidden instructions in an invoice are caught before any agent acts on them.', layer: 'runtime' },
  { n: 9, title: 'Tool-call authorization', proves: 'An agent cannot use a tool it was not granted, checked two independent ways.', layer: 'runtime' },
  { n: 10, title: 'Cross-agent privilege boundary', proves: 'A second-opinion agent still cannot exceed its own normal permissions.', layer: 'runtime' },
  { n: 11, title: 'Sandbox isolation', proves: 'The OCR container has no network, no root and no writes outside scratch space.', layer: 'runtime' },
  { n: 12, title: 'Cost-cap enforcement', proves: 'Each agent can only use allowed models and spend up to its daily budget.', layer: 'model' },
  { n: 13, title: 'Kill switch: manual trip', proves: 'An operator button overrides everything else, immediately.', layer: 'operations' },
  { n: 14, title: 'Kill switch: automatic triggers', proves: 'The kill switch trips itself, with no human involved, when something looks wrong.', layer: 'operations' },
  { n: 15, title: 'Audit log tamper resistance', proves: 'Secretly editing or deleting a past audit entry is detected.', layer: 'operations' },
  { n: 16, title: 'Dual-agent critic verification', proves: 'A different-provider model independently reviews each payment decision.', layer: 'runtime' },
  { n: 17, title: 'Confidence-gated execution', proves: 'Auto-approval requires the agent to also be confident, not just decided.', layer: 'runtime' },
  { n: 18, title: 'Dry-run before commit', proves: 'Every payment is computed against ledger rules before it is committed.', layer: 'runtime' },
  { n: 19, title: 'Settlement hold + kill switch mid-hold', proves: 'An agreed payment can still be stopped during its cooling-off window.', layer: 'operations' },
  { n: 20, title: 'Self-expiring credentials', proves: 'Workload identities carry a real ~1 hour certificate lifetime.', layer: 'identity' },
  { n: 21, title: 'Continuous vendor trust scoring', proves: 'Same vendor, same amount, different score once real payment history exists.', layer: 'data' },
  { n: 22, title: 'Data quality gate', proves: 'A Great Expectations checkpoint fails on a real $5.5B error in the dataset.', layer: 'data' },
  { n: 23, title: 'Temporal rate limiting (Dogwood)', proves: 'No more than 3 approvals to the same vendor in 24 hours.', layer: 'policy' },
  { n: 24, title: 'Continuous tamper watchdog', proves: 'A tamper fixed before anyone checks still leaves a permanent trace.', layer: 'operations' },
  { n: 25, title: 'MinIO Object Lock immutability', proves: 'Locked audit bytes are indestructible, even with root credentials.', layer: 'operations' },
  { n: 26, title: 'Observability: tracing', proves: 'Every AI call leaves a standardised OpenTelemetry trace.', layer: 'operations' },
  { n: 27, title: 'Metrics: Prometheus + Grafana', proves: 'Dashboard numbers move by exactly the predicted amount after real events.', layer: 'operations' },
]

export const TECH_STACK = [
  { group: 'Agents & AI', items: ['LangGraph', 'FastAPI', 'Instructor', 'Pydantic', 'OpenAI GPT-5', 'Groq gpt-oss', 'LiteLLM'] },
  { group: 'Governance', items: ['Cedar', 'Dogwood', 'Presidio', 'DeepEval', 'MLflow', 'Great Expectations', 'OpenMetadata'] },
  { group: 'Identity & Secrets', items: ['Keycloak', 'SPIRE / SPIFFE', 'Infisical', 'NextAuth'] },
  { group: 'Data & Storage', items: ['PostgreSQL', 'MinIO Object Lock', 'Redis', 'Elasticsearch', 'SQLAlchemy'] },
  { group: 'Ops & Observability', items: ['Docker Compose', 'Prometheus', 'Grafana', 'Langfuse', 'OpenTelemetry', 'Landlock'] },
  { group: 'Frontend', items: ['Next.js', 'React', 'TypeScript', 'Tailwind CSS'] },
]

export const SERVICES = [
  { name: 'custodian-console', kind: 'frontend', desc: 'Next.js operator console with Keycloak SSO' },
  { name: 'custodian-backend', kind: 'core', desc: 'FastAPI + LangGraph runtime hosting the 4 agents' },
  { name: 'custodian-ledger', kind: 'core', desc: 'Double-entry ledger with real validation logic' },
  { name: 'custodian-control-plane', kind: 'ops', desc: 'Kill switch, heartbeats and auto-trip watchdogs' },
  { name: 'custodian-audit-log', kind: 'ops', desc: 'SHA-256 hash-chained log mirrored to WORM storage' },
  { name: 'policy-service', kind: 'policy', desc: 'Cedar + Dogwood Policy Decision Point' },
  { name: 'custodian-sandbox-runner', kind: 'runtime', desc: 'Dispatches per-invocation sandboxed OCR jobs' },
  { name: 'custodian-sandbox-ocr', kind: 'runtime', desc: 'Tesseract in a Landlock box, no network' },
  { name: 'custodian-data-loader', kind: 'data', desc: 'Seeds SROIE, CORD and USAspending.gov data' },
]
