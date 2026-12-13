import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { resolveMediaUrl } from '../../utils/formatters'

const HOVER_INTENT_MS = 150

/**
 * Normalize an optional promo video URL into a safe http(s)/media URL.
 */
export function getSafePromoVideoUrl(promoVideoUrl) {
  if (typeof promoVideoUrl !== 'string' || !promoVideoUrl.trim()) {
    return null
  }
  const trimmed = promoVideoUrl.trim()
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return resolveMediaUrl(trimmed)
  }
  return null
}

/**
 * Manage District-by-Zomato style hover video preview with 150ms hover-intent delay,
 * lazy mounting/loading (preload="none"), smooth opacity fade, and mute toggle.
 */
export function useHoverVideoPreview(promoVideoUrl) {
  const videoUrl = getSafePromoVideoUrl(promoVideoUrl)
  const videoRef = useRef(null)
  const timerRef = useRef(null)
  const [videoMounted, setVideoMounted] = useState(false)
  const [isPreviewActive, setIsPreviewActive] = useState(false)
  const [isMuted, setIsMuted] = useState(true)

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted
    }
  }, [isMuted, videoMounted])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !isPreviewActive) return
    const playPromise = video.play?.()
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {})
    }
  }, [isPreviewActive, videoMounted])

  const handleMouseEnter = () => {
    if (!videoUrl) return
    if (timerRef.current) {
      clearTimeout(timerRef.current)
    }
    timerRef.current = window.setTimeout(() => {
      setVideoMounted(true)
      setIsPreviewActive(true)
    }, HOVER_INTENT_MS)
  }

  const handleMouseLeave = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setIsPreviewActive(false)
    const video = videoRef.current
    if (video) {
      video.pause?.()
      try {
        video.currentTime = 0
      } catch {
        // Ignore non-writable media currentTime in test environments
      }
    }
  }

  const handleTouchStart = () => {
    if (!videoUrl) return
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setVideoMounted(true)
    setIsPreviewActive(true)
    const video = videoRef.current
    if (video) {
      video.muted = isMuted
      const playPromise = video.play?.()
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {})
      }
    }
  }

  const toggleMute = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsMuted((prev) => {
      const next = !prev
      if (videoRef.current) {
        videoRef.current.muted = next
      }
      return next
    })
  }

  return {
    videoUrl,
    videoRef,
    videoMounted,
    isPreviewActive,
    isMuted,
    handleMouseEnter,
    handleMouseLeave,
    handleTouchStart,
    toggleMute,
  }
}

/**
 * Crossfading video layer mounted only after hover intent completes.
 */
export function HoverPreviewVideoLayer({ videoUrl, videoRef, videoMounted, isPreviewActive, isMuted }) {
  if (!videoUrl || !videoMounted) return null
  return (
    <video
      ref={videoRef}
      src={videoUrl}
      preload="none"
      muted={isMuted}
      loop
      playsInline
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300 starting:opacity-0 ${
        isPreviewActive ? 'opacity-100' : 'opacity-0'
      }`}
    />
  )
}

/**
 * Top-corner "PREVIEW" indicator and mute/unmute icon button with navigation protection.
 */
export function HoverPreviewControls({ hasVideo, isPreviewActive, isMuted, onToggleMute }) {
  if (!hasVideo) return null
  return (
    <div className="flex items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wider transition-colors duration-200 ${
          isPreviewActive
            ? 'border-rose-500/60 bg-rose-600/90 text-white'
            : 'border-zinc-700 bg-zinc-950/90 text-zinc-300'
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${isPreviewActive ? 'bg-white' : 'bg-rose-500'}`}
          aria-hidden="true"
        />
        PREVIEW
      </span>
      <button
        type="button"
        onClick={onToggleMute}
        aria-label={isMuted ? 'Unmute preview video' : 'Mute preview video'}
        aria-pressed={!isMuted}
        className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-zinc-700 bg-zinc-950/90 text-zinc-200 transition-colors duration-150 hover:border-zinc-500 hover:bg-zinc-900 hover:text-white"
      >
        {isMuted ? (
          <VolumeX size={14} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Volume2 size={14} strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
    </div>
  )
}
