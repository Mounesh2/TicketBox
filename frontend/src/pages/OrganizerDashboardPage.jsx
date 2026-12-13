import { useCallback, useEffect, useState } from 'react'
import { extractApiError } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { organizerApi } from '../api/organizerApi'
import ErrorAlert from '../components/ErrorAlert'
import LoadingSpinner from '../components/LoadingSpinner'
import OrganizerBookingsTab from '../components/organizer/OrganizerBookingsTab'
import OrganizerCheckInTab from '../components/organizer/OrganizerCheckInTab'
import OrganizerEventsTab from '../components/organizer/OrganizerEventsTab'
import OrganizerOverviewTab from '../components/organizer/OrganizerOverviewTab'
import OrganizerSalesReportTab from '../components/organizer/OrganizerSalesReportTab'
import { useAuth } from '../context/AuthContext'
import { formatPaise } from '../utils/formatters'

const TABS = [
  { id: 'overview', label: 'Analytics' },
  { id: 'events', label: 'Events & Tickets' },
  { id: 'bookings', label: 'Bookings' },
  { id: 'reports', label: 'Sales Reports' },
  { id: 'checkin', label: 'Check-In' },
]

export default function OrganizerDashboardPage() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState('overview')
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
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            Organizer Studio
          </span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Organizer Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as {user?.full_name} · Manage your events, sales, and gate check-ins
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Refresh Data
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading organizer analytics..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadAll} />
      ) : (
        <>
          {/* KPI Summary Grid */}
          <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Events</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {summary.total_events ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Published Events</div>
              <div className="mt-1 text-2xl font-extrabold text-emerald-600">
                {summary.published_events ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Pending Events</div>
              <div className="mt-1 text-2xl font-extrabold text-amber-600">
                {summary.pending_events ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Bookings</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {summary.total_bookings ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Ticket Sales</div>
              <div className="mt-1 text-2xl font-extrabold text-indigo-600">
                {summary.total_tickets_sold ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Revenue</div>
              <div className="mt-1 text-2xl font-extrabold text-rose-600">
                {formatPaise(summary.total_revenue_paise ?? 0)}
              </div>
            </div>
          </div>

          {/* Tab Bar */}
          <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  activeTab === tab.id
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'overview' && <OrganizerOverviewTab analytics={analytics} />}
          {activeTab === 'events' && (
            <OrganizerEventsTab events={events} categories={categories} onRefresh={loadAll} />
          )}
          {activeTab === 'bookings' && (
            <OrganizerBookingsTab bookings={bookings} events={events} />
          )}
          {activeTab === 'reports' && (
            <OrganizerSalesReportTab salesReport={analytics?.sales_report || []} />
          )}
          {activeTab === 'checkin' && (
            <OrganizerCheckInTab tickets={tickets} checkIns={checkIns} onRefresh={loadAll} />
          )}
        </>
      )}
    </div>
  )
}
