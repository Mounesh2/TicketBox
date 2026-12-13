import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'

export const INTRO_SESSION_KEY = 'ticketbox_intro_seen'
const SPLIT_EASE = [0.76, 0, 0.24, 1]

function shouldSkipIntro(forceShow) {
  if (!forceShow && import.meta.env.MODE === 'test') {
    return true
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return true
    }
  }
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(INTRO_SESSION_KEY) === 'true') {
      return true
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts
  }
  return false
}

function markIntroSeen() {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(INTRO_SESSION_KEY, 'true')
    }
  } catch {
    // Ignore storage access errors
  }
}

export default function IntroCurtain({ forceShow = false, onComplete }) {
  const [visible, setVisible] = useState(() => !shouldSkipIntro(forceShow))
  const [splitting, setSplitting] = useState(false)

  const handleDismiss = () => {
    markIntroSeen()
    setVisible(false)
    onComplete?.()
  }

  useEffect(() => {
    if (!visible) return undefined

    const splitTimer = window.setTimeout(() => {
      setSplitting(true)
    }, 1100)

    const doneTimer = window.setTimeout(() => {
      markIntroSeen()
      setVisible(false)
      onComplete?.()
    }, 1620)

    return () => {
      clearTimeout(splitTimer)
      clearTimeout(doneTimer)
    }
  }, [visible, onComplete])

  if (!visible) return null

  return (
    <div
      data-testid="intro-curtain"
      role="region"
      aria-label="TicketBox intro sequence"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden ${
        splitting ? 'pointer-events-none bg-transparent' : 'bg-zinc-950'
      }`}
    >
      {/* Top Curtain Panel (splits upward along center perforation line) */}
      <motion.div
        data-testid="intro-curtain-top"
        initial={{ y: '0%' }}
        animate={{ y: splitting ? '-100%' : '0%' }}
        transition={{ duration: 0.5, ease: SPLIT_EASE }}
        className="absolute inset-x-0 top-0 h-1/2 border-b border-dashed border-zinc-800 bg-zinc-950"
      />

      {/* Bottom Curtain Panel (splits downward along center perforation line) */}
      <motion.div
        data-testid="intro-curtain-bottom"
        initial={{ y: '0%' }}
        animate={{ y: splitting ? '100%' : '0%' }}
        transition={{ duration: 0.5, ease: SPLIT_EASE }}
        className="absolute inset-x-0 bottom-0 h-1/2 border-t border-dashed border-zinc-800 bg-zinc-950"
      />

      {/* Center Perforation Razor-Thin Progress Sweep */}
      <motion.div
        aria-hidden="true"
        initial={{ scaleX: 0, opacity: 1 }}
        animate={{ scaleX: 1, opacity: splitting ? 0 : 1 }}
        transition={{
          scaleX: { duration: 0.95, delay: 0.12, ease: SPLIT_EASE },
          opacity: { duration: 0.2, ease: 'easeOut' },
        }}
        style={{ transformOrigin: 'left center' }}
        className="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-[2px] -translate-y-1/2 bg-[#E11D48]"
      />

      {/* Center Emblem & Kinetic Wordmark */}
      <motion.div
        initial={{ opacity: 1, scale: 1 }}
        animate={splitting ? { opacity: 0, scale: 0.96 } : { opacity: 1, scale: 1 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="relative z-20 flex flex-col items-center px-6 text-center"
      >
        <div className="relative mb-5 flex items-center justify-center">
          {/* Subtle Crimson Radial Glow */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 0.75, scale: 1 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="pointer-events-none absolute h-24 w-28 rounded-full bg-rose-600/25 blur-2xl"
          />

          {/* Step 1: Inline #E11D48 Vector TicketBox Emblem */}
          <motion.svg
            viewBox="0 0 28 24"
            fill="none"
            role="img"
            aria-label="TicketBox intro emblem"
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.55, ease: SPLIT_EASE }}
            className="relative h-14 w-16"
          >
            <motion.path
              d="M3 3a2 2 0 0 0-2 2v3.6a3.4 3.4 0 0 1 0 6.8V19a2 2 0 0 0 2 2h22a2 2 0 0 0 2-2v-3.6a3.4 3.4 0 0 1 0-6.8V5a2 2 0 0 0-2-2H3Z"
              stroke="#E11D48"
              strokeWidth="1.5"
              initial={{ pathLength: 0, fillOpacity: 0 }}
              animate={{ pathLength: 1, fillOpacity: 1 }}
              transition={{
                pathLength: { duration: 0.5, ease: 'easeOut' },
                fillOpacity: { duration: 0.25, delay: 0.35, ease: 'easeOut' },
              }}
              fill="#E11D48"
            />
            <motion.line
              x1="18.5"
              y1="5.5"
              x2="18.5"
              y2="18.5"
              stroke="#09090B"
              strokeWidth="1.75"
              strokeDasharray="2.2 2.2"
              strokeLinecap="round"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2, delay: 0.4 }}
            />
            <motion.rect
              x="5.5"
              y="8"
              width="9"
              height="8"
              rx="1"
              stroke="#09090B"
              strokeWidth="1.6"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.3, delay: 0.35 }}
            />
          </motion.svg>
        </div>

        {/* Step 2: Staggered Kinetic Typography Reveal */}
        <motion.h1
          initial={{ y: 12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.35, ease: SPLIT_EASE }}
          className="text-3xl font-bold tracking-tight text-white sm:text-4xl"
        >
          TicketBox
        </motion.h1>

        <motion.p
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.5, ease: SPLIT_EASE }}
          className="mt-2 font-mono text-[11px] uppercase tracking-[0.28em] text-zinc-400"
        >
          LIVE EVENTS • INSTANT ACCESS
        </motion.p>
      </motion.div>

      {/* Accessible Skip Dismiss */}
      {!splitting && (
        <button
          type="button"
          onClick={handleDismiss}
          className="absolute bottom-6 right-6 z-20 rounded-md px-3 py-1.5 text-xs font-medium uppercase tracking-widest text-zinc-500 transition-colors duration-150 hover:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-zinc-600"
        >
          Skip
        </button>
      )}
    </div>
  )
}
