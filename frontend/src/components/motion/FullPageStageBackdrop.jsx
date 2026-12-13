import { useEffect, useRef, useState } from 'react'
import festivalFallbackImg from '../../assets/poster-festival-fallback.jpg'
import HeroMotionBackground from './HeroMotionBackground'

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function FullPageStageBackdrop() {
  const backdropRef = useRef(null)
  const layerRef = useRef(null)
  const [reducedMotion, setReducedMotion] = useState(() => prefersReducedMotion())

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
    if (reducedMotion || typeof window === 'undefined') return undefined

    let rafPending = false
    const updateParallax = () => {
      rafPending = false
      if (!layerRef.current) return
      const offset = Math.min(window.scrollY || 0, 1400) * -0.06
      layerRef.current.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0) scale(1.06)`
    }

    const onScroll = () => {
      if (rafPending) return
      rafPending = true
      window.requestAnimationFrame(updateParallax)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [reducedMotion])

  return (
    <div
      ref={backdropRef}
      aria-hidden="true"
      data-testid="fullpage-stage-backdrop"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#030614]"
    >
      {/* Persistent Atmospheric Concert Backdrop Layer with Subtle Scroll Parallax */}
      <div
        ref={layerRef}
        className="absolute inset-0 transition-transform duration-150 ease-out will-change-transform"
        style={{ transform: 'translate3d(0, 0, 0) scale(1.06)' }}
      >
        <img
          src={festivalFallbackImg}
          alt=""
          className="h-full w-full object-cover opacity-35 mix-blend-screen"
        />
      </div>

      {/* Three.js Depth Particles, Neon Horizon Waves & Glass Spheres/Rings */}
      <div className="absolute inset-0 opacity-90">
        <HeroMotionBackground containerRef={backdropRef} />
      </div>

      {/* Deep Navy Stage Scrim keeping all sections crisp and readable */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#030614]/45 via-[#04081a]/75 to-[#030614]/95" />
    </div>
  )
}
