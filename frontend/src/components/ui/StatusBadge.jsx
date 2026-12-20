import React from 'react'
import { CheckCircle2, XCircle, Clock } from 'lucide-react'

export function StatusBadge({ status }) {
  if (status === 'completed') return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wide bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.2)]">
      <CheckCircle2 size={10} /> PASS
    </span>
  )
  if (status === 'failed') return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wide bg-rose-500/15 border border-rose-400/35 text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.2)]">
      <XCircle size={10} /> FAIL
    </span>
  )
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wide bg-amber-500/15 border border-amber-400/35 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.2)]">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
      RUNNING
    </span>
  )
}
