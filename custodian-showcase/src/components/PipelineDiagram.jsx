import { FileText, Box, ShieldCheck, ScanText, ShieldAlert, Gavel, UserCheck, Landmark, ChevronRight } from 'lucide-react'

const PIPELINE_NODES = [
  { id: 'intake', label: 'Invoice', sub: 'Upload / PNG', icon: FileText, tone: 'slate' },
  { id: 'ocr', label: 'Sandbox OCR', sub: 'Landlock, no network', icon: Box, tone: 'rose' },
  { id: 'guardrail', label: 'Guardrail', sub: 'Injection classifier', icon: ShieldCheck, tone: 'rose' },
  { id: 'extraction', label: 'Extraction', sub: 'Groq gpt-oss', icon: ScanText, tone: 'emerald', agent: true },
  { id: 'risk', label: 'Risk Scoring', sub: 'Trust from ledger', icon: ShieldAlert, tone: 'emerald', agent: true },
  { id: 'approval', label: 'Approval', sub: 'Cedar + critic', icon: Gavel, tone: 'emerald', agent: true },
  { id: 'human', label: 'Human Review', sub: 'Durable interrupt', icon: UserCheck, tone: 'amber', optional: true },
  { id: 'payment', label: 'Payment', sub: 'Dry-run + hold', icon: Landmark, tone: 'emerald', agent: true },
]

const TONES = {
  slate: 'text-slate-300 bg-slate-400/10 ring-slate-400/20',
  rose: 'text-rose-300 bg-rose-400/10 ring-rose-400/25',
  emerald: 'text-emerald-300 bg-emerald-400/10 ring-emerald-400/25',
  amber: 'text-amber-300 bg-amber-400/10 ring-amber-400/25',
}

export default function PipelineDiagram({ compact = false }) {
  return (
    <div className="overflow-x-auto pb-2">
      <ol className="flex min-w-max items-stretch gap-1.5">
        {PIPELINE_NODES.map((n, i) => (
          <li key={n.id} className="flex items-center gap-1.5">
            <div className={`group relative flex w-[118px] flex-col items-center rounded-xl border px-3 text-center transition-colors hover:border-white/20 ${n.optional ? 'border-dashed border-amber-400/30' : 'border-white/[0.07]'} bg-ink-900/80 ${compact ? 'py-3' : 'py-4'}`}>
              <span className={`flex h-10 w-10 items-center justify-center rounded-lg ring-1 ring-inset ${TONES[n.tone]}`}>
                <n.icon className="h-5 w-5" />
              </span>
              <span className="mt-2.5 text-[13px] font-semibold text-white">{n.label}</span>
              <span className="mt-0.5 text-[11px] leading-tight text-slate-500">{n.sub}</span>
              {n.agent && <span className="absolute -top-2 rounded-full bg-emerald-400 px-1.5 text-[9px] font-bold uppercase tracking-wider text-ink-950">Agent</span>}
            </div>
            {i < PIPELINE_NODES.length - 1 && <ChevronRight className="h-4 w-4 shrink-0 text-slate-600" />}
          </li>
        ))}
      </ol>
    </div>
  )
}
