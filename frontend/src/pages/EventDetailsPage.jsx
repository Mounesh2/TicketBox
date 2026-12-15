import { motion } from 'framer-motion'
import {
  Award,
  CalendarPlus,
  ChevronRight,
  ExternalLink,
  Flame,
  MapPin,
  MessageCircle,
  Music,
  Play,
  Share2,
  Sparkles,
  Tag,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { bookingsApi } from '../api/bookingsApi'
import { extractApiError } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import ErrorAlert from '../components/ErrorAlert'
import EventCard from '../components/EventCard'
import { prefersReducedMotion } from '../components/carousels/carouselUtils'
import EventMediaShowcase from '../components/events/EventMediaShowcase'
import { getSafePromoVideoUrl } from '../components/events/HoverVideoPreview'
import HypeButton from '../components/events/HypeButton'
import SaveEventButton from '../components/events/SaveEventButton'
import ScarcityBadge, { getEventScarcityInfo } from '../components/events/ScarcityBadge'
import SeatMapSelector from '../components/events/SeatMapSelector'
import TicketSelectionDrawer from '../components/events/TicketSelectionDrawer'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { buildGoogleCalendarUrl, downloadEventIcs } from '../utils/calendarExport'
import { formatEventDateTime, formatPaise, resolveEventPosterUrl } from '../utils/formatters'
import { findEventOffer } from '../utils/offers'
import {
  getYouTubeEmbedUrl,
  getYouTubeHeroBackgroundUrl,
  getYouTubeThumbnailUrl,
} from '../utils/youtube'

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `bk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function EventDetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8" aria-busy="true" aria-label="Loading event details">
      <div className="mb-6 h-4 w-56 animate-pulse rounded bg-zinc-800" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="h-80 w-full animate-pulse rounded-xl border border-zinc-800 bg-zinc-900" />
          <div className="h-48 w-full animate-pulse rounded-xl border border-zinc-800 bg-zinc-900" />
        </div>
        <div className="lg:col-span-4">
          <div className="h-96 w-full animate-pulse rounded-xl border border-zinc-800 bg-zinc-900" />
        </div>
      </div>
    </div>
  )
}

const BUZZ_ICON_MAP = {
  sparkles: Sparkles,
  music: Music,
  award: Award,
}

export default function EventDetailsPage() {
  const { slug, id } = useParams()
  const eventRef = slug || id
  const navigate = useNavigate()
  const location = useLocation()
  const { isAuthenticated } = useAuth()
  const { showToast } = useToast()

  const [event, setEvent] = useState(null)
  const [similarEvents, setSimilarEvents] = useState([])
  const [availableOffers, setAvailableOffers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedQuantities, setSelectedQuantities] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [bookingError, setBookingError] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState(() => makeIdempotencyKey())
  const [reportOpen, setReportOpen] = useState(false)
  const [reportReason, setReportReason] = useState('misleading')
  const [reportDetails, setReportDetails] = useState('')
  const [reportSubmitting, setReportSubmitting] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerReservation, setDrawerReservation] = useState(null)
  const [selectedSeatIds, setSelectedSeatIds] = useState([])
  const [selectedSeatsSnapshot, setSelectedSeatsSnapshot] = useState({
    seatIds: [],
    seats: [],
    totalAmountPaise: 0,
  })
  const [promoCode, setPromoCode] = useState('')
  const [promoResult, setPromoResult] = useState(null)
  const [promoLoading, setPromoLoading] = useState(false)
  const [promoError, setPromoError] = useState('')
  const heroVideoRef = useRef(null)
  const [reducedMotion] = useState(() => prefersReducedMotion())
  const [heroVideoMuted, setHeroVideoMuted] = useState(true)
  const [trailerModalOpen, setTrailerModalOpen] = useState(false)
  const [offersModalOpen, setOffersModalOpen] = useState(false)
  const [descriptionExpanded, setDescriptionExpanded] = useState(false)
  const [hypeOverride, setHypeOverride] = useState(null)

  const handleSelectedSeatIdsChange = useCallback((nextOrUpdater) => {
    setBookingError('')
    setPromoResult(null)
    setPromoError('')
    setIdempotencyKey(makeIdempotencyKey())
    setSelectedSeatIds((prev) =>
      typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : nextOrUpdater,
    )
  }, [])

  const handleSeatSnapshot = useCallback((snapshot) => {
    setSelectedSeatsSnapshot(snapshot)
  }, [])

  const loadEvent = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await eventsApi.getEventDetail(eventRef)
      setEvent(data)

      if (Array.isArray(data?.similar_events)) {
        setSimilarEvents(data.similar_events.filter((ev) => ev.id !== data.id).slice(0, 4))
      } else if (data?.category_slug) {
        try {
          const list = await eventsApi.getPublishedEvents({ category: data.category_slug })
          if (Array.isArray(list)) {
            setSimilarEvents(list.filter((ev) => ev.id !== data.id).slice(0, 4))
          }
        } catch {
          setSimilarEvents([])
        }
      } else {
        setSimilarEvents([])
      }

      if (data?.id && typeof eventsApi.getOffers === 'function') {
        eventsApi
          .getOffers({ event_id: data.id })
          .then((list) => setAvailableOffers(Array.isArray(list) ? list : []))
          .catch(() => setAvailableOffers([]))
      } else {
        setAvailableOffers([])
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load event details.'))
    } finally {
      setLoading(false)
    }
  }, [eventRef])

  useEffect(() => {
    setSelectedSeatIds([])
    setSelectedSeatsSnapshot({ seatIds: [], seats: [], totalAmountPaise: 0 })
    setDrawerReservation(null)
    loadEvent()
  }, [loadEvent])

  const isSeatedEvent = Boolean(
    event?.has_seat_map ||
      (Array.isArray(event?.seat_sections) && event.seat_sections.length > 0) ||
      (Array.isArray(event?.seating_layout?.sections) && event.seating_layout.sections.length > 0),
  )

  useEffect(() => {
    if (!loading && isSeatedEvent && location.hash === '#seat-selection-section') {
      const el = document.getElementById('seat-selection-section')
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }
  }, [loading, isSeatedEvent, location.hash])

  useEffect(() => {
    if (!trailerModalOpen && !offersModalOpen) return undefined
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setTrailerModalOpen(false)
        setOffersModalOpen(false)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [offersModalOpen, trailerModalOpen])

  const heroPromoVideoUrl = getSafePromoVideoUrl(event?.promo_video_url)

  useEffect(() => {
    const videoEl = heroVideoRef.current
    if (!videoEl || !heroPromoVideoUrl) return
    videoEl.muted = true
    const playPromise = videoEl.play?.()
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {})
    }
  }, [heroPromoVideoUrl])

  useEffect(() => {
    const videoEl = heroVideoRef.current
    if (videoEl) {
      videoEl.muted = heroVideoMuted
    }
  }, [heroVideoMuted])

  if (loading) {
    return <EventDetailSkeleton />
  }

  if (error || !event) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <ErrorAlert message={error || 'Event not found.'} onRetry={loadEvent} dark />
        <Link
          to="/events"
          className="inline-block rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-100 transition-colors duration-150 hover:bg-zinc-800"
        >
          Back to Explore Events
        </Link>
      </div>
    )
  }

  const posterUrl = resolveEventPosterUrl(event)
  const ticketTypes = event.ticket_types || []
  const totalAvailableTickets =
    typeof event.available_tickets_count === 'number'
      ? event.available_tickets_count
      : ticketTypes.reduce((sum, tt) => sum + (tt.available_quantity || 0), 0)

  const totalSelected = ticketTypes.reduce(
    (sum, tt) => sum + (selectedQuantities[tt.id] || 0),
    0,
  )
  const totalAmountPaise = ticketTypes.reduce(
    (sum, tt) => sum + (selectedQuantities[tt.id] || 0) * tt.price_paise,
    0,
  )
  const minPricePaise =
    typeof event.starting_price_paise === 'number'
      ? event.starting_price_paise
      : ticketTypes.length > 0
        ? Math.min(...ticketTypes.map((t) => t.price_paise))
        : null

  const adjustQty = (tt, delta) => {
    setBookingError('')
    setPromoResult(null)
    setPromoError('')
    setIdempotencyKey(makeIdempotencyKey())
    setSelectedQuantities((prev) => {
      const current = prev[tt.id] || 0
      const maxAllowed = Math.min(tt.max_per_booking, tt.available_quantity)
      const next = Math.max(0, Math.min(maxAllowed, current + delta))
      return { ...prev, [tt.id]: next }
    })
  }

  const handleApplyPromo = async (codeOverride) => {
    const rawCode = typeof codeOverride === 'string' ? codeOverride : promoCode
    const cleanCode = rawCode.trim().toUpperCase()
    if (!cleanCode || !event) return
    const subtotalForPromo = isSeatedEvent ? selectedSeatsSnapshot.totalAmountPaise : totalAmountPaise
    setPromoLoading(true)
    setPromoError('')
    try {
      const result = await bookingsApi.validatePromoCode({
        event_id: event.id,
        code: cleanCode,
        subtotal_paise: subtotalForPromo,
      })
      setPromoResult(result)
    } catch (err) {
      setPromoResult(null)
      setPromoError(extractApiError(err, 'Invalid or inapplicable promo code.'))
    } finally {
      setPromoLoading(false)
    }
  }

  const handleSelectOffer = (code) => {
    const clean = (code || '').trim().toUpperCase()
    setPromoCode(clean)
    setPromoResult(null)
    setPromoError('')
    const subtotalForPromo = isSeatedEvent ? selectedSeatsSnapshot.totalAmountPaise : totalAmountPaise
    if (clean && subtotalForPromo > 0) {
      handleApplyPromo(clean)
    }
  }

  const handleClearPromo = () => {
    setPromoCode('')
    setPromoResult(null)
    setPromoError('')
  }

  const scrollToBooking = () => {
    const targetId = isSeatedEvent ? 'seat-selection-section' : 'booking-panel'
    const el = document.getElementById(targetId)
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const handleReserveTickets = async (stayInDrawer = false) => {
    if (totalSelected === 0) return

    if (!isAuthenticated) {
      showToast({
        title: 'Sign in required',
        message: 'Please sign in to reserve tickets.',
        variant: 'info',
      })
      navigate('/customer/login', { state: { from: location } })
      return
    }

    const items = ticketTypes
      .filter((tt) => (selectedQuantities[tt.id] || 0) > 0)
      .map((tt) => ({
        ticket_type_id: tt.id,
        quantity: selectedQuantities[tt.id],
      }))

    setBookingError('')
    setSubmitting(true)
    const activePromoCode = promoResult?.code || promoCode.trim()
    try {
      const booking = await bookingsApi.createBooking(
        {
          event_id: event.id,
          items,
          idempotency_key: idempotencyKey,
          ...(activePromoCode ? { promo_code: activePromoCode } : {}),
        },
        idempotencyKey,
      )
      if (booking.status === 'CONFIRMED') {
        showToast({
          title: 'Booking confirmed!',
          message: `Booking ${booking.booking_reference} confirmed. Your QR tickets are ready!`,
          variant: 'success',
        })
      } else {
        showToast({
          title: 'Tickets reserved',
          message: `Reservation ${booking.booking_reference} created (hold expires in 15 mins).`,
          variant: 'success',
        })
      }
      if (stayInDrawer) {
        setDrawerReservation(booking)
      } else {
        navigate('/bookings')
      }
    } catch (err) {
      const message = extractApiError(err, 'Could not reserve tickets.')
      setBookingError(message)
      showToast({ title: 'Reservation failed', message, variant: 'danger' })
      loadEvent()
    } finally {
      setSubmitting(false)
    }
  }

  const handleReserveSeats = async ({ seatIds, stayInDrawer = false }) => {
    if (!seatIds?.length) return

    if (!isAuthenticated) {
      showToast({
        title: 'Sign in required',
        message: 'Please sign in to reserve seats.',
        variant: 'info',
      })
      navigate('/customer/login', { state: { from: location } })
      return
    }

    setBookingError('')
    setSubmitting(true)
    const activePromoCode = promoResult?.code || promoCode.trim()
    try {
      const booking = await bookingsApi.createBooking(
        {
          event_id: event.id,
          seat_ids: seatIds,
          idempotency_key: idempotencyKey,
          ...(activePromoCode ? { promo_code: activePromoCode } : {}),
        },
        idempotencyKey,
      )
      if (booking.status === 'CONFIRMED') {
        showToast({
          title: 'Seats confirmed!',
          message: `Booking ${booking.booking_reference} confirmed. Your QR tickets are ready!`,
          variant: 'success',
        })
      } else {
        showToast({
          title: 'Seats reserved for 10 minutes',
          message: `Reservation ${booking.booking_reference} created. Complete payment before timer expires.`,
          variant: 'success',
        })
      }
      if (stayInDrawer) {
        setDrawerReservation(booking)
      } else {
        navigate('/bookings')
      }
    } catch (err) {
      const message = extractApiError(err, 'Could not reserve selected seats.')
      setBookingError(message)
      setIdempotencyKey(makeIdempotencyKey())
      showToast({ title: 'Seat reservation failed', message, variant: 'danger' })
    } finally {
      setSubmitting(false)
    }
  }

  const safeWebsite =
    event.organizer_website && /^https?:\/\//i.test(event.organizer_website)
      ? event.organizer_website
      : ''

  const { isSoldOut } = getEventScarcityInfo(event)
  const safePromoVideoUrl = getSafePromoVideoUrl(event.promo_video_url)
  const youtubeEmbedUrl = getYouTubeEmbedUrl(event.youtube_video_url)
  const youtubeHeroBgUrl = getYouTubeHeroBackgroundUrl(event.youtube_video_url)
  const youtubeThumbUrl = getYouTubeThumbnailUrl(event.youtube_video_url)
  const ambientBackdropSrc = posterUrl || youtubeThumbUrl || ''
  const hasFullTrailer = Boolean(youtubeEmbedUrl || safePromoVideoUrl)
  const youtubeAutoplayUrl = youtubeEmbedUrl
    ? `${youtubeEmbedUrl}${youtubeEmbedUrl.includes('?') ? '&' : '?'}autoplay=1`
    : null
  const primaryOffer = findEventOffer(event, availableOffers) || availableOffers[0] || null
  const buzzHighlights = Array.isArray(event.buzz_highlights) ? event.buzz_highlights : []
  const liveHypeCount =
    hypeOverride && hypeOverride.eventId === event.id
      ? hypeOverride.hypeCount
      : Number(event.hype_count ?? 0)
  const rawDescription = event.description || ''
  const hasLongDescription = rawDescription.length > 220
  const fullVenueAddress = [event.venue_name, event.address, event.city, event.state, event.country]
    .filter(Boolean)
    .join(', ')
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullVenueAddress || event.venue_name || event.city || '')}`
  const shareUrl =
    typeof window !== 'undefined' ? window.location.href : `https://ticketbox.in/events/${event.slug || event.id}`
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `Check out ${event.title} on ${formatEventDateTime(event.start_datetime)} at ${event.venue_name}, ${event.city}! ${shareUrl}`,
  )}`
  const googleCalendarUrl = buildGoogleCalendarUrl({
    title: event.title,
    startDatetime: event.start_datetime,
    endDatetime: event.end_datetime,
    location: fullVenueAddress,
    description: event.description,
  })

  const handleCopyShareLink = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl)
      }
      showToast({
        title: 'Link copied',
        message: 'Event link copied to clipboard.',
        variant: 'success',
      })
    } catch {
      showToast({
        title: 'Share link ready',
        message: shareUrl,
        variant: 'info',
      })
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 pt-10 sm:px-6 lg:px-8">
      <nav aria-label="breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-zinc-500">
        <Link to="/" className="transition-colors duration-150 hover:text-zinc-100">
          Home
        </Link>
        <span>/</span>
        <Link to="/events" className="transition-colors duration-150 hover:text-zinc-100">
          Explore Events
        </Link>
        <span>/</span>
        <span className="truncate font-medium text-zinc-100">{event.title}</span>
      </nav>

      {/* Full-Width Cinema Hero with Ambient Blurred Backdrop */}
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="relative mb-8"
      >
        {ambientBackdropSrc && (
          <div
            data-testid="event-hero-ambient"
            aria-hidden="true"
            className="pointer-events-none absolute -inset-4 -z-10 overflow-hidden rounded-3xl"
          >
            <img
              src={ambientBackdropSrc}
              alt=""
              className="h-full w-full scale-110 object-cover opacity-20 blur-3xl"
            />
          </div>
        )}

        <div
          data-testid="event-hero-media-box"
          onClick={() => {
            if (safePromoVideoUrl && heroVideoRef.current) {
              const p = heroVideoRef.current.play?.()
              if (p && typeof p.catch === 'function') p.catch(() => {})
            }
            if (hasFullTrailer) {
              setTrailerModalOpen(true)
            }
          }}
          onTouchStart={() => {
            if (safePromoVideoUrl && heroVideoRef.current) {
              const p = heroVideoRef.current.play?.()
              if (p && typeof p.catch === 'function') p.catch(() => {})
            }
          }}
          className={`relative aspect-[9/16] min-h-[72vh] max-h-[85vh] w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 md:aspect-video md:min-h-0 md:max-h-[600px] ${
            hasFullTrailer ? 'cursor-pointer' : ''
          }`}
        >
          {safePromoVideoUrl ? (
            <video
              ref={heroVideoRef}
              data-testid="event-hero-promo-video"
              src={safePromoVideoUrl}
              poster={posterUrl || undefined}
              autoPlay
              muted={heroVideoMuted}
              loop
              playsInline
              preload="auto"
              className="h-full w-full object-cover object-[center_20%]"
            />
          ) : youtubeHeroBgUrl ? (
            <iframe
              data-testid="event-hero-youtube-autoplay"
              src={youtubeHeroBgUrl}
              title={`${event.title} hero video`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              className="pointer-events-none h-full w-full scale-[1.15] border-0"
            />
          ) : posterUrl ? (
            <img
              src={posterUrl}
              alt={`${event.title} poster`}
              className="tbx-ken-burns h-full w-full object-cover object-[center_20%]"
            />
          ) : (
            <div className="flex h-full w-full flex-col justify-end bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 p-6 sm:p-10">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-rose-500">
                {event.category_name || 'Live Event'}
              </p>
              <p className="mt-2 max-w-xl text-sm text-zinc-400">
                {event.venue_name} · {event.city}
              </p>
            </div>
          )}

          {/* Dark Bottom Vignette */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/35 to-zinc-950/20" />

          {/* Top-Left Category & Format Badges */}
          <div className="absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2 sm:left-6 sm:top-6">
            <span className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white">
              {event.category_name}
            </span>
            <ScarcityBadge event={event} />
            {isSeatedEvent && (
              <span className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white">
                Interactive Seat Selection
              </span>
            )}
            {event.is_online && (
              <span className="rounded-lg border border-zinc-700 bg-zinc-900/90 px-3 py-1 text-xs font-semibold text-zinc-100">
                Online Event
              </span>
            )}
          </div>

          {/* Bottom Controls: Mute Toggle (Left) & Watch Full Trailer (Right) */}
          <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-3 p-4 sm:p-6">
            <div>
              {safePromoVideoUrl && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setHeroVideoMuted((prev) => {
                      const nextMuted = !prev
                      if (heroVideoRef.current) {
                        heroVideoRef.current.muted = nextMuted
                        const p = heroVideoRef.current.play?.()
                        if (p && typeof p.catch === 'function') p.catch(() => {})
                      }
                      return nextMuted
                    })
                  }}
                  aria-label={heroVideoMuted ? 'Unmute event preview' : 'Mute event preview'}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-950/90 px-3.5 py-1.5 text-xs font-semibold text-zinc-100 backdrop-blur-md transition-colors hover:border-zinc-500"
                >
                  {heroVideoMuted ? (
                    <VolumeX size={14} strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Volume2 size={14} strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{heroVideoMuted ? 'Muted' : 'Sound On'}</span>
                </button>
              )}
            </div>

            {hasFullTrailer && (
              <button
                type="button"
                data-testid="watch-full-trailer-btn"
                onClick={(e) => {
                  e.stopPropagation()
                  setTrailerModalOpen(true)
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-zinc-700 bg-zinc-950/90 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:border-rose-500 hover:bg-rose-600"
              >
                <Play size={13} fill="currentColor" strokeWidth={1.75} aria-hidden="true" />
                <span>Watch Full Trailer</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Main Event Column */}
        <div className="space-y-8 lg:col-span-8">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.05, ease: 'easeOut' }}
            className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 sm:p-8"
          >
            {/* Title & Clean Icon Actions (No Duplicate Book Tickets Button) */}
            <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
                  {event.title}
                </h1>
                <p className="mt-1.5 text-sm text-zinc-400">
                  {event.venue_name} · {event.city}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SaveEventButton event={event} showLabel />
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  aria-label="Share event · Copy link"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950/90 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white"
                >
                  <Share2 size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>Share</span>
                </button>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Share on WhatsApp"
                  className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-emerald-800/60 bg-emerald-950/60 text-emerald-300 transition-colors hover:bg-emerald-900/60"
                >
                  <MessageCircle size={15} strokeWidth={1.75} aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Hype Social Proof & Clickable Offers Strip */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/80 px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <HypeButton
                  event={event}
                  variant="pill"
                  onHypeChange={({ hype_count }) =>
                    setHypeOverride({ eventId: event.id, hypeCount: hype_count })
                  }
                />
                <span
                  data-testid="detail-hype-summary"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-zinc-300"
                >
                  <Flame size={14} strokeWidth={2} className="fill-rose-500 text-rose-500" aria-hidden="true" />
                  {liveHypeCount.toLocaleString('en-IN')} fans are hyped!
                </span>
              </div>

              {primaryOffer && (
                <button
                  type="button"
                  data-testid="detail-offers-trigger"
                  onClick={() => setOffersModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-600/15 px-3 py-1.5 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-600/25 hover:text-rose-200"
                >
                  <Tag size={13} strokeWidth={2} aria-hidden="true" />
                  <span>
                    Get {primaryOffer.discount_summary || primaryOffer.title} · View offers
                  </span>
                  <ChevronRight size={13} strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </div>

            {/* 2x2 Glass-Zinc Structured Specification Grid */}
            <div
              data-testid="event-spec-grid"
              className="grid grid-cols-1 gap-5 rounded-xl border border-zinc-800/80 bg-zinc-900/70 p-5 text-sm backdrop-blur-md sm:grid-cols-2"
            >
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Date &amp; Time
                </div>
                <div className="mt-1 font-semibold tabular-nums text-zinc-50">
                  {formatEventDateTime(event.start_datetime)}
                </div>
                <div className="text-xs tabular-nums text-zinc-400">
                  Ends: {formatEventDateTime(event.end_datetime)}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadEventIcs({
                        title: event.title,
                        startDatetime: event.start_datetime,
                        endDatetime: event.end_datetime,
                        location: fullVenueAddress,
                        description: event.description,
                        filename: `${event.slug || `event-${event.id}`}.ics`,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-800"
                  >
                    <CalendarPlus size={13} strokeWidth={1.75} aria-hidden="true" />
                    <span>Add to Calendar</span>
                  </button>
                  <a
                    href={googleCalendarUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-100"
                  >
                    <span>Google Calendar</span>
                    <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Venue &amp; Location
                </div>
                <div className="mt-1 font-semibold text-zinc-50">{event.venue_name}</div>
                <div className="text-xs text-zinc-400">
                  {[event.address, event.city, event.state, event.country]
                    .filter(Boolean)
                    .join(', ')}
                </div>
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-800"
                >
                  <MapPin size={13} strokeWidth={1.75} aria-hidden="true" />
                  <span>Open in Google Maps</span>
                  <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
                </a>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Capacity &amp; Availability
                </div>
                <div className="mt-1 font-semibold tabular-nums text-zinc-50">
                  {totalAvailableTickets > 0
                    ? `${totalAvailableTickets} passes remaining`
                    : 'Check tier availability'}
                </div>
                <div className="text-xs tabular-nums text-zinc-400">
                  Total capacity: {event.capacity} seats
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Entry Format
                </div>
                <div className="mt-1 font-semibold text-zinc-50">
                  {isSeatedEvent
                    ? 'Reserved Venue Seating'
                    : event.is_online
                      ? 'Online / Virtual Access'
                      : 'General Admission'}
                </div>
                <div className="text-xs text-zinc-400">Instant QR &amp; PDF ticket delivery</div>
              </div>
            </div>

            {/* Event Description (Collapsible when long) */}
            <div className="mt-7">
              <h2 className="text-lg font-bold tracking-tight text-zinc-50">About This Event</h2>
              <p
                data-testid="event-description-text"
                className={`mt-2.5 whitespace-pre-line text-sm leading-relaxed text-zinc-400 sm:text-base ${
                  hasLongDescription && !descriptionExpanded ? 'line-clamp-3' : ''
                }`}
              >
                {rawDescription}
              </p>
              {hasLongDescription && (
                <button
                  type="button"
                  data-testid="description-toggle-btn"
                  onClick={() => setDescriptionExpanded((prev) => !prev)}
                  className="mt-2 text-xs font-semibold text-rose-500 transition-colors hover:text-rose-400"
                >
                  {descriptionExpanded ? 'View less' : 'View more'}
                </button>
              )}
            </div>

            {/* Horizontal Buzz Around This Event Highlight Cards */}
            {buzzHighlights.length > 0 && (
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.1, ease: 'easeOut' }}
                data-testid="event-buzz-section"
                className="mt-7"
              >
                <h2 className="text-lg font-bold tracking-tight text-zinc-50">
                  Buzz around this event
                </h2>
                <div className="tbx-no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible">
                  {buzzHighlights.map((item, idx) => {
                    const IconComp =
                      BUZZ_ICON_MAP[(item.icon || '').toLowerCase()] || Sparkles
                    return (
                      <div
                        key={`${item.title}-${idx}`}
                        className="min-w-[230px] shrink-0 rounded-xl border border-zinc-800 bg-zinc-950 p-4 sm:min-w-0"
                      >
                        <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-600/15 text-rose-400">
                          <IconComp size={16} strokeWidth={1.75} aria-hidden="true" />
                        </div>
                        <h3 className="mt-2.5 text-sm font-bold text-zinc-100">{item.title}</h3>
                        {item.subtitle && (
                          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </motion.div>
            )}

            {/* Deduplicated Asymmetric Bento Photo Gallery */}
            <EventMediaShowcase
              eventTitle={event.title}
              posterUrl={posterUrl}
              galleryImages={event.gallery_images}
            />

            {/* Organizer Information Card */}
            <div className="mt-8 rounded-xl border border-zinc-800 bg-zinc-950 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Organized By
                  </div>
                  <h3 className="mt-0.5 text-base font-bold text-zinc-50">
                    {event.organizer_name}
                  </h3>
                </div>
                {event.organizer_verified && (
                  <span className="rounded-lg border border-emerald-800/60 bg-emerald-950/60 px-3 py-1 text-xs font-semibold text-emerald-300">
                    Verified Organizer
                  </span>
                )}
              </div>
              {event.organizer_description && (
                <p className="mt-2 text-sm text-zinc-400">{event.organizer_description}</p>
              )}
              {safeWebsite && (
                <a
                  href={safeWebsite}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block text-xs font-semibold text-rose-500 hover:text-rose-400 hover:underline"
                >
                  Visit Organizer Website →
                </a>
              )}
            </div>

            {/* Terms, Entry Guidelines & Cancellation Policy */}
            <div
              id="terms-and-policy"
              className="mt-6 rounded-xl border border-zinc-800 bg-zinc-950 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold uppercase tracking-wide text-zinc-50">
                  Terms, Entry Guidelines &amp; Cancellation Policy
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      navigate('/customer/login', { state: { from: location } })
                      return
                    }
                    setReportOpen(true)
                  }}
                  className="text-xs font-semibold text-zinc-400 underline-offset-2 transition-colors duration-150 hover:text-rose-500 hover:underline"
                >
                  Report Event
                </button>
              </div>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-zinc-400">
                <li>
                  Each booking issues unique, non-transferable QR electronic tickets verified at venue
                  check-in gates.
                </li>
                <li>
                  Pending reservations hold inventory for{' '}
                  {isSeatedEvent ? '10 minutes' : '15 minutes'} prior to Razorpay payment
                  completion.
                </li>
                <li>
                  Confirmed bookings are eligible for admin-reviewed cancellation requests prior to
                  gate check-in. Applicable platform fees &amp; GST are calculated server-side at
                  checkout.
                </li>
              </ul>
            </div>
          </motion.div>

          {isSeatedEvent && (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.15, ease: 'easeOut' }}
              id="seat-selection-section"
              className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 sm:p-8"
            >
              <h2 className="mb-1 text-xl font-bold tracking-tight text-zinc-50">
                Select Your Seats
              </h2>
              <p className="mb-5 text-xs text-zinc-400">
                Choose seats from the interactive venue layout below. Selected seats are held for 10 minutes.
              </p>
              <SeatMapSelector
                eventId={event.id}
                selectedIds={selectedSeatIds}
                onSelectedIdsChange={handleSelectedSeatIdsChange}
                onSelectionSnapshot={handleSeatSnapshot}
                onContinueBooking={handleReserveSeats}
                submitting={submitting}
                bookingError={bookingError}
              />
            </motion.div>
          )}
        </div>

        {/* Sticky Ticket Booking Sidebar */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1, ease: 'easeOut' }}
          id="booking-panel"
          className="lg:col-span-4"
        >
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 lg:sticky lg:top-24">
            <h2 className="mb-4 text-lg font-bold tracking-tight text-zinc-50">
              {isSeatedEvent ? 'Ticket Categories & Pricing' : 'Tickets'}
            </h2>

            {!isSeatedEvent && <ErrorAlert message={bookingError} dark />}

            {ticketTypes.length === 0 ? (
              <p className="text-sm text-zinc-400">
                No ticket categories are currently on sale for this event.
              </p>
            ) : isSeatedEvent ? (
              <div className="space-y-3">
                {ticketTypes.map((tt) => (
                  <div key={tt.id} className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-zinc-50">{tt.name}</div>
                        <div className="mt-0.5 text-xs tabular-nums text-zinc-400">
                          {tt.available_quantity} seats left
                        </div>
                      </div>
                      <span className="font-bold tabular-nums text-rose-500">
                        {formatPaise(tt.price_paise, tt.currency)}
                      </span>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={scrollToBooking}
                  className="w-full rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-rose-500"
                >
                  Choose Seats on Map
                </button>
                <p className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-400">
                  Use the interactive seat map to pick your exact row and seat numbers before continuing to payment.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {ticketTypes.map((tt) => {
                  const qty = selectedQuantities[tt.id] || 0
                  const soldOut = tt.available_quantity === 0
                  return (
                    <div key={tt.id} className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-zinc-50">{tt.name}</div>
                          {tt.description && (
                            <p className="mt-0.5 text-xs text-zinc-400">{tt.description}</p>
                          )}
                        </div>
                        <span className="font-bold tabular-nums text-rose-500">
                          {formatPaise(tt.price_paise, tt.currency)}
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-xs tabular-nums text-zinc-400">
                          {soldOut ? 'Sold out' : `${tt.available_quantity} left`}
                        </span>
                        <div
                          role="group"
                          aria-label={`Quantity for ${tt.name}`}
                          className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-900"
                        >
                          <button
                            type="button"
                            disabled={qty === 0 || soldOut || submitting}
                            onClick={() => adjustQty(tt, -1)}
                            className="px-3 py-1 text-sm font-semibold text-zinc-200 transition-colors duration-150 hover:bg-zinc-800 disabled:opacity-40"
                          >
                            -
                          </button>
                          <span className="border-x border-zinc-800 px-3 py-1 text-sm font-semibold tabular-nums text-zinc-50">
                            {qty}
                          </span>
                          <button
                            type="button"
                            disabled={
                              submitting ||
                              soldOut ||
                              qty >= Math.min(tt.max_per_booking, tt.available_quantity)
                            }
                            onClick={() => adjustQty(tt, 1)}
                            className="px-3 py-1 text-sm font-semibold text-zinc-200 transition-colors duration-150 hover:bg-zinc-800 disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}

                <div className="border-t border-zinc-800 pt-4">
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span className="text-zinc-400">Selected Tickets</span>
                    <strong className="tabular-nums text-zinc-50">{totalSelected}</strong>
                  </div>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span className="text-zinc-400">Ticket Subtotal</span>
                    <span className="font-semibold tabular-nums text-zinc-50">
                      {formatPaise(totalAmountPaise)}
                    </span>
                  </div>
                  <div className="mb-2 flex justify-between text-xs text-zinc-500">
                    <span>Booking Fees &amp; Taxes</span>
                    <span>Applied server-side at checkout</span>
                  </div>
                  <div className="mb-4 flex justify-between text-base">
                    <span className="text-zinc-300">Estimated Total</span>
                    <strong className="text-lg font-bold tabular-nums text-rose-500">
                      {formatPaise(totalAmountPaise)}
                    </strong>
                  </div>
                  <button
                    type="button"
                    disabled={totalSelected === 0 || submitting}
                    onClick={() => handleReserveTickets(false)}
                    className="w-full rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? 'Reserving Tickets...' : 'Reserve Tickets'}
                  </button>
                  <p className="mt-3 text-center text-xs text-zinc-500">
                    Reservations hold inventory for 15 minutes so you can complete payment with Razorpay.
                  </p>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* More Events Like This (Similar Vibe) */}
      {similarEvents.length > 0 && (
        <section
          data-testid="more-events-like-this"
          className="mt-14 border-t border-zinc-800 pt-10"
        >
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-50">
              More Events Like This <span className="sr-only">Similar Events</span>
            </h2>
            <Link
              to={event.category_slug ? `/events?category=${encodeURIComponent(event.category_slug)}` : '/events'}
              className="text-sm font-semibold text-rose-500 transition-colors duration-150 hover:text-rose-400"
            >
              View more events →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {similarEvents.map((sim) => (
              <EventCard key={sim.id} event={sim} />
            ))}
          </div>
        </section>
      )}

      {reportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-event-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="report-event-title" className="text-lg font-bold text-zinc-50">
                  Report Event
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">{event.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-lg px-2 py-1 text-sm font-semibold text-zinc-400 transition-colors duration-150 hover:bg-zinc-800 hover:text-zinc-100"
              >
                Close
              </button>
            </div>

            <form
              className="mt-4 space-y-4"
              onSubmit={async (e) => {
                e.preventDefault()
                setReportSubmitting(true)
                try {
                  await eventsApi.reportEvent(event.id, {
                    reason: reportReason,
                    details: reportDetails.trim(),
                  })
                  showToast({
                    title: 'Report submitted',
                    message: 'Our moderation team will review this listing.',
                    variant: 'success',
                  })
                  setReportOpen(false)
                  setReportDetails('')
                } catch (err) {
                  showToast({
                    title: 'Report failed',
                    message: extractApiError(err, 'Could not submit report.'),
                    variant: 'danger',
                  })
                } finally {
                  setReportSubmitting(false)
                }
              }}
            >
              <div>
                <label htmlFor="report-reason" className="block text-xs font-medium text-zinc-300">
                  Reason
                </label>
                <select
                  id="report-reason"
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-50 focus:border-rose-600 focus:outline-none"
                >
                  <option value="misleading">Misleading Information</option>
                  <option value="scam">Suspected Fraud or Scam</option>
                  <option value="inappropriate">Inappropriate Content</option>
                  <option value="cancelled_unlisted">Event Cancelled or Rescheduled</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label htmlFor="report-details" className="block text-xs font-medium text-zinc-300">
                  Additional Details
                </label>
                <textarea
                  id="report-details"
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Share why this event should be reviewed..."
                  className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-300 transition-colors duration-150 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reportSubmitting}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-rose-500 disabled:opacity-60"
                >
                  {reportSubmitting ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Sticky Mobile/Tablet Offer + Book Tickets Bottom Dock */}
      <div
        data-testid="sticky-booking-bar"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800 bg-zinc-950/95 backdrop-blur-xl lg:hidden"
      >
        {primaryOffer && (
          <div className="border-b border-rose-500/25 bg-rose-600/15 px-4 py-1.5 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-rose-200">
                <Tag size={12} strokeWidth={2} className="text-rose-400" aria-hidden="true" />
                <span>
                  Offer: {primaryOffer.discount_summary || primaryOffer.title} · Code{' '}
                  <strong className="font-mono text-white">{primaryOffer.code}</strong>
                </span>
              </span>
              <button
                type="button"
                onClick={() => setOffersModalOpen(true)}
                className="shrink-0 font-semibold text-rose-300 hover:text-white"
              >
                View offers &gt;
              </button>
            </div>
          </div>
        )}

        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-zinc-400">{event.title}</div>
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold tabular-nums text-zinc-50">
              {isSeatedEvent && selectedSeatIds.length > 0 ? (
                <span>
                  {selectedSeatIds.length} {selectedSeatIds.length === 1 ? 'seat' : 'seats'} selected ·{' '}
                  {formatPaise(selectedSeatsSnapshot.totalAmountPaise)}
                </span>
              ) : !isSeatedEvent && totalSelected > 0 ? (
                <span>
                  {totalSelected} selected · {formatPaise(totalAmountPaise)}
                </span>
              ) : typeof minPricePaise === 'number' ? (
                <span>{minPricePaise === 0 ? 'Free Entry' : `From ${formatPaise(minPricePaise)}`}</span>
              ) : (
                <span>Tickets Available</span>
              )}
              <ScarcityBadge event={event} />
            </div>
          </div>

          <button
            type="button"
            disabled={isSoldOut}
            onClick={() => {
              setBookingError('')
              setDrawerOpen(true)
            }}
            className="min-h-[44px] shrink-0 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-rose-500 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
          >
            {isSoldOut ? 'Sold Out' : isSeatedEvent ? 'Book Tickets' : 'Select Tickets'}
          </button>
        </div>
      </div>

      {/* Cinema Modal for Watch Full Trailer (Portrait Fullscreen on Phone, 16:9 Landscape on Desktop) */}
      {trailerModalOpen && hasFullTrailer && (
        <div
          data-testid="trailer-cinema-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`${event.title} trailer`}
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black p-0 backdrop-blur-sm md:bg-black/90 md:p-6"
        >
          <button
            type="button"
            aria-label="Close trailer backdrop"
            onClick={() => setTrailerModalOpen(false)}
            className="absolute inset-0 cursor-default"
            tabIndex={-1}
          />
          <div className="relative z-10 flex h-full w-full flex-col justify-center md:h-auto md:max-w-5xl">
            <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent p-4 text-sm text-zinc-200 md:static md:mb-3 md:bg-none md:p-0">
              <span className="truncate font-semibold">{event.title} · Official Trailer</span>
              <button
                type="button"
                onClick={() => setTrailerModalOpen(false)}
                aria-label="Close trailer modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900/90 text-zinc-100 hover:bg-zinc-800 md:h-9 md:w-9 md:rounded-lg"
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <div className="h-[100dvh] w-full overflow-hidden bg-black md:aspect-video md:h-auto md:rounded-2xl md:border md:border-zinc-800 md:bg-zinc-950">
              {youtubeEmbedUrl ? (
                <iframe
                  src={youtubeAutoplayUrl || youtubeEmbedUrl}
                  title={`${event.title} full trailer`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              ) : (
                <video
                  src={safePromoVideoUrl}
                  poster={posterUrl || undefined}
                  controls
                  autoPlay
                  playsInline
                  className="h-full w-full object-cover md:object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Available Offers Modal */}
      {offersModalOpen && (
        <div
          data-testid="offers-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Available offers and promo codes"
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold tracking-tight text-zinc-50">Available Offers</h3>
              <button
                type="button"
                onClick={() => setOffersModalOpen(false)}
                aria-label="Close offers modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800"
              >
                <X size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {availableOffers.map((offer) => (
                <div
                  key={offer.id || offer.code}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-rose-600/20 px-2 py-0.5 font-mono text-xs font-bold text-rose-400">
                      {offer.code}
                    </span>
                    <span className="text-xs font-semibold text-zinc-300">
                      {offer.discount_summary || offer.title}
                    </span>
                  </div>
                  {offer.description && (
                    <p className="mt-2 text-xs text-zinc-400">{offer.description}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectOffer(offer.code)
                      setOffersModalOpen(false)
                      setDrawerOpen(true)
                    }}
                    className="mt-3 w-full rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
                  >
                    Apply {offer.code}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Ticket Selection Drawer */}
      <TicketSelectionDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        event={event}
        ticketTypes={ticketTypes}
        selectedQuantities={selectedQuantities}
        onAdjustQty={adjustQty}
        totalSelected={totalSelected}
        totalAmountPaise={totalAmountPaise}
        selectedSeatIds={selectedSeatIds}
        selectedSeats={selectedSeatsSnapshot.seats}
        selectedSeatsTotalPaise={selectedSeatsSnapshot.totalAmountPaise}
        onSelectedSeatIdsChange={handleSelectedSeatIdsChange}
        onSeatSelectionSnapshot={handleSeatSnapshot}
        onReserveSeats={() => handleReserveSeats({ seatIds: selectedSeatIds, stayInDrawer: true })}
        submitting={submitting}
        bookingError={bookingError}
        reservedBooking={drawerReservation}
        onReserve={() => handleReserveTickets(true)}
        onGoToBookings={() => {
          setDrawerOpen(false)
          navigate('/bookings')
        }}
        onJumpToSeatMap={scrollToBooking}
        availableOffers={availableOffers}
        onSelectOffer={handleSelectOffer}
        promoCode={promoCode}
        promoResult={promoResult}
        promoLoading={promoLoading}
        promoError={promoError}
        onPromoCodeChange={(val) => {
          setPromoCode(val)
          setPromoError('')
        }}
        onApplyPromo={handleApplyPromo}
        onClearPromo={handleClearPromo}
      />
    </div>
  )
}
