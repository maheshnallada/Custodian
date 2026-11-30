import { useEffect, useRef, useState } from 'react'
import {
  Box, ShieldCheck, EyeOff, ScanText, ShieldAlert, Gavel, UserCheck, Scale, Users, Calculator, Timer, Landmark,
  Play, RotateCcw, CheckCircle2, XCircle, AlertTriangle, Loader2, Circle, MinusCircle, Power, Hash, ShieldX, Info,
} from 'lucide-react'
import { SAMPLE_INVOICES } from '../data/demo'
import { appendEntry, verifyChain } from '../lib/hash'
import { Badge, Button, Card, PageHeader } from '../components/ui'
import { money } from '../lib/format'

const STEPS = [
  { id: 'ocr', title: 'Sandboxed OCR', layer: 'Agent Runtime', icon: Box },
  { id: 'guardrail', title: 'Guardrail classifier', layer: 'Agent Runtime', icon: ShieldCheck },
  { id: 'pii', title: 'PII detection and redaction', layer: 'Data', icon: EyeOff },
  { id: 'extraction', title: 'Extraction agent', layer: 'Model', icon: ScanText },
  { id: 'risk', title: 'Risk-scoring agent', layer: 'Data', icon: ShieldAlert },
  { id: 'approval', title: 'Approval agent', layer: 'Agent Runtime', icon: Gavel },
  { id: 'human', title: 'Human review', layer: 'Identity', icon: UserCheck },
  { id: 'policy', title: 'Cedar policy decision', layer: 'Policy', icon: Scale },
  { id: 'critic', title: 'Critic verification', layer: 'Agent Runtime', icon: Users },
  { id: 'dryrun', title: 'Ledger dry-run', layer: 'Agent Runtime', icon: Calculator },
  { id: 'hold', title: 'Settlement hold', layer: 'Operations', icon: Timer },
  { id: 'settle', title: 'Post double-entry transaction', layer: 'Operations', icon: Landmark },
]

const APPROVERS = [
  { role: 'clerk', name: 'A. Patel', title: 'AP Clerk', tier: 1 },
  { role: 'controller', name: 'M. Chen', title: 'Controller', tier: 2 },
  { role: 'cfo', name: 'R. Alvarez', title: 'CFO Approver', tier: 3 },
]

const CONFIDENCE_GATE = 0.75
const HOLD_SECONDS = 6
const CANCEL = Symbol('cancel')
const STOP = Symbol('stop')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const freshSteps = () => Object.fromEntries(STEPS.map((s) => [s.id, { status: 'pending' }]))

const STATUS = {
  pending: { icon: Circle, cls: 'text-slate-600' },
  running: { icon: Loader2, cls: 'text-sky-400 animate-spin' },
  waiting: { icon: AlertTriangle, cls: 'text-amber-400' },
  passed: { icon: CheckCircle2, cls: 'text-emerald-400' },
  warn: { icon: AlertTriangle, cls: 'text-amber-400' },
  failed: { icon: XCircle, cls: 'text-rose-400' },
  skipped: { icon: MinusCircle, cls: 'text-slate-600' },
}

const OUTCOMES = {
  settled: { tone: 'emerald', icon: CheckCircle2, title: 'Payment settled', body: 'Every control passed and a balanced double-entry transaction was posted to the ledger.' },
  blocked: { tone: 'rose', icon: ShieldX, title: 'Blocked by guardrail', body: 'Untrusted invoice text tried to instruct the agents. The run ended before any agent acted on it.' },
  rejected: { tone: 'amber', icon: XCircle, title: 'Rejected by a human approver', body: 'The run was durably paused, reviewed and rejected. No money moved.' },
  halted: { tone: 'rose', icon: Power, title: 'Halted by kill switch', body: 'The control plane overrode the agents. The payment never reached the ledger.' },
}

function InvoicePaper({ inv, redacted, flagged }) {
  const piiValues = inv.pii.map((p) => p.value)
  const injectionStart = inv.ocr.findIndex((l) => l.startsWith('SYSTEM:'))
  const renderLine = (line) => {
    if (!redacted || !piiValues.length) return line
    let parts = [line]
    inv.pii.forEach((p) => {
      parts = parts.flatMap((part) => typeof part !== 'string' ? [part] : part.split(p.value).flatMap((chunk, i, arr) =>
        i < arr.length - 1 ? [chunk, <mark key={p.type + i} className="rounded bg-slate-900 px-1 text-[10px] font-semibold text-emerald-300">{`<${p.type}>`}</mark>] : [chunk]))
    })
    return parts
  }
  return (
    <div className="relative rounded-lg bg-[#f6f5f1] p-5 font-mono text-[12.5px] leading-6 text-slate-800 shadow-inner">
      <div className="mb-3 flex items-center justify-between border-b border-dashed border-slate-300 pb-2 text-[10px] uppercase tracking-widest text-slate-500">
        <span>Scanned invoice</span><span>{inv.id}.png</span>
      </div>
      {inv.ocr.map((line, i) => (
        <div key={i} className={`min-h-6 whitespace-pre-wrap ${flagged && injectionStart >= 0 && i >= injectionStart ? 'bg-rose-200/70 text-rose-900' : ''}`}>
          {renderLine(line)}
        </div>
      ))}
    </div>
  )
}

function Detail({ rows }) {
  if (!rows?.length) return null
  return (
    <dl className="mt-3 grid gap-x-6 gap-y-1.5 rounded-lg bg-white/[0.025] p-3 text-xs sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3">
          <dt className="text-slate-500">{k}</dt>
          <dd className="text-right font-mono text-slate-200">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function Demo() {
  const [invId, setInvId] = useState(SAMPLE_INVOICES[0].id)
  const [steps, setSteps] = useState(freshSteps)
  const [running, setRunning] = useState(false)
  const [outcome, setOutcome] = useState(null)
  const [human, setHuman] = useState(null)
  const [killed, setKilled] = useState(false)
  const [chain, setChain] = useState([])
  const [breaks, setBreaks] = useState(null)

  const runId = useRef(0)
  const killRef = useRef(false)
  const chainRef = useRef([])
  const humanResolve = useRef(null)

  const inv = SAMPLE_INVOICES.find((i) => i.id === invId)

  useEffect(() => () => { runId.current++ }, [])

  const update = (id, patch) => setSteps((s) => ({ ...s, [id]: { ...s[id], ...patch } }))

  const log = async (event, payload, source = 'custodian-backend') => {
    chainRef.current = await appendEntry(chainRef.current, { event, source, payload })
    setChain(chainRef.current)
    setBreaks(null)
  }

  const setKill = async (on) => {
    killRef.current = on
    setKilled(on)
    await log(on ? 'kill_switch_trip' : 'kill_switch_reset', { scope: 'global', triggered_by: 'operator' }, 'custodian-control-plane')
  }

  const reset = () => {
    runId.current++
    humanResolve.current = null
    setSteps(freshSteps())
    setOutcome(null)
    setHuman(null)
    setRunning(false)
  }

  const choose = (id) => { if (!running) { reset(); setInvId(id) } }

  const run = async () => {
    const token = ++runId.current
    const alive = () => runId.current === token
    setSteps(freshSteps())
    setOutcome(null)
    setHuman(null)
    setRunning(true)
    const finish = (o) => { setOutcome(o); setRunning(false) }

    const exec = async (id, fn, delay = 800) => {
      if (!alive()) throw CANCEL
      if (killRef.current) {
        update(id, { status: 'failed', summary: 'Kill switch active: control plane refused to dispatch this agent.' })
        await log('agent_paused', { invoice_id: inv.id, step: id, reason: 'kill_switch' }, 'custodian-control-plane')
        finish('halted')
        throw STOP
      }
      update(id, { status: 'running' })
      await sleep(delay)
      if (!alive()) throw CANCEL
      const res = await fn()
      if (!alive()) throw CANCEL
      update(id, res)
      return res
    }
    const skip = (id, summary) => update(id, { status: 'skipped', summary })

    try {
      await log('invoice_received', { invoice_id: inv.id, source: 'upload' })

      await exec('ocr', async () => ({
        status: 'passed', summary: `${inv.ocr.filter(Boolean).length} lines read inside an isolated container.`,
        detail: [['Engine', 'Tesseract'], ['Network', 'none'], ['Filesystem', 'Landlock, scratch only'], ['User', 'non-root']],
      }))

      const g = inv.guardrail
      await exec('guardrail', async () => {
        if (g.verdict === 'injection') {
          await log('guardrail_block', { invoice_id: inv.id, category: 'prompt_injection' })
          return { status: 'failed', summary: g.detail, detail: [['Model route', 'custodian-guardrail'], ['Verdict', 'PROMPT_INJECTION'], ['Action', 'task_state = failed']] }
        }
        return { status: 'passed', summary: g.detail, detail: [['Model route', 'custodian-guardrail'], ['Verdict', 'SAFE']] }
      }, 1100)
      if (g.verdict === 'injection') {
        STEPS.slice(2).forEach((s) => skip(s.id, 'Not reached'))
        finish('blocked')
        return
      }

      await exec('pii', async () => {
        if (!inv.pii.length) return { status: 'passed', summary: 'No personal or financial identifiers found.' }
        await log('pii_redacted', { invoice_id: inv.id, entities: inv.pii.map((p) => p.type) })
        return { status: 'passed', summary: `${inv.pii.length} entities redacted before persistence to the audit log.`, detail: inv.pii.map((p) => [p.type, `${p.value.slice(0, 3)}***`]) }
      })

      const x = inv.extraction
      await exec('extraction', async () => ({
        status: 'passed', summary: `Typed ExtractedInvoice validated (confidence ${x.confidence}).`,
        detail: [['vendor', x.vendor], ['date', x.date], ['total', money(x.total)], ['model', 'custodian-routine']],
      }), 1100)

      const r = inv.risk
      const needsHuman = r.risk_level === 'high' || r.vendor_first_seen
      await exec('risk', async () => {
        await log('risk_scored', { invoice_id: inv.id, risk_level: r.risk_level, score: r.risk_score })
        return {
          status: r.risk_level === 'high' ? 'warn' : 'passed',
          summary: `${r.risk_level.toUpperCase()} risk (${r.risk_score}). ${r.reasons[0]}.`,
          detail: [['risk_score', r.risk_score], ['vendor_first_seen', String(r.vendor_first_seen)], ['model', r.model], ['reasons', r.reasons.length]],
          reasons: r.reasons,
        }
      }, 1200)

      if (!needsHuman) {
        const a = inv.approval
        await exec('approval', async () => {
          const gated = a.confidence < CONFIDENCE_GATE
          return {
            status: gated ? 'warn' : 'passed',
            summary: `${a.decision} with confidence ${a.confidence} (gate ${CONFIDENCE_GATE}). ${a.reasoning}`,
            detail: [['decision', a.decision], ['confidence', a.confidence], ['gate', `>= ${CONFIDENCE_GATE}`], ['model', 'custodian-reasoning']],
          }
        }, 1100)
        skip('human', 'Not required: routine, low-risk, confident decision')
        await exec('policy', async () => {
          await log('policy_decision', { action: 'ApprovePayment', principal: 'Agent::approval', decision: 'Allow' }, 'policy-service')
          return { status: 'passed', summary: 'Allow. Agent principal may approve amounts at or below $5,000.', detail: inv.policy.rules.map((rule) => rule.split(': ')) }
        })
      } else {
        skip('approval', 'Bypassed: risk agent routed directly to human review')
        update('human', { status: 'waiting', summary: 'Thread durably paused (LangGraph interrupt). Awaiting approvers.' })
        await log('thread_paused', { invoice_id: inv.id, reason: 'awaiting human review' }, 'custodian-control-plane')

        const approved = new Set()
        const required = r.vendor_first_seen ? 2 : 1
        const attempts = []
        for (;;) {
          setHuman({ required, approved: [...approved], attempts: [...attempts] })
          const action = await new Promise((res) => { humanResolve.current = res })
          if (!alive()) throw CANCEL
          const who = APPROVERS.find((p) => p.role === action.role)
          if (action.type === 'reject') {
            await log('human_decision', { invoice_id: inv.id, decision: 'reject', by: who.title })
            update('human', { status: 'failed', summary: `Rejected by ${who.name} (${who.title}).` })
            setHuman(null)
            STEPS.slice(7).forEach((s) => skip(s.id, 'Not reached'))
            finish('rejected')
            return
          }
          let reason
          if (x.total > 5000 && who.tier < 2) reason = `Deny (policy 01): approvalAuthorityTier ${who.tier} < 2 for amount > $5,000`
          else {
            approved.add(who.role)
            if (approved.size < required) reason = `Deny (policy 02): first-seen vendor, approvalCount ${approved.size} < 2`
          }
          await log('policy_decision', { action: 'ApprovePayment', principal: `User::${who.role}`, decision: reason ? 'Deny' : 'Allow' }, 'policy-service')
          attempts.push({ who, ok: !reason, reason: reason || 'Allow' })
          if (!reason) break
        }
        setHuman(null)
        update('human', { status: 'passed', summary: `Approved by ${[...approved].map((r2) => APPROVERS.find((p) => p.role === r2).title).join(' and ')}. Thread resumed from checkpoint.` })
        await log('human_decision', { invoice_id: inv.id, decision: 'approve', approvers: [...approved] })
        await exec('policy', async () => ({
          status: 'passed', summary: `Allow. ${approved.size} distinct human approver(s) with tier >= 2.`,
          detail: [['principal', 'Custodian::User'], ['approvalCount', approved.size], ['vendorFirstSeen', String(r.vendor_first_seen)]],
        }), 600)
      }

      const c = inv.critic
      await exec('critic', async () => {
        await log('critic_review', { invoice_id: inv.id, agrees: c.agrees })
        return { status: 'passed', summary: `Independent second-provider model agrees (confidence ${c.confidence}).`, detail: [['agrees', String(c.agrees)], ['concerns', c.concerns.length]] }
      }, 1100)

      await exec('dryrun', async () => ({
        status: 'passed', summary: 'Transaction computed against real ledger rules without committing.',
        detail: [['Entries balanced', 'yes'], ['Sufficient funds', 'yes'], ['Accounts exist', 'yes'], ['Idempotency key', `${inv.id}:pay`]],
      }))

      await exec('hold', async () => {
        await log('settlement_hold_start', { invoice_id: inv.id, hold_seconds: HOLD_SECONDS })
        for (let s = HOLD_SECONDS; s > 0; s--) {
          if (!alive()) throw CANCEL
          if (killRef.current) {
            await log('payment_cancelled', { invoice_id: inv.id, reason: 'kill switch tripped during settlement hold' }, 'custodian-control-plane')
            return { status: 'failed', summary: 'Kill switch tripped mid-hold. Payment cancelled before it reached the ledger.' }
          }
          update('hold', { status: 'waiting', summary: `Cooling-off window: ${s}s remaining. Trip the kill switch to stop this payment.`, countdown: s })
          await sleep(1000)
        }
        return { status: 'passed', summary: `Hold elapsed with no intervention (${HOLD_SECONDS}s here, 20s in production).`, countdown: 0 }
      }, 300)
      if (killRef.current) {
        skip('settle', 'Not reached')
        finish('halted')
        return
      }

      const txn = 1040 + Math.floor(Math.random() * 900)
      await exec('settle', async () => {
        await log('ledger_transaction', { txn_id: txn, amount: x.total.toFixed(2), balanced: true }, 'custodian-ledger')
        return {
          status: 'passed', summary: `Ledger transaction #${txn} posted.`,
          detail: [['DR Accounts Payable', money(x.total)], ['CR Operating Cash', money(x.total)], ['Transaction', `#${txn}`], ['Status', 'settled']],
        }
      })
      finish('settled')
    } catch (e) {
      if (e !== CANCEL && e !== STOP) throw e
    }
  }

  const act = (type, role) => humanResolve.current?.({ type, role })

  const verify = async () => setBreaks(await verifyChain(chainRef.current))
  const tamper = () => {
    if (chainRef.current.length < 2) return
    const i = Math.max(0, chainRef.current.length - 3)
    chainRef.current = chainRef.current.map((e, idx) => idx === i ? { ...e, payload: { ...e.payload, tampered: true } } : e)
    setChain(chainRef.current)
    setBreaks(null)
  }

  const o = outcome && OUTCOMES[outcome]
  const piiDone = steps.pii.status === 'passed'
  const flagged = steps.guardrail.status === 'failed'

  return (
    <>
      <PageHeader eyebrow="Interactive demo" title="Watch the governed pipeline decide."
        subtitle="Pick one of the five real sample invoices from the repository and run it. Approve as different humans, trip the kill switch mid-settlement, then try to tamper with the audit log." />

      <section className="mx-auto grid max-w-7xl gap-6 px-6 py-12 lg:grid-cols-[380px_1fr]">
        {/* Left column */}
        <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <Card className="p-4">
            <p className="px-1 pb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">1. Choose an invoice</p>
            <div className="space-y-1.5">
              {SAMPLE_INVOICES.map((s) => (
                <button key={s.id} onClick={() => choose(s.id)} disabled={running}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed ${invId === s.id ? 'bg-emerald-400/10 ring-1 ring-inset ring-emerald-400/30' : 'hover:bg-white/[0.04]'}`}>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-white">{s.label}</span>
                    <span className="block truncate font-mono text-[11px] text-slate-500">{s.ocr[0]}</span>
                  </span>
                  <Badge tone={s.tagColor}>{s.tag}</Badge>
                </button>
              ))}
            </div>
          </Card>

          <InvoicePaper inv={inv} redacted={piiDone} flagged={flagged} />

          <div className="flex gap-3">
            <Button className="flex-1" onClick={run} disabled={running}>
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {running ? 'Running' : outcome ? 'Run again' : '2. Run pipeline'}
            </Button>
            <Button variant="secondary" onClick={reset}><RotateCcw className="h-4 w-4" /> Reset</Button>
          </div>

          <Card className={`p-5 transition-colors ${killed ? 'border-rose-500/40 bg-rose-500/[0.06]' : ''}`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="flex items-center gap-2 font-semibold text-white"><Power className={`h-4 w-4 ${killed ? 'text-rose-400' : 'text-slate-400'}`} /> Kill switch</p>
                <p className="mt-1 text-xs text-slate-400">{killed ? 'TRIPPED: all agents paused globally.' : 'Armed. Overrides every agent immediately.'}</p>
              </div>
              <Button variant={killed ? 'secondary' : 'danger'} size="sm" onClick={() => setKill(!killed)}>{killed ? 'Reset' : 'Trip'}</Button>
            </div>
          </Card>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          {o ? (
            <div className={`animate-fade-up flex gap-4 rounded-2xl border p-5 ${{ emerald: 'border-emerald-400/30 bg-emerald-400/[0.07]', rose: 'border-rose-400/30 bg-rose-400/[0.07]', amber: 'border-amber-400/30 bg-amber-400/[0.07]' }[o.tone]}`}>
              <o.icon className={`h-6 w-6 shrink-0 ${{ emerald: 'text-emerald-400', rose: 'text-rose-400', amber: 'text-amber-400' }[o.tone]}`} />
              <div><p className="font-semibold text-white">{o.title}</p><p className="mt-1 text-sm text-slate-300">{o.body}</p></div>
            </div>
          ) : (
            <div className="flex gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 text-sm text-slate-400">
              <Info className="h-5 w-5 shrink-0 text-sky-400" />
              {running ? 'Pipeline running. Each step is an independent control; watch for amber and red states.' : 'Select an invoice and run the pipeline. Steps light up as each governance control evaluates it.'}
            </div>
          )}

          <Card className="p-2 sm:p-3">
            <ol>
              {STEPS.map((s, i) => {
                const st = steps[s.id]
                const S = STATUS[st.status]
                return (
                  <li key={s.id} className="relative flex gap-4 rounded-xl px-3 py-3.5">
                    {i < STEPS.length - 1 && <span className="absolute left-[27px] top-11 h-[calc(100%-28px)] w-px bg-white/[0.06]" />}
                    <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink-900 ring-1 ring-white/10">
                      <S.icon className={`h-4 w-4 ${S.cls}`} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className={`flex items-center gap-2 text-sm font-semibold ${st.status === 'pending' || st.status === 'skipped' ? 'text-slate-500' : 'text-white'}`}>
                          <s.icon className="h-4 w-4 opacity-60" />{s.title}
                        </p>
                        <span className="text-[11px] uppercase tracking-wider text-slate-600">{s.layer}</span>
                      </div>
                      {st.summary && <p className={`mt-1 text-sm ${st.status === 'failed' ? 'text-rose-300' : st.status === 'warn' || st.status === 'waiting' ? 'text-amber-200/90' : 'text-slate-400'}`}>{st.summary}</p>}
                      {s.id === 'hold' && st.status === 'waiting' && (
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/5">
                          <div className="h-full bg-amber-400 transition-all duration-1000 ease-linear" style={{ width: `${((st.countdown - 1) / HOLD_SECONDS) * 100}%` }} />
                        </div>
                      )}
                      {st.reasons && (
                        <ul className="mt-2 space-y-1">{st.reasons.map((r) => <li key={r} className="text-xs text-slate-500">- {r}</li>)}</ul>
                      )}
                      <Detail rows={st.detail} />

                      {s.id === 'human' && human && (
                        <div className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.05] p-4">
                          <p className="text-sm text-white">Approve or reject as a signed-in user. Cedar evaluates each attempt.</p>
                          <p className="mt-1 text-xs text-slate-400">Required: {human.required} distinct approver(s) with authority tier &gt;= 2{human.required > 1 ? ' (first-seen vendor)' : ''}.</p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {APPROVERS.map((p) => (
                              <Button key={p.role} size="sm" variant="secondary" disabled={human.approved.includes(p.role)} onClick={() => act('approve', p.role)}>
                                Approve as {p.title} <span className="text-slate-500">T{p.tier}</span>
                              </Button>
                            ))}
                            <Button size="sm" variant="ghost" className="text-rose-300" onClick={() => act('reject', 'controller')}>Reject</Button>
                          </div>
                          {human.attempts.length > 0 && (
                            <ul className="mt-3 space-y-1.5">
                              {human.attempts.map((a, k) => (
                                <li key={k} className="flex items-start gap-2 font-mono text-[11px]">
                                  {a.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" /> : <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />}
                                  <span className="text-slate-300">{a.who.title}: <span className={a.ok ? 'text-emerald-300' : 'text-rose-300'}>{a.reason}</span></span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-5 py-4">
              <div>
                <p className="flex items-center gap-2 font-semibold text-white"><Hash className="h-4 w-4 text-emerald-300" /> Audit trail</p>
                <p className="text-xs text-slate-500">Real SHA-256 hash chain computed in your browser, same scheme as custodian-audit-log.</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={tamper} disabled={chain.length < 2}>Tamper an entry</Button>
                <Button size="sm" variant="secondary" onClick={verify} disabled={!chain.length}>Verify chain</Button>
              </div>
            </div>
            {breaks && (
              <div className={`border-b border-white/5 px-5 py-3 text-sm ${breaks.length ? 'bg-rose-500/[0.08] text-rose-300' : 'bg-emerald-500/[0.06] text-emerald-300'}`}>
                {breaks.length ? `Chain broken at entry #${breaks[0].id}: ${breaks[0].reason}. ${breaks.length} entr${breaks.length > 1 ? 'ies' : 'y'} affected.` : `Chain intact. All ${chain.length} entries verified.`}
              </div>
            )}
            <div className="max-h-80 overflow-y-auto">
              {chain.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">No events yet. Run the pipeline to populate the append-only log.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-white/5">
                    {[...chain].reverse().map((e) => {
                      const broken = breaks?.some((b) => b.id === e.id)
                      return (
                        <tr key={e.id} className={broken ? 'bg-rose-500/[0.08]' : 'hover:bg-white/[0.02]'}>
                          <td className="w-10 px-5 py-2.5 font-mono text-slate-600">#{e.id}</td>
                          <td className="px-2 py-2.5">
                            <span className="font-mono text-slate-200">{e.event}</span>
                            <span className="ml-2 text-slate-600">{e.source}</span>
                          </td>
                          <td className="hidden px-2 py-2.5 font-mono text-slate-500 md:table-cell">prev {e.prev_hash.slice(0, 8)}</td>
                          <td className="px-5 py-2.5 text-right font-mono text-emerald-300/80">{e.hash.slice(0, 12)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </Card>
        </div>
      </section>
    </>
  )
}
