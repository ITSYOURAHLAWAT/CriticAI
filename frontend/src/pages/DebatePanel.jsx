import React, { useState, useRef, useMemo, useEffect, useEffectEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { DebateFlow } from '../components/AgentFlow'
import { TiltCard, RadialGauge } from '../components/ui3d'
import toast from 'react-hot-toast'
import {
  Rocket,
  Code2,
  Network,
  Play,
  Square,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  MessageSquare,
  Scale,
  Download,
  Copy,
  Check,
  Activity,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ShieldAlert,
  Lightbulb,
  ListChecks,
  Clock,
} from 'lucide-react'
import { API_BASE } from '../config'

const BOARD_MODES = [
  {
    id: 'startup',
    label: 'Startup Pitch',
    description: 'Market viability, moat, unit economics & growth loops',
    icon: Rocket,
    personas: ['VC Investor', 'Market Analyst', 'Growth Hacker'],
    sample:
      'We are building an AI-native SOC2 & ISO-27001 compliance copilot for seed-to-Series B SaaS teams. Pricing is $499/mo with automated GitHub/AWS evidence collection and a 14-day self-serve trial.',
  },
  {
    id: 'code',
    label: 'Code Review',
    description: 'Architecture, threat surfaces, security & QA readiness',
    icon: Code2,
    personas: ['Senior Architect', 'Security Engineer', 'QA Lead'],
    sample:
      'def login(req):\n    user = db.execute(f"SELECT * FROM users WHERE email = \'{req.email}\'")\n    if user and user.password == req.password:\n        return {"token": base64_encode(user.id)}\n    return {"error": "Invalid"}',
  },
  {
    id: 'system_design',
    label: 'System Design',
    description: 'Reliability, cloud TCO, scaling & operational trade-offs',
    icon: Network,
    personas: ['DevOps/SRE', 'Cost Optimizer', 'Tech Lead'],
    sample:
      'Multi-region active-active event ingestion pipeline using Kafka -> Flink -> DynamoDB global tables + Redis cache cluster, targeting 100k events/sec with <50ms p99 latency and 99.99% SLA.',
  },
]

const PERSONA_BADGE_COLORS = [
  { bg: 'bg-violet-500/15', border: 'border-violet-500/35', text: 'text-violet-300', bar: '#8B5CF6' },
  { bg: 'bg-cyan-500/15', border: 'border-cyan-500/35', text: 'text-cyan-300', bar: '#06B6D4' },
  { bg: 'bg-amber-500/15', border: 'border-amber-500/35', text: 'text-amber-300', bar: '#F59E0B' },
]

function formatLatency(ms) {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return '—'
  const val = Number(ms)
  if (val >= 1000) return `${(val / 1000).toFixed(1)}s`
  return `${Math.round(val)}ms`
}

function getDisagreementTheme(score) {
  if (score <= 50) {
    return {
      label: 'Consensus',
      barClass: 'from-emerald-500 to-teal-400',
      badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      textClass: 'text-emerald-400',
    }
  }
  if (score <= 75) {
    return {
      label: 'Moderate Tension',
      barClass: 'from-amber-500 to-orange-400',
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      textClass: 'text-amber-400',
    }
  }
  return {
    label: 'High Disagreement',
    barClass: 'from-orange-500 to-rose-500',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    textClass: 'text-rose-400',
  }
}

function getVerdictStyle(verdict) {
  switch (verdict) {
    case 'GO':
      return {
        bg: 'bg-emerald-500/15',
        border: 'border-emerald-500/40',
        text: 'text-emerald-300',
        stroke: '#10b981',
        glow: 'rgba(16, 185, 129, 0.55)',
        icon: CheckCircle2,
      }
    case 'NO-GO':
      return {
        bg: 'bg-rose-500/15',
        border: 'border-rose-500/40',
        text: 'text-rose-300',
        stroke: '#f43f5e',
        glow: 'rgba(244, 63, 94, 0.55)',
        icon: XCircle,
      }
    default:
      return {
        bg: 'bg-amber-500/15',
        border: 'border-amber-500/40',
        text: 'text-amber-300',
        stroke: '#f59e0b',
        glow: 'rgba(245, 158, 11, 0.55)',
        icon: AlertTriangle,
      }
  }
}

function buildMarkdownReport({
  boardLabel,
  submission,
  userFeedback,
  personas,
  personaOutputs,
  disagreementScore,
  crossDebateRan,
  debateLog,
  scorecard,
  telemetry,
}) {
  const lines = [
    `# CriticAI Multi-Agent Debate Report (${boardLabel})`,
    '',
    `**Generated:** ${new Date().toISOString()}`,
    '',
    '## Submission',
    '```',
    submission.trim(),
    '```',
  ]

  if (userFeedback?.trim()) {
    lines.push('', `**Focus / Guidance:** ${userFeedback.trim()}`)
  }

  lines.push('', '## Panel Critiques')
  personas.forEach((p) => {
    const out = personaOutputs[p]
    if (!out) return
    const score = out.revised_score ?? out.score ?? 'N/A'
    lines.push(
      '',
      `### ${p} — ${score}/10`,
      `- **Stance:** ${out.stance || '—'}`,
      `- **Critique:** ${out.critique || '—'}`,
    )
    if (out.strengths?.length) {
      lines.push(`- **Strengths:** ${out.strengths.join('; ')}`)
    }
    if (out.concerns?.length) {
      lines.push(`- **Concerns:** ${out.concerns.join('; ')}`)
    }
    if (out.recommendation) {
      lines.push(`- **Recommendation:** ${out.recommendation}`)
    }
    if (out.rebuttal) {
      lines.push(`- **Cross-Debate Rebuttal:** ${out.rebuttal}`)
    }
  })

  if (disagreementScore !== null) {
    lines.push(
      '',
      '## Consensus & Debate',
      `- **Disagreement Score:** ${disagreementScore}/100`,
      `- **Cross-Debate:** ${crossDebateRan ? 'Triggered (>50 disagreement)' : 'Skipped (High consensus)'}`,
    )
  }

  if (debateLog) {
    lines.push('', '### Debate Transcript', '```', debateLog, '```')
  }

  if (scorecard) {
    lines.push(
      '',
      '## Judge Scorecard',
      `- **Verdict:** ${scorecard.verdict}`,
      `- **Overall Score:** ${scorecard.overall_score}/10`,
      `- **Summary:** ${scorecard.summary}`,
      '',
      '### Persona Scores',
    )
    Object.entries(scorecard.scores || {}).forEach(([name, s]) => {
      lines.push(`- **${name}:** ${s}/10`)
    })
    if (scorecard.key_strengths?.length) {
      lines.push('', '### Key Strengths')
      scorecard.key_strengths.forEach((item) => lines.push(`- ${item}`))
    }
    if (scorecard.critical_risks?.length) {
      lines.push('', '### Critical Risks')
      scorecard.critical_risks.forEach((item) => lines.push(`- ${item}`))
    }
    if (scorecard.action_items?.length) {
      lines.push('', '### Action Items')
      scorecard.action_items.forEach((item) => lines.push(`- [ ] ${item}`))
    }
  }

  if (telemetry.length > 0) {
    lines.push('', '## Node Telemetry')
    telemetry.forEach((t) => {
      lines.push(`- \`${t.node_name}\`: ${t.latency_ms} ms (${t.status}${t.provider ? ` · ${t.provider}` : ''})`)
    })
  }

  return lines.join('\n')
}

export default function DebatePanel({ recording, onPlayDemo }) {
  const navigate = useNavigate()
  const [boardMode, setBoardMode] = useState('startup')
  const [submission, setSubmission] = useState(recording?.inputs.submission || '')
  const [userFeedback, setUserFeedback] = useState(recording?.inputs.user_feedback || '')

  const [isRunning, setIsRunning] = useState(Boolean(recording))
  const [errorMsg, setErrorMsg] = useState(null)

  // Live streaming states
  const [personaStatuses, setPersonaStatuses] = useState(() => Array(3).fill(recording ? 'thinking' : 'idle'))
  const [personaLatencies, setPersonaLatencies] = useState([null, null, null])
  const [personaOutputs, setPersonaOutputs] = useState({})
  const [disagreementScore, setDisagreementScore] = useState(null)
  const [consensusChecked, setConsensusChecked] = useState(false)
  const [crossDebateRan, setCrossDebateRan] = useState(false)
  const [debateLog, setDebateLog] = useState('')
  const [scorecard, setScorecard] = useState(null)
  const [telemetry, setTelemetry] = useState([])
  const [checkedItems, setCheckedItems] = useState({})
  const [traceOpen, setTraceOpen] = useState(false)
  const [copiedMd, setCopiedMd] = useState(false)

  const abortRef = useRef(null)

  const activeBoard = useMemo(
    () => BOARD_MODES.find((b) => b.id === boardMode) || BOARD_MODES[0],
    [boardMode]
  )

  const resetRunState = () => {
    setErrorMsg(null)
    setPersonaStatuses(['thinking', 'thinking', 'thinking'])
    setPersonaLatencies([null, null, null])
    setPersonaOutputs({})
    setDisagreementScore(null)
    setConsensusChecked(false)
    setCrossDebateRan(false)
    setDebateLog('')
    setScorecard(null)
    setTelemetry([])
    setCheckedItems({})
  }

  const handleModeSwitch = (modeId) => {
    if (isRunning) return
    setBoardMode(modeId)
    setPersonaStatuses(['idle', 'idle', 'idle'])
    setPersonaLatencies([null, null, null])
    setPersonaOutputs({})
    setDisagreementScore(null)
    setConsensusChecked(false)
    setCrossDebateRan(false)
    setDebateLog('')
    setScorecard(null)
    setTelemetry([])
    setErrorMsg(null)
  }

  const handleCancel = () => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
    setIsRunning(false)
    setPersonaStatuses((prev) => prev.map((s) => (s === 'thinking' ? 'idle' : s)))
    toast('Debate panel run cancelled')
  }

  const processStreamEvent = (evt) => {
    if (!evt || typeof evt !== 'object') return
    const { node_name: nodeName, status, data, latency_ms: latencyMs } = evt

    if (status === 'error' || nodeName === 'error') {
      const detail = data?.detail || 'Critique stream failed'
      if (/RESOURCE_EXHAUSTED|quota exceeded|\b429\b/i.test(detail)) {
        throw new Error(/perday|per.day/i.test(detail)
          ? 'Gemini’s daily quota is exhausted. Retry after the quota resets.'
          : 'Gemini is rate limited. Wait a few minutes before retrying.')
      }
      throw new Error(detail)
    }

    if (nodeName !== 'final_scorecard') {
      setTelemetry((prev) => [
        ...prev,
        { node_name: nodeName, provider: evt.provider, status: status || 'completed', latency_ms: Number(latencyMs || 0) },
      ])
    }

    if (nodeName.startsWith('persona_')) {
      const slotIdx = Number(nodeName.split('_')[1]) - 1
      if (slotIdx >= 0 && slotIdx < 3) {
        setPersonaStatuses((prev) => {
          const next = [...prev]
          next[slotIdx] = 'completed'
          return next
        })
        setPersonaLatencies((prev) => {
          const next = [...prev]
          next[slotIdx] = Number(latencyMs || 0)
          return next
        })
      }
      if (data?.persona_outputs) {
        setPersonaOutputs((prev) => ({ ...prev, ...data.persona_outputs }))
      }
      return
    }

    if (nodeName === 'consensus_check') {
      setConsensusChecked(true)
      if (typeof data?.disagreement_score === 'number') {
        setDisagreementScore(data.disagreement_score)
      }
      if (data?.debate_log) {
        setDebateLog((prev) => (prev ? `${prev}\n\n${data.debate_log}` : data.debate_log))
      }
      return
    }

    if (nodeName === 'cross_debate') {
      setCrossDebateRan(true)
      if (data?.persona_outputs) {
        setPersonaOutputs((prev) => ({ ...prev, ...data.persona_outputs }))
      }
      if (data?.debate_log) {
        setDebateLog((prev) => (prev ? `${prev}\n\n${data.debate_log}` : data.debate_log))
      }
      return
    }

    if (nodeName === 'judge') {
      if (data?.final_scorecard) {
        setScorecard(data.final_scorecard)
      }
      return
    }

    if (nodeName === 'final_scorecard') {
      const finalCard = evt.final_scorecard || data
      if (finalCard && Object.keys(finalCard).length > 0) {
        setScorecard(finalCard)
      }
    }
  }

  const playEvent = useEffectEvent(processStreamEvent)
  const frame = recording?.events[recording.step - 1]
  useEffect(() => {
    if (!frame) return
    playEvent(frame)
    if (frame.node_name === 'final_scorecard') setIsRunning(false)
  }, [frame])

  const handleRunDebate = async () => {
    const trimmed = submission.trim()
    if (!trimmed) {
      toast.error('Please enter an idea, code snippet, or system architecture first.')
      return
    }

    resetRunState()
    setIsRunning(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const response = await fetch(`${API_BASE}/api/critique/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          submission: trimmed,
          board_mode: boardMode,
          user_feedback: userFeedback.trim() || null,
        }),
        signal: controller.signal,
      })

      if (!response.ok) {
        let detail = `HTTP ${response.status}`
        try {
          const errJson = await response.json()
          detail = errJson.detail || detail
        } catch {
          // ignore parse failure
        }
        throw new Error(detail)
      }

      if (!response.body) {
        throw new Error('Streaming response body is unavailable in this browser.')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''

      let receivedScorecard = false
      const parseFrame = (rawFrame) => {
        const lines = rawFrame.split(/\r?\n/)
        const dataLines = lines
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trimStart())
        if (dataLines.length === 0) return
        const payload = dataLines.join('\n').trim()
        if (!payload) return
        const parsed = JSON.parse(payload)
        processStreamEvent(parsed)
        if (parsed.node_name === 'final_scorecard' && Object.keys(parsed.final_scorecard || parsed.data || {}).length) receivedScorecard = true
      }

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const frames = buffer.split(/\r?\n\r?\n/)
        buffer = frames.pop() || ''

        for (const frame of frames) {
          if (frame.trim()) parseFrame(frame)
        }
      }

      if (buffer.trim()) {
        parseFrame(buffer)
      }

      if (!receivedScorecard) throw new Error('The stream ended before the judge returned a scorecard.')
      toast.success('Multi-agent debate panel complete!')
    } catch (err) {
      if (err.name === 'AbortError') return
      const msg = err?.message || 'Failed to connect to debate panel stream.'
      setErrorMsg(msg)
      setPersonaStatuses((prev) => prev.map((s) => (s === 'thinking' ? 'error' : s)))
      toast.error(msg.length > 130 ? 'Debate interrupted. See the panel for details.' : msg)
    } finally {
      abortRef.current = null
      setIsRunning(false)
    }
  }

  const rebuttals = useMemo(() => {
    return activeBoard.personas
      .map((persona, idx) => {
        const out = personaOutputs[persona]
        if (!out || (!out.rebuttal && !(out.challenges && out.challenges.length))) return null
        return {
          persona,
          idx,
          challenges: out.challenges || [],
          rebuttal: out.rebuttal || '',
          initialScore: out.score,
          revisedScore: out.revised_score,
        }
      })
      .filter(Boolean)
  }, [activeBoard.personas, personaOutputs])

  const consensusNotes = useMemo(() => {
    if (!debateLog) return null
    const match = debateLog.match(/\[Consensus Check\][^\n]*(?:\nPoints of Tension: [^\n]*)?(?:\nRationale: [^\n]*)?/)
    return match ? match[0] : null
  }, [debateLog])

  const totalLatencyMs = useMemo(
    () => telemetry.reduce((acc, item) => acc + (Number(item.latency_ms) || 0), 0),
    [telemetry]
  )

  const handleDownloadMarkdown = () => {
    const md = buildMarkdownReport({
      boardLabel: activeBoard.label,
      submission,
      userFeedback,
      personas: activeBoard.personas,
      personaOutputs,
      disagreementScore,
      crossDebateRan,
      debateLog,
      scorecard,
      telemetry,
    })
    const blob = new Blob([recording ? '> Demo replay of a saved AI run.\n\n' + md : md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `criticai-debate-${boardMode}-${Date.now()}.md`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast.success('Markdown report downloaded')
  }

  const handleCopyMarkdown = async () => {
    const md = buildMarkdownReport({
      boardLabel: activeBoard.label,
      submission,
      userFeedback,
      personas: activeBoard.personas,
      personaOutputs,
      disagreementScore,
      crossDebateRan,
      debateLog,
      scorecard,
      telemetry,
    })
    try {
      await navigator.clipboard.writeText(recording ? '> Demo replay of a saved AI run.\n\n' + md : md)
      setCopiedMd(true)
      toast.success('Markdown report copied to clipboard')
      setTimeout(() => setCopiedMd(false), 2000)
    } catch {
      toast.error('Clipboard copy unavailable — use Download .md instead')
    }
  }

  const toggleActionItem = (idx) => {
    setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
  }

  const canExport = Boolean(scorecard || Object.keys(personaOutputs).length > 0)

  return (
    <div className="relative min-h-full text-slate-100">
      <div className={`relative z-10 max-w-7xl mx-auto ${recording ? 'px-4 py-3 space-y-3' : 'p-6 space-y-6'}`}>
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-violet-500/15 text-violet-300 border border-violet-400/30 backdrop-blur-md">
                <Sparkles size={12} /> {recording ? 'Groq · GPT-OSS 20B' : telemetry.some(t => t.provider === 'Groq') ? 'Groq fallback · GPT-OSS 20B' : 'Gemini · Groq fallback'}
              </span>
              <span className="text-xs text-slate-400 font-mono">{recording ? 'LangGraph · Recorded run' : 'LangGraph · Live SSE'}</span>
              {recording && (
                <h1 className="text-lg font-bold tracking-tight text-slate-50">
                  Multi-Agent Debate Panel
                </h1>
              )}
            </div>
            {!recording && (
              <>
                <h1 className="text-2xl font-bold tracking-tight text-slate-50 mt-2">
                  Multi-Agent Debate Panel
                </h1>
                <p className="text-sm text-slate-400 mt-0.5">
                  Three agents review your submission and deliver a scored verdict. If Gemini is overloaded or reaches its quota, Groq processes the remaining requests.
                </p>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0 md:max-w-[45%] md:justify-end">
            {telemetry.length > 0 && (
              <button
                type="button"
                onClick={() => setTraceOpen((o) => !o)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900/65 backdrop-blur-xl border border-white/10 text-slate-200 hover:border-white/20 hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors"
              >
                <Activity size={14} className="text-cyan-400" />
                Trace Telemetry ({formatLatency(totalLatencyMs)})
                {traceOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            )}

            {canExport && (
              <>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900/65 backdrop-blur-xl border border-white/10 text-slate-200 hover:border-white/20 hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors"
                >
                  {copiedMd ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  {copiedMd ? 'Copied' : 'Copy .md'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800/75 backdrop-blur-xl border border-white/15 text-slate-100 hover:bg-slate-800/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] transition-colors"
                >
                  <Download size={14} className="text-violet-400" />
                  Export Report (.md)
                </button>
              </>
            )}
          </div>
        </div>

        {/* Collapsible Trace Telemetry Drawer */}
        <AnimatePresence>
          {traceOpen && telemetry.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="rounded-2xl bg-slate-900/60 backdrop-blur-xl border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Clock size={14} className="text-cyan-400" />
                    Node Execution Trace
                  </div>
                  <span className="text-xs font-mono text-slate-400">
                    Sum of node latencies: {Math.round(totalLatencyMs)} ms
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {telemetry.map((item, idx) => {
                    const pct = totalLatencyMs > 0 ? Math.min(100, Math.round((item.latency_ms / totalLatencyMs) * 100)) : 0
                    return (
                      <div
                        key={`${item.node_name}-${idx}`}
                        className="rounded-xl bg-slate-950/75 border border-white/10 px-3 py-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-slate-200">{item.node_name} {item.provider && '· ' + item.provider}</span>
                          <span className="font-mono text-cyan-300">{item.latency_ms.toFixed(1)} ms</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {recording ? (
          <details className="glass-panel rounded-xl px-4 py-2.5 text-xs">
            <summary className="cursor-pointer font-semibold text-cyan-300">Startup pitch · ClipCampus (Saved prompt & rubric)</summary>
            <p className="mt-2.5 text-slate-200 leading-relaxed">{submission}</p>
            <p className="mt-1.5 text-slate-400 leading-relaxed">{userFeedback}</p>
          </details>
        ) : (
        <div className="rounded-2xl glass-panel p-5 space-y-4">
        {/* 1. Board Selector */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {BOARD_MODES.map((mode) => {
              const Icon = mode.icon
              const active = boardMode === mode.id
              return (
                <button
                  key={mode.id}
                  aria-pressed={active}
                  type="button"
                  disabled={isRunning}
                  onClick={() => handleModeSwitch(mode.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-gradient-to-r from-violet-600/25 to-cyan-500/20 border-violet-500/60 text-white shadow-sm shadow-violet-500/20'
                      : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  } ${isRunning ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <Icon size={14} className={active ? 'text-cyan-300' : 'text-slate-500'} />
                  {mode.label}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => setSubmission(activeBoard.sample)}
            className="text-xs text-cyan-400 hover:text-cyan-300 font-medium self-start lg:self-auto transition-colors disabled:opacity-50"
          >
            Load {activeBoard.label} example &rarr;
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span>Active Panel:</span>
          {activeBoard.personas.map((p, idx) => (
            <span
              key={p}
              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${PERSONA_BADGE_COLORS[idx].bg} ${PERSONA_BADGE_COLORS[idx].border} ${PERSONA_BADGE_COLORS[idx].text}`}
            >
              {p}
            </span>
          ))}
          <span className="text-slate-500 hidden sm:inline">&mdash; {activeBoard.description}</span>
        </div>

        {/* 2. Submission Input & Trigger */}
        <div className="space-y-3">
          <textarea
            aria-label="Submission" rows={5}
            value={submission}
            onChange={(e) => setSubmission(e.target.value)}
            placeholder={`Paste your ${activeBoard.label.toLowerCase()} details here for parallel multi-agent critique...`}
            className="w-full rounded-xl bg-slate-950/90 border border-slate-800 px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-violet-500/70 focus:ring-1 focus:ring-violet-500/30 font-mono-crisp resize-y"
          />

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              aria-label="Optional guidance" value={userFeedback}
              onChange={(e) => setUserFeedback(e.target.value)}
              placeholder="Optional guidance or constraints (e.g., 'Focus on enterprise security & burn rate')"
              className="flex-1 rounded-xl bg-slate-950/90 border border-slate-800 px-3.5 py-2.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-cyan-500/60"
            />

            <div className="flex items-center gap-2">
              {isRunning && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 transition-colors"
                >
                  <Square size={13} /> Stop
                </button>
              )}
              <button
                type="button"
                onClick={handleRunDebate}
                disabled={isRunning || !submission.trim()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-violet-600/20 transition-all"
              >
                {isRunning ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Running Panel...
                  </>
                ) : (
                  <>
                    <Play size={14} />
                    Run Debate Panel
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Stream Error Banner */}
        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 text-xs text-rose-200">
            <XCircle size={16} className="text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-rose-300">Critique stream error</p>
              <p className="text-rose-200/80 mt-0.5 break-words max-h-32 overflow-auto">{errorMsg}</p>
            </div>
          </div>
        )}
      </div>)}

      <DebateFlow replay={!!recording} names={activeBoard.personas} statuses={personaStatuses} telemetry={telemetry}
        running={isRunning} checked={consensusChecked} disagreement={disagreementScore}
        debated={crossDebateRan} scorecard={scorecard} outputs={personaOutputs} error={errorMsg}
        onPlayDemo={onPlayDemo || (() => navigate('/demo/debate'))} />

      {/* 2. & 3. Live Agent Cards (3 Columns) with 3D Tilt + Animated Thinking Border */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {activeBoard.personas.map((personaName, idx) => {
          const status = personaStatuses[idx]
          const latencyMs = personaLatencies[idx]
          const output = personaOutputs[personaName]
          const palette = PERSONA_BADGE_COLORS[idx]
          const spotlightColors = [
            'rgba(139, 92, 246, 0.16)',
            'rgba(6, 182, 212, 0.16)',
            'rgba(245, 158, 11, 0.15)',
          ]

          return (
            <TiltCard
              key={personaName}
              className={`agent agent-${idx}`}
              isThinking={status === 'thinking'}
              isCompleted={status === 'completed'}
              spotlightColor={spotlightColors[idx % spotlightColors.length]}
            >
              <div className="agent-index">AGENT / 0{idx + 1}</div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      status === 'thinking'
                        ? 'bg-violet-400 animate-ping'
                        : status === 'completed'
                        ? 'bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.7)]'
                        : status === 'error'
                        ? 'bg-rose-400'
                        : 'bg-slate-700'
                    }`}
                  />
                  <h3 className="font-semibold text-sm text-slate-100 truncate">{personaName}</h3>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {status === 'thinking' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-violet-500/15 text-violet-300 border border-violet-400/30 animate-pulse">
                      <Loader2 size={10} className="animate-spin" /> Thinking
                    </span>
                  )}
                  {status === 'completed' && latencyMs !== null && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-800/80 text-cyan-300 border border-white/10">
                      {formatLatency(latencyMs)}
                    </span>
                  )}
                  {output?.score !== undefined && (
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${palette.bg} ${palette.border} ${palette.text}`}>
                      {Number(output.revised_score ?? output.score).toFixed(1)}/10
                    </span>
                  )}
                </div>
              </div>

              {/* Card Body */}
              {status === 'error' && !output && (
                <p className="text-xs text-rose-300">No critique received</p>
              )}
              {status === 'idle' && !output && (
                <div className="flex-1 flex items-center justify-center py-5 text-xs text-slate-500 text-center">
                  Waiting for submission
                </div>
              )}

              {status === 'thinking' && !output && (
                <div className="space-y-2.5 py-2 animate-pulse">
                  <div className="h-3 bg-slate-800/90 rounded w-3/4" />
                  <div className="h-3 bg-slate-800/90 rounded w-full" />
                  <div className="h-3 bg-slate-800/90 rounded w-5/6" />
                  <div className="h-3 bg-slate-800/90 rounded w-2/3" />
                </div>
              )}

              {output && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  className="space-y-3 text-xs"
                >
                  {output.stance && (
                    <p className="font-medium text-slate-200 bg-slate-950/75 border border-white/10 rounded-xl px-3 py-2">
                      {output.stance}
                    </p>
                  )}

                  {output.critique && (
                    <p className="text-slate-300 leading-relaxed">{output.critique}</p>
                  )}

                  {output.strengths?.length > 0 && (
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                        Strengths
                      </span>
                      <ul className="mt-1 space-y-1 text-slate-300 list-disc list-inside">
                        {output.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {output.concerns?.length > 0 && (
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-400">
                        Concerns
                      </span>
                      <ul className="mt-1 space-y-1 text-slate-300 list-disc list-inside">
                        {output.concerns.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {output.recommendation && (
                    <div className="pt-2 border-t border-white/10 text-slate-300">
                      <span className="font-semibold text-cyan-300">Recommendation: </span>
                      {output.recommendation}
                    </div>
                  )}
                </motion.div>
              )}
            </TiltCard>
          )
        })}
      </div>

      {/* 5. Polished Disagreement Meter & Live Debate Log */}
      {(consensusChecked || disagreementScore !== null || isRunning) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Disagreement Meter */}
          <div className="lg:col-span-5 rounded-2xl bg-slate-900/55 backdrop-blur-xl border border-white/10 p-5 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scale size={16} className="text-cyan-400" />
                <h2 className="text-sm font-bold text-slate-100">Disagreement Meter</h2>
              </div>

              {disagreementScore !== null ? (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                    getDisagreementTheme(disagreementScore).badgeClass
                  }`}
                >
                  {getDisagreementTheme(disagreementScore).label}
                </span>
              ) : (
                <span className="text-xs text-slate-500">Awaiting critiques...</span>
              )}
            </div>

            {disagreementScore !== null ? (
              <>
                <div className="flex items-baseline justify-between">
                  <span className={`text-3xl font-extrabold font-mono tabular-nums ${getDisagreementTheme(disagreementScore).textClass}`}>
                    {disagreementScore}
                    <span className="text-sm text-slate-500 font-normal">/100</span>
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Threshold for cross-debate: &gt; 50
                  </span>
                </div>

                {/* Glowing Gradient Track */}
                <div className="relative h-3.5 w-full rounded-full bg-slate-950/90 border border-white/10 p-[2px] shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)] overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(3, disagreementScore)}%` }}
                    transition={{ type: 'spring', stiffness: 120, damping: 18 }}
                    className={`relative h-full rounded-full bg-gradient-to-r ${
                      getDisagreementTheme(disagreementScore).barClass
                    } ${
                      disagreementScore <= 50
                        ? 'shadow-[0_0_16px_rgba(16,185,129,0.65)]'
                        : disagreementScore <= 75
                        ? 'shadow-[0_0_16px_rgba(245,158,11,0.65)]'
                        : 'shadow-[0_0_18px_rgba(244,63,94,0.75)]'
                    }`}
                  >
                    <span className="absolute right-0.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/90 shadow-[0_0_8px_#fff]" />
                  </motion.div>
                </div>

                {consensusNotes && (
                  <pre className="whitespace-pre-wrap text-xs text-slate-300 bg-slate-950/70 border border-white/10 rounded-xl p-3 font-sans leading-relaxed">
                    {consensusNotes}
                  </pre>
                )}
              </>
            ) : (
              <div className="h-24 flex items-center justify-center text-xs text-slate-500">
                {isRunning ? 'Waiting for all 3 personas to complete...' : 'Run panel to compute disagreement.'}
              </div>
            )}
          </div>

          {/* Live Debate Log */}
          <div className="lg:col-span-7 rounded-2xl bg-slate-900/55 backdrop-blur-xl border border-white/10 p-5 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare size={16} className="text-violet-400" />
                <h2 className="text-sm font-bold text-slate-100">{recording ? 'Debate log' : 'Live Debate Log'}</h2>
              </div>

              {consensusChecked && !crossDebateRan && disagreementScore !== null && disagreementScore <= 50 && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                  <CheckCircle2 size={13} />
                  High consensus reached — debate skipped
                </span>
              )}

              {crossDebateRan && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-400/30">
                  <AlertTriangle size={13} />
                  Cross-debate triggered
                </span>
              )}
            </div>

            {consensusChecked && !crossDebateRan && disagreementScore !== null && disagreementScore <= 50 && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/20 p-4 text-xs text-slate-200">
                Panel alignment is high (disagreement {disagreementScore}/100 &le; 50). Skipping cross-examination and proceeding directly to the Judge Scorecard.
              </div>
            )}

            {consensusChecked && !crossDebateRan && disagreementScore !== null && disagreementScore > 50 && isRunning && (
              <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-400/25 p-4 text-xs text-amber-200 animate-pulse">
                <Loader2 size={14} className="animate-spin" />
                Disagreement exceeded 50 — personas are challenging each other&apos;s trade-offs...
              </div>
            )}

            {rebuttals.length > 0 && (
              <div className="space-y-3">
                {rebuttals.map((item) => {
                  const palette = PERSONA_BADGE_COLORS[item.idx] || PERSONA_BADGE_COLORS[0]
                  return (
                    <motion.div
                      key={item.persona}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="rounded-2xl bg-slate-950/80 border border-white/10 p-3.5 space-y-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${palette.bg} ${palette.border} ${palette.text}`}>
                          {item.persona}
                        </span>
                        {item.revisedScore !== undefined && (
                          <span className="text-[11px] font-mono text-slate-400">
                            Score: {item.initialScore} &rarr;{' '}
                            <span className="text-cyan-300 font-bold">{item.revisedScore}/10</span>
                          </span>
                        )}
                      </div>

                      {item.challenges.length > 0 && (
                        <div className="text-xs text-amber-200/90 space-y-1">
                          {item.challenges.map((ch, i) => (
                            <p key={i}>&bull; {ch}</p>
                          ))}
                        </div>
                      )}

                      {item.rebuttal && (
                        <p className="text-xs text-slate-300 leading-relaxed">{item.rebuttal}</p>
                      )}
                    </motion.div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. & 5. Judge Scorecard with 3D Spring Entrance + Radial SVG Gauge */}
      {scorecard && (
        <motion.div
          style={{ transformPerspective: 1200 }}
          initial={{ opacity: 0, y: 26, rotateX: 7, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 210, damping: 24 }}
          className="rounded-2xl bg-slate-900/65 backdrop-blur-xl border border-white/15 p-6 space-y-6 shadow-[0_28px_70px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)]"
        >
          {(() => {
            const verdictStyle = getVerdictStyle(scorecard.verdict)
            const VerdictIcon = verdictStyle.icon
            return (
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 pb-5 border-b border-white/10">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-violet-400">
                    Chief Judge Synthesis
                  </div>
                  <h2 id="demo-results" className="text-xl font-bold text-white">Final Scorecard</h2>
                  <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
                    {scorecard.summary}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <RadialGauge
                    score={scorecard.overall_score}
                    max={10}
                    size={104}
                    strokeWidth={8}
                    label="Overall"
                    verdict={scorecard.verdict}
                  />

                  <motion.div
                    initial={{ scale: 0.85, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.2, type: 'spring', stiffness: 260, damping: 20 }}
                    className={`inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl border font-bold text-sm shadow-lg ${verdictStyle.bg} ${verdictStyle.border} ${verdictStyle.text}`}
                    style={{ boxShadow: `0 0 28px ${verdictStyle.glow.replace('0.55', '0.25')}` }}
                  >
                    <VerdictIcon size={18} />
                    {scorecard.verdict}
                  </motion.div>
                </div>
              </div>
            )
          })()}

          {/* Persona Score Bars */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Object.entries(scorecard.scores || {}).map(([persona, val], idx) => {
              const num = Number(val) || 0
              const pct = Math.max(0, Math.min(100, (num / 10) * 100))
              const barColor = PERSONA_BADGE_COLORS[idx % PERSONA_BADGE_COLORS.length].bar
              return (
                <div
                  key={persona}
                  className="rounded-xl bg-slate-950/75 border border-white/10 p-3.5 space-y-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">{persona}</span>
                    <span className="font-mono font-bold text-slate-100">{num.toFixed(1)}/10</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-800/90 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.7, ease: 'easeOut' }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: barColor, boxShadow: `0 0 12px ${barColor}80` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Strengths, Risks, Action Items */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Key Strengths */}
            <div className="rounded-xl bg-slate-950/70 border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <Lightbulb size={14} /> Key Strengths
              </div>
              <ul className="space-y-2 text-xs text-slate-300">
                {(scorecard.key_strengths || []).map((item, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 size={13} className="text-emerald-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Critical Risks */}
            <div className="rounded-xl bg-slate-950/70 border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-400">
                <ShieldAlert size={14} /> Critical Risks
              </div>
              <ul className="space-y-2 text-xs text-slate-300">
                {(scorecard.critical_risks || []).map((item, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <AlertTriangle size={13} className="text-rose-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Actionable Checklist */}
            <div className="rounded-xl bg-slate-950/70 border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-400">
                <ListChecks size={14} /> Action Items
              </div>
              <ul className="space-y-2 text-xs">
                {(scorecard.action_items || []).map((item, i) => {
                  const done = Boolean(checkedItems[i])
                  return (
                    <li key={i}>
                      <label className="flex items-start gap-2.5 cursor-pointer select-none group">
                        <input
                          type="checkbox"
                          checked={done}
                          onChange={() => toggleActionItem(i)}
                          className="mt-0.5 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-500/40"
                        />
                        <span
                          className={`transition-colors ${
                            done ? 'line-through text-slate-500' : 'text-slate-200 group-hover:text-white'
                          }`}
                        >
                          {item}
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>
        </motion.div>
      )}
      </div>
    </div>
  )
}
