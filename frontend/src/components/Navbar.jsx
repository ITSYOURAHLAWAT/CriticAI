import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import axios from 'axios'
import {
  ArrowRight,
  BarChart2,
  BookOpen,
  ChevronDown,
  CreditCard,
  FileText,
  FlaskConical,
  Gauge,
  GitCompare,
  History,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  ListOrdered,
  Menu,
  Play,
  Search,
  Settings,
  Shield,
  Swords,
  TrendingUp,
  Users,
  WandSparkles,
  X,
  Zap,
} from 'lucide-react'
import { API_BASE } from '../config'
import './Navbar.css'

export const MEGA_MENUS = [
  {
    id: 'evaluate',
    label: 'Evaluate',
    eyebrow: 'Execution & Orchestration',
    summary: 'Run prompt suites, multi-agent debates, and queued model benchmarks.',
    items: [
      {
        to: '/run',
        icon: Zap,
        label: 'Run',
        title: 'Run Evaluation',
        desc: 'Benchmark prompts across providers with real-time scoring.',
      },
      {
        to: '/debate',
        icon: Users,
        label: 'Debate',
        title: 'Debate Panel',
        desc: 'Three specialist critics debate and synthesize a verdict.',
      },
      {
        to: '/batch',
        icon: ListOrdered,
        label: 'Batch',
        title: 'Batch Queue',
        desc: 'Queue multi-model jobs with background execution tracking.',
      },
      {
        to: '/templates',
        icon: LayoutTemplate,
        label: 'Templates',
        title: 'Templates',
        desc: 'Launch curated domain rubrics and test suites in one click.',
      },
      {
        to: '/playground',
        icon: FlaskConical,
        label: 'Playground',
        title: 'Playground',
        desc: 'Test ad-hoc prompts and inspect model responses side by side.',
      },
    ],
  },
  {
    id: 'studios',
    label: 'Studios',
    eyebrow: 'Interactive Evaluation Labs',
    summary: 'Audit grounding, refine prompts, compare pairs, and probe safety.',
    items: [
      {
        to: '/rag',
        icon: BookOpen,
        label: 'RAG',
        title: 'RAG Studio',
        desc: 'Verify document grounding with highlighted source citations.',
      },
      {
        to: '/optimizer',
        icon: WandSparkles,
        label: 'Optimizer',
        title: 'Prompt Optimizer',
        desc: 'Rewrite weak prompts and blind-test variant responses.',
      },
      {
        to: '/ab-test',
        icon: Swords,
        label: 'A/B Test',
        title: 'A/B Testing',
        desc: 'Pit two models head-to-head across identical prompt suites.',
      },
      {
        to: '/redteam',
        icon: Shield,
        label: 'Red-Team',
        title: 'Red-Team Lab',
        desc: 'Stress-test guardrails with adversarial jailbreak probes.',
        red: true,
      },
    ],
  },
  {
    id: 'analyze',
    label: 'Analyze',
    eyebrow: 'Metrics, Drift & Reporting',
    summary: 'Inspect scores, detect regressions, and export structured reports.',
    items: [
      {
        to: '/results',
        icon: BarChart2,
        label: 'Results',
        title: 'Results',
        desc: 'Explore pass rates, rubric scores, and individual test cases.',
      },
      {
        to: '/compare',
        icon: GitCompare,
        label: 'Compare',
        title: 'Compare Models',
        desc: 'Chart accuracy, latency, and safety metrics across runs.',
      },
      {
        to: '/regression',
        icon: TrendingUp,
        label: 'Regression',
        title: 'Regression Alerts',
        desc: 'Spot quality drops early with automated baseline checks.',
        alertKey: 'regression',
      },
      {
        to: '/reports',
        icon: FileText,
        label: 'Reports',
        title: 'Reports',
        desc: 'Review executive summaries and printable HTML reports.',
      },
      {
        to: '/model-card',
        icon: CreditCard,
        label: 'Model Card',
        title: 'Model Card',
        desc: 'Generate structured capability and risk documentation.',
      },
    ],
  },
  {
    id: 'manage',
    label: 'Manage',
    eyebrow: 'Operations & Governance',
    summary: 'Audit run history, monitor provider quotas, and configure tokens.',
    items: [
      {
        to: '/history',
        icon: History,
        label: 'History',
        title: 'Run History',
        desc: 'Filter, inspect, and manage past evaluation executions.',
      },
      {
        to: '/usage',
        icon: Gauge,
        label: 'Usage',
        title: 'Usage & Costs',
        desc: 'Track token throughput, quotas, and provider warnings.',
        alertKey: 'usage',
      },
      {
        to: '/settings',
        icon: Settings,
        label: 'Settings',
        title: 'Settings',
        desc: 'Configure provider keys, admin tokens, and webhook alerts.',
      },
    ],
  },
]

function isApplePlatform() {
  if (typeof navigator === 'undefined') return false
  const platform = navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || ''
  return /mac|iphone|ipad|ipod/i.test(platform)
}

function StatusPill({ apiStatus, lastApiError, onRetryApi, compact = false }) {
  const meta =
    apiStatus === 'connected'
      ? { dot: '#22c55e', text: '#4ade80', label: 'Connected', glow: '0 0 8px #22c55e' }
      : apiStatus === 'waking'
      ? { dot: '#f59e0b', text: '#fbbf24', label: 'Waking API…', glow: '0 0 8px #f59e0b' }
      : { dot: '#ef4444', text: '#f87171', label: 'API Offline', glow: 'none' }

  return (
    <div
      className={`nav-api-pill ${compact ? 'is-compact' : ''}`}
      title={lastApiError ? `${API_BASE} — ${lastApiError}` : API_BASE}
    >
      <span
        className={`w-2 h-2 rounded-full shrink-0 ${apiStatus === 'waking' ? 'animate-pulse' : ''}`}
        style={{ background: meta.dot, boxShadow: meta.glow }}
      />
      <div className="min-w-0">
        <span className="text-[11px] font-semibold block truncate" style={{ color: meta.text }}>
          {meta.label}
        </span>
        {!compact && (
          <span className="text-[9px] text-slate-500 font-mono block truncate">
            {lastApiError && apiStatus !== 'connected'
              ? lastApiError
              : API_BASE.replace(/^https?:\/\//, '')}
          </span>
        )}
      </div>
      {apiStatus === 'offline' && onRetryApi && (
        <button type="button" onClick={onRetryApi} className="nav-retry-btn">
          Retry
        </button>
      )}
    </div>
  )
}

export default function Navbar({
  apiStatus = 'waking',
  lastApiError = null,
  onRetryApi,
  onSearchOpen,
}) {
  const location = useLocation()
  const navRef = useRef(null)
  const triggerRefs = useRef({})
  const closeTimerRef = useRef(null)
  const openSourceRef = useRef(null)
  const mobileDialogRef = useRef(null)

  const [openMenu, setOpenMenu] = useState(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [alerts, setAlerts] = useState({ usage: 0, regression: 0 })

  useEffect(() => {
    const check = async () => {
      try {
        const [warnRes, alertRes] = await Promise.all([
          axios.get(`${API_BASE}/usage/warnings`),
          axios.get(`${API_BASE}/regression/alerts`),
        ])
        setAlerts({
          usage: (warnRes.data || []).length,
          regression: (alertRes.data || []).length,
        })
      } catch {
        setAlerts({ usage: 0, regression: 0 })
      }
    }
    check()
    const id = setInterval(check, 30000)
    return () => clearInterval(id)
  }, [])

  const closeMenu = () => {
    clearTimeout(closeTimerRef.current)
    openSourceRef.current = null
    setOpenMenu(null)
  }

  // Close menus cleanly on navigation
  useEffect(() => {
    closeMenu()
    if (mobileDialogRef.current?.open) mobileDialogRef.current.close()
    setMobileOpen(false)
  }, [location.pathname])

  // Close on outside click or Escape
  useEffect(() => {
    if (!openMenu) return
    const onPointerDown = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) {
        closeMenu()
      }
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        const prev = openMenu
        closeMenu()
        triggerRefs.current[prev]?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [openMenu])

  useEffect(() => () => clearTimeout(closeTimerRef.current), [])

  const activeMenuObj = useMemo(
    () => MEGA_MENUS.find((m) => m.id === openMenu) || null,
    [openMenu]
  )

  const menuHasAlert = (menu) =>
    menu.items.some((item) => item.alertKey && alerts[item.alertKey] > 0)

  const menuIsActive = (menu) =>
    menu.items.some((item) => location.pathname === item.to)

  const openMobileDrawer = () => {
    closeMenu()
    setMobileOpen(true)
    mobileDialogRef.current?.showModal()
  }

  const closeMobileDrawer = () => {
    mobileDialogRef.current?.close()
    setMobileOpen(false)
  }

  const cancelClose = () => {
    clearTimeout(closeTimerRef.current)
  }

  const scheduleClose = () => {
    if (openSourceRef.current !== 'hover') return
    clearTimeout(closeTimerRef.current)
    closeTimerRef.current = setTimeout(() => {
      if (openSourceRef.current === 'hover') {
        openSourceRef.current = null
        setOpenMenu(null)
      }
    }, 150)
  }

  const handleTriggerKeyDown = (e, idx, menuId) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      const next = MEGA_MENUS[(idx + 1) % MEGA_MENUS.length]
      triggerRefs.current[next.id]?.focus()
      if (openMenu) {
        openSourceRef.current = 'keyboard'
        setOpenMenu(next.id)
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      const prev = MEGA_MENUS[(idx - 1 + MEGA_MENUS.length) % MEGA_MENUS.length]
      triggerRefs.current[prev.id]?.focus()
      if (openMenu) {
        openSourceRef.current = 'keyboard'
        setOpenMenu(prev.id)
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      openSourceRef.current = 'keyboard'
      setOpenMenu(menuId)
      requestAnimationFrame(() => {
        const firstLink = navRef.current?.querySelector('.mega-panel a')
        firstLink?.focus()
      })
    }
  }

  const handlePanelKeyDown = (e) => {
    const links = Array.from(navRef.current?.querySelectorAll('.mega-panel a') || [])
    if (!links.length) return
    const idx = links.indexOf(document.activeElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault()
      links[(idx + 1) % links.length]?.focus()
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault()
      links[(idx - 1 + links.length) % links.length]?.focus()
    }
  }

  const totalAlerts = alerts.usage + alerts.regression
  const shortcutLabel = isApplePlatform() ? '⌘K' : 'Ctrl K'

  return (
    <>
      {activeMenuObj && (
        <div
          className="mega-backdrop"
          aria-hidden="true"
          onClick={closeMenu}
          onMouseEnter={scheduleClose}
        />
      )}
      <header
        ref={navRef}
        className="site-navbar"
        data-menu-open={activeMenuObj ? 'true' : undefined}
        onMouseLeave={scheduleClose}
        onMouseEnter={cancelClose}
      >
      <div className="site-navbar-inner">
        {/* Left: Brand + Dashboard shortcut */}
        <div className="flex items-center gap-4 min-w-0">
          <Link to="/" className="nav-brand" aria-label="CriticAI home">
            <span className="nav-brand-mark">
              <Layers size={18} className="text-white" />
            </span>
            <span className="font-extrabold text-base tracking-tight text-white">
              Critic<span className="text-cyan-300">AI</span>
            </span>
          </Link>

          <NavLink
            to="/dashboard"
            className={({ isActive }) => `nav-dash-link ${isActive ? 'is-active' : ''}`}
          >
            <LayoutDashboard size={14} />
            <span>Dashboard</span>
          </NavLink>
        </div>

        {/* Center: 4 Desktop Mega Menu Triggers */}
        <nav aria-label="Primary navigation" className="nav-mega-triggers">
          {MEGA_MENUS.map((menu, idx) => {
            const isOpen = openMenu === menu.id
            const isCurrent = menuIsActive(menu)
            const hasAlert = menuHasAlert(menu)
            return (
              <button
                key={menu.id}
                ref={(el) => {
                  triggerRefs.current[menu.id] = el
                }}
                type="button"
                aria-expanded={isOpen}
                aria-haspopup="true"
                aria-controls={`mega-panel-${menu.id}`}
                data-open={isOpen || undefined}
                data-active={isCurrent || undefined}
                className="nav-trigger-btn"
                onMouseEnter={() => {
                  cancelClose()
                  if (!isOpen) {
                    openSourceRef.current = 'hover'
                    setOpenMenu(menu.id)
                  }
                }}
                onClick={(e) => {
                  if (!isOpen) {
                    openSourceRef.current = e.detail === 0 ? 'keyboard' : 'click'
                    setOpenMenu(menu.id)
                    return
                  }
                  if (openSourceRef.current === 'hover' && e.detail > 0) {
                    openSourceRef.current = 'click'
                    return
                  }
                  closeMenu()
                }}
                onKeyDown={(e) => handleTriggerKeyDown(e, idx, menu.id)}
              >
                <span>{menu.label}</span>
                {hasAlert && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"
                    style={{ boxShadow: '0 0 6px #ef4444' }}
                    aria-label="Active alert"
                  />
                )}
                <ChevronDown
                  size={13}
                  className={`transition-transform duration-150 ${isOpen ? 'rotate-180 text-cyan-300' : 'text-slate-400'}`}
                />
              </button>
            )
          })}
        </nav>

        {/* Right: Command search, API status, Try Demo, Mobile menu */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            aria-label={`Search or jump to a page (${shortcutLabel})`}
            title={`Search (${shortcutLabel})`}
            onClick={onSearchOpen}
            className="nav-search-btn"
          >
            <Search size={13} className="text-slate-400" />
            <span className="nav-search-label">Jump to…</span>
            <kbd className="nav-search-kbd">{shortcutLabel}</kbd>
          </button>

          <div className="nav-desktop-status">
            <StatusPill
              apiStatus={apiStatus}
              lastApiError={lastApiError}
              onRetryApi={onRetryApi}
              compact
            />
          </div>

          <Link to="/demo/debate" className="nav-demo-cta">
            <Play size={12} fill="currentColor" />
            <span>Try Demo</span>
          </Link>

          <button
            type="button"
            className="nav-mobile-opener"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            aria-controls="mobile-mega-nav"
            onClick={openMobileDrawer}
          >
            <Menu size={19} />
            {totalAlerts > 0 && (
              <span className="nav-mobile-alert-dot" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Desktop Mega Menu Drawer */}
      {activeMenuObj && (
        <div
          id={`mega-panel-${activeMenuObj.id}`}
          role="region"
          aria-label={`${activeMenuObj.label} menu`}
          className="mega-panel"
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          onKeyDown={handlePanelKeyDown}
        >
          <div className="mega-panel-inner">
            <div className="mega-panel-head">
              <div>
                <p className="mega-eyebrow">{activeMenuObj.eyebrow}</p>
                <p className="text-xs text-slate-400 mt-0.5">{activeMenuObj.summary}</p>
              </div>
              <Link to="/dashboard" className="mega-head-link" onClick={closeMenu}>
                Open Dashboard <ArrowRight size={12} />
              </Link>
            </div>

            <div className={`mega-grid cols-${activeMenuObj.items.length <= 4 ? activeMenuObj.items.length : 3}`}>
              {activeMenuObj.items.map((item) => {
                const Icon = item.icon
                const alertCount = item.alertKey ? alerts[item.alertKey] : 0
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={closeMenu}
                    className={({ isActive }) =>
                      `mega-item ${isActive ? 'is-active' : ''} ${item.red ? 'is-red' : ''}`
                    }
                  >
                    <span className="mega-item-icon">
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <strong className="text-xs font-semibold text-slate-100">{item.title}</strong>
                        {alertCount > 0 && (
                          <span className="mega-alert-badge">
                            {alertCount} {alertCount === 1 ? 'alert' : 'alerts'}
                          </span>
                        )}
                      </span>
                      <span className="mega-item-desc">{item.desc}</span>
                    </span>
                  </NavLink>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      <dialog
        ref={mobileDialogRef}
        id="mobile-mega-nav"
        aria-label="Mobile navigation"
        className="mobile-mega-dialog"
        onClose={() => setMobileOpen(false)}
        onClick={(e) => {
          if (e.target === mobileDialogRef.current) closeMobileDrawer()
        }}
      >
        <div className="mobile-mega-sheet">
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
            <Link to="/" onClick={closeMobileDrawer} className="flex items-center gap-2.5">
              <span className="nav-brand-mark">
                <Layers size={17} className="text-white" />
              </span>
              <span className="font-extrabold text-base text-white">
                Critic<span className="text-cyan-300">AI</span>
              </span>
            </Link>
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={closeMobileDrawer}
              className="p-2 rounded-lg text-slate-300 hover:bg-white/10"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
            <div className="grid grid-cols-2 gap-2">
              <NavLink
                to="/dashboard"
                onClick={closeMobileDrawer}
                className={({ isActive }) => `mobile-quick-card ${isActive ? 'is-active' : ''}`}
              >
                <LayoutDashboard size={15} className="text-cyan-300" />
                <span>Dashboard</span>
              </NavLink>
              <Link to="/demo/debate" onClick={closeMobileDrawer} className="mobile-quick-card is-demo">
                <Play size={14} fill="currentColor" />
                <span>Try Demo</span>
              </Link>
            </div>

            {MEGA_MENUS.map((menu) => (
              <div key={menu.id} className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-bold tracking-widest uppercase text-slate-400">
                    {menu.label}
                  </p>
                  {menuHasAlert(menu) && (
                    <span className="mega-alert-badge">Alert</span>
                  )}
                </div>
                <div className="space-y-1">
                  {menu.items.map((item) => {
                    const Icon = item.icon
                    const alertCount = item.alertKey ? alerts[item.alertKey] : 0
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={closeMobileDrawer}
                        className={({ isActive }) =>
                          `mobile-nav-item ${isActive ? 'is-active' : ''} ${item.red ? 'is-red' : ''}`
                        }
                      >
                        <span className="mega-item-icon">
                          <Icon size={15} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <strong className="text-xs font-semibold text-slate-100">{item.title}</strong>
                            {alertCount > 0 && (
                              <span className="mega-alert-badge">{alertCount}</span>
                            )}
                          </span>
                          <span className="mega-item-desc">{item.desc}</span>
                        </span>
                      </NavLink>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-white/10">
            <StatusPill
              apiStatus={apiStatus}
              lastApiError={lastApiError}
              onRetryApi={onRetryApi}
            />
          </div>
        </div>
      </dialog>
    </header>
    </>
  )
}
