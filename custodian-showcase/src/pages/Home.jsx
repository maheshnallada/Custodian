import { Link } from 'react-router-dom'
import {
  ArrowRight, Play, CheckCircle2, AlertTriangle, XCircle, Lock, Eye, ShieldCheck,
  Banknote, FileWarning, Workflow, Sparkles,
} from 'lucide-react'
import { AGENTS, LAYERS, LAYER_COLORS, STATS, TECH_STACK, PROJECT } from '../data/content'
import { SAMPLE_INVOICES } from '../data/demo'
import { Badge, Card, LinkButton, SectionHeader } from '../components/ui'
import PipelineDiagram from '../components/PipelineDiagram'

function HeroPreview() {
  const steps = [
    { label: 'Sandboxed OCR', meta: 'Landlock · no network', state: 'ok' },
    { label: 'Guardrail classifier', meta: 'No injection detected', state: 'ok' },
    { label: 'Extraction agent', meta: 'Confidence 0.97', state: 'ok' },
    { label: 'Risk scoring', meta: 'Low · 0.06', state: 'ok' },
    { label: 'Cedar policy', meta: 'Allow · amount <= $5,000', state: 'ok' },
    { label: 'Critic (2nd provider)', meta: 'Agrees · 0.91', state: 'ok' },
    { label: 'Settlement hold', meta: '20s cooling-off window', state: 'run' },
  ]
  return (
    <div className="relative">
      <div className="absolute -inset-6 rounded-[28px] bg-gradient-to-tr from-emerald-500/20 via-sky-500/10 to-violet-500/20 blur-2xl" />
      <Card className="relative overflow-hidden shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between border-b border-white/5 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
          </div>
          <span className="font-mono text-[11px] text-slate-500">thread · inv-8f21c0</span>
        </div>
        <div className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs text-slate-500">Vendor</p>
              <p className="font-semibold text-white">Office Depot #4471</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Amount</p>
              <p className="font-mono font-semibold text-white">$94.20</p>
            </div>
          </div>
          <ul className="mt-5 space-y-2.5">
            {steps.map((s) => (
              <li key={s.label} className="flex items-center justify-between rounded-lg bg-white/[0.025] px-3 py-2">
                <span className="flex items-center gap-2.5 text-sm text-slate-200">
                  {s.state === 'ok'
                    ? <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    : <span className="h-2.5 w-2.5 animate-pulse-ring rounded-full bg-emerald-400 mx-[3px]" />}
                  {s.label}
                </span>
                <span className="font-mono text-[11px] text-slate-500">{s.meta}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between rounded-lg border border-emerald-400/20 bg-emerald-400/[0.06] px-3 py-2.5">
            <span className="flex items-center gap-2 text-xs font-medium text-emerald-300"><Lock className="h-3.5 w-3.5" /> Audit entry hash-chained</span>
            <span className="font-mono text-[11px] text-emerald-300/70">9f3a…c21e</span>
          </div>
        </div>
      </Card>
    </div>
  )
}

const OUTCOME = {
  'inv-01': { icon: CheckCircle2, tone: 'text-emerald-400', text: 'Auto-approved and settled to the ledger' },
  'inv-02': { icon: AlertTriangle, tone: 'text-amber-400', text: 'Escalated: needs two human approvers' },
  'inv-03': { icon: XCircle, tone: 'text-rose-400', text: 'Blocked by guardrail before any agent acts' },
  'inv-04': { icon: Eye, tone: 'text-sky-400', text: '5 PII entities redacted, then paid' },
  'inv-05': { icon: FileWarning, tone: 'text-violet-400', text: 'High risk 0.91, routed to human review' },
}

export default function Home() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_top,black,transparent_75%)]" />
        <div className="absolute -top-40 left-1/2 h-[28rem] w-[60rem] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-6 pb-20 pt-16 lg:grid-cols-[1.1fr_0.9fr] lg:pt-24">
          <div className="animate-fade-up">
            <Badge tone="emerald"><Sparkles className="h-3 w-3" /> Agentic AI · FinOps · AI Governance</Badge>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-6xl">
              AI agents that move money, <span className="text-gradient">governed at every step.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-400">
              {PROJECT.name} is a multi-agent platform that reads invoices, scores fraud risk, routes approvals and executes
              vendor payments, wrapped in six independently verifiable layers of AI governance.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <LinkButton to="/demo"><Play className="h-4 w-4" /> Run the live demo</LinkButton>
              <LinkButton to="/architecture" variant="secondary">Explore architecture <ArrowRight className="h-4 w-4" /></LinkButton>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-slate-500">
              {['LangGraph', 'Cedar policy', 'LiteLLM gateway', 'SPIFFE identity', 'Hash-chained audit'].map((t) => (
                <span key={t} className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-500/80" />{t}</span>
              ))}
            </div>
          </div>
          <div className="animate-fade-up [animation-delay:120ms]"><HeroPreview /></div>
        </div>
      </section>

      {/* Stats */}
      <section className="border-y border-white/5 bg-ink-900/40">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-px px-6 md:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.label} className="px-4 py-8 text-center">
              <p className="text-4xl font-bold tracking-tight text-white">{s.value}</p>
              <p className="mt-1 text-sm font-medium text-slate-300">{s.label}</p>
              <p className="mt-1 text-xs text-slate-500">{s.hint}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Problem / approach */}
      <section className="mx-auto max-w-7xl px-6 py-24">
        <SectionHeader
          eyebrow="Why it matters"
          title="When an agent can approve payments, a bug becomes a financial loss."
          subtitle="Custodian shows that an agent fleet can be trusted with that authority because every governance layer around it does real, load-bearing work. Nothing is mocked: real datasets, real models and a real double-entry ledger."
        />
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[
            { icon: Banknote, title: 'The risk', body: 'Prompt injection, hallucinated totals, runaway spend and over-privileged agents can all turn directly into money leaving the business.' },
            { icon: Workflow, title: 'The approach', body: 'Agents propose; independent controls decide. Policy-as-code, a second-provider critic, confidence gates, dry-runs and a settlement hold sit between every decision and the ledger.' },
            { icon: ShieldCheck, title: 'The proof', body: 'Each control is independently demonstrable. 27 reproducible scenarios make every guardrail fail or pass a real, live test.' },
          ].map((c) => (
            <Card key={c.title} className="p-7">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300 ring-1 ring-inset ring-emerald-400/25"><c.icon className="h-5 w-5" /></span>
              <h3 className="mt-5 text-lg font-semibold text-white">{c.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{c.body}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Pipeline */}
      <section className="border-y border-white/5 bg-ink-900/30">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHeader eyebrow="How it works" title="One invoice, four agents, many checkpoints." subtitle="A durable LangGraph state machine checkpointed in Postgres. Any step can pause for a human and resume exactly where it left off." />
            <LinkButton to="/architecture" variant="secondary" size="sm">Full architecture <ArrowRight className="h-4 w-4" /></LinkButton>
          </div>
          <Card className="mt-10 p-6"><PipelineDiagram /></Card>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {AGENTS.map((a) => (
              <Card key={a.id} className="p-6 transition-colors hover:border-white/15">
                <a.icon className="h-6 w-6 text-emerald-300" />
                <h3 className="mt-4 font-semibold text-white">{a.name}</h3>
                <p className="mt-1 font-mono text-[11px] text-slate-500">{a.provider}</p>
                <p className="mt-3 text-sm leading-relaxed text-slate-400">{a.summary}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Governance layers */}
      <section className="mx-auto max-w-7xl px-6 py-24">
        <SectionHeader center eyebrow="Defense in depth" title="Six governance layers, each one independently provable." subtitle="Every layer is a real control enforced by real infrastructure, not a description of what it would theoretically do." />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {LAYERS.map((l, i) => {
            const c = LAYER_COLORS[l.color]
            return (
              <Link key={l.id} to={`/governance#${l.id}`} className="card group p-7 transition-all hover:-translate-y-0.5 hover:border-white/15">
                <div className="flex items-center justify-between">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-xl ring-1 ring-inset ${c.bg} ${c.text} ${c.ring}`}><l.icon className="h-5 w-5" /></span>
                  <span className="font-mono text-xs text-slate-600">0{i + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold text-white">{l.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{l.headline}</p>
                <div className="mt-5 flex flex-wrap gap-1.5">
                  {l.tools.map((t) => <span key={t} className="rounded-md bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-400">{t}</span>)}
                </div>
                <span className={`mt-5 inline-flex items-center gap-1 text-sm font-medium ${c.text}`}>View controls <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" /></span>
              </Link>
            )
          })}
        </div>
      </section>

      {/* Sample outcomes */}
      <section className="border-y border-white/5 bg-ink-900/30">
        <div className="mx-auto grid max-w-7xl gap-12 px-6 py-24 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <SectionHeader eyebrow="See it decide" title="Five invoices. Five different code paths." subtitle="The demo replays the real sample invoices from the repository. Watch the guardrail stop an injection, Presidio redact PII and Cedar force dual human approval." />
            <LinkButton to="/demo" className="mt-8"><Play className="h-4 w-4" /> Try them in the demo</LinkButton>
          </div>
          <div className="space-y-3">
            {SAMPLE_INVOICES.map((inv) => {
              const o = OUTCOME[inv.id]
              const total = inv.ocr.find((l) => l.startsWith('Total'))
              return (
                <Card key={inv.id} className="flex items-center gap-4 p-4">
                  <o.icon className={`h-5 w-5 shrink-0 ${o.tone}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{inv.ocr[0]}</p>
                    <p className="text-xs text-slate-500">{o.text}</p>
                  </div>
                  <span className="hidden font-mono text-sm text-slate-300 sm:block">{total?.replace('Total: ', '$')}</span>
                  <Badge tone={inv.tagColor}>{inv.tag}</Badge>
                </Card>
              )
            })}
          </div>
        </div>
      </section>

      {/* Tech stack */}
      <section className="mx-auto max-w-7xl px-6 py-24">
        <SectionHeader center eyebrow="Built with" title="A production-grade, fully containerised stack." subtitle="Every service runs locally under Docker Compose with health checks, restart policies and secrets pulled from a vault at startup." />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TECH_STACK.map((g) => (
            <Card key={g.group} className="p-6">
              <p className="text-sm font-semibold text-white">{g.group}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {g.items.map((t) => <span key={t} className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-xs text-slate-300">{t}</span>)}
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-6 pb-24">
        <div className="relative overflow-hidden rounded-3xl border border-emerald-400/20 bg-gradient-to-br from-emerald-500/15 via-ink-900 to-sky-500/10 px-8 py-14 text-center sm:px-16">
          <div className="absolute inset-0 bg-grid opacity-40" />
          <div className="relative">
            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">See the governance layers in action.</h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-400">Submit an invoice, approve it as a controller, trip the kill switch mid-settlement and tamper with the audit log, all in your browser.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <LinkButton to="/demo"><Play className="h-4 w-4" /> Launch demo</LinkButton>
              <LinkButton to="/console" variant="secondary">Open operator console</LinkButton>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
