import { useCallback, useEffect, useState } from 'react'
import { checkInApi } from '../api/checkInApi'
import { extractApiError } from '../api/client'
import CheckInStaffPanel from '../components/checkin/CheckInStaffPanel'
import QrScannerPanel from '../components/checkin/QrScannerPanel'
import EmptyState from '../components/EmptyState'
import ErrorAlert from '../components/ErrorAlert'
import LoadingSpinner from '../components/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import { formatEventDateTime } from '../utils/formatters'

export default function CheckInPage() {
  const { user } = useAuth()
  const [events, setEvents] = useState([])
  const [selectedEventId, setSelectedEventId] = useState('')
  const [history, setHistory] = useState([])
  const [staffList, setStaffList] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const canManageStaff = user?.role === 'ORGANIZER' || user?.role === 'ADMIN'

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
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            Gate Operations
          </span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Ticket Check-In</h1>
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
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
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
        <div className="space-y-6">
          <QrScannerPanel
            selectedEventId={selectedEventId ? Number(selectedEventId) : null}
            onCheckedIn={loadData}
          />

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              Recent Gate Check-Ins ({history.length})
            </h2>
            {history.length === 0 ? (
              <EmptyState
                title="No check-ins recorded yet"
                description="Verified ticket scans will appear here in real time."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Ticket ID</th>
                      <th className="py-2 pr-4">Attendee</th>
                      <th className="py-2 pr-4">Event / Tier</th>
                      <th className="py-2 pr-4">Gate</th>
                      <th className="py-2 text-right">Checked In At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map((ci) => (
                      <tr key={ci.id}>
                        <td className="py-2.5 pr-4 font-semibold text-slate-900">{ci.ticket_code}</td>
                        <td className="py-2.5 pr-4">{ci.attendee_name}</td>
                        <td className="py-2.5 pr-4">
                          {ci.event_title} · <span className="text-slate-500">{ci.ticket_type_name}</span>
                        </td>
                        <td className="py-2.5 pr-4">{ci.gate_name || 'Main Gate'}</td>
                        <td className="py-2.5 text-right text-xs text-slate-500">
                          {formatEventDateTime(ci.checked_in_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {canManageStaff && events.length > 0 && (
            <CheckInStaffPanel events={events} staffList={staffList} onRefresh={loadData} />
          )}
        </div>
      )}
    </div>
  )
}
