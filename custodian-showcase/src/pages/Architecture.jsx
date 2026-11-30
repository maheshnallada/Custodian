import { useState } from 'react'
import { ArrowDown, Monitor, Users, Server, KeyRound, Database, Gauge, Network, Layers } from 'lucide-react'
import { AGENTS, SERVICES } from '../data/content'
import { Badge, Card, PageHeader, SectionHeader } from '../components/ui'
import PipelineDiagram from '../components/PipelineDiagram'

const ROUTES = [
  { from: 'extraction', rule: 'task_state == "failed"', to: 'END', note: 'Guardrail block or unreadable invoice' },
  { from: 'extraction', rule: 'otherwise', to: 'risk_scoring', note: '' },
  { from: 'risk_scoring', rule: 'requires_human', to: 'human_review', note: 'High risk or first-seen vendor' },
  { from: 'risk_scoring', rule: 'otherwise', to: 'approval', note: '' },
  { from: 'approval', rule: 'task_state == "rejected"', to: 'END', note: '' },
  { from: 'approval', rule: 'requires_human', to: 'human_review', note: 'Policy deny or confidence < 0.75' },
  { from: 'approval', rule: 'otherwise', to: 'payment_execution', note: '' },
  { from: 'human_review', rule: 'decision == "approve"', to: 'payment_execution', note: 'Resumed from Postgres checkpoint' },
  { from: 'human_review', rule: 'otherwise', to: 'END', note: '' },
]

const LLM_ROUTES = [
  { route: 'custodian-reasoning', provider: 'OpenAI', model: 'GPT-5 family flagship', use: 'Risk judgment above $5,000, approval decisions' },
  { route: 'custodian-routine', provider: 'Groq', model: 'openai/gpt-oss-120b', use: 'Field extraction, low-risk triage' },
  { route: 'custodian-guardrail', provider: 'Groq', model: 'openai/gpt-oss-safeguard-20b', use: 'Policy-driven safety classification of untrusted text' },
]

const SCHEMAS = {
  ExtractedInvoice: `class ExtractedInvoice(BaseModel):
    vendor: str | None
    date: str | None
    address: str | None
    total: float | None
    confidence: float = Field(ge=0, le=1)`,
  RiskScore: `class RiskScore(BaseModel):
    risk_level: Literal["low", "medium", "high"]
    risk_score: float = Field(ge=0, le=1)
    reasons: list[str]
    confidence: float = Field(ge=0, le=1)
    vendor_first_seen: bool`,
  ApprovalDecision: `class ApprovalDecision(BaseModel):
    decision: Literal["auto_approve",
                      "escalate_to_human", "reject"]
    reasoning: str
    confidence: float = Field(ge=0, le=1)`,
  CriticReview: `class CriticReview(BaseModel):
    agrees: bool
    concerns: list[str]
    confidence: float = Field(ge=0, le=1)`,
  PaymentResult: `class PaymentResult(BaseModel):
    status: Literal["settled", "held", "blocked"]
    ledger_transaction_id: int | None = None
    reason: str | None = None`,
}

const COMPOSE = [
  { file: 'base', items: 'Postgres, MinIO (Object Lock), shared network' },
  { file: 'identity', items: 'Keycloak, SPIRE server + agent, Infisical' },
  { file: 'data', items: 'OpenMetadata, Elasticsearch, Presidio, data loader' },
  { file: 'model', items: 'LiteLLM + Redis, MLflow, DeepEval gate' },
  { file: 'app', items: 'Backend, ledger, control plane, audit log, policy service, console' },
  { file: 'observability', items: 'Prometheus, Grafana, Langfuse + ClickHouse' },
]

function Tier({ icon: Icon, title, items, tone = 'slate' }) {
  const ring = { slate: 'border-white/[0.07]', emerald: 'border-emerald-400/25', amber: 'border-amber-400/25', sky: 'border-sky-400/25' }[tone]
  return (
    <div className={`rounded-xl border ${ring} bg-ink-900/80 p-4`}>
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400"><Icon className="h-4 w-4" />{title}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {items.map((i) => <span key={i} className="rounded-md bg-white/[0.04] px-2.5 py-1 text-xs text-slate-200">{i}</span>)}
      </div>
    </div>
  )
}

function Down() {
  return <div className="flex justify-center py-1.5"><ArrowDown className="h-4 w-4 text-slate-600" /></div>
}

export default function Architecture() {
  const [schema, setSchema] = useState('ExtractedInvoice')

  return (
    <>
      <PageHeader
        eyebrow="Architecture"
        title="A durable agent graph inside a governed service mesh."
        subtitle="Four agents run as nodes of a checkpointed LangGraph state machine. Everything they touch (models, tools, money, logs) is mediated by an independent service."
      />

      <section className="mx-auto max-w-7xl px-6 py-20">
        <SectionHeader eyebrow="Agent pipeline" title="The invoice state machine" subtitle="Each node returns a typed, schema-validated object. Conditional edges route to a human whenever policy, risk or confidence demands it." />
        <Card className="mt-10 p-6"><PipelineDiagram /></Card>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Card className="overflow-hidden">
            <div className="border-b border-white/5 px-6 py-4">
              <p className="font-semibold text-white">Conditional routing</p>
              <p className="text-xs text-slate-500">custodian-backend/app/graph.py</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-slate-500">
                  <tr><th className="px-6 py-3 font-medium">From</th><th className="px-3 py-3 font-medium">Condition</th><th className="px-3 py-3 font-medium">To</th><th className="px-6 py-3 font-medium">Why</th></tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {ROUTES.map((r, i) => (
                    <tr key={i} className="hover:bg-white/[0.02]">
                      <td className="px-6 py-2.5 font-mono text-xs text-slate-300">{r.from}</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-amber-200/80">{r.rule}</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-emerald-300">{r.to}</td>
                      <td className="px-6 py-2.5 text-xs text-slate-500">{r.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-white/5 px-6 py-4">
              <p className="font-semibold text-white">Typed agent contracts</p>
              <p className="text-xs text-slate-500">Instructor + Pydantic, auto-retry on validation failure</p>
            </div>
            <div className="flex flex-wrap gap-1.5 border-b border-white/5 px-4 py-3">
              {Object.keys(SCHEMAS).map((k) => (
                <button key={k} onClick={() => setSchema(k)}
                  className={`rounded-md px-2.5 py-1 font-mono text-[11px] transition-colors ${schema === k ? 'bg-emerald-400/15 text-emerald-300' : 'text-slate-400 hover:text-white'}`}>{k}</button>
              ))}
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-[12.5px] leading-relaxed text-slate-300">{SCHEMAS[schema]}</pre>
          </Card>
        </div>
      </section>

      <section className="border-y border-white/5 bg-ink-900/30">
        <div className="mx-auto max-w-7xl px-6 py-20">
          <SectionHeader eyebrow="System topology" title="Every privileged action crosses a service boundary." subtitle="Agents never hold raw credentials, never call a model provider directly and never write to the ledger without passing policy." />
          <div className="mt-12 grid gap-6 lg:grid-cols-[220px_1fr_220px]">
            <div className="space-y-4">
              <Tier icon={KeyRound} title="Identity" tone="sky" items={['Keycloak OIDC', 'SPIRE SVIDs', 'Infisical vault']} />
              <p className="px-1 text-xs leading-relaxed text-slate-500">Humans sign in via SSO with approval tiers. Workloads get ~1h X.509 identities. Secrets are brokered per request.</p>
            </div>
            <div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Tier icon={Users} title="Operators" items={['Clerk', 'Controller', 'CFO approver']} />
                <Tier icon={Monitor} title="Console" items={['Next.js', 'NextAuth', 'Approvals', 'Kill switch']} />
              </div>
              <Down />
              <Tier icon={Server} title="Agent runtime · custodian-backend" tone="emerald" items={['FastAPI', 'LangGraph', ...AGENTS.map((a) => a.name.replace(' Agent', ''))]} />
              <Down />
              <div className="grid gap-3 sm:grid-cols-3">
                <Tier icon={Network} title="Model gateway" tone="amber" items={['LiteLLM', 'Budgets', 'Routes']} />
                <Tier icon={Layers} title="Policy PDP" tone="amber" items={['Cedar', 'Dogwood']} />
                <Tier icon={Layers} title="Sandbox" tone="amber" items={['OCR runner', 'Landlock']} />
              </div>
              <Down />
              <div className="grid gap-3 sm:grid-cols-3">
                <Tier icon={Database} title="Ledger" items={['Double-entry', 'Idempotency']} />
                <Tier icon={Database} title="Audit log" items={['SHA-256 chain', 'WORM mirror']} />
                <Tier icon={Database} title="Storage" items={['Postgres', 'MinIO']} />
              </div>
            </div>
            <div className="space-y-4">
              <Tier icon={Gauge} title="Operations" tone="sky" items={['Control plane', 'Prometheus', 'Grafana', 'Langfuse']} />
              <p className="px-1 text-xs leading-relaxed text-slate-500">Heartbeats, auto-trip watchdogs, OpenTelemetry traces and alerting watch every layer independently of the agents.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="overflow-hidden">
            <div className="border-b border-white/5 px-6 py-4">
              <p className="font-semibold text-white">LLM gateway routes</p>
              <p className="text-xs text-slate-500">Agents request a route name, never a raw provider model ID</p>
            </div>
            <ul className="divide-y divide-white/5">
              {LLM_ROUTES.map((r) => (
                <li key={r.route} className="px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm text-emerald-300">{r.route}</span>
                    <Badge tone={r.provider === 'OpenAI' ? 'violet' : 'sky'}>{r.provider} · {r.model}</Badge>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-400">{r.use}</p>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="overflow-hidden">
            <div className="border-b border-white/5 px-6 py-4">
              <p className="font-semibold text-white">Compose stack, split by governance layer</p>
              <p className="text-xs text-slate-500">infra/compose/docker-compose.*.yml</p>
            </div>
            <ul className="divide-y divide-white/5">
              {COMPOSE.map((c) => (
                <li key={c.file} className="flex items-center gap-4 px-6 py-3.5">
                  <span className="w-28 shrink-0 font-mono text-xs text-sky-300">{c.file}.yml</span>
                  <span className="text-sm text-slate-400">{c.items}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <h3 className="mt-16 text-xl font-semibold text-white">Services</h3>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((s) => (
            <Card key={s.name} className="p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm text-white">{s.name}</span>
                <Badge tone={{ frontend: 'sky', core: 'emerald', ops: 'cyan', policy: 'amber', runtime: 'rose', data: 'violet' }[s.kind]}>{s.kind}</Badge>
              </div>
              <p className="mt-2 text-sm text-slate-400">{s.desc}</p>
            </Card>
          ))}
        </div>
      </section>
    </>
  )
}
