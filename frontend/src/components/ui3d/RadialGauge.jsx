import React, { useId } from 'react'
import { motion } from 'framer-motion'

function resolveGaugeColors({ pct, verdict, color }) {
  if (color) {
    return { stroke: color, glow: `${color}88` }
  }
  if (verdict === 'GO') {
    return { stroke: '#10b981', glow: 'rgba(16, 185, 129, 0.55)' }
  }
  if (verdict === 'NO-GO') {
    return { stroke: '#f43f5e', glow: 'rgba(244, 63, 94, 0.55)' }
  }
  if (verdict === 'ITERATE') {
    return { stroke: '#f59e0b', glow: 'rgba(245, 158, 11, 0.55)' }
  }
  if (pct >= 75) {
    return { stroke: '#10b981', glow: 'rgba(16, 185, 129, 0.55)' }
  }
  if (pct >= 50) {
    return { stroke: '#f59e0b', glow: 'rgba(245, 158, 11, 0.55)' }
  }
  return { stroke: '#f43f5e', glow: 'rgba(244, 63, 94, 0.55)' }
}

/**
 * Animated circular SVG score gauge inside a recessed 3D dark bezel.
 */
export function RadialGauge({
  score = 0,
  max = 100,
  size = 104,
  strokeWidth = 8,
  label = 'Score',
  suffix = '',
  decimals = 1,
  verdict,
  color,
  className = '',
}) {
  const uid = useId().replace(/:/g, '')
  const safeMax = max > 0 ? max : 100
  const numericScore = Math.max(0, Math.min(safeMax, Number(score) || 0))
  const pct = (numericScore / safeMax) * 100
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const targetOffset = circumference - (pct / 100) * circumference
  const palette = resolveGaugeColors({ pct, verdict, color })

  const formatted =
    decimals === 0 ? Math.round(numericScore).toString() : numericScore.toFixed(decimals)

  return (
    <div
      className={`score-dial relative flex items-center justify-center rounded-2xl bg-slate-950/80 border border-white/10 p-2 shadow-[inset_0_2px_10px_rgba(0,0,0,0.75),0_10px_28px_rgba(0,0,0,0.45)] shrink-0 ${className}`}
      style={{ width: size + 16, height: size + 16 }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 overflow-visible"
      >
        <defs>
          <linearGradient id={`arc-${uid}`} x2="0%" y2="100%">
            <stop stopColor={palette.stroke} />
            <stop offset=".65" stopColor={palette.stroke} />
            <stop offset="1" stopColor="white" />
          </linearGradient>
          <filter id={`radial-glow-${uid}`} x="-35%" y="-35%" width="170%" height="170%">
            <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor={palette.glow} />
          </filter>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#arc-${uid})`}
          strokeWidth={strokeWidth}
          strokeLinecap={pct ? "round" : "butt"}
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: targetOffset }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          filter={`url(#radial-glow-${uid})`}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        {label && (
          <span className="text-[9px] uppercase tracking-widest text-slate-400 font-semibold">
            {label}
          </span>
        )}
        <span style={{fontSize: Math.min(30, size * 1.14 / Math.max(4, formatted.length + suffix.length))}} className="text-xl font-extrabold font-mono tabular-nums text-white leading-none mt-0.5">
          {formatted}
          {suffix}
        </span>
        {!suffix && max !== 100 && (
          <span className="text-[10px] text-slate-500 font-mono">/{max}</span>
        )}
      </div>
    </div>
  )
}
