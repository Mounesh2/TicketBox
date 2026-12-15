import { ArrowRight, CheckCircle2, Clock, Minus, Plus, Tag, Ticket, X } from 'lucide-react'
import { formatPaise } from '../../utils/formatters'
import CountdownTimer from '../CountdownTimer'
import ErrorAlert from '../ErrorAlert'
import SeatMapSelector from './SeatMapSelector'

function PromoCodeSection({
  availableOffers = [],
  onSelectOffer,
  promoCode,
  promoResult,
  promoLoading,
  promoError,
  hasSelection,
  discountPaise,
  onPromoCodeChange,
  onApplyPromo,
  onClearPromo,
}) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      {Array.isArray(availableOffers) && availableOffers.length > 0 && (
        <div className="mb-3" data-testid="drawer-available-offers">
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
            Available Offers
          </div>
          <div className="flex flex-wrap gap-1.5">
            {availableOffers.map((offer) => {
              const isApplied = promoResult?.code === offer.code
              return (
                <button
                  key={offer.id || offer.code}
                  type="button"
                  disabled={promoLoading}
                  onClick={() => onSelectOffer?.(offer.code)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    isApplied
                      ? 'border-emerald-500 bg-emerald-950/60 text-emerald-300'
                      : 'border-dashed border-zinc-700 bg-zinc-950 text-zinc-200 hover:border-rose-500 hover:text-white'
                  }`}
                >
                  <span className="font-mono">{offer.code}</span>
                  <span className="rounded bg-rose-600/20 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-rose-400">
                    {offer.discount_summary}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <label
        htmlFor="drawer-promo-code-input"
        className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300"
      >
        <Tag size={13} strokeWidth={1.75} className="text-rose-500" aria-hidden="true" />
        <span>Apply Promo Code</span>
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="drawer-promo-code-input"
          type="text"
          placeholder="e.g. EARLY20"
          value={promoCode}
          onChange={(e) => onPromoCodeChange?.(e.target.value.toUpperCase())}
          disabled={Boolean(promoResult) || promoLoading}
          className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-50 placeholder:text-zinc-500 focus:border-rose-600 focus:outline-none disabled:opacity-60"
        />
        {promoResult ? (
          <button
            type="button"
            onClick={onClearPromo}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
          >
            Remove
          </button>
        ) : (
          <button
            type="button"
            disabled={!promoCode.trim() || !hasSelection || promoLoading}
            onClick={() => onApplyPromo()}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-100 transition-colors hover:border-rose-600 hover:bg-zinc-800 disabled:opacity-45"
          >
            {promoLoading ? 'Checking...' : 'Apply'}
          </button>
        )}
      </div>
      {promoError && <p className="mt-1.5 text-xs text-rose-400">{promoError}</p>}
      {promoResult && (
        <p className="mt-1.5 text-xs font-medium text-emerald-400">
          Code {promoResult.code} applied! Saving {formatPaise(discountPaise)}.
        </p>
      )}
    </div>
  )
}

/**
 * Right-hand slide-over ticket/seat drawer (bottom sheet on mobile) with promo code & live countdown.
 */
export default function TicketSelectionDrawer({
  open,
  onClose,
  event,
  ticketTypes = [],
  selectedQuantities = {},
  onAdjustQty,
  totalSelected = 0,
  totalAmountPaise = 0,
  selectedSeatIds = [],
  selectedSeats = [],
  selectedSeatsTotalPaise = 0,
  onSelectedSeatIdsChange,
  onSeatSelectionSnapshot,
  onReserveSeats,
  submitting = false,
  bookingError = '',
  reservedBooking = null,
  onReserve,
  onGoToBookings,
  onJumpToSeatMap,
  availableOffers = [],
  onSelectOffer,
  promoCode = '',
  promoResult = null,
  promoLoading = false,
  promoError = '',
  onPromoCodeChange,
  onApplyPromo,
  onClearPromo,
}) {
  if (!open || !event) return null

  const isSeatedEvent = Boolean(
    event.has_seat_map ||
      (Array.isArray(event.seat_sections) && event.seat_sections.length > 0) ||
      (Array.isArray(event.seating_layout?.sections) && event.seating_layout.sections.length > 0),
  )

  const isInstantConfirmed = reservedBooking?.status === 'CONFIRMED'
  const expiresAt =
    !isInstantConfirmed
      ? reservedBooking?.expires_at ||
        (reservedBooking ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null)
      : null

  const baseSubtotalPaise = isSeatedEvent ? selectedSeatsTotalPaise : totalAmountPaise
  const hasSelection = isSeatedEvent ? selectedSeatIds.length > 0 : totalSelected > 0

  const discountPaise =
    promoResult && typeof promoResult.discount_paise === 'number'
      ? Math.min(baseSubtotalPaise, promoResult.discount_paise)
      : 0
  const discountedSubtotalPaise = Math.max(0, baseSubtotalPaise - discountPaise)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-drawer-title"
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/75 backdrop-blur-sm sm:items-stretch"
    >
      {/* Backdrop click dismiss */}
      <button
        type="button"
        aria-label="Close ticket drawer backdrop"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
        tabIndex={-1}
      />

      <div
        className={`relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-xl border-t border-zinc-800 bg-zinc-950 text-zinc-50 shadow-2xl sm:max-h-none sm:rounded-none sm:rounded-l-xl sm:border-l sm:border-t-0 ${
          isSeatedEvent && !reservedBooking ? 'sm:max-w-2xl' : 'sm:max-w-md'
        }`}
      >
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 bg-zinc-900 px-5 py-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-rose-500">
              <Ticket size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>
                {reservedBooking
                  ? isInstantConfirmed
                    ? 'Tickets Issued'
                    : 'Reservation Hold Active'
                  : isSeatedEvent
                    ? 'Select Your Seats'
                    : 'Select Tickets'}
              </span>
            </div>
            <h2 id="ticket-drawer-title" className="mt-1 text-base font-bold text-zinc-50">
              {event.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket drawer"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-50"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <ErrorAlert message={bookingError} dark />

          {reservedBooking ? (
            <div data-testid="drawer-reservation-checkout" className="space-y-4">
              <div className="rounded-xl border border-emerald-800/60 bg-emerald-950/40 p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
                  <CheckCircle2 size={18} strokeWidth={1.75} aria-hidden="true" />
                  <span>{isInstantConfirmed ? 'Booking Confirmed!' : 'Tickets Reserved!'}</span>
                </div>
                <p className="mt-1 text-xs text-zinc-300">
                  Booking Reference:{' '}
                  <strong className="font-mono text-zinc-50">
                    {reservedBooking.booking_reference}
                  </strong>
                </p>
                {!isInstantConfirmed && expiresAt && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Clock size={14} strokeWidth={1.75} className="text-zinc-400" aria-hidden="true" />
                    <CountdownTimer expiresAt={expiresAt} dark />
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-sm">
                <div className="flex justify-between text-zinc-400">
                  <span>Tickets Held</span>
                  <span className="font-semibold tabular-nums text-zinc-100">
                    {reservedBooking.total_quantity || totalSelected}
                  </span>
                </div>
                {typeof reservedBooking.subtotal_paise === 'number' && (
                  <div className="flex justify-between text-zinc-400">
                    <span>Subtotal</span>
                    <span className="tabular-nums text-zinc-200">
                      {formatPaise(reservedBooking.subtotal_paise, reservedBooking.currency)}
                    </span>
                  </div>
                )}
                {reservedBooking.discount_paise > 0 && (
                  <div className="flex justify-between text-xs font-medium text-emerald-400">
                    <span>
                      Promo Discount{' '}
                      {reservedBooking.promo_code_text ? `(${reservedBooking.promo_code_text})` : ''}
                    </span>
                    <span className="tabular-nums">
                      -{formatPaise(reservedBooking.discount_paise, reservedBooking.currency)}
                    </span>
                  </div>
                )}
                {reservedBooking.convenience_fee_paise > 0 && (
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>Convenience Fee</span>
                    <span className="tabular-nums">
                      {formatPaise(reservedBooking.convenience_fee_paise, reservedBooking.currency)}
                    </span>
                  </div>
                )}
                {reservedBooking.tax_paise > 0 && (
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>Taxes &amp; GST</span>
                    <span className="tabular-nums">
                      {formatPaise(reservedBooking.tax_paise, reservedBooking.currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-zinc-800 pt-2 text-base font-bold">
                  <span className="text-zinc-200">Payable Total</span>
                  <span className="tabular-nums text-rose-500">
                    {formatPaise(
                      typeof reservedBooking.total_amount_paise === 'number'
                        ? reservedBooking.total_amount_paise
                        : discountedSubtotalPaise,
                      reservedBooking.currency,
                    )}
                  </span>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-zinc-400">
                {isInstantConfirmed
                  ? 'No payment needed! Your electronic QR & PDF tickets are issued and ready in My Bookings.'
                  : 'Complete payment in My Bookings before your hold timer expires to issue instant QR & PDF tickets.'}
              </p>
            </div>
          ) : isSeatedEvent ? (
            <div data-testid="drawer-seat-map-step" className="space-y-4">
              <p className="text-xs text-zinc-400">
                This event requires seat selection. Pick at least 1 seat on the interactive map below before proceeding to payment.
              </p>
              <SeatMapSelector
                eventId={event.id}
                selectedIds={selectedSeatIds}
                onSelectedIdsChange={onSelectedSeatIdsChange}
                onSelectionSnapshot={onSeatSelectionSnapshot}
                showFooter={false}
                submitting={submitting}
                bookingError=""
              />

              {onApplyPromo && (
                <PromoCodeSection
                  availableOffers={availableOffers}
                  onSelectOffer={onSelectOffer}
                  promoCode={promoCode}
                  promoResult={promoResult}
                  promoLoading={promoLoading}
                  promoError={promoError}
                  hasSelection={hasSelection}
                  discountPaise={discountPaise}
                  onPromoCodeChange={onPromoCodeChange}
                  onApplyPromo={onApplyPromo}
                  onClearPromo={onClearPromo}
                />
              )}
            </div>
          ) : ticketTypes.length === 0 ? (
            <p className="text-sm text-zinc-400">
              No ticket tiers are currently available for this event.
            </p>
          ) : (
            <div className="space-y-3">
              {ticketTypes.map((tt) => {
                const qty = selectedQuantities[tt.id] || 0
                const soldOut = tt.available_quantity === 0
                const maxLimit = Math.min(tt.max_per_booking || 10, tt.available_quantity)
                return (
                  <div
                    key={tt.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-900 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-zinc-50">{tt.name}</div>
                        {tt.description && (
                          <p className="mt-0.5 text-xs text-zinc-400">{tt.description}</p>
                        )}
                        <div className="mt-1.5 text-xs tabular-nums text-zinc-500">
                          {soldOut
                            ? 'Sold out'
                            : `${tt.available_quantity} left · Max ${tt.max_per_booking} per order`}
                        </div>
                      </div>
                      <span className="font-bold tabular-nums text-rose-500">
                        {formatPaise(tt.price_paise, tt.currency)}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-end">
                      <div
                        role="group"
                        aria-label={`Drawer quantity for ${tt.name}`}
                        className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-950"
                      >
                        <button
                          type="button"
                          aria-label={`Decrease ${tt.name} quantity`}
                          disabled={qty === 0 || soldOut || submitting}
                          onClick={() => onAdjustQty(tt, -1)}
                          className="inline-flex h-9 w-9 items-center justify-center text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-40"
                        >
                          <Minus size={14} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <span className="min-w-9 border-x border-zinc-800 px-2 py-1 text-center text-sm font-semibold tabular-nums text-zinc-50">
                          {qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase ${tt.name} quantity`}
                          disabled={submitting || soldOut || qty >= maxLimit}
                          onClick={() => onAdjustQty(tt, 1)}
                          className="inline-flex h-9 w-9 items-center justify-center text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-40"
                        >
                          <Plus size={14} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}

              {/* Apply Promo Code Box */}
              {onApplyPromo && (
                <PromoCodeSection
                  availableOffers={availableOffers}
                  onSelectOffer={onSelectOffer}
                  promoCode={promoCode}
                  promoResult={promoResult}
                  promoLoading={promoLoading}
                  promoError={promoError}
                  hasSelection={totalSelected > 0}
                  discountPaise={discountPaise}
                  onPromoCodeChange={onPromoCodeChange}
                  onApplyPromo={onApplyPromo}
                  onClearPromo={onClearPromo}
                />
              )}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div className="border-t border-zinc-800 bg-zinc-900 p-5">
          {reservedBooking ? (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onGoToBookings}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-rose-500"
              >
                <span>
                  {isInstantConfirmed ? 'View My Tickets' : 'Proceed to Checkout & Pay'}
                </span>
                <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:bg-zinc-800"
              >
                Stay on Event Page
              </button>
            </div>
          ) : isSeatedEvent ? (
            <div className="space-y-3">
              {selectedSeats.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedSeats.map((s) => (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-700/60 bg-blue-950/60 px-2 py-0.5 text-[11px] font-medium tabular-nums text-blue-200"
                    >
                      Row {s.row_label} • Seat {s.seat_number ?? s.seat_label} ({formatPaise(s.price_paise, s.currency)})
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs font-medium text-amber-300">
                  Select at least 1 seat on the map to continue
                </p>
              )}

              {discountPaise > 0 && (
                <div className="flex items-center justify-between text-xs text-emerald-400">
                  <span>Promo Discount ({promoResult?.code})</span>
                  <span className="font-semibold tabular-nums">-{formatPaise(discountPaise)}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-sm">
                <span className="text-zinc-400">
                  Selected ({selectedSeatIds.length}{' '}
                  {selectedSeatIds.length === 1 ? 'seat' : 'seats'})
                </span>
                <span className="text-lg font-bold tabular-nums text-zinc-50">
                  {formatPaise(discountedSubtotalPaise)}
                </span>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={selectedSeatIds.length === 0 || submitting}
                  onClick={onReserveSeats}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>{submitting ? 'Reserving Seats...' : 'Proceed to Pay'}</span>
                  <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
                </button>
                {onJumpToSeatMap && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onJumpToSeatMap()
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-zinc-300 transition-colors hover:bg-zinc-800"
                  >
                    Full Map
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {discountPaise > 0 && (
                <div className="flex items-center justify-between text-xs text-emerald-400">
                  <span>Promo Discount ({promoResult?.code})</span>
                  <span className="font-semibold tabular-nums">-{formatPaise(discountPaise)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-zinc-400">
                  Subtotal ({totalSelected} {totalSelected === 1 ? 'ticket' : 'tickets'})
                </span>
                <span className="text-lg font-bold tabular-nums text-zinc-50">
                  {formatPaise(discountedSubtotalPaise)}
                </span>
              </div>
              <button
                type="button"
                disabled={totalSelected === 0 || submitting}
                onClick={onReserve}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>{submitting ? 'Reserving Tickets...' : 'Proceed to Reserve'}</span>
                <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
