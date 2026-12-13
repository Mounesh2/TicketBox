import { CalendarPlus, Plus, Trash2, Video, X } from 'lucide-react'
import { useState } from 'react'
import { adminApi } from '../../api/adminApi'
import { extractApiError } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { getYouTubeEmbedUrl } from '../../utils/youtube'

const INITIAL_EVENT_STATE = {
  organizer_id: '',
  category: '',
  title: '',
  description: '',
  venue_name: '',
  city: '',
  state: '',
  start_datetime: '',
  end_datetime: '',
  capacity: '200',
  poster_url: '',
  promo_video_url: '',
  youtube_video_url: '',
  publish_immediately: true,
}

const DEFAULT_TIER = {
  name: 'General Admission',
  description: '',
  price_inr: '499',
  total_quantity: '100',
  max_per_booking: '10',
}

export default function AdminListEventModal({
  open,
  organizers = [],
  categories = [],
  onClose,
  onCreated,
}) {
  const { showToast } = useToast()
  const [form, setForm] = useState(INITIAL_EVENT_STATE)
  const [posterFile, setPosterFile] = useState(null)
  const [tiers, setTiers] = useState([DEFAULT_TIER])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (!open) return null

  const approvedOrganizers = organizers.filter((o) => o.verification_status === 'verified')

  const updateTier = (index, key, value) => {
    setTiers((prev) => prev.map((tier, idx) => (idx === index ? { ...tier, [key]: value } : tier)))
  }

  const addTier = () => {
    setTiers((prev) => [
      ...prev,
      { name: '', description: '', price_inr: '999', total_quantity: '50', max_per_booking: '10' },
    ])
  }

  const removeTier = (index) => {
    setTiers((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (
      !form.category ||
      !form.title.trim() ||
      !form.venue_name.trim() ||
      !form.city.trim() ||
      !form.start_datetime ||
      !form.end_datetime
    ) {
      setError('Fill in category, title, venue, city, start date, and end date.')
      return
    }

    const startDate = new Date(form.start_datetime)
    const endDate = new Date(form.end_datetime)
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      setError('Event end date and time must be after the start date and time.')
      return
    }

    if (form.youtube_video_url.trim() && !getYouTubeEmbedUrl(form.youtube_video_url)) {
      setError('Enter a valid youtube.com or youtu.be link.')
      return
    }

    const formattedTiers = []
    for (const tier of tiers) {
      if (!tier.name.trim()) continue
      const priceInr = Number(tier.price_inr)
      const qty = Number(tier.total_quantity)
      const maxPer = Number(tier.max_per_booking || 10)
      if (Number.isNaN(priceInr) || priceInr < 0 || Number.isNaN(qty) || qty < 1) {
        setError(`Check price and quantity for ticket tier "${tier.name}".`)
        return
      }
      formattedTiers.push({
        name: tier.name.trim(),
        description: tier.description.trim(),
        price_paise: Math.round(priceInr * 100),
        total_quantity: qty,
        max_per_booking: maxPer,
      })
    }

    setSubmitting(true)
    try {
      let payload
      if (posterFile) {
        const fd = new FormData()
        if (form.organizer_id) fd.append('organizer_id', form.organizer_id)
        fd.append('category', String(Number(form.category)))
        fd.append('title', form.title.trim())
        fd.append('description', form.description.trim() || form.title.trim())
        fd.append('venue_name', form.venue_name.trim())
        fd.append('city', form.city.trim())
        if (form.state.trim()) fd.append('state', form.state.trim())
        fd.append('start_datetime', startDate.toISOString())
        fd.append('end_datetime', endDate.toISOString())
        fd.append('capacity', String(Number(form.capacity) || 100))
        fd.append('banner_image', posterFile)
        if (form.poster_url.trim()) fd.append('poster_url', form.poster_url.trim())
        if (form.promo_video_url.trim()) fd.append('promo_video_url', form.promo_video_url.trim())
        if (form.youtube_video_url.trim()) fd.append('youtube_video_url', form.youtube_video_url.trim())
        fd.append('publish_immediately', String(Boolean(form.publish_immediately)))
        if (formattedTiers.length > 0) fd.append('ticket_types', JSON.stringify(formattedTiers))
        payload = fd
      } else {
        payload = {
          organizer_id: form.organizer_id ? Number(form.organizer_id) : null,
          category: Number(form.category),
          title: form.title.trim(),
          description: form.description.trim() || form.title.trim(),
          venue_name: form.venue_name.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          start_datetime: startDate.toISOString(),
          end_datetime: endDate.toISOString(),
          capacity: Number(form.capacity) || 100,
          poster_url: form.poster_url.trim() || null,
          promo_video_url: form.promo_video_url.trim() || null,
          youtube_video_url: form.youtube_video_url.trim() || null,
          publish_immediately: Boolean(form.publish_immediately),
          ticket_types: formattedTiers,
        }
      }

      await adminApi.createEvent(payload)
      showToast({
        title: form.publish_immediately ? 'Event listed & published' : 'Event created',
        message: `${form.title.trim()} has been added to TicketBox.`,
        variant: 'success',
      })
      setForm(INITIAL_EVENT_STATE)
      setPosterFile(null)
      setTiers([DEFAULT_TIER])
      onClose()
      await onCreated()
    } catch (err) {
      setError(extractApiError(err, 'Could not create event.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-list-event-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="my-8 w-full max-w-3xl rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 shadow-2xl">
        <div className="mb-5 flex items-center justify-between border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600/15 text-rose-500">
              <CalendarPlus size={18} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              <h2 id="admin-list-event-modal-title" className="text-lg font-bold tracking-tight text-zinc-50">
                List Your Event
              </h2>
              <p className="text-xs text-zinc-400">
                Publish a new event directly on behalf of any verified organizer.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close list event modal"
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-event-organizer" className="mb-1 block text-xs font-medium text-zinc-300">
                Host Organizer
              </label>
              <select
                id="admin-event-organizer"
                value={form.organizer_id}
                onChange={(e) => setForm((p) => ({ ...p, organizer_id: e.target.value }))}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 focus:border-rose-500 focus:outline-none"
              >
                <option value="">TicketBox Official (Admin Studio)</option>
                {approvedOrganizers.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.organization_name} ({org.user_email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="admin-event-category" className="mb-1 block text-xs font-medium text-zinc-300">
                Category
              </label>
              <select
                id="admin-event-category"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 focus:border-rose-500 focus:outline-none"
              >
                <option value="">Select category...</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="admin-event-title" className="mb-1 block text-xs font-medium text-zinc-300">
              Event Title
            </label>
            <input
              id="admin-event-title"
              type="text"
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Midnight Electronic Tour 2026"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-event-description" className="mb-1 block text-xs font-medium text-zinc-300">
              Description
            </label>
            <textarea
              id="admin-event-description"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Highlight artists, schedule, and venue details..."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="admin-event-venue" className="mb-1 block text-xs font-medium text-zinc-300">
                Venue Name
              </label>
              <input
                id="admin-event-venue"
                type="text"
                value={form.venue_name}
                onChange={(e) => setForm((p) => ({ ...p, venue_name: e.target.value }))}
                placeholder="e.g. Palace Grounds"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-event-city" className="mb-1 block text-xs font-medium text-zinc-300">
                City
              </label>
              <input
                id="admin-event-city"
                type="text"
                value={form.city}
                onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                placeholder="Bengaluru"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-event-capacity" className="mb-1 block text-xs font-medium text-zinc-300">
                Total Capacity
              </label>
              <input
                id="admin-event-capacity"
                type="number"
                min="1"
                value={form.capacity}
                onChange={(e) => setForm((p) => ({ ...p, capacity: e.target.value }))}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm tabular-nums text-zinc-50 focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-event-start" className="mb-1 block text-xs font-medium text-zinc-300">
                Start Date &amp; Time
              </label>
              <input
                id="admin-event-start"
                type="datetime-local"
                value={form.start_datetime}
                onChange={(e) => setForm((p) => ({ ...p, start_datetime: e.target.value }))}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 focus:border-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-event-end" className="mb-1 block text-xs font-medium text-zinc-300">
                End Date &amp; Time
              </label>
              <input
                id="admin-event-end"
                type="datetime-local"
                value={form.end_datetime}
                onChange={(e) => setForm((p) => ({ ...p, end_datetime: e.target.value }))}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 focus:border-rose-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Rich Media Inputs */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <Video size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Media &amp; Trailers</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="admin-event-poster-file" className="mb-1 block text-xs text-zinc-400">
                  Upload Thumbnail Image
                </label>
                <input
                  id="admin-event-poster-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setPosterFile(e.target.files?.[0] || null)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300"
                />
              </div>
              <div>
                <label htmlFor="admin-event-poster-url" className="mb-1 block text-xs text-zinc-400">
                  Or Thumbnail Image URL
                </label>
                <input
                  id="admin-event-poster-url"
                  type="url"
                  value={form.poster_url}
                  onChange={(e) => setForm((p) => ({ ...p, poster_url: e.target.value }))}
                  placeholder="https://images.example.com/poster.jpg"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="admin-event-promo-video" className="mb-1 block text-xs text-zinc-400">
                  Hover Preview Video URL (.mp4 / .webm)
                </label>
                <input
                  id="admin-event-promo-video"
                  type="url"
                  value={form.promo_video_url}
                  onChange={(e) => setForm((p) => ({ ...p, promo_video_url: e.target.value }))}
                  placeholder="https://cdn.example.com/teaser.mp4"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="admin-event-youtube" className="mb-1 block text-xs text-zinc-400">
                  YouTube Trailer / Aftermovie URL
                </label>
                <input
                  id="admin-event-youtube"
                  type="url"
                  value={form.youtube_video_url}
                  onChange={(e) => setForm((p) => ({ ...p, youtube_video_url: e.target.value }))}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Ticket Tiers */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Ticket Tiers
              </span>
              <button
                type="button"
                onClick={addTier}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                Add Tier
              </button>
            </div>
            <div className="space-y-2">
              {tiers.map((tier, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    placeholder="Tier name (e.g. VIP)"
                    aria-label={`Tier ${idx + 1} name`}
                    value={tier.name}
                    onChange={(e) => updateTier(idx, 'name', e.target.value)}
                    className="col-span-5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-50 placeholder:text-zinc-500"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Price (INR)"
                    aria-label={`Tier ${idx + 1} price INR`}
                    value={tier.price_inr}
                    onChange={(e) => updateTier(idx, 'price_inr', e.target.value)}
                    className="col-span-3 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs tabular-nums text-zinc-50"
                  />
                  <input
                    type="number"
                    min="1"
                    placeholder="Qty"
                    aria-label={`Tier ${idx + 1} quantity`}
                    value={tier.total_quantity}
                    onChange={(e) => updateTier(idx, 'total_quantity', e.target.value)}
                    className="col-span-3 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs tabular-nums text-zinc-50"
                  />
                  <button
                    type="button"
                    aria-label={`Remove tier ${idx + 1}`}
                    onClick={() => removeTier(idx)}
                    className="col-span-1 flex items-center justify-center rounded-lg border border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
                  >
                    <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs font-medium text-zinc-200">
            <input
              type="checkbox"
              checked={form.publish_immediately}
              onChange={(e) => setForm((p) => ({ ...p, publish_immediately: e.target.checked }))}
              className="h-4 w-4 rounded border-zinc-700 accent-rose-600"
            />
            <span>Publish immediately to public TicketBox catalog</span>
          </label>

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
              {submitting ? 'Publishing...' : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
