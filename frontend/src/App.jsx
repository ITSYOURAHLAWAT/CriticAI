import React, { useState, useEffect, useCallback } from 'react'
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { MotionConfig } from 'framer-motion'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import CommandPalette from './components/CommandPalette'
import RightPanel from './components/RightPanel'
import { AmbientBackdrop, SceneTransition } from './components/ui3d'
import { API_BASE, HISTORY_KEY } from './config'
import axios from 'axios'
import toast from 'react-hot-toast'

function classifyHealthError(err) {
  if (!err) return 'Unknown error'
  if (err.code === 'ECONNABORTED' || /timeout/i.test(err.message || '')) {
    return 'Timeout (>15s)'
  }
  if (err.response) {
    return `HTTP ${err.response.status}`
  }
  if (err.request || /network/i.test(err.message || '')) {
    return 'Network / CORS error'
  }
  return err.message || 'Connection failed'
}

const Studio = React.lazy(() => import('./pages/Studio'))
const Dashboard = React.lazy(() => import('./pages/Dashboard'))
const RunEvaluation = React.lazy(() => import('./pages/RunEvaluation'))
const DebatePanel = React.lazy(() => import('./pages/DebatePanel'))
const Results = React.lazy(() => import('./pages/Results'))
const Compare = React.lazy(() => import('./pages/Compare'))
const Reports = React.lazy(() => import('./pages/Reports'))
const RedTeam = React.lazy(() => import('./pages/RedTeam'))
const Settings = React.lazy(() => import('./pages/Settings'))
const History = React.lazy(() => import('./pages/History'))
const Playground = React.lazy(() => import('./pages/Playground'))
const ModelCard = React.lazy(() => import('./pages/ModelCard'))
const ABTest = React.lazy(() => import('./pages/ABTest'))
const Templates = React.lazy(() => import('./pages/Templates'))
const TokenUsage = React.lazy(() => import('./pages/TokenUsage'))
const Regression = React.lazy(() => import('./pages/Regression'))
const BatchQueue = React.lazy(() => import('./pages/BatchQueue'))
const DemoMode = React.lazy(() => import('./demo/DemoMode'))

function AppShell() {
  const [apiStatus, setApiStatus] = useState('waking') // 'connected' | 'waking' | 'offline'
  const [lastApiError, setLastApiError] = useState(null)
  const [rightPanelOpen, setRightPanelOpen] = useState(false)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [evalHistory, setEvalHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]') } catch { return [] }
  })
  const navigate = useNavigate()
  const location = useLocation()
  const seenWarnings = React.useRef(new Set())
  const wakeStartRef = React.useRef(null)
  const retryTimerRef = React.useRef(null)
  const mountedRef = React.useRef(true)

  // Health poll with automatic 4s retries for up to 120s to handle Render free-tier cold starts
  const runHealthCheck = useCallback(async (isWakeCycle = false) => {
    if (!mountedRef.current) return
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current)
      retryTimerRef.current = null
    }
    if (!isWakeCycle || wakeStartRef.current === null) {
      wakeStartRef.current = Date.now()
    }

    try {
      try {
        await axios.get(`${API_BASE}/health`, { timeout: 15000 })
      } catch {
        // Fallback to root endpoint in case /health is blocked by a browser extension or proxy
        await axios.get(`${API_BASE}/`, { timeout: 15000 })
      }
      if (!mountedRef.current) return
      wakeStartRef.current = null
      setLastApiError(null)
      setApiStatus('connected')
    } catch (err) {
      if (!mountedRef.current) return
      setLastApiError(classifyHealthError(err))
      const elapsed = Date.now() - wakeStartRef.current
      if (elapsed < 120000) {
        setApiStatus('waking')
        retryTimerRef.current = setTimeout(() => {
          runHealthCheck(true)
        }, 4000)
      } else {
        wakeStartRef.current = null
        setApiStatus('offline')
      }
    }
  }, [])

  const retryApi = useCallback(() => {
    wakeStartRef.current = Date.now()
    setLastApiError(null)
    setApiStatus('waking')
    runHealthCheck(true)
  }, [runHealthCheck])

  useEffect(() => {
    mountedRef.current = true
    runHealthCheck(true)
    const id = setInterval(() => {
      if (wakeStartRef.current === null) {
        runHealthCheck(true)
      }
    }, 30000)
    return () => {
      mountedRef.current = false
      clearInterval(id)
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
    }
  }, [runHealthCheck])

  // Poll usage warnings every 60s
  const checkWarnings = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/usage/warnings`)
      if (mountedRef.current) {
        wakeStartRef.current = null
        setLastApiError(null)
        setApiStatus('connected')
      }
      const warnings = res.data || []
      warnings.forEach((w) => {
        const key = `${w.provider}-${w.level}`
        if (!seenWarnings.current.has(key)) {
          seenWarnings.current.add(key)
          if (w.level === 'critical') {
            toast.error(
              (t) => (
                <div className="flex flex-col gap-1.5 text-xs">
                  <span className="font-bold">{w.message}</span>
                  <span className="text-slate-300">{w.suggestion}</span>
                  <button
                    onClick={() => { toast.dismiss(t.id); navigate('/usage') }}
                    className="mt-1 px-3 py-1 bg-red-600 text-white font-bold rounded-lg hover:bg-red-500 transition-colors w-fit text-[11px]"
                  >
                    View Usage &rarr;
                  </button>
                </div>
              ),
              { duration: Infinity }
            )
          } else {
            toast(
              (t) => (
                <div className="flex flex-col gap-1.5 text-xs">
                  <span className="font-bold text-amber-300">&#9888;&#65039; {w.message}</span>
                  <span className="text-slate-300">{w.suggestion}</span>
                  <button
                    onClick={() => { toast.dismiss(t.id); navigate('/usage') }}
                    className="mt-1 px-3 py-1 bg-amber-600 text-white font-bold rounded-lg hover:bg-amber-500 transition-colors w-fit text-[11px]"
                  >
                    View Usage &rarr;
                  </button>
                </div>
              ),
              { duration: 8000 }
            )
          }
        }
      })
    } catch {}
  }, [navigate])

  useEffect(() => {
    checkWarnings()
    const wId = setInterval(checkWarnings, 60000)
    return () => clearInterval(wId)
  }, [checkWarnings])

  // Global keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        setCmdOpen(o => !o)
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'e') {
        e.preventDefault()
        navigate('/run')
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [navigate])

  const addEval = (entry) => {
    const updated = [entry, ...evalHistory].slice(0, 50)
    setEvalHistory(updated)
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated))
  }

  return (
    <div className="relative h-dvh overflow-hidden bg-slate-950">
      <AmbientBackdrop />
      <div className="relative z-10 flex h-dvh overflow-hidden p-2.5 gap-2.5">
        <Sidebar apiStatus={apiStatus} lastApiError={lastApiError} onRetryApi={retryApi} />
        <div className="flex flex-col flex-1 min-w-0 gap-2.5">
          <TopBar onSearchOpen={() => setCmdOpen(true)} />
          <main className="flex-1 overflow-y-auto workspace">
            <SceneTransition routeKey={location.pathname}>
              <React.Suspense fallback={<p role="status" className="p-6 text-sm text-slate-300">Loading page…</p>}>
                <Routes>
                  <Route path="/" element={<Dashboard evalHistory={evalHistory} />} />
                  <Route path="/run" element={<RunEvaluation addEval={addEval} />} />
                  <Route path="/debate" element={<DebatePanel />} />
                  <Route path="/rag" element={<Studio key="rag" rag />} />
                  <Route path="/optimizer" element={<Studio key="optimizer" />} />
                  <Route path="/batch" element={<BatchQueue />} />
                  <Route path="/templates" element={<Templates />} />
                  <Route path="/results" element={<Results evalHistory={evalHistory} />} />
                  <Route path="/compare" element={<Compare evalHistory={evalHistory} />} />
                  <Route path="/reports" element={<Reports evalHistory={evalHistory} />} />
                  <Route path="/model-card" element={<ModelCard />} />
                  <Route path="/ab-test" element={<ABTest />} />
                  <Route path="/redteam" element={<RedTeam evalHistory={evalHistory} />} />
                  <Route path="/history" element={<History />} />
                  <Route path="/regression" element={<Regression />} />
                  <Route path="/playground" element={<Playground />} />
                  <Route path="/usage" element={<TokenUsage />} />
                  <Route path="/settings" element={<Settings />} />
                </Routes>
              </React.Suspense>
            </SceneTransition>
          </main>
        </div>
        {rightPanelOpen && <RightPanel evalHistory={evalHistory} onClose={() => setRightPanelOpen(false)} />}
        <CommandPalette isOpen={cmdOpen} onClose={() => setCmdOpen(false)} />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#12121E',
            color: '#F1F1F7',
            border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            fontFamily: 'Inter, sans-serif',
            fontSize: 13,
            borderRadius: 12,
          },
        }}
      />
      <MotionConfig reducedMotion="user">
        <Routes>
          <Route path="/demo/:feature?" element={
            <React.Suspense fallback={<p className="p-6">Loading demo…</p>}>
              <DemoMode />
            </React.Suspense>
          } />
          <Route path="/*" element={<AppShell />} />
        </Routes>
      </MotionConfig>
    </BrowserRouter>
  )
}
