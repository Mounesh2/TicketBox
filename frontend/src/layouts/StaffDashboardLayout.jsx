import { useCallback, useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { checkInApi } from '../api/checkInApi'
import { extractApiError } from '../api/client'
import ErrorAlert from '../components/ErrorAlert'
import LoadingSpinner from '../components/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import { formatEventDateTime } from '../utils/formatters'
import DashboardShell from './DashboardShell'

export default function StaffDashboardLayout() {
  const { user } = useAuth()
  const [events, setEvents] = useState([])
  const [selectedEventId, setSelectedEventId] = useState('')
  const [history, setHistory] = useState([])
  const [staffList, setStaffList] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const canManageStaff = user?.role === 'ORGANIZER' || user?.role === 'ADMIN'

  const staffNav = [
    { to: '/staff/dashboard', label: 'QR Ticket Scanner', end: true },
    { to: '/staff/dashboard/history', label: 'Check-In History' },
    ...(canManageStaff ? [{ to: '/staff/dashboard/team', label: 'Gate Staff Team' }] : []),
  ]

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const historyParams = selectedEventId ? { event_id: selectedEventId } : {}
      const requests = [
        checkInApi.getAuthorizedEvents(),
        checkInApi.getHistory(historyParams),
      ]
      if (canManageStaff) {
        requests.push(checkInApi.getStaff(historyParams))
      }
      const [eventsData, historyData, staffData] = await Promise.all(requests)
      setEvents(eventsData)
      setHistory(historyData)
      if (canManageStaff) {
        setStaffList(staffData || [])
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load gate check-in workspace.'))
    } finally {
      setLoading(false)
    }
  }, [canManageStaff, selectedEventId])

  useEffect(() => {
    loadData()
  }, [loadData])

  const selectedEvent = events.find((ev) => String(ev.id) === selectedEventId) || null

  return (
    <DashboardShell
      portalTitle="Check-In Staff Gate Portal"
      badgeClass="bg-emerald-50 text-emerald-700"
      navItems={staffNav}
      loginRedirect="/staff/login"
      onRefresh={loadData}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Ticket Check-In
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Verify QR tokens, payment settlement, booking ownership, and record attendance safely.
            </p>
          </div>

          <div className="w-full sm:w-80">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Event Gate Scope
            </label>
            <select
              aria-label="Select event for check-in"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900"
            >
              <option value="">All Authorized Events</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.checked_in_count}/{ev.tickets_count} checked in)
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && <ErrorAlert message={error} onRetry={loadData} />}

        {selectedEvent && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-base font-bold text-slate-900">{selectedEvent.title}</div>
                <div className="text-xs text-slate-500">
                  {selectedEvent.venue_name}, {selectedEvent.city} ·{' '}
                  {formatEventDateTime(selectedEvent.start_datetime)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">Checked-In Attendance</div>
                <div className="text-xl font-bold text-indigo-600">
                  {selectedEvent.checked_in_count} / {selectedEvent.tickets_count}
                </div>
              </div>
            </div>
          </div>
        )}

        {loading && events.length === 0 ? (
          <LoadingSpinner label="Loading gate check-in system..." />
        ) : (
          <Outlet
            context={{
              events,
              selectedEventId,
              history,
              staffList,
              canManageStaff,
              loadData,
            }}
          />
        )}
      </div>
    </DashboardShell>
  )
}
