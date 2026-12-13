import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react'

const ThreeStageCanvas = lazy(() => import('./ThreeStageCanvas'))

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function detectWebGLSupport() {
  if (typeof document === 'undefined') return false
  try {
    const probe = document.createElement('canvas')
    return Boolean(
      probe.getContext('webgl2') ||
        probe.getContext('webgl') ||
        probe.getContext('experimental-webgl'),
    )
  } catch {
    return false
  }
}

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return null
    }
    return this.props.children
  }
}

export default function HeroMotionBackground({ containerRef }) {
  const pointerTargetRef = useRef({ x: 0, y: 0 })
  const [tabHidden, setTabHidden] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false,
  )
  const [offscreen, setOffscreen] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(() => prefersReducedMotion())
  const [webglSupported] = useState(() => detectWebGLSupport())
  const [webglFailed, setWebglFailed] = useState(false)

  const isPaused = tabHidden || offscreen || reducedMotion
  const showThreeCanvas = webglSupported && !webglFailed && !reducedMotion

  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const onVisibilityChange = () => {
      setTabHidden(document.visibilityState === 'hidden')
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (e) => setReducedMotion(e.matches)
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    }
    return undefined
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined

    const onPointerMove = (e) => {
      if (isPaused) return
      const w = window.innerWidth || 1280
      const h = window.innerHeight || 720
      const nx = (e.clientX / w) * 2 - 1
      const ny = -((e.clientY / h) * 2 - 1)
      pointerTargetRef.current = {
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
      }
    }

    const onPointerLeave = () => {
      pointerTargetRef.current = { x: 0, y: 0 }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerleave', onPointerLeave, { passive: true })

    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [isPaused])

  useEffect(() => {
    const target = containerRef?.current
    if (!target || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        setOffscreen(!entry.isIntersecting)
      },
      { threshold: 0.02 },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [containerRef])

  return (
    <div
      aria-hidden="true"
      data-testid="hero-motion-bg"
      data-motion-paused={isPaused ? 'true' : 'false'}
      data-webgl-active={showThreeCanvas ? 'true' : 'false'}
      className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#030614] ${
        isPaused ? 'tbx-motion-paused' : ''
      }`}
    >
      {/* Always-present GPU Atmospheric Base + Graceful Non-WebGL Fallback */}
      <div className="tbx-anim-mesh-1 absolute -left-24 -top-24 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.45)_0%,rgba(139,92,246,0)_70%)] blur-3xl" />
      <div className="tbx-anim-mesh-2 absolute right-[-10%] top-[-15%] h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.42)_0%,rgba(37,99,235,0)_70%)] blur-3xl" />
      <div className="tbx-anim-mesh-3 absolute bottom-[-28%] left-[25%] h-[28rem] w-[36rem] rounded-full bg-[radial-gradient(circle,rgba(6,182,212,0.34)_0%,rgba(6,182,212,0)_70%)] blur-3xl" />

      {/* Volumetric CSS Light Beams */}
      <div className="tbx-beam-sweep absolute -top-24 left-[12%] h-[36rem] w-56 bg-gradient-to-b from-purple-500/20 via-indigo-500/10 to-transparent blur-2xl" />
      <div className="tbx-beam-sweep absolute -top-24 right-[14%] h-[36rem] w-56 bg-gradient-to-b from-cyan-400/20 via-blue-500/10 to-transparent blur-2xl" />

      {/* Fallback Flowing Neon Light Waves & Glass Rings when WebGL is inactive */}
      {!showThreeCanvas && (
        <>
          <svg
            viewBox="0 0 1440 420"
            preserveAspectRatio="none"
            className="tbx-anim-wave-slow absolute bottom-0 left-[-4%] h-64 w-[108%] opacity-50"
          >
            <defs>
              <linearGradient id="tbx-wave-grad-1" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.12" />
                <stop offset="50%" stopColor="#06b6d4" stopOpacity="0.58" />
                <stop offset="100%" stopColor="#2563eb" stopOpacity="0.15" />
              </linearGradient>
            </defs>
            <path
              d="M0,210 C240,120 480,310 740,220 C1000,130 1220,270 1440,180 L1440,420 L0,420 Z"
              fill="url(#tbx-wave-grad-1)"
            />
          </svg>
          <div className="tbx-anim-float-3d absolute left-[7%] top-14 hidden h-24 w-24 rounded-2xl border border-cyan-400/25 bg-white/[0.04] shadow-[0_0_32px_rgba(6,182,212,0.18)] backdrop-blur-sm lg:block" />
          <div className="tbx-anim-float-reverse absolute right-[8%] top-16 hidden h-28 w-28 rounded-full border border-purple-400/30 bg-gradient-to-br from-purple-500/15 to-cyan-400/10 shadow-[0_0_40px_rgba(124,58,237,0.22)] backdrop-blur-sm lg:block" />
        </>
      )}

      {/* Lazy-Loaded Hardware WebGL 3D Stage */}
      {showThreeCanvas && (
        <WebGLErrorBoundary>
          <Suspense fallback={null}>
            <ThreeStageCanvas
              paused={isPaused}
              pointerTargetRef={pointerTargetRef}
              onContextError={() => setWebglFailed(true)}
            />
          </Suspense>
        </WebGLErrorBoundary>
      )}
    </div>
  )
}
