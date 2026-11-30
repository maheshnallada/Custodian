import { Link } from 'react-router-dom'

const BADGE_TONES = {
  emerald: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/25',
  amber: 'bg-amber-400/10 text-amber-300 ring-amber-400/25',
  rose: 'bg-rose-400/10 text-rose-300 ring-rose-400/25',
  sky: 'bg-sky-400/10 text-sky-300 ring-sky-400/25',
  violet: 'bg-violet-400/10 text-violet-300 ring-violet-400/25',
  cyan: 'bg-cyan-400/10 text-cyan-300 ring-cyan-400/25',
  slate: 'bg-slate-400/10 text-slate-300 ring-slate-400/20',
}

export function Badge({ tone = 'slate', children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${BADGE_TONES[tone]} ${className}`}>
      {children}
    </span>
  )
}

export function Eyebrow({ children }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300/90">{children}</p>
  )
}

export function SectionHeader({ eyebrow, title, subtitle, center = false }) {
  return (
    <div className={`max-w-3xl ${center ? 'mx-auto text-center' : ''}`}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h2>
      {subtitle && <p className="mt-4 text-base leading-relaxed text-slate-400">{subtitle}</p>}
    </div>
  )
}

export function PageHeader({ eyebrow, title, subtitle, children }) {
  return (
    <section className="relative overflow-hidden border-b border-white/5">
      <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      <div className="absolute -top-32 left-1/2 h-64 w-[48rem] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="relative mx-auto max-w-7xl px-6 py-16 sm:py-20">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-3 max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-5xl">{title}</h1>
        {subtitle && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-400">{subtitle}</p>}
        {children}
      </div>
    </section>
  )
}

const BTN = {
  primary: 'bg-emerald-400 text-ink-950 hover:bg-emerald-300 shadow-lg shadow-emerald-500/20',
  secondary: 'bg-white/5 text-white ring-1 ring-inset ring-white/10 hover:bg-white/10',
  danger: 'bg-rose-500 text-white hover:bg-rose-400 shadow-lg shadow-rose-500/20',
  ghost: 'text-slate-300 hover:text-white hover:bg-white/5',
}

const btnClass = (variant, size) =>
  `inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-all duration-150 disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${size === 'sm' ? 'px-3 py-1.5 text-sm' : 'px-5 py-2.5 text-sm'} ${BTN[variant]}`

export function Button({ variant = 'primary', size, className = '', ...props }) {
  return <button className={`${btnClass(variant, size)} ${className}`} {...props} />
}

export function LinkButton({ to, href, variant = 'primary', size, className = '', children, onClick }) {
  if (href) {
    return <a href={href} target="_blank" rel="noreferrer" className={`${btnClass(variant, size)} ${className}`}>{children}</a>
  }
  return <Link to={to} onClick={onClick} className={`${btnClass(variant, size)} ${className}`}>{children}</Link>
}

export function Card({ className = '', children }) {
  return <div className={`card ${className}`}>{children}</div>
}

export function Logo({ className = '' }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34d399" />
          <stop offset="1" stopColor="#0ea5e9" />
        </linearGradient>
      </defs>
      <path d="M16 3l11 4.2v8c0 6.8-4.6 12-11 14.4C9.6 27.2 5 22 5 15.2v-8L16 3z" fill="url(#logo-g)" />
      <path d="M11.5 16l3.2 3.2 6-6.6" stroke="#060a14" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
