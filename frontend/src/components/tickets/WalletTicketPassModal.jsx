import { CalendarPlus, Download, ExternalLink, Ticket, X } from 'lucide-react'
import { buildGoogleCalendarUrl, downloadEventIcs } from '../../utils/calendarExport'
import { formatEventDateTime, formatPaise } from '../../utils/formatters'

/**
 * Wallet-style digital ticket pass modal with QR code, PDF download, and calendar export.
 */
export default function WalletTicketPassModal({
  qrModal,
  onClose,
  onDownloadPdf,
  downloadingTicketId,
}) {
  if (!qrModal) return null

  const { ticket, booking, imageUrl } = qrModal
  const locationLabel = [booking.event_venue, booking.event_city].filter(Boolean).join(', ')
  const calendarPayload = {
    title: booking.event_title,
    startDatetime: booking.event_start_datetime,
    endDatetime: booking.event_end_datetime,
    location: locationLabel,
    description: `TicketBox Pass (${ticket.ticket_code}) · Booking ${booking.booking_reference}`,
  }
  const googleCalUrl = buildGoogleCalendarUrl(calendarPayload)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-pass-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-50 shadow-2xl">
        {/* Top Rose Pass Accent Strip */}
        <div className="flex items-center justify-between border-b border-zinc-800 bg-rose-600 px-5 py-3 text-white">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wide uppercase">
            <Ticket size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>TicketBox Digital Pass</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-white/90 transition-colors hover:bg-black/20 hover:text-white"
          >
            <X size={14} strokeWidth={2} aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        {/* Event & Booking Header */}
        <div className="bg-zinc-900 px-5 py-4 text-left">
          <h2 id="qr-pass-modal-title" className="text-lg font-bold tracking-tight text-zinc-50">
            {booking.event_title}
          </h2>
          <p className="mt-1 text-xs font-medium text-zinc-400">{locationLabel || 'Event Venue'}</p>
          <p className="mt-0.5 text-xs tabular-nums text-zinc-300">
            {formatEventDateTime(booking.event_start_datetime)}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-3 text-xs">
            <div>
              <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                Booking Ref
              </span>
              <span className="font-mono font-semibold tabular-nums text-zinc-100">
                {booking.booking_reference}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                Total Paid
              </span>
              <span className="font-semibold tabular-nums text-zinc-100">
                {formatPaise(booking.total_amount_paise, booking.currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Perforated Wallet Tear Divider */}
        <div className="relative flex items-center bg-zinc-900">
          <span className="-ml-2.5 h-5 w-5 rounded-full border border-zinc-800 bg-black/80" />
          <div className="flex-1 border-t border-dashed border-zinc-700" />
          <span className="-mr-2.5 h-5 w-5 rounded-full border border-zinc-800 bg-black/80" />
        </div>

        {/* High-Contrast Scannable QR Frame */}
        <div className="bg-zinc-950 px-5 py-5 text-center">
          <div className="mx-auto inline-block rounded-xl bg-white p-3">
            <img
              src={imageUrl}
              alt={`QR Code for ${ticket.ticket_code}`}
              className="h-48 w-48 object-contain"
            />
          </div>

          <div className="mt-4 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-xs">
            <div className="font-mono text-sm font-bold tracking-wide tabular-nums text-zinc-50">
              {ticket.ticket_code}
            </div>
            <div className="mt-0.5 text-zinc-400">
              {ticket.ticket_type_name}
              {ticket.seat_label
                ? ` · ${ticket.section_name} · ${
                    ticket.row_label
                      ? `Row ${ticket.row_label} • Seat ${ticket.seat_number ?? ticket.seat_label}`
                      : `Seat ${ticket.seat_label}`
                  }`
                : ''}
            </div>
          </div>

          {/* Pass Actions: PDF Download + Add to Calendar */}
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {onDownloadPdf && (
              <button
                type="button"
                disabled={downloadingTicketId === ticket.id}
                onClick={() => onDownloadPdf(ticket)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-rose-500 disabled:opacity-50"
              >
                <Download size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>{downloadingTicketId === ticket.id ? 'Preparing PDF...' : 'Download PDF'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                downloadEventIcs({
                  ...calendarPayload,
                  filename: `ticketbox-${ticket.ticket_code}.ics`,
                })
              }
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-100 transition-colors duration-150 hover:border-zinc-600 hover:bg-zinc-800"
            >
              <CalendarPlus size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Add to Calendar (.ics)</span>
            </button>
          </div>

          <a
            href={googleCalUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-100"
          >
            <span>Open in Google Calendar</span>
            <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  )
}
