import { useCallback, useEffect, useState } from 'react'
import { extractApiError } from '../../api/client'
import { organizerApi } from '../../api/organizerApi'
import { useToast } from '../../context/ToastContext'
import { formatPaise } from '../../utils/formatters'
import ErrorAlert from '../ErrorAlert'
import LoadingSpinner from '../LoadingSpinner'

const VENUE_TYPES = [
  { value: 'auditorium', label: 'Auditorium' },
  { value: 'theatre', label: 'Theatre' },
  { value: 'concert', label: 'Concert' },
  { value: 'stadium', label: 'Stadium' },
  { value: 'conference', label: 'Conference' },
]

const PRESET_SECTIONS = [
  {
    name: 'VIP Section',
    category_name: 'VIP',
    price_inr: '2999',
    max_per_booking: '6',
    rows_csv: 'A, B',
    seats_per_row: '5',
  },
  {
    name: 'Premium Section',
    category_name: 'Premium',
    price_inr: '1499',
    max_per_booking: '6',
    rows_csv: 'C, D',
    seats_per_row: '5',
  },
  {
    name: 'Economy Section',
    category_name: 'Economy',
    price_inr: '799',
    max_per_booking: '8',
    rows_csv: 'E',
    seats_per_row: '5',
  },
]

export default function OrganizerSeatingPanel({ event, onRefresh }) {
  const { showToast } = useToast()
  const [venueType, setVenueType] = useState(
    event.venue_type && event.venue_type !== 'general' ? event.venue_type : 'auditorium',
  )
  const [stageLabel, setStageLabel] = useState(event.stage_label || 'STAGE')
  const [sections, setSections] = useState(PRESET_SECTIONS)
  const [seatMap, setSeatMap] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)

  const loadSeating = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const data = await organizerApi.getSeating(event.id)
      setSeatMap(data)
      if (data.has_seat_map && data.sections?.length > 0) {
        setVenueType(data.venue_type || 'auditorium')
        setStageLabel(data.stage_label || 'STAGE')
        setSections(
          data.sections.map((sec) => ({
            name: sec.name,
            category_name: sec.ticket_type_name,
            price_inr: String(sec.price_paise / 100),
            max_per_booking: String(sec.max_per_booking || 6),
            rows_csv: sec.rows.map((r) => r.row_label).join(', '),
            seats_per_row: String(sec.rows[0]?.seats?.length || 5),
          })),
        )
      }
    } catch (err) {
      setLoadError(extractApiError(err, 'Could not load current seating configuration.'))
    } finally {
      setLoading(false)
    }
  }, [event.id])

  useEffect(() => {
    loadSeating()
  }, [loadSeating])

  const updateSectionField = (index, field, value) => {
    setSections((prev) => prev.map((sec, idx) => (idx === index ? { ...sec, [field]: value } : sec)))
  }

  const addSection = () => {
    setSections((prev) => [
      ...prev,
      {
        name: `Section ${prev.length + 1}`,
        category_name: `Tier ${prev.length + 1}`,
        price_inr: '999',
        max_per_booking: '6',
        rows_csv: 'F',
        seats_per_row: '5',
      },
    ])
  }

  const removeSection = (index) => {
    if (sections.length <= 1) return
    setSections((prev) => prev.filter((_, idx) => idx !== index))
  }

  const totalPlannedSeats = sections.reduce((sum, sec) => {
    const rowCount = sec.rows_csv
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean).length
    return sum + rowCount * (Number(sec.seats_per_row) || 0)
  }, 0)

  const handleSaveLayout = async (e) => {
    e.preventDefault()
    setSaveError('')

    const preparedSections = []
    for (let i = 0; i < sections.length; i += 1) {
      const sec = sections[i]
      const rows = sec.rows_csv
        .split(',')
        .map((r) => r.trim().toUpperCase())
        .filter(Boolean)
      const seatsPerRow = Number(sec.seats_per_row)
      const priceInr = Number(sec.price_inr)
      if (!sec.name.trim() || !sec.category_name.trim()) {
        const msg = `Section ${i + 1} requires both a section name and a category name.`
        setSaveError(msg)
        showToast({ title: 'Invalid seating section', message: msg, variant: 'danger' })
        return
      }
      if (rows.length === 0 || !Number.isInteger(seatsPerRow) || seatsPerRow < 1 || seatsPerRow > 100) {
        const msg = `Section "${sec.name.trim()}" needs valid row labels and 1-100 seats per row.`
        setSaveError(msg)
        showToast({ title: 'Invalid seating rows', message: msg, variant: 'danger' })
        return
      }
      if (sec.price_inr === '' || Number.isNaN(priceInr) || priceInr < 0) {
        const msg = `Section "${sec.name.trim()}" requires a non-negative price.`
        setSaveError(msg)
        showToast({ title: 'Invalid price', message: msg, variant: 'danger' })
        return
      }
      preparedSections.push({
        name: sec.name.trim(),
        category_name: sec.category_name.trim(),
        price_paise: Math.round(priceInr * 100),
        max_per_booking: Math.max(1, Number(sec.max_per_booking) || 6),
        rows,
        seats_per_row: seatsPerRow,
      })
    }

    if (totalPlannedSeats > Number(event.capacity)) {
      const msg = `Total configured seats (${totalPlannedSeats}) exceed event capacity (${event.capacity}).`
      setSaveError(msg)
      showToast({ title: 'Capacity exceeded', message: msg, variant: 'danger' })
      return
    }

    setSaving(true)
    try {
      const payload = {
        venue_type: venueType,
        stage_label: stageLabel.trim() || 'STAGE',
        sections: preparedSections,
      }
      const updated = await organizerApi.configureSeating(event.id, payload)
      setSeatMap(updated)
      showToast({
        title: 'Seat layout saved',
        message: `${updated.counts?.total || 0} seats configured under ${updated.venue_type}.`,
        variant: 'success',
      })
      if (onRefresh) await onRefresh()
    } catch (err) {
      const msg = extractApiError(err, 'Could not configure venue seating.')
      setSaveError(msg)
      showToast({
        title: 'Seating configuration failed',
        message: msg,
        variant: 'danger',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleToggleSeat = async (seat) => {
    if (seat.status === 'reserved' || seat.status === 'booked') return
    const nextStatus = seat.status === 'available' ? 'unavailable' : 'available'
    try {
      await organizerApi.updateSeatStatus(event.id, seat.id, nextStatus)
      await loadSeating()
      if (onRefresh) await onRefresh()
    } catch (err) {
      showToast({
        title: 'Update failed',
        message: extractApiError(err, 'Could not toggle seat availability.'),
        variant: 'danger',
      })
    }
  }

  if (loading) return <LoadingSpinner dark label="Loading seating configuration..." />

  const exceedsCapacity = totalPlannedSeats > Number(event.capacity || 0)

  return (
    <div className="mt-3 space-y-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
      {loadError && <ErrorAlert dark message={loadError} onRetry={loadSeating} />}
      {saveError && <ErrorAlert dark message={saveError} />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-zinc-50">Venue Seating Configuration</h4>
          <p className="mt-0.5 text-xs text-zinc-400">
            Configure sections, rows, seat counts, and prices{' '}
            <span
              className={`ml-1 inline-block rounded px-2 py-0.5 font-semibold tabular-nums ${
                exceedsCapacity
                  ? 'bg-rose-500/15 text-rose-400'
                  : 'bg-zinc-800 text-zinc-200'
              }`}
            >
              Planned: {totalPlannedSeats} / {event.capacity} capacity
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSections(PRESET_SECTIONS)}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
        >
          Load VIP/Premium/Economy Preset
        </button>
      </div>

      <form onSubmit={handleSaveLayout} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`seating-venue-type-${event.id}`} className="block text-xs font-semibold text-zinc-300">
              Venue Type
            </label>
            <select
              id={`seating-venue-type-${event.id}`}
              aria-label="Venue type"
              value={venueType}
              onChange={(e) => setVenueType(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            >
              {VENUE_TYPES.map((vt) => (
                <option key={vt.value} value={vt.value}>
                  {vt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`seating-stage-label-${event.id}`} className="block text-xs font-semibold text-zinc-300">
              Stage Header Label
            </label>
            <input
              id={`seating-stage-label-${event.id}`}
              type="text"
              aria-label="Stage header label"
              value={stageLabel}
              onChange={(e) => setStageLabel(e.target.value)}
              placeholder="STAGE"
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Explicit Column Headers */}
        <div className="hidden grid-cols-12 gap-2 px-3 text-[11px] font-semibold uppercase tracking-wide text-zinc-400 sm:grid">
          <div className="col-span-3">Section Name</div>
          <div className="col-span-2">Tier Name</div>
          <div className="col-span-2">Price (₹)</div>
          <div className="col-span-2">Row Labels</div>
          <div className="col-span-2">Seats / Row</div>
          <div className="col-span-1 text-right">Remove</div>
        </div>

        <div className="space-y-2.5">
          {sections.map((sec, idx) => (
            <div
              key={idx}
              className="grid grid-cols-2 gap-2 rounded-lg border border-zinc-800 bg-zinc-900 p-3 sm:grid-cols-12"
            >
              <div className="col-span-2 sm:col-span-3">
                <span className="mb-1 block text-[11px] font-medium text-zinc-400 sm:hidden">
                  Section Name
                </span>
                <input
                  type="text"
                  aria-label={`Section ${idx + 1} name`}
                  placeholder="e.g. VIP Section"
                  value={sec.name}
                  onChange={(e) => updateSectionField(idx, 'name', e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <span className="mb-1 block text-[11px] font-medium text-zinc-400 sm:hidden">
                  Tier Name
                </span>
                <input
                  type="text"
                  aria-label={`Section ${idx + 1} category`}
                  placeholder="e.g. VIP"
                  value={sec.category_name}
                  onChange={(e) => updateSectionField(idx, 'category_name', e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <span className="mb-1 block text-[11px] font-medium text-zinc-400 sm:hidden">
                  Price (₹)
                </span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  aria-label={`Section ${idx + 1} price`}
                  placeholder="1499"
                  value={sec.price_inr}
                  onChange={(e) => updateSectionField(idx, 'price_inr', e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs tabular-nums text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <span className="mb-1 block text-[11px] font-medium text-zinc-400 sm:hidden">
                  Row Labels
                </span>
                <input
                  type="text"
                  aria-label={`Section ${idx + 1} rows`}
                  placeholder="A, B"
                  value={sec.rows_csv}
                  onChange={(e) => updateSectionField(idx, 'rows_csv', e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <span className="mb-1 block text-[11px] font-medium text-zinc-400 sm:hidden">
                  Seats / Row
                </span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  aria-label={`Section ${idx + 1} seats per row`}
                  placeholder="10"
                  value={sec.seats_per_row}
                  onChange={(e) => updateSectionField(idx, 'seats_per_row', e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs tabular-nums text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div className="flex items-end justify-end sm:col-span-1">
                <button
                  type="button"
                  disabled={sections.length <= 1}
                  onClick={() => removeSection(idx)}
                  aria-label={`Remove section ${idx + 1}`}
                  className="w-full rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 disabled:opacity-40"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={addSection}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
          >
            + Add Section
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
          >
            {saving ? 'Generating Seats...' : 'Save Seat Layout'}
          </button>
        </div>
      </form>

      {seatMap?.has_seat_map && seatMap.sections?.length > 0 && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-zinc-200">
              Seat Availability Toggle (Click a green/grey seat to mark unavailable or available)
            </div>
            {seatMap.counts && (
              <div className="flex flex-wrap gap-2 text-[11px] font-semibold tabular-nums">
                <span className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-200">
                  Total: {seatMap.counts.total ?? 0}
                </span>
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-400">
                  Available: {seatMap.counts.available ?? 0}
                </span>
                <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-400">
                  Reserved: {seatMap.counts.reserved ?? 0}
                </span>
                <span className="rounded bg-rose-500/15 px-2 py-0.5 text-rose-400">
                  Booked: {seatMap.counts.booked ?? 0}
                </span>
              </div>
            )}
          </div>
          <div className="space-y-3 overflow-x-auto">
            {seatMap.sections.map((sec) => (
              <div key={sec.id} className="space-y-1">
                <div className="text-xs font-semibold text-zinc-200">
                  {sec.name} ·{' '}
                  <span className="tabular-nums text-rose-400">
                    {formatPaise(sec.price_paise, sec.currency)}
                  </span>
                </div>
                {sec.rows.map((row) => (
                  <div key={row.row_label} className="flex items-center gap-1.5">
                    <span className="w-5 text-[11px] font-bold text-zinc-400">{row.row_label}</span>
                    {row.seats.map((seat) => (
                      <button
                        key={seat.id}
                        type="button"
                        disabled={seat.status === 'reserved' || seat.status === 'booked'}
                        onClick={() => handleToggleSeat(seat)}
                        className={`rounded border px-2 py-1 text-[11px] font-bold tabular-nums transition ${
                          seat.status === 'available'
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                            : seat.status === 'unavailable'
                              ? 'border-zinc-700 bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                              : seat.status === 'reserved'
                                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {seat.seat_label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
