import { useState } from 'react'
import EmptyState from '../EmptyState'
import { formatEventDateTime, formatPaise } from '../../utils/formatters'

export default function OrganizerBookingsTab({ bookings, events }) {
  const [eventFilter, setEventFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const filtered = bookings.filter((b) => {
    const matchesEvent = !eventFilter || String(b.event) === eventFilter
    const matchesStatus = statusFilter === 'ALL' || b.status?.toUpperCase() === statusFilter
    return matchesEvent && matchesStatus
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
        <div className="flex flex-wrap gap-2">
          {['ALL', 'CONFIRMED', 'PENDING', 'CANCELLED', 'EXPIRED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg border px-3.5 py-1 text-xs font-semibold transition ${
                statusFilter === st
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter bookings by event"
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
        >
          <option value="">All My Events</option>
          {events.map((ev) => (
            <option key={ev.id} value={String(ev.id)}>
              {ev.title}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          dark
          title="No bookings match your filters"
          description="Only bookings belonging to your own events are shown here."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-800 bg-zinc-950/70 text-xs uppercase text-zinc-400">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {filtered.map((booking) => (
                <tr key={booking.id} className="hover:bg-zinc-800/40">
                  <td className="px-4 py-3 font-semibold tabular-nums text-zinc-50">
                    {booking.booking_reference}
                  </td>
                  <td className="px-4 py-3 text-zinc-200">{booking.event_title}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-zinc-100">{booking.customer_name}</div>
                    <div className="text-xs text-zinc-400">{booking.customer_email}</div>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-zinc-300">{booking.total_quantity}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums text-rose-500">
                    {formatPaise(booking.total_amount_paise, booking.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-zinc-800 px-2.5 py-0.5 text-xs font-semibold text-zinc-200">
                      {booking.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-400">
                    {formatEventDateTime(booking.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
