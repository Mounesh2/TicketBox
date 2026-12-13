import { useState } from 'react'
import { adminApi } from '../../api/adminApi'
import { extractApiError } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import EmptyState from '../EmptyState'

export default function AdminOrganizersTab({ organizers, onRefresh }) {
  const { showToast } = useToast()
  const [busyId, setBusyId] = useState(null)

  const handleStatus = async (orgId, action) => {
    setBusyId(orgId)
    try {
      if (action === 'verify') {
        await adminApi.verifyOrganizer(orgId)
        showToast({ title: 'Organizer verified', message: 'Profile verified.', variant: 'success' })
      } else {
        await adminApi.rejectOrganizer(orgId)
        showToast({ title: 'Organizer rejected', message: 'Profile rejected.', variant: 'info' })
      }
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Action failed',
        message: extractApiError(err, 'Could not update organizer.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  if (organizers.length === 0) {
    return (
      <EmptyState
        dark
        title="No organizer profiles yet"
        description="Registered organizer profiles appear here for verification."
      />
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-zinc-800 bg-zinc-950/70 text-xs uppercase text-zinc-400">
          <tr>
            <th className="px-4 py-3">Organization</th>
            <th className="px-4 py-3">Owner</th>
            <th className="px-4 py-3">Events</th>
            <th className="px-4 py-3">Verification</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {organizers.map((org) => (
            <tr key={org.id} className="hover:bg-zinc-800/40">
              <td className="px-4 py-3 font-semibold text-zinc-50">{org.organization_name}</td>
              <td className="px-4 py-3">
                <div className="text-zinc-200">{org.user_full_name}</div>
                <div className="text-xs text-zinc-400">{org.user_email}</div>
              </td>
              <td className="px-4 py-3 tabular-nums text-zinc-300">{org.events_count}</td>
              <td className="px-4 py-3">
                <span className="rounded-md bg-zinc-800 px-2.5 py-0.5 text-xs font-semibold capitalize text-zinc-200">
                  {org.verification_status}
                </span>
              </td>
              <td className="px-4 py-3 text-right">
                <div className="inline-flex gap-2">
                  {org.verification_status !== 'verified' && (
                    <button
                      type="button"
                      disabled={busyId === org.id}
                      onClick={() => handleStatus(org.id, 'verify')}
                      className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      Verify
                    </button>
                  )}
                  {org.verification_status !== 'rejected' && (
                    <button
                      type="button"
                      disabled={busyId === org.id}
                      onClick={() => handleStatus(org.id, 'reject')}
                      className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
                    >
                      Reject
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
