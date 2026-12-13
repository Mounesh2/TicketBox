import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { bookingsApi } from '../api/bookingsApi'
import { extractApiError } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import EmptyState from '../components/EmptyState'
import ErrorAlert from '../components/ErrorAlert'
import EventCard from '../components/EventCard'
import LoadingSpinner from '../components/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import { useOptionalSavedEvents } from '../context/SavedEventsContext'
import { formatEventDateTime, formatPaise } from '../utils/formatters'

export default function CustomerDashboardPage() {
  const { user } = useAuth()
  const savedCtx = useOptionalSavedEvents()
  const savedCount = savedCtx?.savedIds?.length ?? 0
  const [bookings, setBookings] = useState([])
  const [upcomingEvents, setUpcomingEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [bookingsData, eventsData] = await Promise.all([
        bookingsApi.getMyBookings(),
        eventsApi.getPublishedEvents(),
      ])
      setBookings(bookingsData)
      setUpcomingEvents(eventsData.slice(0, 3))
    } catch (err) {
      setError(extractApiError(err, 'Unable to load dashboard data.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const confirmedCount = bookings.filter((b) => b.status?.toUpperCase() === 'CONFIRMED').length

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Welcome, {user?.full_name || 'Attendee'}
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-slate-600">
            <span>{user?.email}</span>
            <span>·</span>
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
              {user?.role}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/customer/dashboard/saved"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            Saved Events ({savedCount})
          </Link>
          <Link
            to="/customer/dashboard/profile"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            Edit Profile
          </Link>
          <Link
            to="/events"
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700"
          >
            Explore Events
          </Link>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading your dashboard..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadDashboard} />
      ) : (
        <>
          <div className="mb-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="text-sm text-slate-500">Total Bookings</div>
              <div className="mt-1 text-4xl font-extrabold text-slate-900">{bookings.length}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="text-sm text-slate-500">Confirmed Bookings</div>
              <div className="mt-1 text-4xl font-extrabold text-emerald-600">{confirmedCount}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="text-sm text-slate-500">Published Events</div>
              <div className="mt-1 text-4xl font-extrabold text-rose-600">
                {upcomingEvents.length}
              </div>
            </div>
          </div>

          <section className="mb-10">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Recent Bookings</h2>
              <Link to="/customer/dashboard/bookings" className="text-sm font-semibold text-rose-600 hover:text-rose-700">
                View all bookings
              </Link>
            </div>
            {bookings.length === 0 ? (
              <EmptyState
                title="No bookings yet"
                description="Once you book tickets for an event, your passes and receipts will appear here."
                actionLabel="Browse Events"
                actionTo="/events"
              />
            ) : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {bookings.slice(0, 3).map((booking) => (
                  <div
                    key={booking.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{booking.event_title}</div>
                      <div className="text-xs text-slate-500">
                        Ref: {booking.booking_reference} ·{' '}
                        {formatEventDateTime(booking.event_start_datetime)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-0.5 text-xs font-semibold capitalize text-slate-700">
                        {booking.status}
                      </span>
                      <strong className="text-sm font-bold text-slate-900">
                        {formatPaise(booking.total_amount_paise, booking.currency)}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Recommended Upcoming Events</h2>
              <Link to="/events" className="text-sm font-semibold text-rose-600 hover:text-rose-700">
                See all
              </Link>
            </div>
            {upcomingEvents.length === 0 ? (
              <EmptyState
                title="No published events available"
                description="Check back soon for newly approved live events."
              />
            ) : (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {upcomingEvents.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
