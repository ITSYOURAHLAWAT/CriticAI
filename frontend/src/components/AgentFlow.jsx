import { Component, lazy, Suspense, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Circle, GitBranch, LoaderCircle, Minus, X } from 'lucide-react'

const AgentArena = lazy(() => import('./AgentArena'))

class ArenaBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFailure() }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function useArena(enabled) {
  const [available, setAvailable] = useState(false)
  const [flat, setFlat] = useState(false)
  useEffect(() => {
    if (!enabled) return
    const media = matchMedia('(min-width: 1024px) and (prefers-reduced-motion: no-preference)')
    function update() {
      if (!media.matches) return setAvailable(false)
      const context = document.createElement('canvas').getContext('webgl2')
      setAvailable(Boolean(context))
      context?.getExtension('WEBGL_lose_context')?.loseContext()
    }
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [enabled])
  return { available, flat, setFlat, disable: () => setAvailable(false) }
}

const icons = { done: Check, live: LoaderCircle, idle: Circle, skipped: Minus, error: X }
const labels = { done: 'Complete', live: 'Running', idle: 'Waiting', skipped: 'Skipped', error: 'Interrupted' }

function Links({ from, to }) {
  const count = Math.max(from.length, to.length)
  return <svg viewBox="0 0 48 100" preserveAspectRatio="none" className="flow-links" aria-hidden="true">
    {Array.from({length: count}, (_, i) => {
      const a = from.length === 1 ? 50 : (i + .5) * 100 / count
      const b = to.length === 1 ? 50 : (i + .5) * 100 / count
      const state = (to[i] || to[0]).state
      return <path key={i} className={state} d={`M0 ${a} C24 ${a} 24 ${b} 48 ${b}`} vectorEffect="non-scaling-stroke" />
    })}
  </svg>
}

export default function AgentFlow({ columns, running, replay, title = 'Live workflow', arena = false, onPlayDemo }) {
  const { available, flat, setFlat, disable } = useArena(arena)
  const [selected, select] = useState('')
  const nodes = columns.flat()
  const focus = nodes.find(n => n.name === selected) || nodes.find(n => n.state === 'error') || nodes.find(n => n.state === 'live')
  const toggle = name => select(selected === name ? '' : name)
  const graph = <div className="flow-graph">
      {columns.map((col, i) => <div className="flow-column" key={i}>
        {i > 0 && <Links from={columns[i-1]} to={col} />}
        {col.map(({name,state,time,provider}) => {
          const Icon = icons[state]
          return <motion.button type="button" key={name} data-state={state} aria-pressed={selected === name}
            className="flow-node" onClick={() => toggle(name)}
            whileHover={{ y: -2 }} whileTap={{ scale: .97 }}>
            <Icon size={15} className={state === 'live' ? 'animate-spin' : ''} />
            <span>{name}<small>{labels[state]}{provider && ` · ${provider}`}{time != null && ' · ' + (time < 1000 ? Math.round(time) + 'ms' : (time/1000).toFixed(1) + 's')}</small></span>
          </motion.button>
        })}
      </div>)}
    </div>
  return <section className="glass-panel rounded-2xl p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 font-semibold text-sm"><GitBranch size={16} className="text-cyan-300" />{title}</h2>
      <span className="text-xs text-slate-400" aria-live="polite">{nodes.some(n => n.state === 'error') ? 'Interrupted · ' : running && !replay ? 'Streaming · ' : ''}{nodes.filter(n => n.state === 'done').length} of {nodes.filter(n => n.state !== 'skipped').length} complete</span>
      {available && <div className="flex rounded-xl bg-black/30 p-1 border border-white/10">
        {['3D Arena', '2D Flow'].map((mode, i) => <button key={mode} type="button"
          className="text-xs rounded-lg px-3 py-1.5 text-slate-400 aria-pressed:bg-violet-500/25 aria-pressed:text-violet-100"
          aria-pressed={flat === Boolean(i)} onClick={() => setFlat(Boolean(i))}>{mode}</button>)}
      </div>}
    </div>
    {available && !flat ? <ArenaBoundary onFailure={disable} fallback={graph}>
      <Suspense fallback={graph}>
        <AgentArena nodes={nodes} selected={selected} toggle={toggle} labels={labels} onFailure={disable} onPlayDemo={onPlayDemo}/>
      </Suspense>
    </ArenaBoundary> : graph}
    <p className="text-xs text-slate-400 break-words">{focus ? <><strong className="text-slate-200">{focus.name}{focus.provider && ' · ' + focus.provider} · </strong>{focus.detail}</> : 'Select a step to inspect its role and output.'}</p>
  </section>
}

export function DebateFlow({ replay, names, statuses, telemetry, running, checked, disagreement, debated, scorecard, outputs, error, onPlayDemo }) {
  const needsDebate = disagreement > 50
  const node = (id, name, ready, detail, skip = false, extra = {}) => {
    const record = telemetry.find(t => t.node_name === id)
    const state = record ? 'done' : skip ? 'skipped' : !ready ? 'idle' : running ? 'live' : error ? 'error' : 'idle'
    return {
      id,
      name,
      state,
      alert: id === 'cross_debate' && needsDebate,
      time: record?.latency_ms,
      provider: record?.provider,
      detail: state === 'error' ? error : detail,
      ...extra,
    }
  }
  return <AgentFlow arena replay={replay} title="Agent Arena" running={running} onPlayDemo={onPlayDemo} columns={[
    names.map((name, i) => {
      const out = outputs[name]
      return node(
        'persona_' + (i + 1),
        name,
        statuses[i] !== 'idle',
        out?.stance || 'Independently reviews the submission and assigns a score.',
        false,
        {
          role: `Reviewer ${i + 1}`,
          score: out?.score ?? null,
          revisedScore: out?.revised_score ?? null,
          recommendation: out?.recommendation || null,
          strengths: out?.strengths || [],
          concerns: out?.concerns || [],
          rebuttal: out?.rebuttal || null,
        }
      )
    }),
    [node(
      'consensus_check',
      'Consensus',
      statuses.every(s => s === 'completed'),
      checked ? 'Disagreement measured at ' + disagreement + '/100.' : 'Compares the three critiques for disagreement.',
      false,
      {
        role: 'Consensus Check',
        disagreement: checked ? disagreement : null,
      }
    )],
    [node(
      'cross_debate',
      'Cross-debate',
      checked && needsDebate,
      checked ? `Disagreement measured at ${disagreement}/100. ${needsDebate ? 'Agents challenge one another above 50.' : 'Cross-debate skipped at or below 50.'}` :
        'Agents challenge one another when disagreement exceeds 50/100.',
      checked && !needsDebate,
      {
        role: 'Cross-Debate Round',
        disagreement: checked ? disagreement : null,
        debated,
      }
    )],
    [node(
      'judge',
      'Judge',
      checked && (!needsDebate || debated),
      scorecard?.summary || 'Combines the evidence into a final verdict.',
      false,
      {
        role: 'Final Judge',
        overallScore: scorecard?.overall_score ?? null,
        verdict: scorecard?.verdict ?? null,
        scores: scorecard?.scores ?? null,
        keyStrengths: scorecard?.key_strengths || [],
        criticalRisks: scorecard?.critical_risks || [],
        actionItems: scorecard?.action_items || [],
      }
    )]
  ]} />
}
