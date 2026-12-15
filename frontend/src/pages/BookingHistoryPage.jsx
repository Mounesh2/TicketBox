import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { bookingsApi } from '../api/bookingsApi'
import { extractApiError } from '../api/client'
import { paymentsApi } from '../api/paymentsApi'
import { ticketsApi } from '../api/ticketsApi'
import CountdownTimer from '../components/CountdownTimer'
import EmptyState from '../components/EmptyState'
import ErrorAlert from '../components/ErrorAlert'
import LoadingSpinner from '../components/LoadingSpinner'
import WalletTicketPassModal from '../components/tickets/WalletTicketPassModal'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { downloadEventIcs } from '../utils/calendarExport'
import { formatEventDateTime, formatPaise } from '../utils/formatters'
import { loadRazorpayScript } from '../utils/razorpay'

const STATUS_BADGES = {
  CONFIRMED: 'bg-emerald-100 text-emerald-800',
  PENDING: 'bg-amber-100 text-amber-800',
  CANCELLED: 'bg-slate-200 text-slate-700',
  EXPIRED: 'bg-slate-800 text-white',
  REFUNDED: 'bg-sky-100 text-sky-800',
}

export default function BookingHistoryPage() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [bookings, setBookings] = useState([])
  const [ticketsByBooking, setTicketsByBooking] = useState({})
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cancellingId, setCancellingId] = useState(null)
  const [payingId, setPayingId] = useState(null)
  const [downloadingTicketId, setDownloadingTicketId] = useState(null)
  const [qrModal, setQrModal] = useState(null)
  const [qrLoadingId, setQrLoadingId] = useState(null)
  const [cancelModalBooking, setCancelModalBooking] = useState(null)
  const [cancelReason, setCancelReason] = useState('')
  const [submittingCancellation, setSubmittingCancellation] = useState(false)

  const groupTickets = (tickets) =>
    tickets.reduce((acc, ticket) => {
      const key = ticket.booking
      if (!acc[key]) acc[key] = []
      acc[key].push(ticket)
      return acc
    }, {})

  const loadBookings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [bookingsData, ticketsData] = await Promise.all([
        bookingsApi.getMyBookings(),
        ticketsApi.getMyTickets().catch(() => []),
      ])
      setBookings(bookingsData)
      setTicketsByBooking(groupTickets(ticketsData))
    } catch (err) {
      setError(extractApiError(err, 'Unable to load booking history.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadBookings()
  }, [loadBookings])

  const handleCancel = async (bookingId) => {
    setCancellingId(bookingId)
    try {
      const updated = await bookingsApi.cancelBooking(bookingId)
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? updated : b)))
      showToast({
        title: 'Reservation cancelled',
        message: `Booking ${updated.booking_reference} has been cancelled.`,
        variant: 'info',
      })
    } catch (err) {
      showToast({
        title: 'Cancel failed',
        message: extractApiError(err, 'Unable to cancel reservation.'),
        variant: 'danger',
      })
    } finally {
      setCancellingId(null)
    }
  }

  const handleDownloadTicket = async (ticket) => {
    setDownloadingTicketId(ticket.id)
    try {
      const blob = await ticketsApi.downloadTicketPdf(ticket.id)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `ticket-${ticket.ticket_code}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      showToast({
        title: 'Ticket downloaded',
        message: `Saved PDF for ${ticket.ticket_code}.`,
        variant: 'success',
      })
    } catch (err) {
      showToast({
        title: 'Download failed',
        message: extractApiError(err, 'Unable to download PDF ticket.'),
        variant: 'danger',
      })
    } finally {
      setDownloadingTicketId(null)
    }
  }

  const closeQrModal = () => {
    if (qrModal?.imageUrl && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(qrModal.imageUrl)
    }
    setQrModal(null)
  }

  const handleViewQr = async (ticket, booking) => {
    setQrLoadingId(ticket.id)
    try {
      const blob = await ticketsApi.getTicketQrBlob(ticket.id)
      const imageUrl = URL.createObjectURL(blob)
      setQrModal({
        ticket,
        booking,
        imageUrl,
      })
    } catch (err) {
      showToast({
        title: 'QR code unavailable',
        message: extractApiError(err, 'Unable to load electronic QR pass.'),
        variant: 'danger',
      })
    } finally {
      setQrLoadingId(null)
    }
  }

  const handleSubmitCancellationRequest = async (e) => {
    e.preventDefault()
    if (!cancelModalBooking) return
    if (cancelReason.trim().length < 4) {
      showToast({
        title: 'Reason required',
        message: 'Please provide at least a short reason for your cancellation request.',
        variant: 'danger',
      })
      return
    }
    setSubmittingCancellation(true)
    try {
      const created = await bookingsApi.requestCancellation(
        cancelModalBooking.id,
        cancelReason.trim(),
      )
      setBookings((prev) =>
        prev.map((b) =>
          b.id === cancelModalBooking.id ? { ...b, cancellation_status: created.status } : b,
        ),
      )
      showToast({
        title: 'Cancellation requested',
        message: 'Your refund request has been sent for admin review.',
        variant: 'info',
      })
      setCancelModalBooking(null)
      setCancelReason('')
    } catch (err) {
      showToast({
        title: 'Request failed',
        message: extractApiError(err, 'Could not submit cancellation request.'),
        variant: 'danger',
      })
    } finally {
      setSubmittingCancellation(false)
    }
  }

  const handlePayNow = async (booking) => {
    setPayingId(booking.id)
    try {
      const scriptLoaded = await loadRazorpayScript()
      if (!scriptLoaded || typeof window.Razorpay !== 'function') {
        showToast({
          title: 'Checkout unavailable',
          message: 'Could not load Razorpay Checkout. Please check your connection.',
          variant: 'danger',
        })
        setPayingId(null)
        return
      }

      const orderData = await paymentsApi.createOrder(booking.id)

      const rzp = new window.Razorpay({
        key: orderData.razorpay_key_id,
        amount: orderData.amount_paise,
        currency: orderData.currency,
        name: 'TicketBox',
        description: booking.event_title,
        order_id: orderData.razorpay_order_id,
        prefill: {
          name: user?.full_name || '',
          email: user?.email || '',
          contact: user?.phone_number || '',
        },
        handler: async (response) => {
          try {
            const confirmed = await paymentsApi.verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            })
            setBookings((prev) => prev.map((b) => (b.id === booking.id ? confirmed : b)))
            const issuedTickets = await ticketsApi.getMyTickets(confirmed.id).catch(() => [])
            setTicketsByBooking((prev) => ({
              ...prev,
              [confirmed.id]: issuedTickets,
            }))
            showToast({
              title: 'Payment verified',
              message: `Booking ${confirmed.booking_reference} is confirmed!`,
              variant: 'success',
            })
            if (issuedTickets.length > 0) {
              await handleViewQr(issuedTickets[0], confirmed)
            }
          } catch (verifyErr) {
            showToast({
              title: 'Verification failed',
              message: extractApiError(verifyErr, 'Payment signature verification failed.'),
              variant: 'danger',
            })
          } finally {
            setPayingId(null)
          }
        },
        modal: {
          ondismiss: () => {
            setPayingId(null)
          },
        },
      })

      rzp.on('payment.failed', async (failureEvent) => {
        const errInfo = failureEvent?.error || {}
        try {
          await paymentsApi.recordFailedPayment({
            razorpay_order_id: orderData.razorpay_order_id,
            razorpay_payment_id: errInfo.metadata?.payment_id || '',
            error_description: errInfo.description || 'Payment failed in Razorpay Checkout.',
            raw_response: failureEvent,
          })
        } catch {
          // Best-effort failure logging; user still sees the payment failure toast.
        }
        showToast({
          title: 'Payment failed',
          message: errInfo.description || 'Your payment did not succeed. Please try again.',
          variant: 'danger',
        })
        setPayingId(null)
      })

      rzp.open()
    } catch (err) {
      showToast({
        title: 'Payment initialization failed',
        message: extractApiError(err, 'Unable to start Razorpay Checkout.'),
        variant: 'danger',
      })
      setPayingId(null)
    }
  }

  const filtered =
    statusFilter === 'ALL'
      ? bookings
      : bookings.filter((booking) => booking.status?.toUpperCase() === statusFilter)

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Booking History</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track your past and upcoming event reservations
          </p>
        </div>
        <Link
          to="/events"
          className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700"
        >
          Browse Events
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {['ALL', 'PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED'].map((statusKey) => (
          <button
            key={statusKey}
            type="button"
            onClick={() => setStatusFilter(statusKey)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
              statusFilter === statusKey
                ? 'border-rose-600 bg-rose-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:border-rose-600 hover:text-rose-600'
            }`}
          >
            {statusKey.charAt(0) + statusKey.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading your bookings..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadBookings} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={
            statusFilter === 'ALL'
              ? 'No bookings found'
              : `No ${statusFilter.toLowerCase()} bookings`
          }
          description="Explore published events to discover upcoming concerts, conferences, and workshops."
          actionLabel="Discover Events"
          actionTo="/events"
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((booking) => {
            const normalizedStatus = booking.status?.toUpperCase() || 'PENDING'
            const bookingTickets = ticketsByBooking[booking.id] || []
            return (
              <div
                key={booking.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="mb-1 text-xs text-slate-500">
                      Booking Ref:{' '}
                      <strong className="text-slate-900">{booking.booking_reference}</strong>
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">
                      <Link to={`/events/${booking.event}`} className="hover:text-rose-600">
                        {booking.event_title}
                      </Link>
                    </h2>
                    <div className="mt-1 text-sm text-slate-600">
                      {booking.event_venue}, {booking.event_city} ·{' '}
                      {formatEventDateTime(booking.event_start_datetime)}
                    </div>
                    {normalizedStatus === 'PENDING' && booking.expires_at && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-medium text-amber-700">
                        <span>Hold expires: {formatEventDateTime(booking.expires_at)}</span>
                        <CountdownTimer expiresAt={booking.expires_at} onExpire={loadBookings} />
                      </div>
                    )}
                  </div>
                  <div className="text-left sm:text-right">
                    <span
                      className={`inline-block rounded-full px-3 py-0.5 text-xs font-semibold ${
                        STATUS_BADGES[normalizedStatus] || 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {normalizedStatus}
                    </span>
                    <div className="mt-1.5 text-lg font-bold text-rose-600">
                      {formatPaise(booking.total_amount_paise, booking.currency)}
                    </div>
                  </div>
                </div>

                {booking.items?.length > 0 && (
                  <div className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-sm text-slate-600">
                    {booking.items.map((item) => (
                      <div key={item.id} className="flex justify-between">
                        <span>
                          {item.ticket_type_name} × {item.quantity}
                        </span>
                        <span>{formatPaise(item.subtotal_paise, booking.currency)}</span>
                      </div>
                    ))}
                    {(booking.convenience_fee_paise > 0 || booking.tax_paise > 0 || booking.discount_paise > 0) && (
                      <div className="mt-2 space-y-1 border-t border-dashed border-slate-200 pt-2 text-xs text-slate-500">
                        <div className="flex justify-between">
                          <span>Ticket Subtotal</span>
                          <span>
                            {formatPaise(booking.subtotal_paise ?? booking.total_amount_paise, booking.currency)}
                          </span>
                        </div>
                        {booking.discount_paise > 0 && (
                          <div className="flex justify-between font-semibold text-emerald-700">
                            <span>
                              Promo Discount {booking.promo_code_text ? `(${booking.promo_code_text})` : ''}
                            </span>
                            <span>-{formatPaise(booking.discount_paise, booking.currency)}</span>
                          </div>
                        )}
                        {booking.convenience_fee_paise > 0 && (
                          <div className="flex justify-between">
                            <span>Convenience Fee</span>
                            <span>{formatPaise(booking.convenience_fee_paise, booking.currency)}</span>
                          </div>
                        )}
                        {booking.tax_paise > 0 && (
                          <div className="flex justify-between">
                            <span>Taxes &amp; GST</span>
                            <span>{formatPaise(booking.tax_paise, booking.currency)}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {booking.seats?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                    {booking.seats.map((seat) => (
                      <span
                        key={seat.id}
                        className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800"
                      >
                        {seat.section_name} · Row {seat.row_label} • Seat {seat.seat_number ?? seat.seat_label} (
                        {formatPaise(seat.price_paise, booking.currency)})
                      </span>
                    ))}
                  </div>
                )}

                {normalizedStatus === 'CONFIRMED' && bookingTickets.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Electronic Tickets
                    </div>
                    {bookingTickets.map((ticket) => (
                      <div
                        key={ticket.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{ticket.ticket_code}</span>
                          <span className="ml-2 text-xs text-slate-500">
                            ({ticket.ticket_type_name}
                            {ticket.seat_label ? ` · ${ticket.section_name} · ${ticket.seat_label}` : ''})
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={qrLoadingId === ticket.id}
                            onClick={() => handleViewQr(ticket, booking)}
                            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                          >
                            {qrLoadingId === ticket.id ? 'Loading QR...' : 'View QR'}
                          </button>
                          <button
                            type="button"
                            disabled={downloadingTicketId === ticket.id}
                            onClick={() => handleDownloadTicket(ticket)}
                            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                          >
                            {downloadingTicketId === ticket.id ? 'Preparing PDF...' : 'Download PDF'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadEventIcs({
                                title: booking.event_title,
                                startDatetime: booking.event_start_datetime,
                                endDatetime: booking.event_end_datetime,
                                location: [booking.event_venue, booking.event_city].filter(Boolean).join(', '),
                                description: `TicketBox Pass (${ticket.ticket_code}) · Booking ${booking.booking_reference}`,
                                filename: `ticketbox-${ticket.ticket_code}.ics`,
                              })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            Add to Calendar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {normalizedStatus === 'CONFIRMED' && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    {booking.cancellation_status ? (
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold capitalize text-amber-800">
                        Cancellation request: {booking.cancellation_status}
                      </span>
                    ) : (
                      <>
                        <span className="text-xs text-slate-500">Need to change plans?</span>
                        <button
                          type="button"
                          onClick={() => {
                            setCancelModalBooking(booking)
                            setCancelReason('')
                          }}
                          className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                        >
                          Request Cancellation
                        </button>
                      </>
                    )}
                  </div>
                )}

                {normalizedStatus === 'PENDING' && (
                  <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                    {booking.total_amount_paise > 0 && (
                      <button
                        type="button"
                        disabled={payingId === booking.id || cancellingId === booking.id}
                        onClick={() => handlePayNow(booking)}
                        className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-50"
                      >
                        {payingId === booking.id ? 'Processing...' : 'Pay Now'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={cancellingId === booking.id || payingId === booking.id}
                      onClick={() => handleCancel(booking.id)}
                      className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                    >
                      {cancellingId === booking.id ? 'Cancelling...' : 'Cancel Reservation'}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <WalletTicketPassModal
        qrModal={qrModal}
        onClose={closeQrModal}
        onDownloadPdf={handleDownloadTicket}
        downloadingTicketId={downloadingTicketId}
      />

      {cancelModalBooking && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-request-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 id="cancel-request-modal-title" className="text-lg font-bold text-slate-900">
              Request Booking Cancellation
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {cancelModalBooking.booking_reference} · {cancelModalBooking.event_title}
            </p>
            <form onSubmit={handleSubmitCancellationRequest} className="mt-4 space-y-4">
              <div>
                <label htmlFor="cancel-reason-input" className="block text-xs font-semibold text-slate-700">
                  Reason for cancellation
                </label>
                <textarea
                  id="cancel-reason-input"
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Share why you are cancelling this confirmed booking..."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelModalBooking(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Keep Tickets
                </button>
                <button
                  type="submit"
                  disabled={submittingCancellation}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {submittingCancellation ? 'Submitting...' : 'Submit Cancellation Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
