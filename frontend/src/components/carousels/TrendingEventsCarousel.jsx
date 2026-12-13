import { motion } from 'framer-motion'
import { Calendar, Flame, MapPin, Tag } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { A11y, Autoplay, Keyboard, Navigation } from 'swiper/modules'
import { Swiper, SwiperSlide } from 'swiper/react'
import 'swiper/css'

import { getCategoryTheme } from '../../utils/categoryVisuals'
import {
  formatEventDateParts,
  formatEventDateTime,
  resolveEventPosterUrl,
} from '../../utils/formatters'
import { findEventOffer, formatOfferBannerLabel } from '../../utils/offers'
import {
  HoverPreviewControls,
  HoverPreviewVideoLayer,
  useHoverVideoPreview,
} from '../events/HoverVideoPreview'
import HypeButton from '../events/HypeButton'
import SaveEventButton from '../events/SaveEventButton'
import ScarcityBadge from '../events/ScarcityBadge'
import ParallaxSectionBand from '../motion/ParallaxSectionBand'
import TiltCard from '../motion/TiltCard'
import {
  CarouselArrowButton,
  getEventStartingPriceLabel,
  prefersReducedMotion,
} from './carouselUtils'

function TrendingRankBackdrop({ rank }) {
  if (!rank || rank > 5) return null
  return (
    <span
      aria-hidden="true"
      data-testid={`trending-rank-${rank}`}
      className="pointer-events-none absolute -left-1 top-2 z-0 select-none text-[5.25rem] font-black leading-none tracking-tighter tabular-nums text-transparent [-webkit-text-stroke:1.5px_rgba(161,161,170,0.45)] transition-all duration-300 group-hover/ranked:text-rose-600/20 group-hover/ranked:[-webkit-text-stroke:1.5px_#E11D48] sm:text-[6.25rem]"
    >
      {rank}
    </span>
  )
}

function TrendingHorizontalCard({ event, offers = [], rank, reducedMotion }) {
  const [hypeSnapshot, setHypeSnapshot] = useState(null)
  const preview = useHoverVideoPreview(event.promo_video_url)
  const posterUrl = resolveEventPosterUrl(event)
  const theme = getCategoryTheme(event.category_slug || event.category_name)
  const artworkSrc = posterUrl || theme.image
  const dateParts = formatEventDateParts(event.start_datetime)
  const matchedOffer = findEventOffer(event, offers)
  const liveHypeCount =
    hypeSnapshot && hypeSnapshot.eventId === event.id
      ? hypeSnapshot.hypeCount
      : Number(event.hype_count ?? 0)
  const isSeatedEvent = Boolean(
    event.has_seat_map ||
      (Array.isArray(event.seat_sections) && event.seat_sections.length > 0) ||
      (Array.isArray(event.seating_layout?.sections) && event.seating_layout.sections.length > 0),
  )
  const eventPath = `/events/${event.slug || event.id}`
  const bookingPath = isSeatedEvent ? `${eventPath}#seat-selection-section` : eventPath

  return (
    <div className={`group/ranked relative ${rank && rank <= 5 ? 'pl-6 sm:pl-8' : ''}`}>
      <TrendingRankBackdrop rank={rank} />
      <TiltCard className="relative z-10">
        <motion.article
          whileHover={reducedMotion ? undefined : { y: -3 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          onMouseEnter={preview.handleMouseEnter}
          onMouseLeave={preview.handleMouseLeave}
          onTouchStart={preview.handleTouchStart}
          className="group relative z-10 flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 transition-colors duration-200 ease-out hover:border-zinc-700 sm:flex-row"
        >
      <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-zinc-950 sm:aspect-auto sm:min-h-[240px] sm:w-[42%]">
        <Link
          to={eventPath}
          aria-hidden="true"
          tabIndex={-1}
          className="relative block h-full w-full overflow-hidden"
        >
          <img
            src={artworkSrc}
            alt={posterUrl ? `${event.title} poster` : ''}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-105"
          />
          <HoverPreviewVideoLayer {...preview} />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/60 via-transparent to-transparent sm:bg-gradient-to-r sm:from-transparent sm:to-zinc-900/50" />
        </Link>

        <div className="pointer-events-auto absolute right-3 top-3 z-10 flex items-center gap-1.5">
          <HoverPreviewControls
            hasVideo={Boolean(preview.videoUrl)}
            isPreviewActive={preview.isPreviewActive}
            isMuted={preview.isMuted}
            onToggleMute={preview.toggleMute}
          />
          <HypeButton
            event={event}
            variant="icon"
            onHypeChange={({ hype_count }) =>
              setHypeSnapshot({ eventId: event.id, hypeCount: hype_count })
            }
          />
          <SaveEventButton event={event} />
        </div>
        {matchedOffer && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center gap-1.5 border-t border-rose-500/30 bg-rose-600/95 px-3 py-1 text-[11px] font-semibold text-white">
            <Tag size={12} strokeWidth={2} aria-hidden="true" />
            <span className="truncate">{formatOfferBannerLabel(matchedOffer)}</span>
          </div>
        )}
      </div>

      <div className="flex w-full flex-1 flex-col justify-between p-5 sm:w-[58%] sm:p-6">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-semibold tabular-nums text-zinc-200">
              <span className="text-rose-500">{dateParts.month}</span>
              <span>{dateParts.day}</span>
            </span>
            <div className="flex items-center gap-1.5">
              <ScarcityBadge event={event} />
              <span className="rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-300">
                {event.category_name || 'Trending'}
              </span>
            </div>
          </div>

          <h3 className="mt-3 line-clamp-2 text-xl font-bold leading-snug tracking-tight text-zinc-50 sm:text-2xl">
            <Link to={eventPath} className="hover:underline">
              {event.title}
            </Link>
          </h3>

          <div className="mt-2.5 space-y-1 text-xs font-medium text-zinc-400">
            <div className="flex items-center gap-1.5 tabular-nums text-zinc-300">
              <Calendar size={16} strokeWidth={1.75} className="shrink-0 text-zinc-400" aria-hidden="true" />
              <span>{formatEventDateTime(event.start_datetime)}</span>
            </div>
            <div className="flex items-center gap-1.5 truncate">
              <MapPin size={16} strokeWidth={1.75} className="shrink-0 text-zinc-500" aria-hidden="true" />
              <span>
                {event.venue_name}, <strong className="font-medium text-zinc-200">{event.city}</strong>
              </span>
            </div>
            {liveHypeCount > 0 && (
              <div className="flex items-center gap-1 text-[11px] font-semibold tabular-nums text-rose-400">
                <Flame size={12} strokeWidth={2} className="fill-rose-500 text-rose-500" aria-hidden="true" />
                <span>{liveHypeCount.toLocaleString('en-IN')} are hyped!</span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
          <div>
            <span className="block text-[11px] font-medium text-zinc-500">
              Starting At
            </span>
            <span className="text-base font-bold tabular-nums text-zinc-50">
              {getEventStartingPriceLabel(event)}
            </span>
          </div>
          <Link
            to={bookingPath}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors duration-200 ease-out hover:bg-rose-500"
          >
            Book Tickets
          </Link>
        </div>
      </div>
        </motion.article>
      </TiltCard>
    </div>
  )
}

function TrendingSlideCard({ event, offers = [], rank, reducedMotion }) {
  const [hypeSnapshot, setHypeSnapshot] = useState(null)
  const preview = useHoverVideoPreview(event.promo_video_url)
  const posterUrl = resolveEventPosterUrl(event)
  const theme = getCategoryTheme(event.category_slug || event.category_name)
  const artworkSrc = posterUrl || theme.image
  const dateParts = formatEventDateParts(event.start_datetime)
  const matchedOffer = findEventOffer(event, offers)
  const liveHypeCount =
    hypeSnapshot && hypeSnapshot.eventId === event.id
      ? hypeSnapshot.hypeCount
      : Number(event.hype_count ?? 0)
  const isSeatedEvent = Boolean(
    event.has_seat_map ||
      (Array.isArray(event.seat_sections) && event.seat_sections.length > 0) ||
      (Array.isArray(event.seating_layout?.sections) && event.seating_layout.sections.length > 0),
  )
  const eventPath = `/events/${event.slug || event.id}`
  const bookingPath = isSeatedEvent ? `${eventPath}#seat-selection-section` : eventPath

  return (
    <div className={`group/ranked relative h-full ${rank && rank <= 5 ? 'pl-6 sm:pl-7' : ''}`}>
      <TrendingRankBackdrop rank={rank} />
      <TiltCard className="relative z-10 h-full">
        <motion.article
          whileHover={reducedMotion ? undefined : { y: -3 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          onMouseEnter={preview.handleMouseEnter}
          onMouseLeave={preview.handleMouseLeave}
          onTouchStart={preview.handleTouchStart}
          className="group relative z-10 flex h-full flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 transition-colors duration-200 ease-out hover:border-zinc-700"
        >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-zinc-950">
        <Link
          to={eventPath}
          aria-hidden="true"
          tabIndex={-1}
          className="relative block h-full w-full overflow-hidden"
        >
          <img
            src={artworkSrc}
            alt={posterUrl ? `${event.title} poster` : ''}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-105"
          />
          <HoverPreviewVideoLayer {...preview} />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-900 via-transparent to-black/20" />
        </Link>

        <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col items-center rounded-md border border-zinc-700 bg-zinc-950/90 px-2 py-1 text-center">
          <span className="text-[10px] font-bold text-rose-500">{dateParts.month}</span>
          <span className="text-sm font-bold leading-none tabular-nums text-zinc-50">
            {dateParts.day}
          </span>
        </div>

        <div className="pointer-events-none absolute right-3 top-3 z-10 flex flex-col items-end gap-1.5">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <ScarcityBadge event={event} />
            <span className="rounded-md border border-zinc-700 bg-zinc-950/90 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
              {event.category_name || 'Trending'}
            </span>
          </div>
          <div className="pointer-events-auto flex items-center gap-1.5">
            <HoverPreviewControls
              hasVideo={Boolean(preview.videoUrl)}
              isPreviewActive={preview.isPreviewActive}
              isMuted={preview.isMuted}
              onToggleMute={preview.toggleMute}
            />
            <HypeButton
              event={event}
              variant="icon"
              onHypeChange={({ hype_count }) =>
                setHypeSnapshot({ eventId: event.id, hypeCount: hype_count })
              }
            />
            <SaveEventButton event={event} />
          </div>
        </div>
        {matchedOffer && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center gap-1.5 border-t border-rose-500/30 bg-rose-600/95 px-3 py-1 text-[11px] font-semibold text-white">
            <Tag size={12} strokeWidth={2} aria-hidden="true" />
            <span className="truncate">{formatOfferBannerLabel(matchedOffer)}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-medium tabular-nums text-zinc-400">
              {formatEventDateTime(event.start_datetime)}
            </div>
            {liveHypeCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-rose-400">
                <Flame size={12} strokeWidth={2} className="fill-rose-500 text-rose-500" aria-hidden="true" />
                {liveHypeCount.toLocaleString('en-IN')} are hyped!
              </span>
            )}
          </div>
          <h3 className="mt-1.5 line-clamp-2 text-lg font-bold leading-snug tracking-tight text-zinc-50">
            <Link to={eventPath} className="hover:underline">
              {event.title}
            </Link>
          </h3>
          <p className="mt-1.5 truncate text-xs text-zinc-400">
            {event.venue_name}, <span className="font-medium text-zinc-200">{event.city}</span>
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-800 pt-3.5">
          <div>
            <span className="block text-[11px] font-medium text-zinc-500">
              Starting At
            </span>
            <span className="text-sm font-bold tabular-nums text-zinc-50">
              {getEventStartingPriceLabel(event)}
            </span>
          </div>
          <Link
            to={bookingPath}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-200 ease-out hover:bg-rose-500"
          >
            Book Tickets
          </Link>
        </div>
      </div>
        </motion.article>
      </TiltCard>
    </div>
  )
}

export default function TrendingEventsCarousel({ events = [], offers = [] }) {
  const swiperRef = useRef(null)
  const [reducedMotion] = useState(() => prefersReducedMotion())
  const canAnimateInView = !reducedMotion && typeof IntersectionObserver !== 'undefined'

  if (!Array.isArray(events) || events.length === 0) {
    return null
  }

  const isCompactPair = events.length <= 2
  const desktopSlides = events.length === 3 ? 3 : 4

  return (
    <ParallaxSectionBand testId="trending-events-band" bandBg="bg-zinc-950">
      <motion.div
        aria-roledescription={isCompactPair ? undefined : 'carousel'}
        aria-label={isCompactPair ? 'Trending Events' : 'Trending Events Carousel'}
        initial={canAnimateInView ? { opacity: 0, y: 14 } : false}
        whileInView={canAnimateInView ? { opacity: 1, y: 0 } : undefined}
        viewport={canAnimateInView ? { once: true, amount: 0.15 } : undefined}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8"
      >
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800 pb-4">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
            Trending Events
          </h2>

          <div className="flex items-center gap-3">
            {!isCompactPair && events.length > 1 && (
              <div className="flex items-center gap-2">
                <CarouselArrowButton
                  direction="prev"
                  label="Previous trending events"
                  onClick={() => swiperRef.current?.slidePrev()}
                />
                <CarouselArrowButton
                  direction="next"
                  label="Next trending events"
                  onClick={() => swiperRef.current?.slideNext()}
                />
              </div>
            )}
            <Link
              to="/events?sort=upcoming"
              className="text-sm font-semibold text-rose-500 transition-colors duration-150 hover:text-rose-400"
            >
              View trending →
            </Link>
          </div>
        </div>

        {isCompactPair ? (
          <div
            data-testid="trending-horizontal-pair"
            className="grid grid-cols-1 gap-6 lg:grid-cols-2"
          >
            {events.map((event, idx) => (
              <TrendingHorizontalCard
                key={event.id}
                event={event}
                offers={offers}
                rank={idx + 1}
                reducedMotion={reducedMotion}
              />
            ))}
          </div>
        ) : (
          <Swiper
            modules={[Autoplay, Navigation, Keyboard, A11y]}
            grabCursor
            rewind={events.length <= desktopSlides}
            loop={events.length > desktopSlides}
            speed={550}
            keyboard={{ enabled: true }}
            autoplay={
              reducedMotion
                ? false
                : {
                    delay: 4000,
                    disableOnInteraction: false,
                    pauseOnMouseEnter: true,
                  }
            }
            spaceBetween={16}
            slidesPerView={1}
            breakpoints={{
              640: {
                slidesPerView: 2,
                spaceBetween: 20,
              },
              1024: {
                slidesPerView: desktopSlides,
                spaceBetween: 24,
              },
            }}
            onSwiper={(swiper) => {
              swiperRef.current = swiper
            }}
            className="overflow-hidden py-1"
          >
            {events.map((event, idx) => (
              <SwiperSlide key={event.id} className="!h-auto">
                <TrendingSlideCard
                  event={event}
                  offers={offers}
                  rank={idx + 1}
                  reducedMotion={reducedMotion}
                />
              </SwiperSlide>
            ))}
          </Swiper>
        )}
      </motion.div>
    </ParallaxSectionBand>
  )
}
