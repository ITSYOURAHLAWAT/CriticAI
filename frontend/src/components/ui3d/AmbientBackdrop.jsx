import React from 'react'

/**
 * Lightweight ambient 3D depth backdrop: slow-drifting radial orbs + faint isometric perspective grid.
 */
export function AmbientBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden ambient-mesh">
      <div className="absolute -top-32 -left-24 w-[520px] h-[520px] rounded-full bg-indigo-600/20 blur-3xl animate-orb-1" />
      <div className="absolute top-1/4 -right-28 w-[480px] h-[480px] rounded-full bg-cyan-500/15 blur-3xl animate-orb-2" />
      <div className="absolute -bottom-36 left-1/3 w-[520px] h-[520px] rounded-full bg-emerald-500/12 blur-3xl animate-orb-3" />

      {/* Faint perspective floor grid */}
      <div className="absolute inset-x-0 top-0 h-[55vh] opacity-40 perspective-grid" />

      {/* Subtle dot texture */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.65) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />
    </div>
  )
}
