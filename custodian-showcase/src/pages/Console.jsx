import { useState } from 'react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  TrendingUp, TrendingDown, Power, LayoutDashboard, UserCheck, Wallet, FileCode2, Activity, CheckCircle2, Clock,
  ShieldX, XCircle, PauseCircle, HeartPulse, Ban, Bird,
} from 'lucide-react'
import { KPI, THROUGHPUT, AGENT_SPEND, DECISIONS, RECENT_RUNS, APPROVAL_QUEUE, POLICIES } from '../data/demo'
import { Badge, Button, Card } from '../components/ui'
import { money } from '../lib/format'

const TABS = [
  { id: 'overview', label: 'Pipeline', icon: LayoutDashboard },
  { id: 'approvals', label: 'Approvals', icon: UserCheck },
  { id: 'ledger', label: 'Ledger & Cost', icon: Wallet },
  { id: 'policies', label: 'Policies', icon: FileCode2 },
  { id: 'kill', label: 'Kill Switch', icon: Power },
]

const STATE = {
  settled: { tone: 'emerald', icon: CheckCircle2, label: 'Settled' },
  awaiting_human: { tone: 'amber', icon: Clock, label: 'Awaiting human' },
  blocked: { tone: 'rose', icon: ShieldX, label: 'Blocked' },
  rejected: { tone: 'slate', icon: XCircle, label: 'Rejected' },
  held: { tone: 'sky', icon: PauseCircle, label: 'Settlement hold' },
}

const tooltipStyle = {
  contentStyle: { background: '#0b1120', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, fontSize: 12 },
  labelStyle: { color: '#e2e8f0' },
  cursor: { fill: 'rgba(255,255,255,0.03)' },
}

function Panel({ title, sub, action, children, className = '' }) {
  return (
    <Card className={`overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-white/5 px-5 py-4">
        <div><p className="font-semibold text-white">{title}</p>{sub && <p className="text-xs text-slate-500">{sub}</p>}</div>
        {action}
      </div>
      {children}
    </Card>
  )
}

function Overview() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {KPI.map((k) => (
          <Card key={k.label} className="p-5">
            <p className="text-sm text-slate-400">{k.label}</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-white">{k.value}</p>
            <p className={`mt-2 flex items-center gap-1 text-xs font-medium ${k.up ? 'text-emerald-400' : 'text-sky-400'}`}>
              {k.up ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}{k.delta} <span className="text-slate-500">vs last week</span>
            </p>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Invoice throughput" sub="Last 7 days by routing outcome">
          <div className="h-72 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={THROUGHPUT} margin={{ left: -18, right: 8, top: 8 }}>
                <defs>
                  {[['auto', '#34d399'], ['human', '#38bdf8'], ['blocked', '#f43f5e']].map(([k, c]) => (
                    <linearGradient key={k} id={`g-${k}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={c} stopOpacity={0.35} /><stop offset="100%" stopColor={c} stopOpacity={0} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="day" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip {...tooltipStyle} />
                <Area type="monotone" dataKey="auto" name="Auto-approved" stroke="#34d399" strokeWidth={2} fill="url(#g-auto)" />
                <Area type="monotone" dataKey="human" name="Human review" stroke="#38bdf8" strokeWidth={2} fill="url(#g-human)" />
                <Area type="monotone" dataKey="blocked" name="Blocked" stroke="#f43f5e" strokeWidth={2} fill="url(#g-blocked)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Decision mix" sub="All-time, 1,284 runs">
          <div className="flex h-72 items-center gap-2 p-4">
            <div className="h-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={DECISIONS} dataKey="value" innerRadius="58%" outerRadius="85%" paddingAngle={2} stroke="none">
                    {DECISIONS.map((d) => <Cell key={d.name} fill={d.color} />)}
                  </Pie>
                  <Tooltip {...tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="space-y-2.5 pr-2">
              {DECISIONS.map((d) => (
                <li key={d.name} className="text-xs">
                  <span className="flex items-center gap-2 text-slate-400"><span className="h-2 w-2 rounded-full" style={{ background: d.color }} />{d.name}</span>
                  <span className="ml-4 font-mono text-sm text-white">{d.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>

      <Panel title="Live runs" sub="Each row is a checkpointed LangGraph thread" action={<span className="flex items-center gap-2 text-xs text-emerald-300"><span className="h-2 w-2 animate-pulse-ring rounded-full bg-emerald-400" />Polling</span>}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-slate-500">
              <tr><th className="px-5 py-3 font-medium">Thread</th><th className="px-3 py-3 font-medium">Vendor</th><th className="px-3 py-3 text-right font-medium">Amount</th><th className="px-3 py-3 font-medium">Risk</th><th className="px-3 py-3 font-medium">State</th><th className="px-5 py-3 text-right font-medium">Age</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {RECENT_RUNS.map((r) => {
                const s = STATE[r.state]
                return (
                  <tr key={r.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-3 font-mono text-xs text-slate-400">{r.id}</td>
                    <td className="px-3 py-3 text-white">{r.vendor}</td>
                    <td className="px-3 py-3 text-right font-mono text-slate-200">{money(r.amount)}</td>
                    <td className="px-3 py-3"><Badge tone={{ low: 'emerald', medium: 'amber', high: 'rose' }[r.risk] || 'slate'}>{r.risk}</Badge></td>
                    <td className="px-3 py-3"><Badge tone={s.tone}><s.icon className="h-3 w-3" />{s.label}</Badge></td>
                    <td className="px-5 py-3 text-right text-xs text-slate-500">{r.age} ago</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}

function Approvals() {
  const [queue, setQueue] = useState(APPROVAL_QUEUE)
  const [log, setLog] = useState([])
  const decide = (item, approve) => {
    if (!approve) {
      setQueue((q) => q.filter((i) => i.id !== item.id))
      setLog((l) => [{ id: item.id, text: 'Rejected by Controller. Thread ended.', ok: false }, ...l])
      return
    }
    const approvals = item.approvals + 1
    if (approvals < item.required) {
      setQueue((q) => q.map((i) => (i.id === item.id ? { ...i, approvals } : i)))
      setLog((l) => [{ id: item.id, text: `Cedar Deny: approvalCount ${approvals} < ${item.required} (first-seen vendor). Awaiting second approver.`, ok: false }, ...l])
    } else {
      setQueue((q) => q.filter((i) => i.id !== item.id))
      setLog((l) => [{ id: item.id, text: 'Cedar Allow. Thread resumed from checkpoint into payment execution.', ok: true }, ...l])
    }
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <Panel title="Pending human review" sub="Signed in as M. Chen, Controller (approval tier 2)">
        {queue.length === 0 ? <p className="px-5 py-12 text-center text-sm text-slate-500">Queue is empty. Nice work.</p> : (
          <ul className="divide-y divide-white/5">
            {queue.map((i) => (
              <li key={i.id} className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-white">{i.vendor}</p>
                    <span className="font-mono text-xs text-slate-500">{i.id}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-400">{i.reason}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm text-white">{money(i.amount)}</span>
                    <Badge tone={i.risk > 0.6 ? 'rose' : 'amber'}>risk {i.risk}</Badge>
                    <Badge tone="sky">{i.approvals}/{i.required} approvals</Badge>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => decide(i, true)}>Approve</Button>
                  <Button size="sm" variant="secondary" onClick={() => decide(i, false)}>Reject</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Decision log" sub="Every attempt is evaluated by the Policy Decision Point">
        <ul className="space-y-3 p-5">
          {log.length === 0 && <li className="text-sm text-slate-500">Approve or reject an item to see the policy outcome.</li>}
          {log.map((l, k) => (
            <li key={k} className="flex gap-3 text-sm">
              {l.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />}
              <span><span className="font-mono text-xs text-slate-500">{l.id}</span><br /><span className="text-slate-300">{l.text}</span></span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  )
}

function Ledger() {
  const accounts = [
    { name: 'Operating Cash', type: 'asset', balance: 2384116.42 },
    { name: 'Accounts Payable', type: 'liability', balance: 61204.9 },
    { name: 'Vendor Clearing', type: 'liability', balance: 0 },
    { name: 'Expense: Supplies', type: 'expense', balance: 148922.18 },
  ]
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {accounts.map((a) => (
          <Card key={a.name} className="p-5">
            <div className="flex items-center justify-between"><p className="text-sm text-slate-400">{a.name}</p><Badge>{a.type}</Badge></div>
            <p className="mt-3 font-mono text-2xl font-semibold text-white">{money(a.balance)}</p>
          </Card>
        ))}
      </div>
      <Panel title="LLM spend by agent (today)" sub="Per-agent virtual keys with daily budget caps enforced at the LiteLLM gateway">
        <div className="h-80 p-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={AGENT_SPEND} margin={{ left: -10, right: 8, top: 8 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis dataKey="agent" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
              <Tooltip {...tooltipStyle} formatter={(v) => `$${Number(v).toFixed(2)}`} />
              <Bar dataKey="cap" name="Daily cap" fill="rgba(148,163,184,0.15)" radius={[6, 6, 0, 0]} />
              <Bar dataKey="spent" name="Spent" fill="#34d399" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </div>
  )
}

function Policies() {
  const [sel, setSel] = useState(0)
  const p = POLICIES[sel]
  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <Card className="p-2">
        {POLICIES.map((x, i) => (
          <button key={x.file} onClick={() => setSel(i)} className={`w-full rounded-lg px-3 py-3 text-left transition-colors ${sel === i ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}`}>
            <p className="text-sm font-medium text-white">{x.title}</p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">{x.file}</p>
          </button>
        ))}
      </Card>
      <Panel title={p.title} sub={`policies/${p.file}`} action={<Badge tone="emerald"><CheckCircle2 className="h-3 w-3" />Validated</Badge>}>
        <pre className="overflow-x-auto p-5 font-mono text-[12.5px] leading-relaxed text-slate-300">{p.code}</pre>
      </Panel>
    </div>
  )
}

function KillSwitch() {
  const [tripped, setTripped] = useState(false)
  const triggers = [
    { icon: HeartPulse, title: 'Missed heartbeats', body: 'Trips if no agent has sent a heartbeat within the watchdog window.' },
    { icon: Ban, title: 'Repeated policy denials', body: 'Trips a specific agent after N Cedar denials inside a rolling window.' },
    { icon: Bird, title: 'Canary vendor touched', body: 'Trips instantly if any agent touches a vendor no legitimate flow ever uses.' },
  ]
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <Card className={`p-8 text-center transition-colors ${tripped ? 'border-rose-500/40 bg-rose-500/[0.06]' : ''}`}>
        <button onClick={() => setTripped((t) => !t)} aria-label="Toggle kill switch"
          className={`mx-auto flex h-36 w-36 items-center justify-center rounded-full border-4 transition-all ${tripped ? 'border-rose-400 bg-rose-500 text-white shadow-[0_0_60px_rgba(244,63,94,0.45)]' : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'}`}>
          <Power className="h-14 w-14" />
        </button>
        <p className="mt-6 text-xl font-bold text-white">{tripped ? 'Tripped: all agents paused' : 'Armed'}</p>
        <p className="mt-2 text-sm text-slate-400">{tripped ? 'In-flight settlement holds are cancelled. Reset requires controller role.' : 'A manual trip overrides every agent, every policy and every in-flight run immediately.'}</p>
        <div className="mt-6 grid grid-cols-3 gap-2 text-xs">
          {['Global', 'Per agent', 'Per thread'].map((s) => <span key={s} className="rounded-md bg-white/[0.04] px-2 py-1.5 text-slate-300">{s}</span>)}
        </div>
      </Card>
      <Panel title="Automatic triggers" sub="custodian-control-plane watchdog loop, no human required">
        <ul className="divide-y divide-white/5">
          {triggers.map((t) => (
            <li key={t.title} className="flex gap-4 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-400/10 text-rose-300 ring-1 ring-inset ring-rose-400/25"><t.icon className="h-5 w-5" /></span>
              <div className="flex-1">
                <div className="flex items-center justify-between"><p className="font-medium text-white">{t.title}</p><Badge tone="emerald"><Activity className="h-3 w-3" />Watching</Badge></div>
                <p className="mt-1 text-sm text-slate-400">{t.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  )
}

const VIEWS = { overview: Overview, approvals: Approvals, ledger: Ledger, policies: Policies, kill: KillSwitch }

export default function Console() {
  const [tab, setTab] = useState('overview')
  const View = VIEWS[tab]
  return (
    <section className="mx-auto max-w-7xl px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300/90">Operator console</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Finance operations overview</h1>
          <p className="mt-2 text-sm text-slate-400">Simulated data modelled on the production Next.js console. Interact with approvals, policies and the kill switch.</p>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-ink-900/70 px-4 py-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-sky-500 text-xs font-bold text-ink-950">MC</span>
          <div className="text-xs"><p className="font-medium text-white">M. Chen</p><p className="text-slate-500">Controller · Keycloak SSO</p></div>
        </div>
      </div>

      <div className="mt-8 flex gap-1 overflow-x-auto border-b border-white/5">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${tab === t.id ? 'border-emerald-400 text-white' : 'border-transparent text-slate-400 hover:text-white'}`}>
            <t.icon className="h-4 w-4" />{t.label}
          </button>
        ))}
      </div>

      <div className="mt-8 animate-fade-up" key={tab}><View /></div>
    </section>
  )
}
