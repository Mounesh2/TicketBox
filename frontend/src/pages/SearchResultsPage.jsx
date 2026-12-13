import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { extractApiError } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import EmptyState from '../components/EmptyState'
import ErrorAlert from '../components/ErrorAlert'
import EventCard from '../components/EventCard'
import LoadingSpinner from '../components/LoadingSpinner'

const ZINC_INPUT_CLASS =
  'w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 transition-colors focus:border-zinc-600 focus:outline-none'

export default function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const search = searchParams.get('search') || ''
  const city = searchParams.get('city') || ''
  const category = searchParams.get('category') || ''
  const date = searchParams.get('date') || ''

  const [queryInput, setQueryInput] = useState(search)
  const [cityInput, setCityInput] = useState(city)
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setQueryInput(search)
    setCityInput(city)
  }, [search, city])

  const loadResults = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await eventsApi.getPublishedEvents({ search, city, category, date })
      setResults(data)
    } catch (err) {
      setError(extractApiError(err, 'Unable to search events right now.'))
    } finally {
      setLoading(false)
    }
  }, [search, city, category, date])

  useEffect(() => {
    loadResults()
  }, [loadResults])

  const handleSubmit = (e) => {
    e.preventDefault()
    const next = new URLSearchParams(searchParams)
    if (queryInput.trim()) next.set('search', queryInput.trim())
    else next.delete('search')
    if (cityInput.trim()) next.set('city', cityInput.trim())
    else next.delete('city')
    setSearchParams(next)
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-50">Search Results</h1>
        <p className="mt-1 text-sm text-zinc-400">
          {search || city || category || date
            ? 'Showing published events matching your search'
            : 'Showing all published events'}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mb-8 rounded-xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label htmlFor="search-page-query" className="sr-only">
              Search query
            </label>
            <input
              id="search-page-query"
              type="text"
              placeholder="Search by event name, venue, or organizer..."
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              className={ZINC_INPUT_CLASS}
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="search-page-city" className="sr-only">
              City
            </label>
            <input
              id="search-page-city"
              type="text"
              placeholder="Filter by city..."
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              className={ZINC_INPUT_CLASS}
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              className="min-h-[42px] w-full rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-rose-500"
            >
              Search
            </button>
          </div>
        </div>
      </form>

      {loading ? (
        <LoadingSpinner label="Searching events..." dark />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadResults} />
      ) : results.length === 0 ? (
        <EmptyState
          dark
          title="No events matched your search"
          description="Try a broader keyword, clear the city filter, or browse all published events."
          actionLabel="Browse All Events"
          actionTo="/events"
        />
      ) : (
        <>
          <p className="mb-4 text-sm text-zinc-400">
            Found <strong className="tabular-nums text-zinc-50">{results.length}</strong>{' '}
            {results.length === 1 ? 'event' : 'events'}
          </p>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {results.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
