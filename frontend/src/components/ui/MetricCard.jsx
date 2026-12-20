import React from 'react'
import { useCountUp } from '../../hooks/useCountUp'
import { TiltCard } from '../ui3d'

export function MetricCard({ icon: Icon, label, value, sub, color = '#7C3AED', animate = true, suffix = '' }) {
  const isNumber = !isNaN(parseFloat(value)) && !String(value).includes('%') && !suffix
  const numericVal = isNumber ? parseFloat(value) : 0
  const displayValue = useCountUp(animate && isNumber ? numericVal : 0, 1000, animate && isNumber)

  const display = isNumber && animate
    ? Math.round(displayValue).toLocaleString() + suffix
    : String(value)

  return (
    <TiltCard
      spotlightColor={`${color}28`}
      maxTilt={5}
      innerClassName="p-5 group cursor-default"
    >
      <div
        className="pointer-events-none absolute -top-6 -right-6 w-24 h-24 rounded-full opacity-[0.12] blur-2xl"
        style={{ background: color }}
      />
      <div className="relative z-10">
        <div className="flex items-start justify-between mb-4">
          <div
            className="p-2 rounded-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
            style={{ background: `${color}1f`, border: `1px solid ${color}44` }}
          >
            <Icon size={16} style={{ color }} />
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
            {label}
          </span>
        </div>
        <p className="text-3xl font-black text-white font-mono-crisp leading-none">
          {display}
        </p>
        {sub && (
          <p className="text-[11px] text-slate-400 mt-2">{sub}</p>
        )}
      </div>
    </TiltCard>
  )
}
