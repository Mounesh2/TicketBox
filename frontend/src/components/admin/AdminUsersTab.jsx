import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { adminApi } from '../../api/adminApi'
import { extractApiError } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import AdminCreateUserModal from './AdminCreateUserModal'

const ROLE_FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'CUSTOMER', label: 'Customers' },
  { id: 'ORGANIZER', label: 'Organizers' },
  { id: 'STAFF', label: 'Check-in Staff' },
  { id: 'ADMIN', label: 'Admins' },
]

export default function AdminUsersTab({
  users,
  organizers = [],
  currentUserId,
  onRefresh,
}) {
  const { showToast } = useToast()
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [busyId, setBusyId] = useState(null)
  const [createOpen, setCreateOpen] = useState(false)

  const handleUpdateUser = async (userId, payload) => {
    setBusyId(userId)
    try {
      await adminApi.updateUser(userId, payload)
      showToast({ title: 'User updated', message: 'Account permissions saved.', variant: 'success' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Update failed',
        message: extractApiError(err, 'Could not update user.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  const filtered = users.filter((u) => {
    const isStaff = u.role === 'STAFF' || Boolean(u.is_check_in_staff)
    let matchesRole = true
    if (roleFilter === 'CUSTOMER') {
      matchesRole = u.role === 'CUSTOMER' && !u.is_check_in_staff
    } else if (roleFilter === 'STAFF') {
      matchesRole = isStaff
    } else if (roleFilter !== 'ALL') {
      matchesRole = u.role === roleFilter
    }
    const q = search.trim().toLowerCase()
    const matchesSearch =
      !q || u.email.toLowerCase().includes(q) || u.full_name.toLowerCase().includes(q)
    return matchesRole && matchesSearch
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
        <div className="flex flex-wrap gap-2">
          {ROLE_FILTERS.map((role) => (
            <button
              key={role.id}
              type="button"
              onClick={() => setRoleFilter(role.id)}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                roleFilter === role.id
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50'
              }`}
            >
              {role.label}
            </button>
          ))}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <input
            type="search"
            placeholder="Search name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-1.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none sm:w-64"
          />
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-500"
          >
            <UserPlus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>+ Add User / Staff</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-800 bg-zinc-950/70 text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {filtered.map((u) => {
              const isSelf = u.id === currentUserId
              const selectValue =
                u.role === 'STAFF' || (u.role === 'CUSTOMER' && u.is_check_in_staff)
                  ? 'STAFF'
                  : u.role
              return (
                <tr key={u.id} className="hover:bg-zinc-800/40">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-zinc-50">{u.full_name}</div>
                    <div className="text-xs text-zinc-400">{u.email}</div>
                    {u.organization_name && (
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-400">
                        <span>{u.organization_name}</span>
                        {u.organizer_verification_status && (
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 capitalize text-zinc-200">
                            {u.organizer_verification_status}
                          </span>
                        )}
                      </div>
                    )}
                    {u.assigned_events_count > 0 && (
                      <div className="mt-1 text-[11px] text-zinc-400">
                        Gate staff on {u.assigned_events_count} event(s)
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Role for ${u.email}`}
                      disabled={busyId === u.id || isSelf}
                      value={selectValue}
                      onChange={(e) => handleUpdateUser(u.id, { role: e.target.value })}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs font-semibold text-zinc-100 focus:border-rose-500 focus:outline-none disabled:opacity-60"
                    >
                      <option value="CUSTOMER">CUSTOMER</option>
                      <option value="ORGANIZER">ORGANIZER</option>
                      <option value="STAFF">STAFF</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                        u.is_active
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {u.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-2">
                      {u.role === 'ORGANIZER' &&
                        u.organizer_verification_status &&
                        u.organizer_verification_status !== 'verified' && (
                          <button
                            type="button"
                            disabled={busyId === u.id}
                            onClick={() =>
                              handleUpdateUser(u.id, { verification_status: 'verified' })
                            }
                            className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-emerald-500"
                          >
                            Approve Organizer
                          </button>
                        )}
                      {!isSelf && (
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => handleUpdateUser(u.id, { is_active: !u.is_active })}
                          className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
                        >
                          {u.is_active ? 'Disable' : 'Activate'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <AdminCreateUserModal
        open={createOpen}
        organizers={organizers}
        onClose={() => setCreateOpen(false)}
        onCreated={onRefresh}
      />
    </div>
  )
}
