import React from 'react'
import { motion } from 'framer-motion'

/**
 * Lightweight 3D spring page transition wrapper (rotateX + Z depth + fade).
 */
export function SceneTransition({ routeKey, children, className = '' }) {
  return (
    <motion.div
      key={routeKey}
      style={{ transformPerspective: 1200 }}
      initial={{ opacity: 0, y: 14, rotateX: 3 }}
      animate={{ opacity: 1, y: 0, rotateX: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 26, mass: 0.7 }}
      className={`min-h-full ${className}`}
    >
      {children}
    </motion.div>
  )
}
