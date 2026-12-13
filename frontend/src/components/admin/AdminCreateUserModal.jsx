import { UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { adminApi } from '../../api/adminApi'
import { extractApiError } from '../../api/client'
import { useToast } from '../../context/ToastContext'

const EMPTY_FORM = {
  full_name: '',
  email: '',
  password: '',
  role: 'CUSTOMER',
  organization_name: '',
  organizer_id: '',
}

export default function AdminCreateUserModal({ open, organizers = [], onClose, onCreated }) {
  const { showToast } = useToast()
  const [form, setForm] = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (!open) return null

  const verifiedOrganizers = organizers.filter((org) => org.verification_status === 'verified')
  const selectableOrganizers = verifiedOrganizers.length > 0 ? verifiedOrganizers : organizers

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.full_name.trim() || !form.email.trim() || !form.password) {
      setError('Full name, email, and password are required.')
      return
    }
    if (form.role === 'ORGANIZER' && !form.organization_name.trim()) {
      setError('Organization name is required for Organizer accounts.')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      }
      if (form.role === 'ORGANIZER') {
        payload.organization_name = form.organization_name.trim()
      }
      if (form.role === 'STAFF' && form.organizer_id) {
        payload.organizer_id = Number(form.organizer_id)
      }

      await adminApi.createUser(payload)
      showToast({
        title: 'User created',
        message: `${form.full_name.trim()} (${form.role}) is ready.`,
        variant: 'success',
      })
      setForm(EMPTY_FORM)
      onClose()
      await onCreated()
    } catch (err) {
      setError(extractApiError(err, 'Could not create user account.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-user-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 shadow-2xl">
        <div className="mb-5 flex items-center justify-between border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600/15 text-rose-500">
              <UserPlus size={18} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              <h2 id="create-user-modal-title" className="text-lg font-bold tracking-tight text-zinc-50">
                Add User / Staff
              </h2>
              <p className="text-xs text-zinc-400">
                Provision a Customer, Organizer, Check-in Staff, or Admin account.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="admin-create-full-name" className="mb-1 block text-xs font-medium text-zinc-300">
              Full Name
            </label>
            <input
              id="admin-create-full-name"
              type="text"
              value={form.full_name}
              onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
              placeholder="e.g. Ananya Sharma"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-create-email" className="mb-1 block text-xs font-medium text-zinc-300">
                Email Address
              </label>
              <input
                id="admin-create-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="name@ticketbox.in"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-create-password" className="mb-1 block text-xs font-medium text-zinc-300">
                Temporary Password
              </label>
              <input
                id="admin-create-password"
                type="password"
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                placeholder="Min 8 strong characters"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-create-role" className="mb-1 block text-xs font-medium text-zinc-300">
              Account Role
            </label>
            <select
              id="admin-create-role"
              value={form.role}
              onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm font-medium text-zinc-50 focus:border-rose-500 focus:outline-none"
            >
              <option value="CUSTOMER">Customer</option>
              <option value="ORGANIZER">Organizer (Auto-Verified)</option>
              <option value="STAFF">Check-in Staff</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>

          {form.role === 'ORGANIZER' && (
            <div>
              <label htmlFor="admin-create-org-name" className="mb-1 block text-xs font-medium text-zinc-300">
                Organization Name
              </label>
              <input
                id="admin-create-org-name"
                type="text"
                value={form.organization_name}
                onChange={(e) => setForm((p) => ({ ...p, organization_name: e.target.value }))}
                placeholder="e.g. Sunburn Live Pvt Ltd"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-zinc-400">
                An approved Organizer profile is created automatically.
              </p>
            </div>
          )}

          {form.role === 'STAFF' && (
            <div>
              <label htmlFor="admin-create-staff-org" className="mb-1 block text-xs font-medium text-zinc-300">
                Assigned Organizer (Optional)
              </label>
              <select
                id="admin-create-staff-org"
                value={form.organizer_id}
                onChange={(e) => setForm((p) => ({ ...p, organizer_id: e.target.value }))}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 focus:border-rose-500 focus:outline-none"
              >
                <option value="">Assign later per event</option>
                {selectableOrganizers.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.organization_name} ({org.user_email})
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-zinc-400">
                Grants gate check-in access to existing events managed by the selected organizer.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
