import React from 'react'
import { TiltCard } from '../ui3d'

export function GlowCard({ children, className = '', color = '#7C3AED', onClick, hoverable = true }) {
  return (
    <TiltCard
      onClick={onClick}
      maxTilt={hoverable ? 4 : 0}
      spotlightColor={`${color}26`}
      innerClassName={`p-5 ${className}`}
    >
      {children}
    </TiltCard>
  )
}
