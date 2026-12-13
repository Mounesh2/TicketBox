import { useState } from 'react'
import { checkInApi } from '../../api/checkInApi'
import { extractApiError } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import EmptyState from '../EmptyState'

export default function CheckInStaffPanel({ events, staffList, onRefresh }) {
  const { showToast } = useToast()
  const [eventId, setEventId] = useState(events[0]?.id ? String(events[0].id) : '')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const targetEventId = eventId || (events[0]?.id ? String(events[0].id) : '')

  const handleAssign = async (e) => {
    e.preventDefault()
    if (!targetEventId || !email.trim()) return
    setSaving(true)
    try {
      await checkInApi.assignStaff({
        event: Number(targetEventId),
        email: email.trim(),
        notes: notes.trim(),
      })
      setEmail('')
      setNotes('')
      showToast({
        title: 'Staff assigned',
        message: 'Check-in staff permission granted for this event.',
        variant: 'success',
      })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Assignment failed',
        message: extractApiError(err, 'Could not assign check-in staff.'),
        variant: 'danger',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleRemove = async (staffId) => {
    try {
      await checkInApi.removeStaff(staffId)
      showToast({ title: 'Staff removed', message: 'Check-in access revoked.', variant: 'info' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Remove failed',
        message: extractApiError(err, 'Could not revoke check-in staff.'),
        variant: 'danger',
      })
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold text-slate-900">Authorized Check-In Staff</h2>
      <p className="mb-4 text-xs text-slate-500">
        Grant existing TicketBox accounts permission to validate and check in tickets for a specific event.
      </p>

      <form onSubmit={handleAssign} className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <select
            aria-label="Staff event"
            value={targetEventId}
            onChange={(e) => setEventId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-4">
          <input
            type="email"
            aria-label="Staff user email"
            placeholder="staff@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            required
          />
        </div>
        <div className="sm:col-span-2">
          <input
            type="text"
            aria-label="Staff gate notes"
            placeholder="Gate / Role"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving || !targetEventId || !email.trim()}
            className="w-full rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? 'Adding...' : 'Add Staff'}
          </button>
        </div>
      </form>

      {staffList.length === 0 ? (
        <EmptyState
          title="No check-in staff assigned yet"
          description="Only event organizers and admins can scan tickets until you assign gate staff."
        />
      ) : (
        <div className="divide-y divide-slate-100 text-sm">
          {staffList.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <div className="font-semibold text-slate-900">
                  {s.user_full_name} <span className="text-xs font-normal text-slate-500">({s.user_email})</span>
                </div>
                <div className="text-xs text-slate-500">
                  Event: <strong>{s.event_title}</strong>
                  {s.notes ? ` · ${s.notes}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleRemove(s.id)}
                className="rounded-lg border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
