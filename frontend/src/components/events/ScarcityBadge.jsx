import { Flame } from 'lucide-react'

/**
 * Compute consistent ticket scarcity status across EventCard and EventDetailsPage.
 */
export function getEventScarcityInfo(event) {
  if (!event) return { availableTickets: null, isFillingFast: false, isSoldOut: false }

  let availableTickets = null
  if (typeof event.available_tickets === 'number') {
    availableTickets = Math.max(0, event.available_tickets)
  } else if (typeof event.available_tickets_count === 'number') {
    availableTickets = Math.max(0, event.available_tickets_count)
  } else if (Array.isArray(event.ticket_types) && event.ticket_types.length > 0) {
    availableTickets = event.ticket_types.reduce(
      (sum, tt) => sum + Math.max(0, tt.available_quantity || 0),
      0,
    )
  }

  const isSoldOut = availableTickets === 0
  const capacity = typeof event.capacity === 'number' ? event.capacity : 0
  const isFillingFast =
    typeof event.is_filling_fast === 'boolean'
      ? event.is_filling_fast && !isSoldOut
      : typeof availableTickets === 'number' &&
        availableTickets > 0 &&
        (availableTickets <= 10 || (capacity > 0 && availableTickets * 4 <= capacity))

  return { availableTickets, isFillingFast, isSoldOut }
}

/**
 * Crisp Zinc Dark stock badge for Filling Fast / Only X left / Sold Out states.
 */
export default function ScarcityBadge({ event, className = '' }) {
  const { availableTickets, isFillingFast, isSoldOut } = getEventScarcityInfo(event)

  if (isSoldOut) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900/95 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-400 ${className}`}
      >
        Sold Out
      </span>
    )
  }

  if (!isFillingFast) {
    return null
  }

  const label =
    typeof availableTickets === 'number' && availableTickets <= 10
      ? `Only ${availableTickets} left`
      : 'Filling Fast'

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/90 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-amber-300 ${className}`}
    >
      <Flame size={12} strokeWidth={2} className="text-amber-400" aria-hidden="true" />
      <span>{label}</span>
    </span>
  )
}
