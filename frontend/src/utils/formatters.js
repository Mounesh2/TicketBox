import { BACKEND_ORIGIN } from '../api/client'

export function formatPaise(paise, currency = 'INR') {
  if (paise === 0) return 'Free'
  if (typeof paise !== 'number' || Number.isNaN(paise)) return '—'
  const amount = paise / 100
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(amount)
}

export function formatEventDateTime(isoString) {
  if (!isoString) return 'TBA'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return 'TBA'
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function formatEventDateShort(isoString) {
  if (!isoString) return 'TBA'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return 'TBA'
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date)
}

export function formatEventDateParts(isoString) {
  if (!isoString) return { month: 'TBA', day: '--', time: 'TBA' }
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return { month: 'TBA', day: '--', time: 'TBA' }
  return {
    month: new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(date).toUpperCase(),
    day: String(date.getDate()).padStart(2, '0'),
    time: new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' }).format(date),
  }
}

export function resolveMediaUrl(path) {
  if (!path) return null
  if (/^https?:\/\//i.test(path)) return path
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${BACKEND_ORIGIN}${normalized}`
}

export function resolveEventPosterUrl(event) {
  if (!event) return null
  return resolveMediaUrl(event.effective_poster_url || event.banner_image || event.poster_url)
}
