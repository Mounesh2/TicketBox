import { CalendarPlus, Compass, QrCode, ShieldCheck, Ticket, UserCog } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { adminApi } from '../api/adminApi'
import { extractApiError } from '../api/client'
import ErrorAlert from '../components/ErrorAlert'
import LoadingSpinner from '../components/LoadingSpinner'
import AdminListEventModal from '../components/admin/AdminListEventModal'
import { useAuth } from '../context/AuthContext'
import { formatPaise } from '../utils/formatters'
import DashboardShell from './DashboardShell'

const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Analytics & Revenue', end: true },
  { to: '/admin/dashboard/events', label: 'Event Approvals' },
  { to: '/admin/dashboard/users', label: 'Users' },
  { to: '/admin/dashboard/organizers', label: 'Organizers' },
  { to: '/admin/dashboard/categories', label: 'Categories' },
  { to: '/admin/dashboard/bookings', label: 'Bookings' },
]

export default function AdminDashboardLayout() {
  const { user } = useAuth()
  const [analytics, setAnalytics] = useState(null)
  const [events, setEvents] = useState([])
  const [users, setUsers] = useState([])
  const [organizers, setOrganizers] = useState([])
  const [categories, setCategories] = useState([])
  const [bookings, setBookings] = useState([])
  const [reports, setReports] = useState([])
  const [cancellationRequests, setCancellationRequests] = useState([])
  const [listEventOpen, setListEventOpen] = useState(false)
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
        reportsData,
        cancellationData,
      ] = await Promise.all([
        adminApi.getAnalytics(),
        adminApi.getEvents(),
        adminApi.getUsers(),
        adminApi.getOrganizers(),
        adminApi.getCategories(),
        adminApi.getBookings(),
        typeof adminApi.getEventReports === 'function'
          ? adminApi.getEventReports().catch(() => [])
          : Promise.resolve([]),
        typeof adminApi.getCancellationRequests === 'function'
          ? adminApi.getCancellationRequests().catch(() => [])
          : Promise.resolve([]),
      ])
      setAnalytics(analyticsData)
      setEvents(eventsData)
      setUsers(usersData)
      setOrganizers(organizersData)
      setCategories(categoriesData)
      setBookings(bookingsData)
      setReports(reportsData)
      setCancellationRequests(cancellationData)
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
    <DashboardShell
      dark
      portalTitle="Platform Administration"
      badgeClass="border border-zinc-700 bg-zinc-800 text-zinc-100"
      navItems={ADMIN_NAV}
      loginRedirect="/admin/login"
      onRefresh={loadAll}
    >
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
              Admin Dashboard
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Signed in as {user?.full_name} · Manage approvals, users, payments, and bookings
            </p>
          </div>
        </div>

        {/* Quick Portal Switcher & Action Bar */}
        <div
          aria-label="Portal switcher"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Switch Portal
            </span>
            <NavLink
              to="/admin/dashboard"
              end
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-zinc-800 text-zinc-50 ring-1 ring-zinc-700'
                    : 'text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50'
                }`
              }
            >
              <ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Admin Portal</span>
            </NavLink>
            <Link
              to="/organizer/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-50"
            >
              <UserCog size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Organizer Portal</span>
            </Link>
            <Link
              to="/staff/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-50"
            >
              <QrCode size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Check-in Staff</span>
            </Link>
            <Link
              to="/customer/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-50"
            >
              <Ticket size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Customer View</span>
            </Link>
            <Link
              to="/events"
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-400 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-50"
            >
              <Compass size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Public Catalog</span>
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setListEventOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-500"
          >
            <CalendarPlus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>+ List Your Event</span>
          </button>
        </div>

        {loading ? (
          <LoadingSpinner dark label="Loading platform analytics..." />
        ) : error ? (
          <ErrorAlert dark message={error} onRetry={loadAll} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Total Customers</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-50">
                  {summary.total_customers ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Total Organizers</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-50">
                  {summary.total_organizers ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Total Events</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-50">
                  {summary.total_events ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Pending Approvals</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-amber-400">
                  {summary.pending_approvals ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Total Bookings</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-50">
                  {summary.total_bookings ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
                <div className="text-xs font-medium text-zinc-400">Platform Revenue</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-rose-500">
                  {formatPaise(summary.total_revenue_paise ?? 0)}
                </div>
              </div>
            </div>

            <Outlet
              context={{
                analytics,
                events,
                users,
                organizers,
                categories,
                bookings,
                reports,
                cancellationRequests,
                currentUserId: user?.id,
                onOpenListEvent: () => setListEventOpen(true),
                loadAll,
              }}
            />
          </>
        )}
      </div>

      <AdminListEventModal
        open={listEventOpen}
        organizers={organizers}
        categories={categories}
        onClose={() => setListEventOpen(false)}
        onCreated={loadAll}
      />
    </DashboardShell>
  )
}
