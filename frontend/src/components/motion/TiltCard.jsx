import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion'
import { useState } from 'react'
import { prefersReducedMotion } from '../carousels/carouselUtils'

const SPRING_CONFIG = { stiffness: 260, damping: 24, mass: 0.6 }

/**
 * Lightweight 3D perspective tilt (±4deg) + soft crimson radial cursor spotlight wrapper.
 */
export default function TiltCard({ children, className = '', spotlightColor = 'rgba(225, 29, 72, 0.14)' }) {
  const [reducedMotion] = useState(() => prefersReducedMotion())
  const [hovered, setHovered] = useState(false)

  const rawRotateX = useMotionValue(0)
  const rawRotateY = useMotionValue(0)
  const cursorX = useMotionValue(0)
  const cursorY = useMotionValue(0)

  const rotateX = useSpring(rawRotateX, SPRING_CONFIG)
  const rotateY = useSpring(rawRotateY, SPRING_CONFIG)
  const spotlightBackground = useMotionTemplate`radial-gradient(240px circle at ${cursorX}px ${cursorY}px, ${spotlightColor}, transparent 70%)`

  if (reducedMotion) {
    return <div className={className}>{children}</div>
  }

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const relX = e.clientX - rect.left
    const relY = e.clientY - rect.top
    const normX = (relX / rect.width - 0.5) * 2
    const normY = (relY / rect.height - 0.5) * 2
    rawRotateY.set(normX * 4)
    rawRotateX.set(-normY * 4)
    cursorX.set(relX)
    cursorY.set(relY)
  }

  const handleMouseEnter = (e) => {
    setHovered(true)
    handleMouseMove(e)
  }

  const handleMouseLeave = () => {
    setHovered(false)
    rawRotateX.set(0)
    rawRotateY.set(0)
  }

  return (
    <div style={{ perspective: 900 }} className={className}>
      <motion.div
        data-testid="tilt-card-surface"
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className="relative h-full w-full"
      >
        {children}
        <motion.div
          aria-hidden="true"
          animate={{ opacity: hovered ? 1 : 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          style={{ background: spotlightBackground }}
          className="pointer-events-none absolute inset-0 z-20 rounded-xl"
        />
      </motion.div>
    </div>
  )
}
