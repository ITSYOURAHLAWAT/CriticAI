import React from 'react'
import { RadialGauge } from '../ui3d'

export function ScoreGauge({ score = 0, size = 120, strokeWidth = 10 }) {
  return (
    <RadialGauge
      score={score}
      max={100}
      size={Math.max(92, size - 16)}
      strokeWidth={strokeWidth}
      label="Pass Rate"
      suffix="%"
      decimals={0}
    />
  )
}
