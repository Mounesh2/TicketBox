import { AnimatePresence, motion } from 'framer-motion'
import { Calendar, MapPin, Tag } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { A11y, Autoplay, Keyboard, Navigation, Pagination } from 'swiper/modules'
import { Swiper, SwiperSlide } from 'swiper/react'
import 'swiper/css'

import heroConcertStageImg from '../../assets/hero-concert-stage.jpg'
import { getCategoryTheme } from '../../utils/categoryVisuals'
import {
  formatEventDateParts,
  formatEventDateTime,
  resolveEventPosterUrl,
} from '../../utils/formatters'
import { findEventOffer, formatOfferBannerLabel } from '../../utils/offers'
import ErrorAlert from '../ErrorAlert'
import { getSafePromoVideoUrl } from '../events/HoverVideoPreview'
import HypeButton from '../events/HypeButton'
import ScarcityBadge, { getEventScarcityInfo } from '../events/ScarcityBadge'
import {
  CarouselArrowButton,
  getEventStartingPriceLabel,
  prefersReducedMotion,
} from './carouselUtils'

const WAVEFORM_BARS = [
  { heights: [0.35, 1, 0.45, 0.85, 0.35], duration: 0.9 },
  { heights: [0.65, 0.35, 0.95, 0.4, 0.65], duration: 1.05 },
  { heights: [0.95, 0.45, 0.75, 1, 0.95], duration: 0.85 },
  { heights: [0.5, 0.9, 0.35, 0.7, 0.5], duration: 1.1 },
  { heights: [0.3, 0.75, 0.55, 0.9, 0.3], duration: 0.95 },
]

function HeroAudioWaveform({ reducedMotion }) {
  return (
    <div
      data-testid="hero-audio-waveform"
      aria-hidden="true"
      className="flex h-7 items-end gap-1 rounded-lg border border-zinc-800 bg-zinc-950/80 px-2.5 py-1.5"
    >
      {WAVEFORM_BARS.map((bar, idx) => (
        <motion.span
          key={idx}
          animate={reducedMotion ? { scaleY: 0.65 } : { scaleY: bar.heights }}
          transition={
            reducedMotion
              ? undefined
              : {
                  duration: bar.duration,
                  repeat: Infinity,
                  repeatType: 'mirror',
                  ease: 'easeInOut',
                  delay: idx * 0.08,
                }
          }
          style={{ transformOrigin: 'bottom center' }}
          className="h-4 w-1 rounded-full bg-[#E11D48]"
        />
      ))}
    </div>
  )
}

function SpotlightSlideVideo({ slideKey, promoVideoUrl, isActive, reducedMotion }) {
  const safeVideoUrl = getSafePromoVideoUrl(promoVideoUrl)
  const videoRef = useRef(null)
  const [readySlideKey, setReadySlideKey] = useState(null)
  const [isDocumentVisible, setIsDocumentVisible] = useState(() =>
    typeof document === 'undefined' ? true : !document.hidden,
  )

  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const handleVisibility = () => {
      setIsDocumentVisible(!document.hidden)
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [])

  useEffect(() => {
    const videoEl = videoRef.current
    if (!isActive || !safeVideoUrl || reducedMotion || !isDocumentVisible) {
      if (videoEl) {
        videoEl.pause()
        try {
          videoEl.currentTime = 0
        } catch {
          // Ignore seek reset errors in headless environments
        }
      }
      return undefined
    }

    const timer = window.setTimeout(() => {
      setReadySlideKey(slideKey)
      const currentEl = videoRef.current
      if (currentEl) {
        currentEl.muted = true
        const playPromise = currentEl.play?.()
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {})
        }
      }
    }, 1200)

    return () => {
      window.clearTimeout(timer)
      const currentEl = videoRef.current
      if (currentEl) {
        currentEl.pause()
        try {
          currentEl.currentTime = 0
        } catch {
          // Ignore seek reset errors
        }
      }
    }
  }, [isActive, isDocumentVisible, reducedMotion, safeVideoUrl, slideKey])

  if (!safeVideoUrl || reducedMotion) return null
  const isPlayingOverlay = Boolean(isActive && isDocumentVisible && readySlideKey === slideKey)

  return (
    <video
      ref={videoRef}
      src={isActive ? safeVideoUrl : undefined}
      data-testid="spotlight-video-layer"
      muted
      loop
      playsInline
      preload="none"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
        isPlayingOverlay ? 'opacity-100' : 'opacity-0'
      }`}
    />
  )
}

export default function HeroFeaturedCarousel({
  events = [],
  offers = [],
  loading = false,
  error = '',
  onRetry,
}) {
  const navigate = useNavigate()
  const swiperRef = useRef(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [reducedMotion] = useState(() => prefersReducedMotion())

  const featuredSlides = events.slice(0, 5)
  const hasMultipleSlides = featuredSlides.length > 1
  const activeSlide = featuredSlides[activeIndex] || featuredSlides[0] || null
  const activeBackdropSrc = activeSlide
    ? resolveEventPosterUrl(activeSlide) ||
      getCategoryTheme(activeSlide.category_slug || activeSlide.category_name).image ||
      heroConcertStageImg
    : heroConcertStageImg

  if (loading) {
    return (
      <section
        data-testid="featured-events-band"
        aria-label="Featured Events Showcase"
        className="relative w-full overflow-hidden border-b border-zinc-800 bg-zinc-950 pt-16 pb-20 sm:pt-20 sm:pb-24"
      >
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="h-[340px] w-full animate-pulse rounded-xl bg-zinc-900 sm:h-[420px]" />
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section
        data-testid="featured-events-band"
        aria-label="Featured Events Showcase"
        className="relative w-full overflow-hidden border-b border-zinc-800 bg-zinc-950 pt-20 pb-20 sm:pt-24"
      >
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
          <ErrorAlert message={error} onRetry={onRetry} />
        </div>
      </section>
    )
  }

  if (featuredSlides.length === 0) {
    return (
      <section
        data-testid="featured-events-band"
        aria-label="Featured Events Showcase"
        className="relative w-full overflow-hidden border-b border-zinc-800 bg-zinc-950 pt-16 sm:pt-20"
      >
        <div className="relative flex min-h-[400px] w-full items-center pb-16 sm:min-h-[460px] sm:pb-20">
          <img
            src={heroConcertStageImg}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/80 to-zinc-950/35" />
          <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
            <h2 className="max-w-2xl text-3xl font-extrabold tracking-tight text-zinc-50 sm:text-5xl">
              In the Spotlight
            </h2>
            <p className="mt-3 max-w-xl text-sm text-zinc-400 sm:text-base">
              No published events yet. Check back soon! New approved events will appear here automatically once published.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[44px] rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-200 ease-out hover:bg-rose-500"
              >
                Refresh Events
              </button>
              <Link
                to="/events"
                className="inline-flex min-h-[44px] items-center rounded-lg border border-zinc-800 bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-zinc-100 transition-colors duration-200 hover:border-zinc-700 hover:bg-zinc-800"
              >
                Explore Events
              </Link>
            </div>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section
      data-testid="featured-events-band"
      aria-roledescription="carousel"
      aria-label="Featured Events Hero Carousel"
      className="group/hero relative w-full overflow-hidden border-b border-zinc-800 bg-zinc-950 pb-14 pt-20 sm:pb-16 sm:pt-24"
    >
      <div className="sr-only">
        <h2>Featured Events</h2>
      </div>

      {/* Soft Ambient Blurred Poster Backdrop */}
      <div
        data-testid="hero-ambient-backdrop"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <AnimatePresence mode="wait">
          <motion.img
            key={activeSlide?.id || 'ambient-default'}
            src={activeBackdropSrc}
            alt=""
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 0.22 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="h-full w-full scale-110 object-cover opacity-20 blur-3xl"
          />
        </AnimatePresence>
      </div>

      {/* Section Title Header */}
      <div className="relative z-10 mx-auto mb-5 flex max-w-7xl items-end justify-between px-4 sm:px-6 lg:px-8">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-rose-500">
            In the Spotlight
          </span>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
            Headliners &amp; Live Premieres
          </h2>
        </div>

        {hasMultipleSlides && (
          <div className="hidden items-center gap-2 md:flex">
            <CarouselArrowButton
              direction="prev"
              label="Previous featured event"
              onClick={() => swiperRef.current?.slidePrev()}
            />
            <CarouselArrowButton
              direction="next"
              label="Next featured event"
              onClick={() => swiperRef.current?.slideNext()}
            />
          </div>
        )}
      </div>

      {/* Centered Spotlight Card Track with Peeking Side Cards */}
      <div className="relative z-10 mx-auto max-w-[92rem] px-4 sm:px-6">
        <Swiper
          modules={[Autoplay, Pagination, Navigation, Keyboard, A11y]}
          slidesPerView={1}
          centeredSlides={hasMultipleSlides}
          spaceBetween={16}
          loop={featuredSlides.length >= 4}
          rewind={hasMultipleSlides && featuredSlides.length < 4}
          speed={550}
          grabCursor={hasMultipleSlides}
          keyboard={{ enabled: true }}
          autoplay={
            reducedMotion || !hasMultipleSlides
              ? false
              : {
                  delay: 5000,
                  disableOnInteraction: false,
                  pauseOnMouseEnter: true,
                }
          }
          breakpoints={
            hasMultipleSlides
              ? {
                  768: { slidesPerView: 1.14, spaceBetween: 20 },
                  1024: { slidesPerView: 1.24, spaceBetween: 24 },
                  1280: { slidesPerView: 1.3, spaceBetween: 28 },
                }
              : undefined
          }
          onSwiper={(swiper) => {
            swiperRef.current = swiper
          }}
          onSlideChange={(swiper) => {
            setActiveIndex(swiper.realIndex ?? swiper.activeIndex ?? 0)
          }}
          className="w-full overflow-visible"
        >
          {featuredSlides.map((ev, idx) => {
            const posterUrl = resolveEventPosterUrl(ev)
            const theme = getCategoryTheme(ev.category_slug || ev.category_name)
            const bgImage = posterUrl || theme.image || heroConcertStageImg
            const dateParts = formatEventDateParts(ev.start_datetime)
            const eventPath = `/events/${ev.slug || ev.id}`
            const isActiveSlide = activeIndex === idx
            const scarcity = getEventScarcityInfo(ev)
            const matchedOffer = findEventOffer(ev, offers)
            const isSeatedEvent = Boolean(
              ev.has_seat_map ||
                (Array.isArray(ev.seat_sections) && ev.seat_sections.length > 0),
            )

            return (
              <SwiperSlide key={ev.id}>
                <article
                  data-testid={`spotlight-slide-${ev.id}`}
                  className={`relative flex flex-col overflow-hidden rounded-xl border bg-zinc-900 transition-all duration-300 ${
                    isActiveSlide
                      ? 'border-zinc-700 opacity-100 shadow-2xl'
                      : 'border-zinc-800/80 opacity-65'
                  }`}
                >
                  <div className="relative flex min-h-[380px] w-full items-end overflow-hidden sm:min-h-[430px] lg:min-h-[460px]">
                    {/* Background Poster + Subtle Ken Burns + 1.2s Promo Video Crossfade */}
                    <motion.div
                      aria-hidden="true"
                      className="absolute inset-0"
                      animate={reducedMotion ? undefined : { scale: [1, 1.035] }}
                      transition={{
                        duration: 14,
                        repeat: Infinity,
                        repeatType: 'reverse',
                        ease: 'easeInOut',
                      }}
                    >
                      <img
                        src={bgImage}
                        alt={posterUrl ? `${ev.title} poster` : ''}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    </motion.div>

                    <SpotlightSlideVideo
                      slideKey={`${ev.id}-${idx}`}
                      promoVideoUrl={ev.promo_video_url}
                      isActive={isActiveSlide}
                      reducedMotion={reducedMotion}
                    />

                    {/* Dark Editorial Vignettes */}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/80 to-zinc-950/25" />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/35 to-zinc-950/40" />

                    {/* Top Bar: Metadata Pills (Left) & Status Pill (Right) */}
                    <div className="absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-2 p-5 sm:p-7">
                      <div className="flex flex-wrap items-center gap-2">
                        {idx === 0 && (
                          <span className="rounded-md bg-rose-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                            Headliner Spotlight
                          </span>
                        )}
                        <span className="rounded-md border border-zinc-700 bg-zinc-950/90 px-2.5 py-0.5 text-xs font-medium text-zinc-200">
                          {ev.category_name || 'Live Event'}
                        </span>
                        <span className="rounded-md border border-zinc-700 bg-zinc-950/90 px-2.5 py-0.5 text-xs font-medium text-zinc-200">
                          {isSeatedEvent
                            ? 'Reserved Seating'
                            : ev.is_online
                              ? 'Online Stream'
                              : 'Live Arena'}
                        </span>
                        <span className="rounded-md border border-zinc-700 bg-zinc-950/90 px-2.5 py-0.5 text-xs font-medium tabular-nums text-zinc-200">
                          {dateParts.month} {dateParts.day}
                        </span>
                      </div>

                      <div>
                        {scarcity.isFillingFast || scarcity.isSoldOut ? (
                          <ScarcityBadge event={ev} />
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-700/70 bg-zinc-950/90 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                            Bookings Open
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Main Spotlight Content */}
                    <div className="relative z-10 w-full p-5 sm:p-8 lg:p-10">
                      <motion.div
                        className="max-w-2xl"
                        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, ease: 'easeOut' }}
                      >
                        <h3 className="text-2xl font-bold leading-tight tracking-tight text-zinc-50 sm:text-4xl lg:text-5xl">
                          {ev.title}
                        </h3>

                        {ev.description && (
                          <p className="mt-2.5 line-clamp-2 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
                            {ev.description}
                          </p>
                        )}

                        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-zinc-400 sm:text-sm">
                          <span className="inline-flex items-center gap-1.5 tabular-nums text-zinc-200">
                            <Calendar size={16} strokeWidth={1.75} aria-hidden="true" />
                            {formatEventDateTime(ev.start_datetime)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin size={16} strokeWidth={1.75} aria-hidden="true" />
                            <span>
                              {ev.venue_name}, <strong className="text-zinc-100">{ev.city}</strong>
                            </span>
                          </span>
                        </div>

                        <div className="mt-5 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() => navigate(eventPath)}
                            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-200 ease-out hover:bg-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                          >
                            Book Tickets
                          </button>

                          <Link
                            to={eventPath}
                            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950/90 px-4 py-2.5 text-xs font-semibold text-zinc-100 transition-colors duration-200 hover:border-zinc-500 hover:bg-zinc-900"
                          >
                            Explore Event →
                          </Link>

                          <HypeButton event={ev} variant="icon" className="h-11 w-11" />

                          <HeroAudioWaveform reducedMotion={reducedMotion} />

                          <div className="rounded-lg border border-zinc-800 bg-zinc-950/90 px-3.5 py-1.5">
                            <span className="block text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                              Starting At
                            </span>
                            <span className="text-sm font-bold tabular-nums text-zinc-50">
                              {getEventStartingPriceLabel(ev)}
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    </div>
                  </div>

                  {/* Flush Bottom Offer Strip attached directly to card */}
                  {matchedOffer && (
                    <div
                      data-testid={`spotlight-offer-${ev.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-500/30 bg-rose-600 px-5 py-2 text-xs font-semibold text-white sm:px-8"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Tag size={13} strokeWidth={2} aria-hidden="true" />
                        <span>{formatOfferBannerLabel(matchedOffer)}</span>
                      </span>
                      <span className="text-[11px] font-medium text-rose-100">
                        Apply at checkout
                      </span>
                    </div>
                  )}
                </article>
              </SwiperSlide>
            )
          })}
        </Swiper>
      </div>

      {/* Pagination Tabs & Mobile Arrows */}
      {hasMultipleSlides && (
        <div className="relative z-10 mx-auto mt-5 flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div role="tablist" aria-label="Featured event slides" className="flex items-center gap-2">
            {featuredSlides.map((ev, idx) => {
              const isActive = activeIndex === idx
              return (
                <button
                  key={ev.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Go to slide ${idx + 1}: ${ev.title}`}
                  onClick={() => {
                    if (swiperRef.current?.slideToLoop) {
                      swiperRef.current.slideToLoop(idx)
                    } else {
                      swiperRef.current?.slideTo(idx)
                    }
                  }}
                  className={`h-2 rounded-full transition-all duration-200 ${
                    isActive ? 'w-7 bg-rose-600' : 'w-2 bg-zinc-700 hover:bg-zinc-500'
                  }`}
                />
              )
            })}
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <CarouselArrowButton
              direction="prev"
              label="Previous featured event"
              onClick={() => swiperRef.current?.slidePrev()}
            />
            <CarouselArrowButton
              direction="next"
              label="Next featured event"
              onClick={() => swiperRef.current?.slideNext()}
            />
          </div>
        </div>
      )}
    </section>
  )
}
