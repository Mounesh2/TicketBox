import { Tag, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { extractApiError } from '../../api/client'
import { organizerApi } from '../../api/organizerApi'
import { useToast } from '../../context/ToastContext'
import { formatEventDateTime, formatPaise } from '../../utils/formatters'
import EmptyState from '../EmptyState'
import LoadingSpinner from '../LoadingSpinner'

const INITIAL_FORM = {
  code: '',
  event: '',
  discount_type: 'PERCENT',
  discount_value: '10',
  max_uses: '',
  valid_until: '',
}

export default function OrganizerPromoCodesTab({ events = [] }) {
  const { showToast } = useToast()
  const [promoCodes, setPromoCodes] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState(INITIAL_FORM)

  const loadPromos = useCallback(async () => {
    if (typeof organizerApi.getPromoCodes !== 'function') {
      setPromoCodes([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const data = await organizerApi.getPromoCodes()
      setPromoCodes(Array.isArray(data) ? data : [])
    } catch (err) {
      showToast({
        title: 'Promo codes unavailable',
        message: extractApiError(err, 'Could not load promo codes.'),
        variant: 'danger',
      })
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    loadPromos()
  }, [loadPromos])

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!form.code.trim()) {
      showToast({ title: 'Code required', message: 'Enter a promo code.', variant: 'danger' })
      return
    }

    const numericValue = Number(form.discount_value)
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      showToast({ title: 'Invalid discount', message: 'Enter a positive discount value.', variant: 'danger' })
      return
    }

    const discountValueForApi =
      form.discount_type === 'FLAT_PAISE' ? Math.round(numericValue * 100) : Math.round(numericValue)

    setSubmitting(true)
    try {
      await organizerApi.createPromoCode({
        code: form.code.trim().toUpperCase(),
        event: form.event ? Number(form.event) : null,
        discount_type: form.discount_type,
        discount_value: discountValueForApi,
        max_uses: form.max_uses ? Number(form.max_uses) : null,
        valid_until: form.valid_until ? new Date(form.valid_until).toISOString() : null,
      })
      setForm(INITIAL_FORM)
      showToast({
        title: 'Promo code created',
        message: 'Customers can apply this code at checkout.',
        variant: 'success',
      })
      await loadPromos()
    } catch (err) {
      showToast({
        title: 'Could not create promo code',
        message: extractApiError(err, 'Please verify the promo code details.'),
        variant: 'danger',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const toggleActive = async (promo) => {
    try {
      const updated = await organizerApi.updatePromoCode(promo.id, { is_active: !promo.is_active })
      setPromoCodes((prev) => prev.map((p) => (p.id === promo.id ? updated : p)))
    } catch (err) {
      showToast({
        title: 'Update failed',
        message: extractApiError(err, 'Could not update promo code.'),
        variant: 'danger',
      })
    }
  }

  const handleDelete = async (promoId) => {
    try {
      await organizerApi.deletePromoCode(promoId)
      setPromoCodes((prev) => prev.filter((p) => p.id !== promoId))
      showToast({ title: 'Promo code deleted', message: 'Removed successfully.', variant: 'info' })
    } catch (err) {
      showToast({
        title: 'Delete failed',
        message: extractApiError(err, 'Could not delete promo code.'),
        variant: 'danger',
      })
    }
  }

  const inputClass =
    'mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none'

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
        <div className="mb-4 flex items-center gap-2">
          <Tag size={18} strokeWidth={1.75} className="text-rose-500" aria-hidden="true" />
          <h2 className="text-lg font-bold text-zinc-50">Create Promo Code</h2>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="promo-code-input" className="block text-xs font-semibold text-zinc-300">
              Promo Code
            </label>
            <input
              id="promo-code-input"
              type="text"
              placeholder="EARLY20"
              value={form.code}
              onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="promo-event-select" className="block text-xs font-semibold text-zinc-300">
              Event Scope
            </label>
            <select
              id="promo-event-select"
              value={form.event}
              onChange={(e) => setForm((p) => ({ ...p, event: e.target.value }))}
              className={inputClass}
            >
              <option value="">All My Events</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="promo-type-select" className="block text-xs font-semibold text-zinc-300">
              Discount Type
            </label>
            <select
              id="promo-type-select"
              value={form.discount_type}
              onChange={(e) => setForm((p) => ({ ...p, discount_type: e.target.value }))}
              className={inputClass}
            >
              <option value="PERCENT">Percentage (%)</option>
              <option value="FLAT_PAISE">Flat Discount (INR)</option>
            </select>
          </div>

          <div>
            <label htmlFor="promo-value-input" className="block text-xs font-semibold text-zinc-300">
              {form.discount_type === 'PERCENT' ? 'Discount Percent (1-100)' : 'Discount Amount (INR)'}
            </label>
            <input
              id="promo-value-input"
              type="number"
              min="1"
              max={form.discount_type === 'PERCENT' ? '100' : undefined}
              value={form.discount_value}
              onChange={(e) => setForm((p) => ({ ...p, discount_value: e.target.value }))}
              className={`${inputClass} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="promo-max-uses" className="block text-xs font-semibold text-zinc-300">
              Max Uses (Optional)
            </label>
            <input
              id="promo-max-uses"
              type="number"
              min="1"
              placeholder="Unlimited"
              value={form.max_uses}
              onChange={(e) => setForm((p) => ({ ...p, max_uses: e.target.value }))}
              className={`${inputClass} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="promo-valid-until" className="block text-xs font-semibold text-zinc-300">
              Valid Until (Optional)
            </label>
            <input
              id="promo-valid-until"
              type="datetime-local"
              value={form.valid_until}
              onChange={(e) => setForm((p) => ({ ...p, valid_until: e.target.value }))}
              className={inputClass}
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Promo Code'}
            </button>
          </div>
        </form>
      </div>

      {loading ? (
        <LoadingSpinner dark label="Loading promo codes..." />
      ) : promoCodes.length === 0 ? (
        <EmptyState
          dark
          title="No promo codes yet"
          description="Create a discount coupon above to boost early-bird or group ticket conversions."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-800 bg-zinc-950/70 text-xs uppercase text-zinc-400">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Discount</th>
                <th className="px-4 py-3">Usage</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {promoCodes.map((promo) => (
                <tr key={promo.id} className="hover:bg-zinc-800/40">
                  <td className="px-4 py-3 font-mono font-bold text-zinc-50">{promo.code}</td>
                  <td className="px-4 py-3 text-zinc-300">{promo.event_title || 'All Events'}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums text-rose-500">
                    {promo.discount_type === 'PERCENT'
                      ? `${promo.discount_value}% OFF`
                      : `${formatPaise(promo.discount_value)} OFF`}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-zinc-300">
                    {promo.used_count} / {promo.max_uses ?? '∞'}
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-400">
                    {promo.valid_until ? formatEventDateTime(promo.valid_until) : 'No expiry'}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleActive(promo)}
                      className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                        promo.is_active
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {promo.is_active ? 'Active' : 'Paused'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(promo.id)}
                      aria-label={`Delete ${promo.code}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
                    >
                      <Trash2 size={12} strokeWidth={1.75} aria-hidden="true" />
                      <span>Delete</span>
                    </button>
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
