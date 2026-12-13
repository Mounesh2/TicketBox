import { motion } from 'framer-motion'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { extractApiError } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import CategoryGrid from '../components/CategoryGrid'
import HeroFeaturedCarousel from '../components/carousels/HeroFeaturedCarousel'
import TrendingEventsCarousel from '../components/carousels/TrendingEventsCarousel'
import { prefersReducedMotion } from '../components/carousels/carouselUtils'
import EventCard from '../components/EventCard'
import CuratedCollectionsBento from '../components/events/CuratedCollectionsBento'
import OffersStrip from '../components/events/OffersStrip'
import HeroSection from '../components/HeroSection'
import HowItWorks from '../components/HowItWorks'
import NewsletterSection from '../components/NewsletterSection'
import OrganizerCtaBand from '../components/OrganizerCtaBand'
import KineticMarquee from '../components/motion/KineticMarquee'
import ParallaxSectionBand from '../components/motion/ParallaxSectionBand'
import RevealOnScroll from '../components/motion/RevealOnScroll'
import WhyTicketBox from '../components/WhyTicketBox'
import { getCategoryTheme } from '../utils/categoryVisuals'
import { buildMoodChipQueryParams } from '../utils/quickFilters'
import { useOptionalAuth } from '../context/AuthContext'

const DEFAULT_CITIES = ['Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Mumbai', 'Pune']

export default function HomePage() {
  const navigate = useNavigate()
  const auth = useOptionalAuth()
  const userCity = auth?.user?.city || ''
  const [events, setEvents] = useState([])
  const [categories, setCategories] = useState([])
  const [offers, setOffers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [city, setCity] = useState('')
  const [nearYouCityOverride, setNearYouCityOverride] = useState('')
  const [date, setDate] = useState('')
  const [reducedMotion] = useState(() => prefersReducedMotion())
  const canAnimateInView = !reducedMotion && typeof IntersectionObserver !== 'undefined'

  const loadHomeData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const offersPromise =
        typeof eventsApi.getOffers === 'function'
          ? eventsApi.getOffers().catch(() => [])
          : Promise.resolve([])
      const [eventsData, categoriesData, offersData] = await Promise.all([
        eventsApi.getPublishedEvents(),
        eventsApi.getCategories(),
        offersPromise,
      ])
      setEvents(Array.isArray(eventsData) ? eventsData : [])
      setCategories(Array.isArray(categoriesData) ? categoriesData : [])
      setOffers(Array.isArray(offersData) ? offersData : [])
    } catch (err) {
      setError(extractApiError(err, 'Unable to load upcoming events right now.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadHomeData()
  }, [loadHomeData])

  const handleHeroSearch = (e) => {
    e.preventDefault()
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (city.trim()) params.set('city', city.trim())
    if (date) params.set('date', date)
    const qs = params.toString()
    navigate(qs ? `/events?${qs}` : '/events')
  }

  const handleMoodChipSelect = (chipId) => {
    const params = buildMoodChipQueryParams(chipId, {
      search: search.trim(),
      city: city.trim(),
    })
    const qs = params.toString()
    navigate(qs ? `/events?${qs}` : '/events')
  }

  const cityOptions = Array.from(
    new Set([
      ...events.map((ev) => ev.city).filter(Boolean),
      ...DEFAULT_CITIES,
    ]),
  ).sort()

  const featuredSlides =
    events.length === 4 ? events.slice(0, 3) : events.slice(0, 5)
  const trendingEvents =
    events.length > 4
      ? events.slice(1, 6)
      : events.length > 3
        ? events.slice(1, 3)
        : events.length > 1
          ? events.slice(1)
          : []
  const upcomingStartIdx = events.length > 4 ? 4 : 3
  const upcomingEvents = events.length > 3 ? events.slice(upcomingStartIdx, upcomingStartIdx + 6) : []

  const activeNearYouCity = nearYouCityOverride || city || userCity || 'Bengaluru'

  const nearYouEvents = activeNearYouCity
    ? events
        .filter((ev) => (ev.city || '').toLowerCase() === activeNearYouCity.toLowerCase())
        .slice(0, 3)
    : []

  const groupedUpcoming = upcomingEvents.reduce((acc, ev) => {
    const key = ev.category_slug || ev.category_name || 'music'
    const existing = acc.find((group) => group.key === key)
    if (existing) {
      existing.items.push(ev)
    } else {
      acc.push({
        key,
        name: ev.category_name || 'Featured Lineup',
        theme: getCategoryTheme(key),
        items: [ev],
      })
    }
    return acc
  }, [])

  return (
    <div className="bg-zinc-950 text-zinc-50">
      {/* 1. FEATURED HERO CAROUSEL */}
      <HeroFeaturedCarousel
        events={featuredSlides}
        offers={offers}
        loading={loading}
        error={error}
        onRetry={loadHomeData}
      />

      {/* 2. COMPACT COMMAND SEARCH DOCK */}
      <HeroSection
        search={search}
        onSearchChange={setSearch}
        city={city}
        onCityChange={(nextCity) => {
          setCity(nextCity)
          if (nextCity) setNearYouCityOverride(nextCity)
        }}
        date={date}
        onDateChange={setDate}
        cityOptions={cityOptions}
        onSubmit={handleHeroSearch}
        onMoodChipSelect={handleMoodChipSelect}
      />

      {/* 3. KINETIC CATEGORY MARQUEE */}
      <KineticMarquee />

      {/* 4. CATEGORY CAROUSEL */}
      <ParallaxSectionBand testId="categories-stage-band" bandBg="bg-zinc-950">
        <RevealOnScroll>
          <CategoryGrid categories={categories} events={events} dark />
        </RevealOnScroll>
      </ParallaxSectionBand>

      {/* 4B. BENTO CURATED COLLECTIONS */}
      <RevealOnScroll>
        <CuratedCollectionsBento />
      </RevealOnScroll>

      {/* 5. TRENDING EVENTS (RANKED TOP-5) */}
      {!loading && !error && trendingEvents.length > 0 && (
        <TrendingEventsCarousel events={trendingEvents} offers={offers} />
      )}

      {/* 5B. INTERACTIVE DEALS & OFFERS STRIP */}
      {!loading && !error && offers.length > 0 && <OffersStrip offers={offers} />}

      {/* 6. EVENTS NEAR YOU */}
      {!loading && !error && events.length > 0 && (
        <section className="border-t border-zinc-800 bg-zinc-950 py-14 text-zinc-50">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <motion.div
              initial={canAnimateInView ? { opacity: 0, y: 12 } : false}
              whileInView={canAnimateInView ? { opacity: 1, y: 0 } : undefined}
              viewport={canAnimateInView ? { once: true, amount: 0.15 } : undefined}
              transition={{ duration: 0.25 }}
              className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800 pb-4"
            >
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
                  Events Near You
                </h2>
                <p className="mt-1 text-xs font-medium text-zinc-400">
                  Showing events in {activeNearYouCity}
                </p>
              </div>

              <div className="tbx-no-scrollbar flex max-w-full flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap">
                {DEFAULT_CITIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNearYouCityOverride(c)}
                    className={`min-h-[38px] shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors duration-200 ${
                      activeNearYouCity.toLowerCase() === c.toLowerCase()
                        ? 'bg-rose-600 text-white'
                        : 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-50'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </motion.div>

            {nearYouEvents.length > 0 ? (
              <div
                data-testid="events-near-you-grid"
                className="grid grid-cols-1 gap-6 min-[540px]:grid-cols-2 sm:gap-7 lg:grid-cols-3"
              >
                {nearYouEvents.map((event) => (
                  <EventCard
                    key={event.id}
                    event={event}
                    offers={offers}
                    variant="poster"
                    ctaLabel="Book Now"
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-6">
                <p className="text-sm text-zinc-400">
                  No upcoming events currently listed for {activeNearYouCity}. Browse all cities or check back soon.
                </p>
                <Link
                  to="/events"
                  className="inline-flex min-h-[40px] items-center rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
                >
                  Explore All Cities
                </Link>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 7. UPCOMING EVENTS BY CATEGORY */}
      {!loading && !error && groupedUpcoming.length > 0 && (
        <div data-testid="upcoming-agenda-sections">
          {groupedUpcoming.map((group) => (
            <ParallaxSectionBand
              key={group.key}
              imageSrc={group.theme.image}
              bandBg={group.theme.bandBg}
              imageOpacity="opacity-15"
            >
              <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
                <motion.div
                  initial={canAnimateInView ? { opacity: 0, y: 12 } : false}
                  whileInView={canAnimateInView ? { opacity: 1, y: 0 } : undefined}
                  viewport={canAnimateInView ? { once: true, amount: 0.15 } : undefined}
                  transition={{ duration: 0.25 }}
                  className="mb-8 flex flex-wrap items-end justify-between gap-3 border-b border-zinc-800 pb-4"
                >
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
                    Upcoming Events · {group.name}
                  </h2>
                  <Link
                    to={`/events?category=${encodeURIComponent(group.key)}`}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-800"
                  >
                    Explore {group.name} →
                  </Link>
                </motion.div>

                <div className="grid grid-cols-1 gap-6 min-[540px]:grid-cols-2 sm:gap-7 lg:grid-cols-3">
                  {group.items.map((event, idx) => (
                    <RevealOnScroll key={event.id} delayMs={(idx % 3) * 60}>
                      <EventCard
                        event={event}
                        offers={offers}
                        variant="poster"
                        ctaLabel="Book Tickets"
                      />
                    </RevealOnScroll>
                  ))}
                </div>
              </div>
            </ParallaxSectionBand>
          ))}
        </div>
      )}

      {/* 8. WHY CHOOSE TICKETBOX? */}
      <RevealOnScroll>
        <WhyTicketBox />
      </RevealOnScroll>

      {/* 9. HOW IT WORKS */}
      <RevealOnScroll>
        <HowItWorks />
      </RevealOnScroll>

      {/* 10. ORGANIZER REGISTRATION CTA */}
      <RevealOnScroll>
        <OrganizerCtaBand />
      </RevealOnScroll>

      {/* 11. NEWSLETTER SUBSCRIPTION */}
      <RevealOnScroll>
        <NewsletterSection />
      </RevealOnScroll>
    </div>
  )
}
