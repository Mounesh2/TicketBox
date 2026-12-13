function formatIsoDateLocal(dateObj) {
  const year = dateObj.getFullYear()
  const month = String(dateObj.getMonth() + 1).padStart(2, '0')
  const day = String(dateObj.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getTonightDateStr(now = new Date()) {
  return formatIsoDateLocal(now)
}

export function getThisWeekendRange(now = new Date()) {
  const day = now.getDay() // 0 = Sun, 6 = Sat
  const start = new Date(now)
  const end = new Date(now)

  if (day === 6) {
    // Saturday -> Saturday to Sunday
    end.setDate(now.getDate() + 1)
  } else if (day === 0) {
    // Sunday -> Today only
  } else {
    const daysUntilSaturday = 6 - day
    start.setDate(now.getDate() + daysUntilSaturday)
    end.setDate(now.getDate() + daysUntilSaturday + 1)
  }

  return {
    date_from: formatIsoDateLocal(start),
    date_to: formatIsoDateLocal(end),
  }
}

export const MOOD_TIME_CHIPS = [
  { id: 'all', label: 'All Events' },
  { id: 'tonight', label: 'Tonight' },
  { id: 'weekend', label: 'This Weekend' },
  { id: 'under_999', label: 'Under ₹999' },
  { id: 'free', label: 'Free Entry' },
  { id: 'comedy', label: 'Comedy' },
  { id: 'music', label: 'Live Music' },
]

/**
 * Determine which quick-filter chip matches the active URL query parameters.
 */
export function getActiveMoodChipId(filters = {}, now = new Date()) {
  const { category = '', date = '', date_from = '', date_to = '', max_price_paise = '', is_free = '' } =
    filters
  const tonight = getTonightDateStr(now)
  const weekend = getThisWeekendRange(now)

  if (is_free === 'true' || is_free === '1') return 'free'
  if (String(max_price_paise) === '99900') return 'under_999'
  if (date && date === tonight) return 'tonight'
  if (date_from === weekend.date_from && date_to === weekend.date_to) return 'weekend'
  if (category === 'comedy') return 'comedy'
  if (category === 'music') return 'music'
  if (!category && !date && !date_from && !date_to && !max_price_paise && !is_free) return 'all'
  return ''
}

/**
 * Build URLSearchParams updates for clicking a mood/time chip while preserving search & city.
 */
export function buildMoodChipQueryParams(chipId, baseParams = {}, now = new Date()) {
  const next = new URLSearchParams()
  if (baseParams.search) next.set('search', baseParams.search)
  if (baseParams.city) next.set('city', baseParams.city)

  if (chipId === 'tonight') {
    next.set('date', getTonightDateStr(now))
  } else if (chipId === 'weekend') {
    const { date_from, date_to } = getThisWeekendRange(now)
    next.set('date_from', date_from)
    next.set('date_to', date_to)
  } else if (chipId === 'under_999') {
    next.set('max_price_paise', '99900')
  } else if (chipId === 'free') {
    next.set('is_free', 'true')
  } else if (chipId === 'comedy') {
    next.set('category', 'comedy')
  } else if (chipId === 'music') {
    next.set('category', 'music')
  }
  return next
}
