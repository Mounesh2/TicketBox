import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { adminApi } from '../../api/adminApi'
import { extractApiError } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { formatEventDateTime } from '../../utils/formatters'
import EmptyState from '../EmptyState'

export default function AdminEventsTab({
  events,
  reports = [],
  onOpenListEvent,
  onRefresh,
}) {
  const { showToast } = useToast()
  const [filterStatus, setFilterStatus] = useState('ALL')
  const [rejectReasons, setRejectReasons] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [reportBusyId, setReportBusyId] = useState(null)

  const handleReportAction = async (reportId, actionFn, successMsg) => {
    setReportBusyId(reportId)
    try {
      await actionFn()
      showToast({ title: 'Report updated', message: successMsg, variant: 'success' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Report action failed',
        message: extractApiError(err, 'Unable to update report.'),
        variant: 'danger',
      })
    } finally {
      setReportBusyId(null)
    }
  }

  const handleAction = async (eventId, actionFn, successMsg) => {
    setBusyId(eventId)
    try {
      await actionFn()
      showToast({ title: 'Updated', message: successMsg, variant: 'success' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Action failed',
        message: extractApiError(err, 'Unable to update event.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  const filtered =
    filterStatus === 'ALL'
      ? events
      : events.filter((ev) => ev.approval_status?.toUpperCase() === filterStatus)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'DRAFT'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`rounded-lg border px-4 py-1.5 text-xs font-semibold transition ${
                filterStatus === st
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {onOpenListEvent && (
          <button
            type="button"
            onClick={onOpenListEvent}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-500"
          >
            <CalendarPlus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>List Your Event</span>
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          dark
          title="No events in this status"
          description="Submitted organizer events appear here for moderation and publishing."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((ev) => (
            <div key={ev.id} className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-zinc-50">{ev.title}</h3>
                    <span className="rounded-md bg-zinc-800 px-2.5 py-0.5 text-xs font-semibold capitalize text-zinc-200">
                      {ev.approval_status}
                    </span>
                    {ev.is_published && (
                      <span className="rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
                        Published
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-zinc-400">
                    Organizer: <strong className="text-zinc-200">{ev.organizer_name}</strong> ·{' '}
                    {ev.venue_name}, {ev.city} · {formatEventDateTime(ev.start_datetime)}
                  </p>
                  {ev.rejection_reason && (
                    <p className="mt-1 text-xs text-rose-400">
                      Rejection reason: {ev.rejection_reason}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {ev.approval_status !== 'approved' && (
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() =>
                        handleAction(ev.id, () => adminApi.approveEvent(ev.id), 'Event approved.')
                      }
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      Approve
                    </button>
                  )}
                  {ev.approval_status === 'approved' && !ev.is_published && (
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() =>
                        handleAction(ev.id, () => adminApi.publishEvent(ev.id), 'Event published.')
                      }
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                    >
                      Publish
                    </button>
                  )}
                  {ev.is_published && (
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() =>
                        handleAction(
                          ev.id,
                          () => adminApi.unpublishEvent(ev.id),
                          'Event unpublished.',
                        )
                      }
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                    >
                      Unpublish
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-zinc-800 pt-3">
                <input
                  type="text"
                  placeholder="Rejection reason (optional)"
                  value={rejectReasons[ev.id] || ''}
                  onChange={(e) =>
                    setRejectReasons((prev) => ({ ...prev, [ev.id]: e.target.value }))
                  }
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={busyId === ev.id}
                  onClick={() =>
                    handleAction(
                      ev.id,
                      () => adminApi.rejectEvent(ev.id, rejectReasons[ev.id] || ''),
                      'Event rejected.',
                    )
                  }
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reported Events Moderation Queue */}
      <div className="mt-8 rounded-xl border border-zinc-800 bg-zinc-900 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-zinc-50">Reported Events Moderation</h2>
            <p className="text-xs text-zinc-400">
              Review customer reports and unpublish non-compliant listings.
            </p>
          </div>
          <span className="rounded-md bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-400">
            {reports.filter((r) => r.status === 'open').length} Open Reports
          </span>
        </div>

        {reports.length === 0 ? (
          <p className="text-sm text-zinc-400">No event reports submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-zinc-50">{rep.event_title}</span>
                    <span className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-xs font-semibold capitalize text-zinc-200">
                      {rep.reason.replace('_', ' ')}
                    </span>
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        rep.status === 'open'
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'bg-emerald-500/15 text-emerald-400'
                      }`}
                    >
                      {rep.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Reported by {rep.reporter_email || 'attendee'} · {rep.details || 'No extra details'}
                  </p>
                </div>

                {rep.status === 'open' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={reportBusyId === rep.id}
                      onClick={() =>
                        handleReportAction(
                          rep.id,
                          () => adminApi.resolveEventReport(rep.id, { unpublish: true }),
                          'Report resolved and event unpublished.',
                        )
                      }
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                    >
                      Resolve &amp; Unpublish
                    </button>
                    <button
                      type="button"
                      disabled={reportBusyId === rep.id}
                      onClick={() =>
                        handleReportAction(
                          rep.id,
                          () => adminApi.resolveEventReport(rep.id, { unpublish: false }),
                          'Report marked resolved.',
                        )
                      }
                      className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      disabled={reportBusyId === rep.id}
                      onClick={() =>
                        handleReportAction(
                          rep.id,
                          () => adminApi.dismissEventReport(rep.id),
                          'Report dismissed.',
                        )
                      }
                      className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-400 hover:bg-zinc-800 disabled:opacity-50"
                    >
                      Dismiss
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
