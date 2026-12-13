function formatIcsDateUtc(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function escapeIcsText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

/**
 * Build a Google Calendar template URL for an event or confirmed booking.
 */
export function buildGoogleCalendarUrl({ title, startDatetime, endDatetime, location = '', description = '' }) {
  const startUtc = formatIcsDateUtc(startDatetime)
  const fallbackEnd = startDatetime
    ? new Date(new Date(startDatetime).getTime() + 2 * 60 * 60 * 1000).toISOString()
    : ''
  const endUtc = formatIcsDateUtc(endDatetime || fallbackEnd)

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title || 'TicketBox Event',
  })
  if (startUtc && endUtc) {
    params.set('dates', `${startUtc}/${endUtc}`)
  }
  if (location) params.set('location', location)
  if (description) params.set('details', description)
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

/**
 * Generate and download a standards-compliant .ics calendar file.
 */
export function downloadEventIcs({
  title,
  startDatetime,
  endDatetime,
  location = '',
  description = '',
  filename = 'ticketbox-event.ics',
}) {
  const startUtc = formatIcsDateUtc(startDatetime)
  const fallbackEnd = startDatetime
    ? new Date(new Date(startDatetime).getTime() + 2 * 60 * 60 * 1000).toISOString()
    : ''
  const endUtc = formatIcsDateUtc(endDatetime || fallbackEnd)
  const nowUtc = formatIcsDateUtc(new Date().toISOString())

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TicketBox//Event Ticketing//EN',
    'BEGIN:VEVENT',
    `UID:${nowUtc}-${Math.random().toString(36).slice(2, 10)}@ticketbox.in`,
    `DTSTAMP:${nowUtc}`,
    ...(startUtc ? [`DTSTART:${startUtc}`] : []),
    ...(endUtc ? [`DTEND:${endUtc}`] : []),
    `SUMMARY:${escapeIcsText(title || 'TicketBox Event')}`,
    ...(location ? [`LOCATION:${escapeIcsText(location)}`] : []),
    ...(description ? [`DESCRIPTION:${escapeIcsText(description)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  if (typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url)
  }
}
