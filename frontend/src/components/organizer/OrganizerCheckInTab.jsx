import { useState } from 'react'
import { Link } from 'react-router-dom'
import { extractApiError } from '../../api/client'
import { organizerApi } from '../../api/organizerApi'
import { useToast } from '../../context/ToastContext'
import { formatEventDateTime } from '../../utils/formatters'
import QrScannerPanel from '../checkin/QrScannerPanel'
import EmptyState from '../EmptyState'

export default function OrganizerCheckInTab({ tickets, checkIns, onRefresh }) {
  const { showToast } = useToast()
  const [search, setSearch] = useState('')
  const [eventFilter, setEventFilter] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const performCheckIn = async ({ ticketCode, qrToken }) => {
    setSubmitting(true)
    try {
      const payload = {
        ticket_code: ticketCode || '',
        qr_token: qrToken || '',
        gate_name: 'Main Gate',
      }
      if (eventFilter) {
        payload.event_id = Number(eventFilter)
      }
      const result = await organizerApi.checkInTicket(payload)
      showToast({
        title: 'Checked in',
        message: `${result.ticket_code} (${result.attendee_name}) checked in.`,
        variant: 'success',
      })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Check-in failed',
        message: extractApiError(err, 'Unable to check in ticket.'),
        variant: 'danger',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const eventOptions = Array.from(
    new Map(
      tickets
        .filter((t) => t.event && t.event_title)
        .map((t) => [String(t.event), { id: String(t.event), title: t.event_title }]),
    ).values(),
  )

  const filteredTickets = tickets.filter((t) => {
    if (eventFilter && String(t.event) !== eventFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      (t.ticket_code || '').toLowerCase().includes(q) ||
      (t.attendee_name || '').toLowerCase().includes(q) ||
      (t.attendee_email || '').toLowerCase().includes(q) ||
      (t.booking_reference || '').toLowerCase().includes(q)
    )
  })

  const filteredCheckIns = eventFilter
    ? checkIns.filter((ci) => String(ci.event) === eventFilter)
    : checkIns

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-3.5 text-sm">
        <div className="text-zinc-300">
          Need a dedicated gate-staff view or assign check-in staff?
        </div>
        <Link
          to="/staff/dashboard"
          className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500"
        >
          Open Check-In Portal
        </Link>
      </div>

      {/* QR Camera / Image / Manual Scanner */}
      <QrScannerPanel
        dark
        selectedEventId={eventFilter ? Number(eventFilter) : null}
        onCheckedIn={onRefresh}
        onPerformCheckIn={(payload) => organizerApi.checkInTicket(payload)}
      />

      {/* Attendee Tickets */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-zinc-50">
            Authorized Customer Tickets ({filteredTickets.length})
          </h3>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {eventOptions.length > 0 && (
              <select
                aria-label="Filter tickets by event"
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
              >
                <option value="">All Events</option>
                {eventOptions.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            )}
            <input
              type="search"
              placeholder="Search attendee, ticket ID, booking ref..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none sm:w-72"
            />
          </div>
        </div>

        {filteredTickets.length === 0 ? (
          <EmptyState
            dark
            title="No confirmed tickets found"
            description="Issued customer tickets for your confirmed event bookings will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-800 text-xs uppercase text-zinc-400">
                <tr>
                  <th className="py-2 pr-4">Ticket ID</th>
                  <th className="py-2 pr-4">Attendee</th>
                  <th className="py-2 pr-4">Event / Tier</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {filteredTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-zinc-800/40">
                    <td className="py-3 pr-4 font-semibold tabular-nums text-zinc-50">
                      {t.ticket_code}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-zinc-100">{t.attendee_name}</div>
                      <div className="text-xs text-zinc-400">{t.attendee_email}</div>
                    </td>
                    <td className="py-3 pr-4 text-zinc-200">
                      <div>{t.event_title}</div>
                      <div className="text-xs text-zinc-400">
                        {t.ticket_type_name} · {t.booking_reference}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      {t.checked_in ? (
                        <span className="rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
                          Checked In ({t.gate_name || 'Gate'})
                        </span>
                      ) : (
                        <span className="rounded-md bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-400">
                          {t.status}
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {!t.checked_in && t.status === 'active' && (
                        <button
                          type="button"
                          aria-label={`Check in ${t.ticket_code}`}
                          disabled={submitting}
                          onClick={() => performCheckIn({ ticketCode: t.ticket_code })}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
                        >
                          Check In
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Check-Ins */}
      {filteredCheckIns.length > 0 && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
          <h3 className="mb-3 text-base font-bold text-zinc-50">Recent Gate Check-Ins</h3>
          <div className="divide-y divide-zinc-800 text-sm">
            {filteredCheckIns.map((ci) => (
              <div key={ci.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                <div className="text-zinc-200">
                  <strong className="text-zinc-50">{ci.ticket_code}</strong> · {ci.attendee_name}{' '}
                  <span className="text-zinc-400">({ci.event_title})</span>
                </div>
                <div className="text-xs text-zinc-400">
                  {ci.gate_name || 'Main Gate'} · {formatEventDateTime(ci.checked_in_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
