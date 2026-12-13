import { Heart } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import EventCard from '../components/EventCard'
import LoadingSpinner from '../components/LoadingSpinner'
import { useOptionalSavedEvents } from '../context/SavedEventsContext'

export default function SavedEventsPage() {
  const savedCtx = useOptionalSavedEvents()
  const savedEvents = savedCtx?.savedEvents || []
  const loading = Boolean(savedCtx?.loading)
  const refreshSavedEvents = savedCtx?.refreshSavedEvents

  useEffect(() => {
    refreshSavedEvents?.()
  }, [refreshSavedEvents])

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-rose-600">
            <Heart size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Wishlist</span>
          </div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Saved Events</h1>
          <p className="mt-1 text-sm text-slate-600">
            Events you bookmarked for quick access before tickets sell out
          </p>
        </div>
        <Link
          to="/events"
          className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700"
        >
          Explore Events
        </Link>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading your saved events..." />
      ) : savedEvents.length === 0 ? (
        <EmptyState
          title="No saved events yet"
          description="Tap the heart icon on any event card or event page to save shows you want to attend."
          actionLabel="Discover Events"
          actionTo="/events"
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {savedEvents.map((event) => (
            <EventCard key={event.id} event={event} ctaLabel="Book Tickets" />
          ))}
        </div>
      )}
    </div>
  )
}
