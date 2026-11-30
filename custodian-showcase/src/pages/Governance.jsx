import { useEffect, useState } from 'react'
import { useLocation, Link } from 'react-router-dom'
import { CheckCircle2, ArrowRight, Quote } from 'lucide-react'
import { LAYERS, LAYER_COLORS, SCENARIOS } from '../data/content'
import { Card, PageHeader } from '../components/ui'

export default function Governance() {
  const { hash } = useLocation()
  const [active, setActive] = useState(LAYERS[0].id)

  useEffect(() => {
    if (!hash) return
    const el = document.getElementById(hash.slice(1))
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }, [hash])

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-40% 0px -55% 0px' },
    )
    LAYERS.forEach((l) => { const el = document.getElementById(l.id); if (el) obs.observe(el) })
    return () => obs.disconnect()
  }, [])

  const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <>
      <PageHeader
        eyebrow="Governance model"
        title="Six layers. Every one fails a real test on its own."
        subtitle="Governance is not a dashboard bolted on afterwards. Each layer is enforced by separate infrastructure, so a failure in one is caught by another."
      >
        <Card className="mt-10 flex max-w-3xl gap-4 p-5">
          <Quote className="h-5 w-5 shrink-0 text-emerald-300" />
          <p className="text-sm leading-relaxed text-slate-300">
            Design principle: <span className="text-white">agents propose, independent controls decide.</span> No single model output, however confident, is ever sufficient on its own to move money.
          </p>
        </Card>
      </PageHeader>

      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-16 lg:grid-cols-[220px_1fr]">
        <aside className="hidden lg:block">
          <nav className="sticky top-24 space-y-1">
            {LAYERS.map((l, i) => {
              const c = LAYER_COLORS[l.color]
              const on = active === l.id
              return (
                <button key={l.id} onClick={() => jump(l.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${on ? 'bg-white/[0.06] text-white' : 'text-slate-400 hover:text-white'}`}>
                  <span className={`h-2 w-2 rounded-full ${on ? c.dot : 'bg-slate-600'}`} />
                  <span className="font-mono text-xs text-slate-600">0{i + 1}</span>
                  {l.name}
                </button>
              )
            })}
          </nav>
        </aside>

        <div className="space-y-20">
          {LAYERS.map((l, i) => {
            const c = LAYER_COLORS[l.color]
            const related = SCENARIOS.filter((s) => s.layer === l.id)
            return (
              <section key={l.id} id={l.id} className="scroll-mt-24">
                <div className="flex items-center gap-4">
                  <span className={`flex h-12 w-12 items-center justify-center rounded-xl ring-1 ring-inset ${c.bg} ${c.text} ${c.ring}`}><l.icon className="h-6 w-6" /></span>
                  <div>
                    <p className="font-mono text-xs text-slate-500">Layer 0{i + 1}</p>
                    <h2 className="text-2xl font-bold text-white">{l.name} governance</h2>
                  </div>
                </div>
                <p className="mt-5 max-w-2xl text-lg text-slate-300">{l.headline}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {l.tools.map((t) => <span key={t} className={`rounded-md px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${c.bg} ${c.text} ${c.ring}`}>{t}</span>)}
                </div>

                <div className="mt-8 grid gap-4 md:grid-cols-3">
                  {l.controls.map((ctl) => (
                    <Card key={ctl.title} className="p-5">
                      <CheckCircle2 className={`h-5 w-5 ${c.text}`} />
                      <h3 className="mt-3 font-semibold text-white">{ctl.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-400">{ctl.body}</p>
                    </Card>
                  ))}
                </div>

                {related.length > 0 && (
                  <div className="mt-6 rounded-xl border border-white/5 bg-white/[0.015] p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Proven by scenarios</p>
                    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                      {related.map((s) => (
                        <li key={s.n} className="flex items-start gap-3 text-sm">
                          <span className="font-mono text-xs text-slate-600 pt-0.5">{String(s.n).padStart(2, '0')}</span>
                          <span className="text-slate-300">{s.title}</span>
                        </li>
                      ))}
                    </ul>
                    <Link to={`/scenarios?layer=${l.id}`} className={`mt-4 inline-flex items-center gap-1 text-sm font-medium ${c.text}`}>View scenario details <ArrowRight className="h-3.5 w-3.5" /></Link>
                  </div>
                )}
              </section>
            )
          })}
        </div>
      </div>
    </>
  )
}
