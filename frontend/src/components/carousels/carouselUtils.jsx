import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatPaise } from '../../utils/formatters'

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
}

export function getEventStartingPriceLabel(event) {
  const minFromTiers =
    Array.isArray(event?.ticket_types) && event.ticket_types.length > 0
      ? Math.min(...event.ticket_types.map((t) => t.price_paise))
      : null
  const pricePaise =
    typeof event?.starting_price_paise === 'number' ? event.starting_price_paise : minFromTiers
  if (typeof pricePaise !== 'number') return 'Tickets Available'
  if (pricePaise === 0) return 'Free Entry'
  return `From ${formatPaise(pricePaise)}`
}

export function CarouselArrowButton({ direction = 'prev', onClick, label, className = '' }) {
  const isPrev = direction === 'prev'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/90 text-zinc-100 transition-colors duration-200 ease-out hover:border-zinc-700 hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-rose-600 ${className}`}
    >
      {isPrev ? (
        <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  )
}
