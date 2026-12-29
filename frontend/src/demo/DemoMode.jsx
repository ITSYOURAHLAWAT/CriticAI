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

function Replay({ tour }) {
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
  return <>
    <div className="demo-player glass-panel">
      <div className="flex items-center gap-2">
        <span className="demo-dot" />
        <span aria-live="polite">{done ? 'Replay complete' : paused ? 'Paused' : 'Replaying'}</span>
        <span className="text-slate-400">· Saved AI responses</span>
      </div>
      <progress value={step} max={run.events.length} aria-label="Replay progress" />
      <div className="flex items-center gap-2">
        {done && <button onClick={() => document.getElementById('demo-results')?.scrollIntoView({ block: 'start' })}>
          {id === 'debate' ? 'View verdict' : 'View results'}
        </button>}
        {!done && <button onClick={() => setPaused(!paused)}>
          {paused ? <Play size={13}/> : <Pause size={13}/>}{paused ? 'Resume' : 'Pause'}
        </button>}
        <button onClick={replay}><RotateCcw size={13}/> Replay</button>
      </div>
    </div>
    <main key={attempt} className="workspace overflow-y-auto min-h-0">
      <SceneTransition routeKey={id}>
        {id === 'debate' ? <DebatePanel recording={recording} onPlayDemo={replay}/> : <Studio rag={id === 'rag'} recording={recording}/>}
      </SceneTransition>
    </main>
  </>
}

export default function DemoMode() {
  const { feature } = useParams()
  const tour = tours.find(t => t.id === feature) || tours[0]
  return <div className="h-dvh overflow-hidden">
    <AmbientBackdrop />
    <div className="demo-shell">
      <header className="demo-bar glass-dock">
        <Link to="/" className="flex items-center gap-2 font-bold text-white">
          <Layers size={20} className="text-cyan-300" />
          <span>Critic<span className="text-cyan-300">AI</span></span>
          <span className="text-xs text-violet-300">Demo Mode</span>
        </Link>
        <nav aria-label="Demo features">
          {tours.map(({ id, title, icon: Icon }) => <Link key={id} to={'/demo/' + id}
            aria-current={tour.id === id ? 'page' : undefined}><Icon size={15}/>{title}</Link>)}
        </nav>
        <Link to="/dashboard" className="text-slate-300"><X size={14}/> Exit demo</Link>
      </header>
      <Replay key={tour.id} tour={tour} />
    </div>
  </div>
}
