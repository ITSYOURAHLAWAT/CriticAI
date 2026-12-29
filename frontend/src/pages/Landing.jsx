import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart2,
  BookOpen,
  CheckCircle2,
  CreditCard,
  FileText,
  FlaskConical,
  Gauge,
  GitBranch,
  GitCompare,
  History,
  LayoutDashboard,
  LayoutTemplate,
  ListOrdered,
  Play,
  Settings,
  Shield,
  Sparkles,
  Swords,
  TrendingUp,
  Users,
  WandSparkles,
  Zap,
} from 'lucide-react'
import { RadialGauge } from '../components/ui3d'
import './Landing.css'

const LandingHero3D = lazy(() => import('../components/landing/LandingHero3D'))
const LandingStory3D = lazy(() => import('../components/landing/LandingStory3D'))

class SceneBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onFailure?.()
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function useLanding3D() {
  const [supported, setSupported] = useState(false)
  useEffect(() => {
    const media = matchMedia('(min-width: 1024px) and (prefers-reduced-motion: no-preference)')
    const update = () => {
      if (!media.matches) {
        setSupported(false)
        return
      }
      const ctx = document.createElement('canvas').getContext('webgl2')
      setSupported(Boolean(ctx))
      ctx?.getExtension('WEBGL_lose_context')?.loseContext()
    }
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return { supported, disable: () => setSupported(false) }
}

const STORY_CHAPTERS = [
  {
    id: 'critics',
    step: '01',
    title: 'Three Independent Critics',
    summary:
      'Every submission is evaluated simultaneously by three role-specialized agents using distinct rubrics before any cross-talk.',
    pills: ['Parallel Execution', 'Role Rubrics', '0–10 Scoring'],
  },
  {
    id: 'consensus',
    step: '02',
    title: 'Consensus Divergence Gate',
    summary:
      'The consensus node measures tension across stances on a 0–100 scale to decide whether direct judgment or debate is warranted.',
    pills: ['0–100 Tension Score', 'Conditional Routing', 'Latency Tracked'],
  },
  {
    id: 'cross_debate',
    step: '03',
    title: 'Targeted Cross-Debate',
    summary:
      'When disagreement exceeds 50/100, agents challenge each other’s assumptions directly and revise their initial scores.',
    pills: ['Direct Rebuttals', 'Score Revisions', 'Triggered >50'],
  },
  {
    id: 'judge',
    step: '04',
    title: 'Auditable Judge Verdict',
    summary:
      'A final judge synthesizes all critiques, rebuttals, strengths, and risks into a weighted scorecard and clear Go / Iterate / No-Go call.',
    pills: ['Weighted Scorecard', 'Risk Extraction', 'Action Plan'],
  },
  {
    id: 'telemetry',
    step: '05',
    title: 'Telemetry & Model Cards',
    summary:
      'Per-node latencies, automatic Gemini-to-Groq fallbacks, and full Markdown/HTML artifacts persist cleanly for regression tracking.',
    pills: ['Provider Fallback', 'SSE Streaming', 'Exportable Reports'],
  },
]

const PREVIEW_SCENARIOS = [
  {
    id: 'startup',
    tabLabel: 'Startup Pitch',
    sublabel: 'ClipCampus · Saved Demo Run',
    verdict: 'ITERATE',
    verdictTone: '#fbbf24',
    overallScore: 5.33,
    disagreement: 70,
    debateTriggered: true,
    summary:
      'Strong 32% weekly referral growth and 91% day-90 retention offset by -$7.97 per-user monthly unit loss and a 6-week cash runway.',
    critics: [
      { name: 'VC Investor', initial: 4.5, revised: 3.0, stance: 'Hold viral spend until unit economics turn positive.' },
      { name: 'Market Analyst', initial: 6.5, revised: 5.5, stance: 'Cap referral spend at 10–15% alongside tiered pricing tests.' },
      { name: 'Growth Hacker', initial: 6.5, revised: 6.0, stance: 'Split remaining runway 60/40 between low-cost referrals and paid tiers.' },
    ],
    strengths: ['32% weekly referral growth', '91% day-90 retention', 'Verified campus waitlists'],
    risks: ['-$7.97 monthly unit margin deficit', 'Six weeks of remaining runway'],
  },
  {
    id: 'code',
    tabLabel: 'Code Review',
    sublabel: 'Auth Handler Audit',
    verdict: 'NO-GO',
    verdictTone: '#ff526e',
    overallScore: 2.4,
    disagreement: 24,
    debateTriggered: false,
    summary:
      'Consensus reached immediately without cross-debate: raw SQL string interpolation and unhashed password checks block release.',
    critics: [
      { name: 'Senior Architect', initial: 2.5, revised: null, stance: 'Bypassed parameterized query layer and session signing.' },
      { name: 'Security Engineer', initial: 1.5, revised: null, stance: 'Critical SQL injection and plaintext credential risk.' },
      { name: 'QA Lead', initial: 3.2, revised: null, stance: 'No boundary validation, error isolation, or token expiry.' },
    ],
    strengths: ['Minimal handler footprint'],
    risks: ['SQL injection via email interpolation', 'Plaintext password comparison & forged base64 tokens'],
  },
  {
    id: 'system',
    tabLabel: 'System Design',
    sublabel: 'Multi-Region Ingest Pipeline',
    verdict: 'GO',
    verdictTone: '#43f3bd',
    overallScore: 8.2,
    disagreement: 38,
    debateTriggered: false,
    summary:
      'Active-active Kafka and Flink topology meets 100k events/sec and <50ms p99 SLA with bounded failover risk.',
    critics: [
      { name: 'DevOps / SRE', initial: 8.4, revised: null, stance: 'Clean regional isolation with multi-AZ quorum resilience.' },
      { name: 'Cost Optimizer', initial: 7.4, revised: null, stance: 'Global tables increase cross-region write replication spend.' },
      { name: 'Tech Lead', initial: 8.8, revised: null, stance: 'Well-partitioned stateful stream design with clear backpressure.' },
    ],
    strengths: ['99.99% SLA fault isolation', 'Deterministic event replay via Kafka'],
    risks: ['Cross-region DynamoDB replication cost spike at peak load'],
  },
]

const CATEGORY_CARDS = [
  {
    index: '01',
    title: 'Evaluate',
    accent: '#8b5cf6',
    headline: 'Run structured benchmarks and multi-agent debates.',
    description:
      'Launch single-model suites, queue batch evaluations, load domain templates, or watch three critics debate in 3D.',
    primaryTo: '/run',
    primaryLabel: 'Run Evaluation',
    links: [
      { to: '/run', icon: Zap, label: 'Run' },
      { to: '/debate', icon: Users, label: 'Debate' },
      { to: '/batch', icon: ListOrdered, label: 'Batch' },
      { to: '/templates', icon: LayoutTemplate, label: 'Templates' },
      { to: '/playground', icon: FlaskConical, label: 'Playground' },
    ],
  },
  {
    index: '02',
    title: 'Studios',
    accent: '#06b6d4',
    headline: 'Interactive labs for RAG grounding, prompts, and safety.',
    description:
      'Inspect document citations, optimize prompts with blind voting, compare pairs A/B, and run red-team attacks.',
    primaryTo: '/rag',
    primaryLabel: 'Open RAG Studio',
    links: [
      { to: '/rag', icon: BookOpen, label: 'RAG' },
      { to: '/optimizer', icon: WandSparkles, label: 'Optimizer' },
      { to: '/ab-test', icon: Swords, label: 'A/B Test' },
      { to: '/redteam', icon: Shield, label: 'Red-Team' },
    ],
  },
  {
    index: '03',
    title: 'Analyze',
    accent: '#10b981',
    headline: 'Spot regressions and generate model cards automatically.',
    description:
      'Drill into per-test pass rates, cross-model charts, drift alerts, HTML reports, and capability scorecards.',
    primaryTo: '/results',
    primaryLabel: 'Explore Results',
    links: [
      { to: '/results', icon: BarChart2, label: 'Results' },
      { to: '/compare', icon: GitCompare, label: 'Compare' },
      { to: '/regression', icon: TrendingUp, label: 'Regression' },
      { to: '/reports', icon: FileText, label: 'Reports' },
      { to: '/model-card', icon: CreditCard, label: 'Model Card' },
    ],
  },
  {
    index: '04',
    title: 'Manage',
    accent: '#f59e0b',
    headline: 'Monitor usage limits, run logs, and provider keys.',
    description:
      'Inspect historical runs, track free-tier Groq/Gemini token budgets, and configure admin credentials.',
    primaryTo: '/dashboard',
    primaryLabel: 'Open Dashboard',
    links: [
      { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
      { to: '/history', icon: History, label: 'History' },
      { to: '/usage', icon: Gauge, label: 'Usage' },
      { to: '/settings', icon: Settings, label: 'Settings' },
    ],
  },
]

function Hero2DFallback() {
  return (
    <div className="hero-2d-fallback" aria-label="Multi-agent evaluation pipeline schematic">
      <svg viewBox="0 0 720 220" className="w-full h-full" role="img" aria-label="Critics to Judge 2D workflow">
        <defs>
          <linearGradient id="criticGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#8b5cf6" />
            <stop offset="50%" stopColor="#06b6d4" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>
        <path d="M120 45 C220 45, 230 110, 320 110" stroke="url(#criticGrad)" strokeWidth="2" fill="none" opacity="0.7" />
        <path d="M120 110 L320 110" stroke="url(#criticGrad)" strokeWidth="2" fill="none" opacity="0.7" />
        <path d="M120 175 C220 175, 230 110, 320 110" stroke="url(#criticGrad)" strokeWidth="2" fill="none" opacity="0.7" />
        <path d="M320 110 L470 110 L610 110" stroke="url(#criticGrad)" strokeWidth="2.2" fill="none" opacity="0.85" />
        {[
          { x: 120, y: 45, label: 'Critic 01', color: '#a78bfa' },
          { x: 120, y: 110, label: 'Critic 02', color: '#38bdf8' },
          { x: 120, y: 175, label: 'Critic 03', color: '#34d399' },
          { x: 320, y: 110, label: 'Consensus', color: '#35eaff' },
          { x: 470, y: 110, label: 'Cross-Debate', color: '#fbbf24' },
          { x: 610, y: 110, label: 'Judge', color: '#43f3bd' },
        ].map((n) => (
          <g key={n.label} transform={`translate(${n.x},${n.y})`}>
            <circle r="22" fill="#0b1124" stroke={n.color} strokeWidth="2" />
            <text y="38" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="600">
              {n.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

function Story2DFallback() {
  return (
    <div className="story-2d-grid">
      {STORY_CHAPTERS.map((ch) => (
        <article key={ch.id} className="story-2d-card">
          <div className="flex items-center justify-between gap-2">
            <span className="landing-mono text-cyan-300 text-xs">{ch.step} / 05</span>
            <GitBranch size={14} className="text-violet-300" />
          </div>
          <h3 className="text-lg font-bold text-white mt-2">{ch.title}</h3>
          <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{ch.summary}</p>
          <div className="flex flex-wrap gap-1.5 mt-3">
            {ch.pills.map((pill) => (
              <span key={pill} className="story-pill">
                {pill}
              </span>
            ))}
          </div>
        </article>
      ))}
    </div>
  )
}

export default function Landing() {
  const { supported: can3D, disable: disable3D } = useLanding3D()
  const storyTrackRef = useRef(null)
  const progressRef = useRef(0)
  const [activeChapter, setActiveChapter] = useState(0)
  const [scenarioId, setScenarioId] = useState('startup')

  // Passive native scroll tracking for the sticky story camera (no scroll hijacking)
  useEffect(() => {
    if (!can3D) return
    const updateProgress = () => {
      const track = storyTrackRef.current
      if (!track) return
      const rect = track.getBoundingClientRect()
      const scrollable = Math.max(1, rect.height - window.innerHeight)
      const raw = -rect.top / scrollable
      const clamped = Math.max(0, Math.min(1, raw))
      progressRef.current = clamped
      const chapter = Math.min(
        STORY_CHAPTERS.length - 1,
        Math.floor(clamped * STORY_CHAPTERS.length)
      )
      setActiveChapter((prev) => (prev === chapter ? prev : chapter))
    }

    updateProgress()
    window.addEventListener('scroll', updateProgress, { passive: true })
    window.addEventListener('resize', updateProgress, { passive: true })
    return () => {
      window.removeEventListener('scroll', updateProgress)
      window.removeEventListener('resize', updateProgress)
    }
  }, [can3D])

  const jumpToChapter = (index) => {
    const track = storyTrackRef.current
    if (!track) return
    const rect = track.getBoundingClientRect()
    const trackTop = window.scrollY + rect.top
    const scrollable = Math.max(1, rect.height - window.innerHeight)
    const targetProgress = (index + 0.12) / STORY_CHAPTERS.length
    window.scrollTo({
      top: trackTop + scrollable * targetProgress,
      behavior: 'smooth',
    })
  }

  const activeScenario =
    PREVIEW_SCENARIOS.find((s) => s.id === scenarioId) || PREVIEW_SCENARIOS[0]
  const currentChapter = STORY_CHAPTERS[activeChapter] || STORY_CHAPTERS[0]

  return (
    <div className="landing-page">
      {/* 1. 3D Hero with "Try Demo" */}
      <section className="landing-section landing-hero">
        <div className="landing-frame">
          <span className="frame-tick tl" aria-hidden="true" />
          <span className="frame-tick tr" aria-hidden="true" />
          <span className="frame-tick bl" aria-hidden="true" />
          <span className="frame-tick br" aria-hidden="true" />

          <div className="hero-editorial">
            <div>
              <span className="hero-eyebrow">
                <Sparkles size={12} className="text-cyan-300" />
                Multi-Agent LLM Evaluation Studio
              </span>
              <h1 className="hero-title">
                Autonomous evaluation{' '}
                <span className="hero-title-accent">for production LLMs.</span>
              </h1>
            </div>

            <div className="hero-lead-col">
              <p className="hero-lead">
                Benchmark models, audit RAG grounding, optimize prompts, and watch three
                specialist agents debate edge cases in a real-time 3D verdict arena.
              </p>
              <div className="hero-actions">
                <Link to="/demo/debate" className="landing-cta-primary">
                  <Play size={14} fill="currentColor" />
                  Try Demo
                  <ArrowRight size={14} />
                </Link>
                <Link to="/dashboard" className="landing-cta-secondary">
                  <LayoutDashboard size={14} />
                  Open Dashboard
                </Link>
              </div>
            </div>
          </div>

          <div className="hero-stage-shell">
            {can3D ? (
              <SceneBoundary onFailure={disable3D} fallback={<Hero2DFallback />}>
                <Suspense fallback={<Hero2DFallback />}>
                  <LandingHero3D onFailure={disable3D} />
                </Suspense>
              </SceneBoundary>
            ) : (
              <Hero2DFallback />
            )}
            <div className="hero-stage-caption">
              <span className="landing-mono">LANGGRAPH PIPELINE</span>
              <span>3 Reviewers → Consensus → Cross-Debate → Judge Scorecard</span>
            </div>
          </div>

          <div className="hero-strip">
            {[
              'SSE Real-Time Streaming',
              'Groq · Gemini · Ollama',
              'Automatic Provider Fallback',
              'ChromaDB Citation Grounding',
              'Keyless Interactive Demo',
            ].map((item) => (
              <span key={item} className="hero-strip-item">
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Sticky Scroll Story — camera moves through the agent pipeline */}
      <section className="landing-section">
        <div className="landing-section-header">
          <p className="landing-eyebrow">Pipeline Walkthrough</p>
          <h2 className="landing-h2">Follow a submission from initial critique to final verdict.</h2>
        </div>

        {can3D ? (
          <div ref={storyTrackRef} className="story-track">
            <div className="story-sticky">
              <div className="story-layout">
                {/* Left Chapter Index + Active Narrative */}
                <div className="story-copy">
                  <div className="story-chapter-list" role="tablist" aria-label="Pipeline stages">
                    {STORY_CHAPTERS.map((ch, idx) => {
                      const active = idx === activeChapter
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          data-active={active || undefined}
                          className="story-chapter-btn"
                          onClick={() => jumpToChapter(idx)}
                        >
                          <span className="landing-mono text-xs">{ch.step}</span>
                          <span className="font-semibold text-sm">{ch.title}</span>
                        </button>
                      )
                    })}
                  </div>

                  <div className="story-narrative">
                    <span className="landing-mono text-cyan-300 text-xs">
                      {currentChapter.step} / 05
                    </span>
                    <h3 className="text-2xl font-bold text-white mt-2">{currentChapter.title}</h3>
                    <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                      {currentChapter.summary}
                    </p>
                    <div className="flex flex-wrap gap-2 mt-4">
                      {currentChapter.pills.map((pill) => (
                        <span key={pill} className="story-pill">
                          {pill}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right Sticky 3D Camera Stage */}
                <div className="story-visual">
                  <SceneBoundary onFailure={disable3D} fallback={<Story2DFallback />}>
                    <Suspense fallback={<Story2DFallback />}>
                      <LandingStory3D
                        progressRef={progressRef}
                        activeChapter={activeChapter}
                        onFailure={disable3D}
                      />
                    </Suspense>
                  </SceneBoundary>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <Story2DFallback />
        )}
      </section>

      {/* 3. Debate and Score Preview */}
      <section className="landing-section">
        <div className="landing-frame">
          <div className="preview-header">
            <div>
              <p className="landing-eyebrow">Debate & Score Preview</p>
              <h2 className="landing-h2">Inspect how disagreement shapes the final verdict.</h2>
            </div>
            <div className="preview-tabs" role="tablist" aria-label="Debate preview scenarios">
              {PREVIEW_SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  role="tab"
                  aria-selected={scenarioId === sc.id}
                  className="preview-tab-btn"
                  data-active={scenarioId === sc.id || undefined}
                  onClick={() => setScenarioId(sc.id)}
                >
                  {sc.tabLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="preview-grid">
            {/* Left: Critics & Divergence */}
            <div className="preview-panel">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div>
                  <span className="landing-mono text-[11px] text-cyan-300">
                    {activeScenario.sublabel}
                  </span>
                  <h3 className="text-base font-bold text-white mt-0.5">Panel Critiques</h3>
                </div>
                <span className="preview-tension-badge">
                  Disagreement {activeScenario.disagreement}/100 ·{' '}
                  {activeScenario.debateTriggered ? 'Debated' : 'Consensus'}
                </span>
              </div>

              <div className="space-y-2.5 mt-4">
                {activeScenario.critics.map((critic) => (
                  <div key={critic.name} className="preview-critic-row">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-xs text-slate-100">{critic.name}</strong>
                      <span className="landing-mono text-xs text-cyan-300">
                        {critic.initial.toFixed(1)}
                        {critic.revised != null ? ` → ${critic.revised.toFixed(1)}` : ''}/10
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{critic.stance}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2.5 mt-5 pt-4 border-t border-white/10">
                <Link to="/demo/debate" className="landing-cta-primary">
                  <Play size={13} fill="currentColor" />
                  Replay in 3D Arena
                </Link>
                <Link to="/debate" className="landing-cta-secondary">
                  Launch Live Panel
                </Link>
              </div>
            </div>

            {/* Right: Judge Scorecard */}
            <div className="preview-panel">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="landing-mono text-[11px] text-slate-400">JUDGE SCORECARD</span>
                  <div className="flex items-center gap-2.5 mt-1">
                    <span
                      className="preview-verdict-pill"
                      style={{ '--verdict-tone': activeScenario.verdictTone }}
                    >
                      {activeScenario.verdict}
                    </span>
                    <span className="text-sm font-bold text-white">
                      {activeScenario.overallScore.toFixed(2)} / 10
                    </span>
                  </div>
                </div>
                <RadialGauge
                  score={activeScenario.overallScore}
                  max={10}
                  size={84}
                  strokeWidth={6}
                  label=""
                  decimals={2}
                />
              </div>

              <p className="text-xs text-slate-300 leading-relaxed mt-3">
                {activeScenario.summary}
              </p>

              <div className="grid sm:grid-cols-2 gap-3 mt-4 pt-4 border-t border-white/10">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    Key Strengths
                  </p>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-300">
                    {activeScenario.strengths.map((s) => (
                      <li key={s} className="flex items-start gap-1.5">
                        <CheckCircle2 size={12} className="text-emerald-400 shrink-0 mt-0.5" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                    Critical Risks
                  </p>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-300">
                    {activeScenario.risks.map((r) => (
                      <li key={r} className="flex items-start gap-1.5">
                        <Shield size={12} className="text-rose-400 shrink-0 mt-0.5" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          <div className="preview-kpi-strip">
            {[
              { value: '3 Agents', label: 'Parallel specialist critiques' },
              { value: '> 50 Gate', label: 'Automatic cross-debate trigger' },
              { value: 'Zero Keys', label: 'Saved demo playback mode' },
              { value: 'Auto Fallback', label: 'Gemini 429/503 → Groq' },
            ].map((kpi) => (
              <div key={kpi.value} className="preview-kpi-cell">
                <strong className="text-base font-bold text-white">{kpi.value}</strong>
                <span className="text-xs text-slate-400">{kpi.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Four Category Cards */}
      <section className="landing-section">
        <div className="landing-section-header">
          <p className="landing-eyebrow">Workspace Architecture</p>
          <h2 className="landing-h2">Four integrated pillars across the evaluation lifecycle.</h2>
        </div>

        <div className="category-grid">
          {CATEGORY_CARDS.map((card) => (
            <article
              key={card.title}
              className="category-card"
              style={{ '--card-accent': card.accent }}
            >
              <div className="category-card-top">
                <span className="landing-mono text-xs text-slate-400">
                  {card.index} · {card.title.toUpperCase()}
                </span>
                <Link to={card.primaryTo} className="category-primary-link">
                  {card.primaryLabel} <ArrowRight size={12} />
                </Link>
              </div>

              <h3 className="text-xl font-bold text-white mt-3">{card.headline}</h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{card.description}</p>

              <div className="category-link-list">
                {card.links.map(({ to, icon: Icon, label }) => (
                  <Link key={to} to={to} className="category-link-chip">
                    <Icon size={13} />
                    <span>{label}</span>
                  </Link>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Footer CTA */}
      <section className="landing-section landing-footer-band">
        <div className="landing-frame footer-cta-inner">
          <div>
            <p className="landing-eyebrow">Start Benchmarking</p>
            <h2 className="text-2xl font-bold text-white mt-1">
              Explore the 3D Arena or run your own evaluation suite.
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/demo/debate" className="landing-cta-primary">
              <Play size={13} fill="currentColor" />
              Try Demo
            </Link>
            <Link to="/dashboard" className="landing-cta-secondary">
              Go to Dashboard
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
