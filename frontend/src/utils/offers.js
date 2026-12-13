export function findEventOffer(event, offers = []) {
  if (!event || !Array.isArray(offers) || offers.length === 0) return null

  const exactEventMatch = offers.find(
    (offer) => Number(offer.event_id || offer.event) === Number(event.id),
  )
  if (exactEventMatch) return exactEventMatch

  const organizerName = (event.organizer_name || '').trim().toLowerCase()
  if (organizerName) {
    const organizerMatch = offers.find(
      (offer) =>
        !offer.event_id &&
        !offer.event &&
        (offer.organizer_name || '').trim().toLowerCase() === organizerName,
    )
    if (organizerMatch) return organizerMatch
  }

  return offers.find((offer) => !offer.event_id && !offer.event && !offer.organizer_name) || null
}

export function formatOfferBannerLabel(offer) {
  if (!offer) return ''
  const summary = offer.discount_summary || offer.title || 'Special Offer'
  if (offer.code) {
    return `Get ${summary} · Code ${offer.code}`
  }
  return summary
}
