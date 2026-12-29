import React, { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, Play, Search, Command, Cpu, Zap, ChevronRight } from 'lucide-react'

const BREADCRUMB_MAP = {
  '/rag': ['Evaluate', 'RAG Evaluation'],
  '/optimizer': ['Evaluate', 'Prompt Optimizer'],
  '/':          ['Dashboard'],
  '/run':       ['Evaluate', 'Run Evaluation'],
  '/debate':    ['Evaluate', 'Debate Panel'],
  '/batch':     ['Evaluate', 'Batch Queue'],
  '/templates': ['Evaluate', 'Templates'],
  '/results':   ['Analyze', 'Results'],
  '/compare':   ['Analyze', 'Compare'],
  '/ab-test':   ['Analyze', 'A/B Testing'],
  '/regression':['Analyze', 'Regression'],
  '/reports':   ['Analyze', 'Reports'],
  '/playground':['Evaluate', 'Playground'],
  '/redteam':   ['Analyze', 'Red-Team'],
  '/history':   ['Manage', 'History'],
  '/model-card':['Analyze', 'Model Card'],
  '/usage':     ['Manage', 'Usage & Costs'],
  '/settings':  ['Manage', 'Settings'],
}

export default function TopBar({ onSearchOpen }) {
  return (
    <header
      className="flex items-center justify-between px-5 shrink-0 rounded-2xl glass-dock"
      style={{ height: 56 }}
    >
      {/* Breadcrumb */}
      <button type="button" className="nav-opener" aria-label="Open navigation" aria-haspopup="dialog"
        onClick={() => document.getElementById('mobile-nav')?.showModal()}><Menu size={19}/></button>
      <BreadCrumb />

      {/* Search trigger */}
      <button
        aria-label="Search or jump to a page"
        onClick={onSearchOpen}
        className="command-trigger flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-950/65 border border-white/10 hover:border-white/20 transition-all shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
      >
        <Search size={13} className="text-slate-400" />
        <span className="text-xs text-slate-400">Search or jump to...</span>
        <span className="ml-2 flex items-center gap-0.5 text-[10px] text-slate-500 font-mono bg-white/[0.05] px-1.5 py-0.5 rounded">
          <Command size={10} />K
        </span>
      </button>

      <Link to="/demo" className="demo-launch"><Play size={13} fill="currentColor" /> Demo Mode</Link>

      {/* Right side pills */}
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-bold bg-violet-500/15 border border-violet-400/30 text-violet-300 shadow-[0_0_14px_rgba(124,58,237,0.2)]">
          <Zap size={10} /> Groq
        </span>
        <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-bold bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 shadow-[0_0_14px_rgba(6,182,212,0.2)]">
          <Cpu size={10} /> Gemini
        </span>
        <div
          className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black text-white ml-1 ring-1 ring-white/20 shadow-[0_0_16px_rgba(124,58,237,0.45)]"
          style={{ background: 'linear-gradient(135deg, #7C3AED, #06B6D4)' }}
        >
          A
        </div>
      </div>
    </header>
  )
}

function BreadCrumb() {
  const location = useLocation()
  const parts = BREADCRUMB_MAP[location.pathname] || ['Page']
  return (
    <nav className="flex items-center gap-1.5 text-xs">
      <span className="text-slate-600 font-medium">CriticAI</span>
      {parts.map((p, i) => (
        <React.Fragment key={i}>
          <ChevronRight size={12} className="text-slate-700" />
          <span className={i === parts.length - 1 ? 'text-slate-300 font-semibold' : 'text-slate-600'}>
            {p}
          </span>
        </React.Fragment>
      ))}
    </nav>
  )
}
