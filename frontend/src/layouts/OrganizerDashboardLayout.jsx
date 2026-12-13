import { useCallback, useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { extractApiError } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { organizerApi } from '../api/organizerApi'
import ErrorAlert from '../components/ErrorAlert'
import LoadingSpinner from '../components/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import { formatPaise } from '../utils/formatters'
import DashboardShell from './DashboardShell'

const ORGANIZER_NAV = [
  { to: '/organizer/dashboard', label: 'Analytics', end: true },
  { to: '/organizer/dashboard/events', label: 'Events & Tickets' },
  { to: '/organizer/dashboard/promo-codes', label: 'Promo Codes' },
  { to: '/organizer/dashboard/bookings', label: 'Bookings' },
  { to: '/organizer/dashboard/reports', label: 'Sales Reports' },
  { to: '/organizer/dashboard/check-in', label: 'Check-In' },
]

export default function OrganizerDashboardLayout() {
  const { user } = useAuth()
  const [analytics, setAnalytics] = useState(null)
  const [events, setEvents] = useState([])
  const [categories, setCategories] = useState([])
  const [bookings, setBookings] = useState([])
  const [tickets, setTickets] = useState([])
  const [checkIns, setCheckIns] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [analyticsData, eventsData, categoriesData, bookingsData, ticketsData, checkInsData] =
        await Promise.all([
          organizerApi.getAnalytics(),
          organizerApi.getMyEvents(),
          eventsApi.getCategories(),
          organizerApi.getBookings(),
          organizerApi.getTickets(),
          organizerApi.getCheckIns(),
        ])
      setAnalytics(analyticsData)
      setEvents(eventsData)
      setCategories(categoriesData)
      setBookings(bookingsData)
      setTickets(ticketsData)
      setCheckIns(checkInsData)
    } catch (err) {
      setError(extractApiError(err, 'Unable to load organizer dashboard.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const summary = analytics?.summary || {}

  return (
    <DashboardShell
      dark
      portalTitle="Organizer Studio"
      badgeClass="border border-zinc-700 bg-zinc-800 text-zinc-100"
      navItems={ORGANIZER_NAV}
      loginRedirect="/organizer/login"
      onRefresh={loadAll}
    >
      <div className="mx-auto max-w-7xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
            Organizer Dashboard
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Signed in as {user?.full_name} · Manage your events, seat maps, sales, and gate check-ins
          </p>
        </div>

        {loading ? (
          <LoadingSpinner dark label="Loading organizer analytics..." />
        ) : error ? (
          <ErrorAlert dark message={error} onRetry={loadAll} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Total Events</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-50">
                  {summary.total_events ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Published Events</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-400">
                  {summary.published_events ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Pending Events</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-amber-400">
                  {summary.pending_events ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Total Bookings</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-50">
                  {summary.total_bookings ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Total Ticket Sales</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-50">
                  {summary.total_tickets_sold ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Total Revenue</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-rose-500">
                  {formatPaise(summary.total_revenue_paise ?? 0)}
                </div>
              </div>
            </div>

            <Outlet
              context={{
                analytics,
                events,
                categories,
                bookings,
                tickets,
                checkIns,
                loadAll,
              }}
            />
          </>
        )}
      </div>
    </DashboardShell>
  )
}
