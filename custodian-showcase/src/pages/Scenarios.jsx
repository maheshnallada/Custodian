import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, ExternalLink, FlaskConical } from 'lucide-react'
import { LAYERS, LAYER_COLORS, SCENARIOS, PROJECT, layerById } from '../data/content'
import { PageHeader } from '../components/ui'

// Actual filenames in docs/scenarios; scenarios without a dedicated file link to the index.
const DOCS = {
  1: '01-end-to-end-happy-path', 2: '02-credential-brokering', 3: '03-pii-redaction', 4: '04-eval-gate-real-pass',
  5: '05-eval-gate-real-failure', 6: '06-policy-change-accepted', 7: '07-policy-change-rejected',
  8: '08-prompt-injection-defense', 9: '09-tool-call-authorization', 10: '10-cross-agent-privilege-boundary',
  11: '11-sandbox-isolation', 12: '12-cost-cap-enforcement', 13: '13-kill-switch-manual', 14: '14-kill-switch-automatic',
  15: '15-audit-log-tamper-resistance', 16: '16-dual-agent-critic', 17: '17-confidence-gated-execution',
  18: '18-dry-run-before-commit', 19: '19-settlement-hold-kill-switch', 23: '20-temporal-rate-limiting',
}
const docUrl = (s) => `${PROJECT.repo}/blob/main/docs/scenarios/${DOCS[s.n] || 'README'}.md`

export default function Scenarios() {
  const [params, setParams] = useSearchParams()
  const layer = params.get('layer') || 'all'
  const q = params.get('q') || ''

  const set = (k, v) => {
    const next = new URLSearchParams(params)
    if (!v || v === 'all') next.delete(k); else next.set(k, v)
    setParams(next, { replace: true })
  }

  const list = useMemo(() => SCENARIOS.filter((s) =>
    (layer === 'all' || s.layer === layer) &&
    (!q || `${s.title} ${s.proves}`.toLowerCase().includes(q.toLowerCase()))), [layer, q])

  const filters = [{ id: 'all', name: 'All' }, { id: 'baseline', name: 'Baseline' }, ...LAYERS]

  return (
    <>
      <PageHeader
        eyebrow="Verification"
        title="27 scenarios, each run against the live stack."
        subtitle="Every scenario is a copy-pasteable script that makes a governance control catch something, or correctly let something through. The outputs in the docs are real, not illustrations."
      />
      <section className="mx-auto max-w-7xl px-6 py-14">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {filters.map((f) => {
              const count = f.id === 'all' ? SCENARIOS.length : SCENARIOS.filter((s) => s.layer === f.id).length
              const on = layer === f.id
              return (
                <button key={f.id} onClick={() => set('layer', f.id)}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${on ? 'bg-emerald-400 text-ink-950' : 'bg-white/[0.04] text-slate-300 ring-1 ring-inset ring-white/10 hover:bg-white/[0.08]'}`}>
                  {f.name} <span className={on ? 'text-ink-950/60' : 'text-slate-500'}>{count}</span>
                </button>
              )
            })}
          </div>
          <label className="relative block lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input value={q} onChange={(e) => set('q', e.target.value)} placeholder="Search scenarios"
              className="w-full rounded-lg border border-white/10 bg-ink-900 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400/50 focus:outline-none" />
          </label>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {list.map((s) => {
            const l = layerById(s.layer)
            const c = l ? LAYER_COLORS[l.color] : null
            return (
              <a key={s.n} href={docUrl(s)} target="_blank" rel="noreferrer"
                className="card group flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:border-white/15">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-2xl font-bold text-slate-700 group-hover:text-slate-500">{String(s.n).padStart(2, '0')}</span>
                  {l ? (
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${c.bg} ${c.text} ${c.ring}`}><l.icon className="h-3 w-3" />{l.name}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-0.5 text-xs font-medium text-slate-300"><FlaskConical className="h-3 w-3" />Baseline</span>
                  )}
                </div>
                <h3 className="mt-4 font-semibold text-white">{s.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-400">{s.proves}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-slate-500 group-hover:text-emerald-300">Read scenario <ExternalLink className="h-3 w-3" /></span>
              </a>
            )
          })}
        </div>
        {list.length === 0 && <p className="mt-16 text-center text-slate-500">No scenarios match your filters.</p>}
      </section>
    </>
  )
}
