import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { extractApiError } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import EmptyState from '../components/EmptyState'
import ErrorAlert from '../components/ErrorAlert'
import EventCard from '../components/EventCard'
import EventCardSkeleton from '../components/EventCardSkeleton'
import PaginationBar from '../components/PaginationBar'
import {
  buildMoodChipQueryParams,
  getActiveMoodChipId,
  MOOD_TIME_CHIPS,
} from '../utils/quickFilters'

const PAGE_SIZE = 6

const SORT_OPTIONS = [
  { value: 'upcoming', label: 'Upcoming First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
]

function getComparablePrice(event, fallbackValue) {
  if (typeof event.starting_price_paise === 'number') return event.starting_price_paise
  if (Array.isArray(event.ticket_types) && event.ticket_types.length > 0) {
    return Math.min(...event.ticket_types.map((t) => t.price_paise))
  }
  return fallbackValue
}

export default function EventListingPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [events, setEvents] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const category = searchParams.get('category') || ''
  const city = searchParams.get('city') || ''
  const date = searchParams.get('date') || ''
  const dateFrom = searchParams.get('date_from') || ''
  const dateTo = searchParams.get('date_to') || ''
  const maxPricePaise = searchParams.get('max_price_paise') || ''
  const isFree = searchParams.get('is_free') || ''
  const search = searchParams.get('search') || ''
  const sort = searchParams.get('sort') || 'upcoming'
  const rawPage = Number.parseInt(searchParams.get('page') || '1', 10)
  const requestedPage = Number.isNaN(rawPage) || rawPage < 1 ? 1 : rawPage

  const [cityInput, setCityInput] = useState(city)
  const [searchInput, setSearchInput] = useState(search)

  useEffect(() => {
    setCityInput(city)
    setSearchInput(search)
  }, [city, search])

  useEffect(() => {
    eventsApi.getCategories().then(setCategories).catch(() => {})
  }, [])

  const loadEvents = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await eventsApi.getPublishedEvents({
        category,
        city,
        date,
        date_from: dateFrom,
        date_to: dateTo,
        max_price_paise: maxPricePaise,
        is_free: isFree,
        search,
        sort,
      })
      setEvents(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(extractApiError(err, 'Unable to load events.'))
    } finally {
      setLoading(false)
    }
  }, [category, city, date, dateFrom, dateTo, maxPricePaise, isFree, search, sort])

  useEffect(() => {
    loadEvents()
  }, [loadEvents])

  const updateFilter = (key, value) => {
    const next = new URLSearchParams(searchParams)
    if (value) {
      next.set(key, value)
    } else {
      next.delete(key)
    }
    if (key !== 'page') {
      next.delete('page')
    }
    setSearchParams(next)
  }

  const handleMoodChipClick = (chipId) => {
    const next = buildMoodChipQueryParams(chipId, {
      search: searchInput.trim() || search,
      city: cityInput.trim() || city,
    })
    if (sort && sort !== 'upcoming') {
      next.set('sort', sort)
    }
    setSearchParams(next)
  }

  const activeMoodChipId = getActiveMoodChipId({
    category,
    date,
    date_from: dateFrom,
    date_to: dateTo,
    max_price_paise: maxPricePaise,
    is_free: isFree,
  })

  const handleFilterSubmit = (e) => {
    e.preventDefault()
    const next = new URLSearchParams(searchParams)
    if (searchInput.trim()) next.set('search', searchInput.trim())
    else next.delete('search')
    if (cityInput.trim()) next.set('city', cityInput.trim())
    else next.delete('city')
    next.delete('page')
    setSearchParams(next)
  }

  const clearAllFilters = () => {
    setSearchInput('')
    setCityInput('')
    setSearchParams({})
  }

  const sortedEvents = useMemo(() => {
    const list = [...events]
    if (sort === 'price_asc') {
      return list.sort((a, b) => getComparablePrice(a, Infinity) - getComparablePrice(b, Infinity))
    }
    if (sort === 'price_desc') {
      return list.sort((a, b) => getComparablePrice(b, -1) - getComparablePrice(a, -1))
    }
    return list.sort((a, b) => new Date(a.start_datetime) - new Date(b.start_datetime))
  }, [events, sort])

  const hasActiveFilters = Boolean(
    category ||
      city ||
      date ||
      dateFrom ||
      dateTo ||
      maxPricePaise ||
      isFree ||
      search ||
      (sort && sort !== 'upcoming'),
  )

  // Show dedicated Featured Events spotlight when unfiltered; avoid duplicating featured cards in grid
  const featuredEvents = !hasActiveFilters ? sortedEvents.slice(0, Math.min(3, sortedEvents.length)) : []
  const featuredIds = new Set(featuredEvents.map((ev) => ev.id))
  const gridSourceEvents =
    !hasActiveFilters && sortedEvents.length > 3
      ? sortedEvents.filter((ev) => !featuredIds.has(ev.id))
      : hasActiveFilters
        ? sortedEvents
        : []

  const totalPages = Math.max(1, Math.ceil(gridSourceEvents.length / PAGE_SIZE))
  const currentPage = Math.min(requestedPage, totalPages)
  const paginatedEvents = gridSourceEvents.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )

  const handlePageChange = (nextPage) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage))
    updateFilter('page', clamped > 1 ? String(clamped) : '')
  }

  return (
    <div className="bg-zinc-950 text-zinc-50">
      {/* Explore Header */}
      <section className="border-b border-zinc-800 bg-zinc-950 py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
                Explore Events
              </h1>
              <p className="mt-1.5 text-sm text-zinc-400">
                Search live concerts, conferences, festivals, comedy, and workshops by city, date, or price.
              </p>
            </div>
            {!loading && !error && (
              <span className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-sm font-medium tabular-nums text-zinc-300">
                {sortedEvents.length} {sortedEvents.length === 1 ? 'event' : 'events'} available
              </span>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Filters & Sorting Bar */}
        <form
          onSubmit={handleFilterSubmit}
          className="mb-8 rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-50 sm:p-6"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-3">
              <label htmlFor="filter-search" className="block text-xs font-medium text-zinc-300">
                Event Name / Keyword
              </label>
              <input
                id="filter-search"
                type="text"
                placeholder="Search event name, venue..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 transition-colors duration-150 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="filter-city" className="block text-xs font-medium text-zinc-300">
                City
              </label>
              <input
                id="filter-city"
                type="text"
                placeholder="e.g. Pune"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 transition-colors duration-150 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="filter-category" className="block text-xs font-medium text-zinc-300">
                Category
              </label>
              <select
                id="filter-category"
                value={category}
                onChange={(e) => updateFilter('category', e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 transition-colors duration-150 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="filter-date" className="block text-xs font-medium text-zinc-300">
                Event Date
              </label>
              <input
                id="filter-date"
                type="date"
                value={date}
                onChange={(e) => updateFilter('date', e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm tabular-nums text-zinc-50 transition-colors duration-150 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600 [color-scheme:dark]"
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="filter-sort" className="block text-xs font-medium text-zinc-300">
                Sort By
              </label>
              <select
                id="filter-sort"
                value={sort}
                onChange={(e) => updateFilter('sort', e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 transition-colors duration-150 focus:border-rose-600 focus:outline-none focus:ring-1 focus:ring-rose-600"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-1">
              <button
                type="submit"
                className="w-full rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-rose-500"
              >
                Apply
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-3">
            {/* Quick Mood & Time Chips */}
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Quick event filters">
              {MOOD_TIME_CHIPS.map((chip) => {
                const isActive = activeMoodChipId === chip.id
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => handleMoodChipClick(chip.id)}
                    className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                      isActive
                        ? 'bg-rose-600 text-white'
                        : 'border border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-zinc-50'
                    }`}
                  >
                    {chip.label}
                  </button>
                )
              })}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-rose-400 transition-colors duration-150 hover:border-rose-500/40 hover:bg-zinc-800"
              >
                Clear Filters
              </button>
            )}
          </div>

          {categories.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-zinc-800/80 pt-3">
              <button
                type="button"
                onClick={() => updateFilter('category', '')}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                  !category
                    ? 'bg-zinc-800 text-zinc-50 border border-zinc-700'
                    : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-50'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => updateFilter('category', cat.slug)}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                    category === cat.slug
                      ? 'bg-rose-600 text-white'
                      : 'border border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-50'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </form>

        {/* Events Results Area */}
        {loading ? (
          <EventCardSkeleton count={6} dark />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadEvents} dark />
        ) : sortedEvents.length === 0 ? (
          <EmptyState
            dark
            title="No matching events found"
            description="Try removing one or more filters to discover more upcoming events."
            actionLabel="Clear Filters"
            onAction={clearAllFilters}
          />
        ) : (
          <div className="space-y-12">
            {/* Featured Events Spotlight */}
            {featuredEvents.length > 0 && (
              <section>
                <div className="mb-5 flex items-center justify-between">
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-50">
                    Featured Events
                  </h2>
                </div>
                <div className="grid grid-cols-1 gap-6 min-[540px]:grid-cols-2 lg:grid-cols-3">
                  {featuredEvents.map((event) => (
                    <EventCard key={event.id} event={event} featured />
                  ))}
                </div>
              </section>
            )}

            {/* Main / Filtered / Paginated Event Grid */}
            {gridSourceEvents.length > 0 && (
              <section>
                <div className="mb-5 flex items-center justify-between">
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-50">
                    {hasActiveFilters ? 'Matching Events' : 'More Upcoming Events'}
                  </h2>
                  <span className="text-xs font-medium tabular-nums text-zinc-400">
                    {gridSourceEvents.length} {gridSourceEvents.length === 1 ? 'listing' : 'listings'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-6 min-[540px]:grid-cols-2 lg:grid-cols-3">
                  {paginatedEvents.map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))}
                </div>

                <PaginationBar
                  dark
                  currentPage={currentPage}
                  totalPages={totalPages}
                  totalItems={gridSourceEvents.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={handlePageChange}
                />
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
