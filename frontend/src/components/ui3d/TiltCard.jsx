import React, { useRef } from 'react'
import { motion, useReducedMotion, useMotionValue, useSpring, useMotionTemplate } from 'framer-motion'

/**
 * Interactive 3D mouse-tilt card with cursor-tracking radial spotlight glow
 * and optional animated conic-gradient border when actively running/thinking.
 */
export function TiltCard({
  children,
  isThinking = false,
  isCompleted = false,
  spotlightColor = 'rgba(56, 189, 248, 0.14)',
  maxTilt = 5,
  className = '',
  innerClassName = '',
  onClick,
}) {
  const reduced = useReducedMotion()
  const cardRef = useRef(null)
  const rawRotateX = useMotionValue(0)
  const rawRotateY = useMotionValue(0)
  const spotX = useMotionValue(50)
  const spotY = useMotionValue(50)
  const spotOpacity = useMotionValue(0)

  const rotateX = useSpring(rawRotateX, { stiffness: 260, damping: 24, mass: 0.6 })
  const rotateY = useSpring(rawRotateY, { stiffness: 260, damping: 24, mass: 0.6 })

  const spotlightBg = useMotionTemplate`radial-gradient(340px circle at ${spotX}% ${spotY}%, ${spotlightColor}, transparent 72%)`

  const handleMouseMove = (e) => {
    const el = cardRef.current
    if (!el || reduced || el.closest('form, table') ||
        el.querySelector('table, form, input, textarea, select, [role="slider"], [contenteditable="true"]') ||
        el.classList.contains('model-tile')) return
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height
    rawRotateY.set((px - 0.5) * maxTilt * 2)
    rawRotateX.set((0.5 - py) * maxTilt * 2)
    spotX.set(px * 100)
    spotY.set(py * 100)
    spotOpacity.set(1)
  }

  const handleMouseLeave = () => {
    rawRotateX.set(0)
    rawRotateY.set(0)
    spotOpacity.set(0)
  }

  return (
    <motion.div
      ref={cardRef}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transformPerspective: 1000,
        rotateX,
        rotateY,
        transformStyle: 'preserve-3d',
      }}
      className={`tilt-frame relative rounded-2xl transition-shadow duration-500 ${
        onClick ? 'cursor-pointer' : ''
      } ${
        isThinking
          ? 'p-[1.5px] overflow-hidden shadow-[0_0_32px_rgba(124,58,237,0.3)]'
          : isCompleted
          ? 'p-px bg-gradient-to-b from-white/15 via-white/5 to-transparent shadow-[0_20px_50px_rgba(0,0,0,0.5)]'
          : 'p-px bg-gradient-to-b from-white/12 via-white/[0.06] to-white/[0.02] shadow-[0_14px_40px_rgba(0,0,0,0.4)]'
      } ${className}`}
    >
      {isThinking && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 w-[220%] aspect-square animate-conic-spin"
          style={{
            background:
              'conic-gradient(from 0deg, transparent 0deg, rgba(139,92,246,0.95) 65deg, rgba(34,211,238,0.95) 130deg, rgba(16,185,129,0.75) 180deg, transparent 250deg)',
          }}
        />
      )}

      <div
        className={`relative h-full w-full rounded-[15px] backdrop-blur-xl overflow-hidden transition-colors duration-500 ${
          isThinking
            ? 'bg-slate-950/90'
            : isCompleted
            ? 'bg-slate-900/72 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
            : 'bg-slate-900/58 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
        } tilt-face`}
      >
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{ background: spotlightBg, opacity: spotOpacity }}
        />

        <div className={`relative z-10 h-full ${innerClassName || 'p-4 flex flex-col gap-3'}`}>{children}</div>
      </div>
    </motion.div>
  )
}
