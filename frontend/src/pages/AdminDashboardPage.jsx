import { useCallback, useEffect, useState } from 'react'
import { adminApi } from '../api/adminApi'
import { extractApiError } from '../api/client'
import AdminBookingsTab from '../components/admin/AdminBookingsTab'
import AdminCategoriesTab from '../components/admin/AdminCategoriesTab'
import AdminEventsTab from '../components/admin/AdminEventsTab'
import AdminOrganizersTab from '../components/admin/AdminOrganizersTab'
import AdminOverviewTab from '../components/admin/AdminOverviewTab'
import AdminUsersTab from '../components/admin/AdminUsersTab'
import ErrorAlert from '../components/ErrorAlert'
import LoadingSpinner from '../components/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import { formatPaise } from '../utils/formatters'

const TABS = [
  { id: 'overview', label: 'Analytics & Revenue' },
  { id: 'events', label: 'Event Approvals' },
  { id: 'users', label: 'Users' },
  { id: 'organizers', label: 'Organizers' },
  { id: 'categories', label: 'Categories' },
  { id: 'bookings', label: 'Bookings' },
]

export default function AdminDashboardPage() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState('overview')
  const [analytics, setAnalytics] = useState(null)
  const [events, setEvents] = useState([])
  const [users, setUsers] = useState([])
  const [organizers, setOrganizers] = useState([])
  const [categories, setCategories] = useState([])
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [
        analyticsData,
        eventsData,
        usersData,
        organizersData,
        categoriesData,
        bookingsData,
      ] = await Promise.all([
        adminApi.getAnalytics(),
        adminApi.getEvents(),
        adminApi.getUsers(),
        adminApi.getOrganizers(),
        adminApi.getCategories(),
        adminApi.getBookings(),
      ])
      setAnalytics(analyticsData)
      setEvents(eventsData)
      setUsers(usersData)
      setOrganizers(organizersData)
      setCategories(categoriesData)
      setBookings(bookingsData)
    } catch (err) {
      setError(extractApiError(err, 'Unable to load admin dashboard.'))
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
          <span className="inline-block rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
            Platform Administration
          </span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Admin Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as {user?.full_name} · Manage approvals, users, payments, and bookings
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
        <LoadingSpinner label="Loading platform analytics..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadAll} />
      ) : (
        <>
          {/* KPI Summary Grid */}
          <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Customers</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {summary.total_customers ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Organizers</div>
              <div className="mt-1 text-2xl font-extrabold text-indigo-600">
                {summary.total_organizers ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Events</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {summary.total_events ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Pending Approvals</div>
              <div className="mt-1 text-2xl font-extrabold text-amber-600">
                {summary.pending_approvals ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Total Bookings</div>
              <div className="mt-1 text-2xl font-extrabold text-slate-900">
                {summary.total_bookings ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Platform Revenue</div>
              <div className="mt-1 text-2xl font-extrabold text-rose-600">
                {formatPaise(summary.total_revenue_paise ?? 0)}
              </div>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  activeTab === tab.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'overview' && <AdminOverviewTab analytics={analytics} />}
          {activeTab === 'events' && <AdminEventsTab events={events} onRefresh={loadAll} />}
          {activeTab === 'users' && (
            <AdminUsersTab users={users} currentUserId={user?.id} onRefresh={loadAll} />
          )}
          {activeTab === 'organizers' && (
            <AdminOrganizersTab organizers={organizers} onRefresh={loadAll} />
          )}
          {activeTab === 'categories' && (
            <AdminCategoriesTab categories={categories} onRefresh={loadAll} />
          )}
          {activeTab === 'bookings' && (
            <AdminBookingsTab bookings={bookings} onRefresh={loadAll} />
          )}
        </>
      )}
    </div>
  )
}
