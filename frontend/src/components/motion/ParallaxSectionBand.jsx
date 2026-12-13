import { useEffect, useRef, useState } from 'react'

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function ParallaxSectionBand({
  imageSrc,
  bandBg = 'bg-zinc-950',
  imageOpacity = 'opacity-15',
  testId,
  children,
}) {
  const sectionRef = useRef(null)
  const bgRef = useRef(null)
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
    if (window.innerWidth && window.innerWidth < 768) return undefined

    let rafPending = false
    const update = () => {
      rafPending = false
      if (!sectionRef.current || !bgRef.current) return
      const rect = sectionRef.current.getBoundingClientRect()
      const viewportH = window.innerHeight || 800
      if (rect.bottom < -100 || rect.top > viewportH + 100) return
      const progress = (rect.top / viewportH) * -18
      const clamped = Math.max(-24, Math.min(24, progress))
      bgRef.current.style.transform = `translate3d(0, ${clamped.toFixed(1)}px, 0) scale(1.06)`
    }

    const onScroll = () => {
      if (rafPending) return
      rafPending = true
      window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [reducedMotion])

  return (
    <section
      ref={sectionRef}
      data-testid={testId}
      className={`relative overflow-hidden border-t border-zinc-800/80 ${bandBg} text-zinc-50`}
    >
      {imageSrc && (
        <div
          ref={bgRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-transform duration-200 ease-out will-change-transform"
          style={{ transform: 'translate3d(0, 0, 0) scale(1.06)' }}
        >
          <img
            src={imageSrc}
            alt=""
            className={`h-full w-full object-cover object-center ${imageOpacity}`}
          />
        </div>
      )}

      {imageSrc && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-zinc-950/75"
        />
      )}

      <div className="relative z-10">{children}</div>
    </section>
  )
}
