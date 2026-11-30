import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'

const Architecture = lazy(() => import('./pages/Architecture'))
const Governance = lazy(() => import('./pages/Governance'))
const Demo = lazy(() => import('./pages/Demo'))
const Console = lazy(() => import('./pages/Console'))
const Scenarios = lazy(() => import('./pages/Scenarios'))
const NotFound = lazy(() => import('./pages/NotFound'))

const page = (C) => <Suspense fallback={<div className="min-h-[60vh]" />}><C /></Suspense>

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="architecture" element={page(Architecture)} />
        <Route path="governance" element={page(Governance)} />
        <Route path="demo" element={page(Demo)} />
        <Route path="console" element={page(Console)} />
        <Route path="scenarios" element={page(Scenarios)} />
        <Route path="*" element={page(NotFound)} />
      </Route>
    </Routes>
  )
}
