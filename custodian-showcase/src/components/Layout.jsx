import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom'
import { Menu, X, Play } from 'lucide-react'
import { Logo, LinkButton } from './ui'
import { PROJECT } from '../data/content'

const NAV = [
  { to: '/', label: 'Overview', end: true },
  { to: '/architecture', label: 'Architecture' },
  { to: '/governance', label: 'Governance' },
  { to: '/console', label: 'Console' },
  { to: '/scenarios', label: 'Scenarios' },
]

export function GithubIcon({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  )
}

function Navbar() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const linkClass = ({ isActive }) =>
    `rounded-md px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'text-white bg-white/[0.06]' : 'text-slate-400 hover:text-white'}`

  return (
    <header className={`sticky top-0 z-50 transition-colors ${scrolled ? 'border-b border-white/5 bg-ink-950/80 backdrop-blur-xl' : 'bg-transparent'}`}>
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <Logo className="h-8 w-8" />
          <span className="text-[15px] font-bold tracking-tight text-white">{PROJECT.name}</span>
          <span className="hidden rounded-md border border-white/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-400 sm:inline">AI Governance</span>
        </Link>

        <div className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={linkClass}>{n.label}</NavLink>)}
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <a href={PROJECT.repo} target="_blank" rel="noreferrer" className="rounded-md p-2 text-slate-400 hover:text-white" aria-label="GitHub repository">
            <GithubIcon className="h-5 w-5" />
          </a>
          <LinkButton to="/demo" size="sm"><Play className="h-3.5 w-3.5" /> Live demo</LinkButton>
        </div>

        <button className="rounded-md p-2 text-slate-300 md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      {open && (
        <div className="border-t border-white/5 bg-ink-950/95 px-6 py-4 backdrop-blur-xl md:hidden">
          <div className="flex flex-col gap-1">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={linkClass} onClick={() => setOpen(false)}>{n.label}</NavLink>)}
            <LinkButton to="/demo" className="mt-2" onClick={() => setOpen(false)}><Play className="h-4 w-4" /> Live demo</LinkButton>
          </div>
        </div>
      )}
    </header>
  )
}

function Footer() {
  return (
    <footer className="border-t border-white/5 bg-ink-950">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-12 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2.5">
            <Logo className="h-7 w-7" />
            <span className="font-bold text-white">{PROJECT.name}</span>
          </div>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">{PROJECT.oneLiner}</p>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Explore</p>
          <ul className="mt-4 space-y-2 text-sm text-slate-400">
            {[...NAV.slice(1), { to: '/demo', label: 'Live demo' }].map((n) => (
              <li key={n.to}><Link className="hover:text-white" to={n.to}>{n.label}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Project</p>
          <ul className="mt-4 space-y-2 text-sm text-slate-400">
            <li><a className="inline-flex items-center gap-2 hover:text-white" href={PROJECT.repo} target="_blank" rel="noreferrer"><GithubIcon /> Source code</a></li>
            <li><a className="hover:text-white" href={`${PROJECT.repo}/tree/main/docs/scenarios`} target="_blank" rel="noreferrer">Scenario docs</a></li>
            <li><a className="hover:text-white" href={`${PROJECT.repo}/tree/main/policies`} target="_blank" rel="noreferrer">Cedar policies</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/5">
        <p className="mx-auto max-w-7xl px-6 py-5 text-xs text-slate-500">
          Showcase UI. The console and demo run on simulated data modelled on the real system's behaviour; the production stack runs entirely in Docker.
        </p>
      </div>
    </footer>
  )
}

export default function Layout() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1"><Outlet /></main>
      <Footer />
    </div>
  )
}
