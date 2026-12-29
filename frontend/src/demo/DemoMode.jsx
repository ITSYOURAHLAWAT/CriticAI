import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BookOpen, GitBranch, Layers, Pause, Play, RotateCcw, WandSparkles, X } from 'lucide-react'
import { AmbientBackdrop, SceneTransition } from '../components/ui3d'
import Studio from '../pages/Studio'
import DebatePanel from '../pages/DebatePanel'
import debate from './debate.json'
import rag from './rag.json'
import optimizer from './optimizer.json'

const tours = [
  { id: 'debate', title: 'Agent workflow', icon: GitBranch, run: debate },
  { id: 'rag', title: 'RAG Studio', icon: BookOpen, run: rag },
  { id: 'optimizer', title: 'Prompt Optimizer', icon: WandSparkles, run: optimizer },
]

function DemoSession({ tour }) {
  const [step, setStep] = useState(0)
  const [paused, setPaused] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { run, id } = tour
  const done = step === run.events.length

  useEffect(() => {
    if (done || paused) return
    const delay = id === 'debate' ? 1450 : step === 0 ? 120 : 1050
    const timer = setTimeout(() => setStep(n => n + 1), delay)
    return () => clearTimeout(timer)
  }, [step, paused, done, id, attempt])

  function replay() {
    setAttempt(n => n + 1)
    setStep(0)
    setPaused(false)
  }

  const recording = { ...run, step }

  return (
    <div className="demo-shell">
      <header className="demo-bar glass-dock">
        <div className="demo-bar-brand">
          <Link to="/" className="flex items-center gap-2 font-bold text-white shrink-0">
            <Layers size={18} className="text-cyan-300" />
            <span>Critic<span className="text-cyan-300">AI</span></span>
            <span className="text-[11px] text-violet-300 font-semibold">Demo</span>
          </Link>
          <nav aria-label="Demo features">
            {tours.map(({ id: tourId, title, icon: Icon }) => (
              <Link key={tourId} to={'/demo/' + tourId} aria-current={id === tourId ? 'page' : undefined}>
                <Icon size={14} />{title}
              </Link>
            ))}
          </nav>
        </div>

        <div className="demo-bar-controls">
          <div className="demo-status-wrap">
            <span className="demo-dot" />
            <span aria-live="polite" className="demo-status-label">
              {done ? 'Complete' : paused ? 'Paused' : 'Replaying'}
            </span>
            <progress value={step} max={run.events.length} aria-label="Replay progress" />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {done && (
              <button type="button" onClick={() => document.getElementById('demo-results')?.scrollIntoView({ block: 'start' })}>
                {id === 'debate' ? 'Verdict' : 'Results'}
              </button>
            )}
            {!done && (
              <button type="button" onClick={() => setPaused(!paused)}>
                {paused ? <Play size={12} /> : <Pause size={12} />}{paused ? 'Resume' : 'Pause'}
              </button>
            )}
            <button type="button" onClick={replay}><RotateCcw size={12} /> Replay</button>
            <Link to="/dashboard" className="demo-exit text-slate-300"><X size={13} /> Exit</Link>
          </div>
        </div>
      </header>

      <main key={attempt} className="workspace overflow-y-auto min-h-0">
        <SceneTransition routeKey={id}>
          {id === 'debate' ? <DebatePanel recording={recording} onPlayDemo={replay} /> : <Studio rag={id === 'rag'} recording={recording} />}
        </SceneTransition>
      </main>
    </div>
  )
}

export default function DemoMode() {
  const { feature } = useParams()
  const tour = tours.find(t => t.id === feature) || tours[0]
  return (
    <div className="h-dvh overflow-hidden">
      <AmbientBackdrop />
      <DemoSession key={tour.id} tour={tour} />
    </div>
  )
}
