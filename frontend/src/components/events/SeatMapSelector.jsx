import { Sparkles, Users } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { extractApiError } from '../../api/client'
import { eventsApi, getSeatMapWsUrl } from '../../api/eventsApi'
import { useToast } from '../../context/ToastContext'
import { formatPaise } from '../../utils/formatters'
import ErrorAlert from '../ErrorAlert'
import LoadingSpinner from '../LoadingSpinner'

const PARTY_SIZES = [2, 3, 4, 5, 6]

const STATUS_STYLES = {
  available: 'border-emerald-500 bg-emerald-100 text-emerald-900 hover:bg-emerald-200 cursor-pointer',
  selected: 'border-blue-700 bg-blue-600 text-white shadow-sm cursor-pointer ring-2 ring-blue-300',
  suggested:
    'border-cyan-500 bg-cyan-100 text-cyan-950 shadow-sm cursor-pointer ring-2 ring-cyan-400',
  reserved: 'border-amber-400 bg-amber-100 text-amber-800 cursor-not-allowed opacity-90',
  booked: 'border-rose-500 bg-rose-100 text-rose-800 cursor-not-allowed opacity-90',
  unavailable: 'border-slate-300 bg-slate-200 text-slate-500 cursor-not-allowed opacity-80',
}

/**
 * Find the best contiguous block of N available seats in the same row,
 * preferring rows closest to the stage and seats closest to the row center.
 * Falls back to the closest split-pair option if no single-row block exists.
 */
export function findBestGroupSeats(seatMap, partySize, sectionIdFilter = '') {
  if (!seatMap?.sections?.length || partySize < 1) {
    return { mode: 'none', seats: [], message: '' }
  }

  const eligibleSections = seatMap.sections.filter((sec) => {
    if (sectionIdFilter && String(sec.id) !== String(sectionIdFilter)) return false
    const limit = sec.max_per_booking || 10
    return partySize <= limit
  })

  if (eligibleSections.length === 0) {
    return {
      mode: 'none',
      seats: [],
      message: `Party size of ${partySize} exceeds the per-booking limit for the selected section.`,
    }
  }

  let bestContiguous = null
  eligibleSections.forEach((sec, secIdx) => {
    sec.rows.forEach((row, rowIdx) => {
      const sortedRowSeats = [...row.seats].sort(
        (a, b) => (a.seat_number || 0) - (b.seat_number || 0) || a.id - b.id,
      )
      const rowCenter = (sortedRowSeats.length - 1) / 2

      for (let i = 0; i <= sortedRowSeats.length - partySize; i += 1) {
        const windowSeats = sortedRowSeats.slice(i, i + partySize)
        const allAvailable = windowSeats.every((s) => s.status === 'available')
        if (!allAvailable) continue

        // Check seats are truly adjacent by seat_number when numbers are present
        let contiguousNumbers = true
        for (let j = 1; j < windowSeats.length; j += 1) {
          const prevNum = windowSeats[j - 1].seat_number
          const currNum = windowSeats[j].seat_number
          if (typeof prevNum === 'number' && typeof currNum === 'number' && currNum - prevNum !== 1) {
            contiguousNumbers = false
            break
          }
        }
        if (!contiguousNumbers) continue

        const windowCenter = i + (partySize - 1) / 2
        const centerDistance = Math.abs(windowCenter - rowCenter)
        const candidate = {
          secIdx,
          rowIdx,
          centerDistance,
          sectionName: sec.name,
          rowLabel: row.row_label,
          seats: windowSeats.map((s) => ({ ...s, section_name: sec.name })),
        }

        if (
          !bestContiguous ||
          candidate.secIdx < bestContiguous.secIdx ||
          (candidate.secIdx === bestContiguous.secIdx && candidate.rowIdx < bestContiguous.rowIdx) ||
          (candidate.secIdx === bestContiguous.secIdx &&
            candidate.rowIdx === bestContiguous.rowIdx &&
            candidate.centerDistance < bestContiguous.centerDistance)
        ) {
          bestContiguous = candidate
        }
      }
    })
  })

  if (bestContiguous) {
    const labels = bestContiguous.seats
      .map((s) => `Seat ${s.seat_number ?? s.seat_label}`)
      .join(', ')
    return {
      mode: 'contiguous',
      seats: bestContiguous.seats,
      message: `Selected ${partySize} adjacent seats together: ${bestContiguous.sectionName} • Row ${bestContiguous.rowLabel} (${labels}).`,
    }
  }

  // Fallback: closest split-pair / closest-row available seats within one eligible section
  for (const sec of eligibleSections) {
    const availInSection = []
    for (const row of sec.rows) {
      const sortedRowSeats = [...row.seats].sort(
        (a, b) => (a.seat_number || 0) - (b.seat_number || 0) || a.id - b.id,
      )
      for (const s of sortedRowSeats) {
        if (s.status === 'available') {
          availInSection.push({ ...s, section_name: sec.name })
        }
      }
    }
    if (availInSection.length >= partySize) {
      const splitSelection = availInSection.slice(0, partySize)
      const rowNames = Array.from(new Set(splitSelection.map((s) => `Row ${s.row_label}`))).join(' & ')
      return {
        mode: 'split',
        seats: splitSelection,
        message: `No ${partySize} adjacent seats available in a single row. Closest split-pair option highlighted (${rowNames}).`,
      }
    }
  }

  return {
    mode: 'none',
    seats: [],
    message: `Fewer than ${partySize} available seats remain in any single eligible section.`,
  }
}

export default function SeatMapSelector({
  eventId,
  onContinueBooking,
  submitting = false,
  bookingError = '',
  selectedIds: controlledSelectedIds,
  onSelectedIdsChange,
  onSelectionSnapshot,
  showFooter = true,
}) {
  const { showToast } = useToast()
  const [seatMap, setSeatMap] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [internalSelectedIds, setInternalSelectedIds] = useState([])
  const [suggestedIds, setSuggestedIds] = useState([])
  const [activePartySize, setActivePartySize] = useState(null)
  const [sectionFilter, setSectionFilter] = useState('')
  const [groupMessage, setGroupMessage] = useState('')
  const [groupMode, setGroupMode] = useState('none')
  const [zoom, setZoom] = useState(1)
  const [wsConnected, setWsConnected] = useState(false)

  const isControlled = Array.isArray(controlledSelectedIds) && typeof onSelectedIdsChange === 'function'
  const selectedIds = isControlled ? controlledSelectedIds : internalSelectedIds
  const setSelectedIds = useCallback(
    (nextOrUpdater) => {
      if (isControlled) {
        onSelectedIdsChange(nextOrUpdater)
      } else {
        setInternalSelectedIds(nextOrUpdater)
      }
    },
    [isControlled, onSelectedIdsChange],
  )

  const loadSeatMap = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await eventsApi.getSeatMap(eventId)
      setSeatMap(data)
    } catch (err) {
      setError(extractApiError(err, 'Unable to load venue seat map.'))
    } finally {
      setLoading(false)
    }
  }, [eventId])

  useEffect(() => {
    loadSeatMap()
  }, [loadSeatMap])

  // Real-time WebSocket updates via Django Channels
  useEffect(() => {
    if (typeof WebSocket === 'undefined' || !eventId) return undefined
    let socket
    try {
      socket = new WebSocket(getSeatMapWsUrl(eventId))
      socket.onopen = () => setWsConnected(true)
      socket.onclose = () => setWsConnected(false)
      socket.onerror = () => setWsConnected(false)
      socket.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data)
          if (payload.type !== 'seat_updates' || !Array.isArray(payload.seats)) return
          const updatesById = new Map(payload.seats.map((s) => [s.id, s.status]))
          setSeatMap((prev) => {
            if (!prev) return prev
            return {
              ...prev,
              sections: prev.sections.map((sec) => ({
                ...sec,
                rows: sec.rows.map((row) => ({
                  ...row,
                  seats: row.seats.map((seat) =>
                    updatesById.has(seat.id) ? { ...seat, status: updatesById.get(seat.id) } : seat,
                  ),
                })),
              })),
            }
          })
          setSelectedIds((prevSelected) => {
            const removed = prevSelected.filter(
              (id) => updatesById.has(id) && updatesById.get(id) !== 'available',
            )
            if (removed.length > 0) {
              showToast({
                title: 'Seat status updated',
                message: 'One or more selected seats were just taken and deselected.',
                variant: 'info',
              })
            }
            return prevSelected.filter(
              (id) => !updatesById.has(id) || updatesById.get(id) === 'available',
            )
          })
          setSuggestedIds((prevSug) =>
            prevSug.filter((id) => !updatesById.has(id) || updatesById.get(id) === 'available'),
          )
        } catch {
          // Ignore malformed frame
        }
      }
    } catch {
      setWsConnected(false)
    }
    return () => {
      if (socket && socket.readyState <= 1) {
        socket.close()
      }
    }
  }, [eventId, showToast])

  const allSeatsById = useMemo(() => {
    const map = new Map()
    if (!seatMap?.sections) return map
    for (const sec of seatMap.sections) {
      for (const row of sec.rows) {
        for (const seat of row.seats) {
          map.set(seat.id, { ...seat, section_name: sec.name, max_per_booking: sec.max_per_booking })
        }
      }
    }
    return map
  }, [seatMap])

  const selectedSeats = useMemo(
    () => selectedIds.map((id) => allSeatsById.get(id)).filter(Boolean),
    [allSeatsById, selectedIds],
  )

  const totalPricePaise = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + s.price_paise, 0),
    [selectedSeats],
  )

  useEffect(() => {
    if (typeof onSelectionSnapshot === 'function') {
      onSelectionSnapshot({
        seatIds: selectedSeats.map((s) => s.id),
        seats: selectedSeats,
        totalAmountPaise: totalPricePaise,
      })
    }
  }, [onSelectionSnapshot, selectedSeats, totalPricePaise])

  const toggleSeat = (seat, maxPerBooking) => {
    if (seat.status !== 'available') return
    setSuggestedIds((prev) => prev.filter((id) => id !== seat.id))
    setSelectedIds((prev) => {
      if (prev.includes(seat.id)) {
        return prev.filter((id) => id !== seat.id)
      }
      const sameCategoryCount = prev.filter(
        (id) => allSeatsById.get(id)?.ticket_type === seat.ticket_type,
      ).length
      if (maxPerBooking && sameCategoryCount >= maxPerBooking) {
        showToast({
          title: 'Category limit reached',
          message: `You can select up to ${maxPerBooking} ${seat.ticket_type_name} seats per booking.`,
          variant: 'info',
        })
        return prev
      }
      return [...prev, seat.id]
    })
  }

  const handleFindTogether = (size, secFilter = sectionFilter) => {
    setActivePartySize(size)
    const result = findBestGroupSeats(seatMap, size, secFilter)
    setGroupMode(result.mode)
    setGroupMessage(result.message)

    if (result.mode === 'contiguous') {
      setSelectedIds(result.seats.map((s) => s.id))
      setSuggestedIds([])
    } else if (result.mode === 'split') {
      setSuggestedIds(result.seats.map((s) => s.id))
    } else {
      setSuggestedIds([])
    }
  }

  const applySuggestedSplit = () => {
    if (!suggestedIds.length) return
    setSelectedIds(suggestedIds)
    setSuggestedIds([])
    setGroupMode('applied_split')
    setGroupMessage(`Applied closest ${suggestedIds.length}-seat split selection.`)
  }

  if (loading) {
    return <LoadingSpinner label="Loading interactive seat map..." dark />
  }

  if (error || !seatMap) {
    return <ErrorAlert message={error || 'Seat map unavailable.'} onRetry={loadSeatMap} dark />
  }

  return (
    <div className="space-y-5">
      {/* Header & Zoom / Live Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-zinc-300">
            {seatMap.venue_type}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
            <span
              className={`h-2 w-2 rounded-full ${wsConnected ? 'bg-emerald-400' : 'bg-zinc-500'}`}
            />
            {wsConnected ? 'Live seat updates active' : 'Live sync ready'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Zoom out seat map"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs font-bold text-zinc-200 transition-colors duration-150 hover:bg-zinc-800"
          >
            -
          </button>
          <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-zinc-200">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in seat map"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.15).toFixed(2))))}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs font-bold text-zinc-200 transition-colors duration-150 hover:bg-zinc-800"
          >
            +
          </button>
          <button
            type="button"
            onClick={loadSeatMap}
            className="ml-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs font-semibold text-zinc-200 transition-colors duration-150 hover:bg-zinc-800"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Find Seats Together Smart Group Auto-Suggester */}
      <div
        data-testid="find-seats-together-bar"
        className="rounded-xl border border-zinc-800 bg-zinc-950 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users size={16} strokeWidth={1.75} className="text-rose-500" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-200">
              Find Seats Together
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-400">Party Size:</span>
            <div className="flex items-center gap-1" role="group" aria-label="Party Size">
              {PARTY_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => handleFindTogether(size)}
                  aria-pressed={activePartySize === size}
                  className={`min-h-[32px] min-w-[32px] rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors duration-150 ${
                    activePartySize === size
                      ? 'bg-rose-600 text-white'
                      : 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-50'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter section for group seats"
              value={sectionFilter}
              onChange={(e) => {
                const nextSec = e.target.value
                setSectionFilter(nextSec)
                if (activePartySize) {
                  handleFindTogether(activePartySize, nextSec)
                }
              }}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-rose-600 focus:outline-none"
            >
              <option value="">All Sections</option>
              {seatMap.sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.name} ({formatPaise(sec.price_paise, sec.currency)})
                </option>
              ))}
            </select>
          </div>
        </div>

        {groupMessage && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs">
            <span
              className={
                groupMode === 'split' || groupMode === 'none'
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }
            >
              {groupMessage}
            </span>
            {groupMode === 'split' && suggestedIds.length > 0 && (
              <button
                type="button"
                onClick={applySuggestedSplit}
                className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
              >
                <Sparkles size={12} strokeWidth={1.75} aria-hidden="true" />
                <span>Select Suggested Split</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Seat Selection Legend */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-xs font-medium text-zinc-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-4 w-4 rounded border border-emerald-500 bg-emerald-100" />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-4 w-4 rounded border border-blue-700 bg-blue-600" />
          Selected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-4 w-4 rounded border border-rose-500 bg-rose-100" />
          Locked/Sold
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-4 w-4 rounded border border-cyan-500 bg-cyan-100" />
          Suggested
        </span>
      </div>

      {/* Interactive Scrollable & Zoomable Venue Layout */}
      <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950 p-4 sm:p-6">
        <div
          style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
          className="mx-auto min-w-[320px] transition-transform duration-150"
        >
          {/* Stage Bar */}
          <div className="mx-auto mb-8 max-w-md text-center">
            <div className="rounded-b-xl border-b-2 border-rose-600 bg-zinc-900 px-6 py-2.5 text-xs font-bold tracking-[0.25em] text-zinc-50">
              {seatMap.stage_label || 'STAGE'}
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500">All eyes facing this direction</p>
          </div>

          {/* Sections */}
          <div className="space-y-6">
            {seatMap.sections.map((section) => (
              <div
                key={section.id}
                className="rounded-xl border border-zinc-800 bg-zinc-900 p-4"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                  <div className="font-semibold text-zinc-50">
                    {section.name}{' '}
                    <span className="text-xs font-normal text-zinc-400">
                      ({section.ticket_type_name})
                    </span>
                  </div>
                  <div className="text-sm font-bold tabular-nums text-rose-500">
                    {formatPaise(section.price_paise, section.currency)}
                  </div>
                </div>

                <div className="space-y-2">
                  {section.rows.map((row) => (
                    <div key={row.row_label} className="flex items-center gap-3">
                      <span className="w-6 shrink-0 text-center text-xs font-semibold tabular-nums text-zinc-400">
                        {row.row_label}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {row.seats.map((seat) => {
                          const isSelected = selectedIds.includes(seat.id)
                          const isSuggested = !isSelected && suggestedIds.includes(seat.id)
                          const visualState = isSelected
                            ? 'selected'
                            : isSuggested
                              ? 'suggested'
                              : seat.status
                          const disabled = seat.status !== 'available'
                          const seatNum = seat.seat_number ?? seat.seat_label
                          const tooltip = `${section.name} • Row ${row.row_label} • Seat ${seatNum} • ${formatPaise(seat.price_paise, section.currency)}`
                          return (
                            <button
                              key={seat.id}
                              type="button"
                              disabled={disabled}
                              title={tooltip}
                              aria-label={`Seat ${seat.seat_label} ${section.name} • Row ${row.row_label} • Seat ${seatNum} • ${formatPaise(seat.price_paise)} (${visualState})`}
                              aria-pressed={isSelected}
                              onClick={() => toggleSeat(seat, section.max_per_booking)}
                              className={`min-w-10 rounded-lg border px-2.5 py-1.5 text-xs font-bold tabular-nums transition ${
                                STATUS_STYLES[visualState] || STATUS_STYLES.unavailable
                              }`}
                            >
                              {seat.seat_label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Summary & Price Breakdown */}
      {showFooter && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 text-zinc-50">
          {bookingError && <ErrorAlert message={bookingError} dark />}

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-medium text-zinc-300">
                Selected Seats:{' '}
                <span className="font-bold tabular-nums text-zinc-50">{selectedSeats.length}</span>
              </div>
              {selectedSeats.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedSeats.map((s) => (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-700/60 bg-blue-950/60 px-2.5 py-1 text-xs font-medium tabular-nums text-blue-200"
                    >
                      Row {s.row_label} • Seat {s.seat_number ?? s.seat_label} · {s.section_name} (
                      {formatPaise(s.price_paise, s.currency)})
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-xs text-zinc-400">
                  Select at least 1 seat on the map to continue (10-minute hold).
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-4 sm:justify-end">
              <div className="text-left sm:text-right">
                <div className="text-xs text-zinc-400">Total Price</div>
                <div className="text-2xl font-bold tabular-nums text-zinc-50">
                  {formatPaise(totalPricePaise)}
                </div>
              </div>
              <button
                type="button"
                disabled={selectedSeats.length === 0 || submitting}
                onClick={() =>
                  onContinueBooking({
                    seatIds: selectedSeats.map((s) => s.id),
                    seats: selectedSeats,
                    totalAmountPaise: totalPricePaise,
                  })
                }
                className="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting ? 'Reserving...' : 'Continue Booking'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
