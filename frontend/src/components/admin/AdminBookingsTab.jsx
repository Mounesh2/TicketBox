import { useState } from 'react'
import { adminApi } from '../../api/adminApi'
import { extractApiError } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { formatEventDateTime, formatPaise } from '../../utils/formatters'
import EmptyState from '../EmptyState'

export default function AdminBookingsTab({ bookings, cancellationRequests = [], onRefresh }) {
  const { showToast } = useToast()
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [cancelReqBusyId, setCancelReqBusyId] = useState(null)

  const handleCancellationDecision = async (reqId, approve) => {
    setCancelReqBusyId(reqId)
    try {
      if (approve) {
        await adminApi.approveCancellationRequest(reqId, 'Approved via Admin Dashboard.')
        showToast({
          title: 'Cancellation approved',
          message: 'Booking cancelled and ticket inventory released.',
          variant: 'success',
        })
      } else {
        await adminApi.rejectCancellationRequest(reqId, 'Rejected via Admin Dashboard.')
        showToast({
          title: 'Cancellation rejected',
          message: 'Booking remains active.',
          variant: 'info',
        })
      }
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Decision failed',
        message: extractApiError(err, 'Unable to update cancellation request.'),
        variant: 'danger',
      })
    } finally {
      setCancelReqBusyId(null)
    }
  }

  const handleCancel = async (bookingId) => {
    setBusyId(bookingId)
    try {
      await adminApi.cancelBooking(bookingId)
      showToast({ title: 'Booking cancelled', message: 'Inventory released.', variant: 'info' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Cancel failed',
        message: extractApiError(err, 'Could not cancel booking.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  const filtered = bookings.filter((b) => {
    const matchesStatus = statusFilter === 'ALL' || b.status?.toUpperCase() === statusFilter
    const q = search.trim().toLowerCase()
    const matchesSearch =
      !q ||
      b.booking_reference.toLowerCase().includes(q) ||
      b.customer_email.toLowerCase().includes(q) ||
      b.event_title.toLowerCase().includes(q)
    return matchesStatus && matchesSearch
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
        <input
          type="search"
          placeholder="Search ref, customer, event..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-1.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none sm:w-64"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          dark
          title="No bookings found"
          description="Platform bookings matching your filters will appear here."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-800 bg-zinc-950/70 text-xs uppercase text-zinc-400">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {filtered.map((b) => {
                const st = b.status?.toUpperCase()
                const canCancel = st === 'PENDING' || st === 'CONFIRMED'
                return (
                  <tr key={b.id} className="hover:bg-zinc-800/40">
                    <td className="px-4 py-3 font-semibold tabular-nums text-zinc-50">
                      {b.booking_reference}
                    </td>
                    <td className="px-4 py-3 text-zinc-200">{b.event_title}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-100">{b.customer_name}</div>
                      <div className="text-xs text-zinc-400">{b.customer_email}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums text-rose-500">
                      {formatPaise(b.total_amount_paise, b.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-zinc-800 px-2.5 py-0.5 text-xs font-semibold text-zinc-200">
                        {st}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-400">
                      {formatEventDateTime(b.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canCancel && (
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleCancel(b.id)}
                          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Cancellation & Refund Requests Queue */}
      <div className="mt-6 rounded-xl border border-zinc-800 bg-zinc-900 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-zinc-50">Cancellation &amp; Refund Requests</h2>
            <p className="text-xs text-zinc-400">
              Review attendee refund requests on confirmed bookings.
            </p>
          </div>
          <span className="rounded-md bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-400">
            {cancellationRequests.filter((r) => r.status === 'pending').length} Pending
          </span>
        </div>

        {cancellationRequests.length === 0 ? (
          <p className="text-sm text-zinc-400">No cancellation requests submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {cancellationRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-zinc-50">{req.booking_reference}</span>
                    <span className="text-xs font-medium text-zinc-300">{req.event_title}</span>
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        req.status === 'pending'
                          ? 'bg-amber-500/15 text-amber-400'
                          : req.status === 'approved' || req.status === 'refunded'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-zinc-800 text-zinc-300'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    {req.customer_name} ({req.customer_email}) · Refund:{' '}
                    <strong className="tabular-nums text-zinc-100">
                      {formatPaise(req.refund_amount_paise)}
                    </strong>
                  </p>
                  <p className="mt-1 text-xs text-zinc-300">Reason: {req.reason}</p>
                </div>

                {req.status === 'pending' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={cancelReqBusyId === req.id}
                      onClick={() => handleCancellationDecision(req.id, true)}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      Approve Refund
                    </button>
                    <button
                      type="button"
                      disabled={cancelReqBusyId === req.id}
                      onClick={() => handleCancellationDecision(req.id, false)}
                      className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
