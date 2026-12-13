import { motion } from 'framer-motion'
import { Flame, Tag } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getCategoryTheme } from '../utils/categoryVisuals'
import {
  formatEventDateParts,
  formatEventDateTime,
  formatPaise,
  resolveEventPosterUrl,
} from '../utils/formatters'
import { findEventOffer, formatOfferBannerLabel } from '../utils/offers'
import { prefersReducedMotion } from './carousels/carouselUtils'
import {
  HoverPreviewControls,
  HoverPreviewVideoLayer,
  useHoverVideoPreview,
} from './events/HoverVideoPreview'
import HypeButton from './events/HypeButton'
import SaveEventButton from './events/SaveEventButton'
import ScarcityBadge from './events/ScarcityBadge'

function getStartingPriceLabel(event) {
  const minFromTiers =
    Array.isArray(event.ticket_types) && event.ticket_types.length > 0
      ? Math.min(...event.ticket_types.map((t) => t.price_paise))
      : null
  const pricePaise =
    typeof event.starting_price_paise === 'number' ? event.starting_price_paise : minFromTiers
  if (typeof pricePaise !== 'number') return 'Tickets Available'
  if (pricePaise === 0) return 'Free Entry'
  return `From ${formatPaise(pricePaise)}`
}

export default function EventCard({
  event,
  offers = [],
  featured = false,
  variant = 'standard',
  ctaLabel = 'Book Now',
}) {
  const [reducedMotion] = useState(() => prefersReducedMotion())
  const [hypeSnapshot, setHypeSnapshot] = useState(null)
  const preview = useHoverVideoPreview(event.promo_video_url)
  const posterUrl = resolveEventPosterUrl(event)
  const theme = getCategoryTheme(event.category_slug || event.category_name)
  const artworkSrc = posterUrl || theme.image
  const dateParts = formatEventDateParts(event.start_datetime)
  const startingPrice = getStartingPriceLabel(event)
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

  const hoverEffect = reducedMotion ? undefined : { y: -3 }

  if (variant === 'poster') {
    return (
      <motion.article
        whileHover={hoverEffect}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        onMouseEnter={preview.handleMouseEnter}
        onMouseLeave={preview.handleMouseLeave}
        onTouchStart={preview.handleTouchStart}
        className="group relative flex min-h-[24rem] flex-col justify-between overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 transition-colors duration-200 ease-out hover:border-zinc-700 sm:min-h-[26rem]"
      >
        <Link
          to={eventPath}
          aria-hidden="true"
          tabIndex={-1}
          className="absolute inset-0 block overflow-hidden"
        >
          <img
            src={artworkSrc}
            alt={posterUrl ? `${event.title} poster` : ''}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-105"
          />
          <HoverPreviewVideoLayer {...preview} />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/75 to-zinc-950/20" />
        </Link>

        {/* Date Stamp, Category & Preview Controls */}
        <div className="pointer-events-none relative z-10 flex items-start justify-between p-4">
          <div className="flex flex-col items-center rounded-lg border border-zinc-700 bg-zinc-950/90 px-2.5 py-1.5 text-center">
            <span className="text-[10px] font-bold text-rose-500">{dateParts.month}</span>
            <span className="text-base font-bold leading-none tabular-nums text-zinc-50">
              {dateParts.day}
            </span>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <ScarcityBadge event={event} />
              {featured && (
                <span className="rounded-md bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  Featured
                </span>
              )}
              <span className="rounded-md border border-zinc-700 bg-zinc-900/90 px-2.5 py-0.5 text-[11px] font-medium text-zinc-200">
                {event.category_name || 'Event'}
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
        </div>

        {/* Bottom Info & Solid CTA */}
        <div className="relative z-10 p-5">
          {matchedOffer && (
            <div
              data-testid={`event-card-offer-${event.id}`}
              className="-mx-5 mb-4 flex items-center gap-1.5 border-y border-rose-500/30 bg-rose-600/95 px-5 py-1.5 text-[11px] font-semibold text-white"
            >
              <Tag size={12} strokeWidth={2} aria-hidden="true" />
              <span className="truncate">{formatOfferBannerLabel(matchedOffer)}</span>
            </div>
          )}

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

          <h3 className="mt-1.5 text-xl font-bold leading-snug tracking-tight text-zinc-50 sm:text-2xl">
            <Link to={eventPath} className="hover:underline">
              {event.title}
            </Link>
          </h3>

          <p className="mt-1.5 text-sm text-zinc-400">
            {event.venue_name}, <span className="font-medium text-zinc-200">{event.city}</span>
          </p>

          <div className="mt-5 flex flex-col items-stretch justify-between gap-3 border-t border-zinc-800 pt-4 sm:flex-row sm:items-center">
            <div>
              <div className="text-[11px] font-medium text-zinc-500">Starting Price</div>
              <div className="text-base font-bold tabular-nums text-zinc-50">{startingPrice}</div>
            </div>

            <Link
              to={bookingPath}
              className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors duration-200 ease-out hover:bg-rose-500 sm:w-auto sm:text-xs"
            >
              {ctaLabel}
            </Link>
          </div>
        </div>
      </motion.article>
    )
  }

  return (
    <motion.article
      whileHover={hoverEffect}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      onMouseEnter={preview.handleMouseEnter}
      onMouseLeave={preview.handleMouseLeave}
      onTouchStart={preview.handleTouchStart}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-50 transition-colors duration-200 ease-out hover:border-zinc-700"
    >
      <div className="relative overflow-hidden bg-zinc-950">
        <Link to={eventPath} className="relative block overflow-hidden">
          {posterUrl ? (
            <img
              src={posterUrl}
              alt={`${event.title} poster`}
              loading="lazy"
              decoding="async"
              className="h-56 w-full object-cover transition-transform duration-200 ease-out group-hover:scale-105"
            />
          ) : (
            <div className="relative h-56 overflow-hidden bg-zinc-950">
              <img
                src={artworkSrc}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover opacity-80 transition-transform duration-200 ease-out group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-zinc-950 via-transparent to-transparent p-5">
                <div className="flex items-center justify-between gap-2 pb-4 text-xs">
                  <span className="font-medium text-zinc-300">
                    {event.category_name || 'Live Experience'}
                  </span>
                  <span className="font-medium text-zinc-400">{event.city}</span>
                </div>
              </div>
            </div>
          )}
          <HoverPreviewVideoLayer {...preview} />
        </Link>

        <div className="pointer-events-none absolute left-3.5 top-3.5 z-10 flex flex-col items-center rounded-lg border border-zinc-700 bg-zinc-950/90 px-2.5 py-1 text-center">
          <span className="text-[10px] font-bold text-rose-500">{dateParts.month}</span>
          <span className="text-base font-bold leading-none tabular-nums text-zinc-50">
            {dateParts.day}
          </span>
        </div>

        <div className="pointer-events-none absolute right-3.5 top-3.5 z-10 flex flex-col items-end gap-1.5">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <ScarcityBadge event={event} />
            {featured && (
              <span className="rounded-md bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                Featured
              </span>
            )}
            <span className="rounded-md border border-zinc-700 bg-zinc-900/90 px-2.5 py-0.5 text-[11px] font-medium text-zinc-200">
              {event.category_name || 'Event'}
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
          <div
            data-testid={`event-card-offer-${event.id}`}
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center gap-1.5 border-t border-rose-500/30 bg-rose-600/95 px-3.5 py-1.5 text-[11px] font-semibold text-white"
          >
            <Tag size={12} strokeWidth={2} aria-hidden="true" />
            <span className="truncate">{formatOfferBannerLabel(matchedOffer)}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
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
          <h3 className="mt-1.5 line-clamp-2 text-lg font-bold tracking-tight text-zinc-50 group-hover:text-zinc-200">
            <Link to={eventPath}>{event.title}</Link>
          </h3>
          <p className="mt-1.5 text-sm text-zinc-400">
            {event.venue_name}, <span className="font-medium text-zinc-200">{event.city}</span>
          </p>
        </div>

        <div className="mt-5 flex flex-col items-stretch justify-between gap-2.5 border-t border-zinc-800 pt-4 sm:flex-row sm:items-center">
          <div>
            <span className="block text-[11px] font-medium text-zinc-500">Starting Price</span>
            <span className="text-base font-bold tabular-nums text-zinc-50">{startingPrice}</span>
          </div>
          <Link
            to={bookingPath}
            className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors duration-200 ease-out hover:bg-rose-500 sm:w-auto sm:text-xs"
          >
            {ctaLabel}
          </Link>
        </div>
      </div>
    </motion.article>
  )
}
