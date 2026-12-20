import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Circle, GitBranch, LoaderCircle, Minus, X } from 'lucide-react'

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

export default function AgentFlow({ columns, running, replay, title = 'Live workflow' }) {
  const [selected, select] = useState('')
  const nodes = columns.flat()
  const focus = nodes.find(n => n.name === selected) || nodes.find(n => n.state === 'live')
  return <section className="glass-panel rounded-2xl p-5 space-y-4">
    <div className="flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 font-semibold text-sm"><GitBranch size={16} className="text-cyan-300" />{title}</h2>
      <span className="text-xs text-slate-400" aria-live="polite">{running && !replay ? 'Streaming · ' : ''}{nodes.filter(n => n.state === 'done').length} of {nodes.filter(n => n.state !== 'skipped').length} complete</span>
    </div>
    <div className="flow-graph">
      {columns.map((col, i) => <div className="flow-column" key={i}>
        {i > 0 && <Links from={columns[i-1]} to={col} />}
        {col.map(({name,state,time,provider}) => {
          const Icon = icons[state]
          return <motion.button type="button" key={name} data-state={state} aria-pressed={selected === name}
            className="flow-node" onClick={() => select(selected === name ? '' : name)}
            whileHover={{ y: -2 }} whileTap={{ scale: .97 }}>
            <Icon size={15} className={state === 'live' ? 'animate-spin' : ''} />
            <span>{name}<small>{labels[state]}{provider && ` · ${provider}`}{time != null && ' · ' + (time < 1000 ? Math.round(time) + 'ms' : (time/1000).toFixed(1) + 's')}</small></span>
          </motion.button>
        })}
      </div>)}
    </div>
    <p className="text-xs text-slate-400">{focus ? <><strong className="text-slate-200">{focus.name} · </strong>{focus.detail}</> : 'Select a step to inspect its role and output.'}</p>
  </section>
}

export function DebateFlow({ replay, names, statuses, telemetry, running, checked, disagreement, debated, scorecard, outputs, error }) {
  const node = (id, name, ready, detail, skip = false) => {
    const record = telemetry.find(t => t.node_name === id)
    const state = record ? 'done' : skip ? 'skipped' : !ready ? 'idle' : running ? 'live' : error ? 'error' : 'idle'
    return {name, state, time: record?.latency_ms, provider: record?.provider, detail}
  }
  const needsDebate = disagreement > 50
  return <AgentFlow replay={replay} title="Agent workflow" running={running} columns={[
    names.map((name, i) => node('persona_' + (i+1), name, statuses[i] !== 'idle',
      outputs[name]?.stance || 'Independently reviews the submission and assigns a score.')),
    [node('consensus_check', 'Consensus', statuses.every(s => s === 'completed'),
      checked ? 'Disagreement measured at ' + disagreement + '/100.' : 'Compares the three critiques for disagreement.')],
    [node('cross_debate', 'Cross-debate', checked && needsDebate,
      'Agents challenge one another when disagreement exceeds 50/100.', checked && !needsDebate)],
    [node('judge', 'Judge', checked && (!needsDebate || debated), scorecard?.summary || 'Combines the evidence into a final verdict.')]
  ]} />
}
