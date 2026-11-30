import { LinkButton } from '../components/ui'

export default function NotFound() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center px-6 py-32 text-center">
      <p className="font-mono text-sm text-emerald-300">404</p>
      <h1 className="mt-3 text-3xl font-bold text-white">Policy says: Deny</h1>
      <p className="mt-3 text-slate-400">This page does not exist, or you are not authorized to see it.</p>
      <LinkButton to="/" className="mt-8">Back to overview</LinkButton>
    </section>
  )
}
