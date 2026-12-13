import apiClient, { BACKEND_ORIGIN } from './client'

export function getSeatMapWsUrl(eventId) {
  const wsOrigin = BACKEND_ORIGIN.replace(/^http/i, 'ws')
  return `${wsOrigin}/ws/events/${eventId}/seats/`
}

export const eventsApi = {
  getCategories: () => apiClient.get('/events/categories/').then((res) => res.data),
  getPublishedEvents: (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''),
    )
    return apiClient.get('/events/', { params: cleanParams }).then((res) => res.data)
  },
  getEventDetail: (eventId) => apiClient.get(`/events/${eventId}/`).then((res) => res.data),
  getSeatMap: (eventId) => apiClient.get(`/events/${eventId}/seats/`).then((res) => res.data),
  getOffers: (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''),
    )
    return apiClient.get('/events/offers/', { params: cleanParams }).then((res) => res.data)
  },
  getSavedEvents: () => apiClient.get('/events/saved/').then((res) => res.data),
  toggleSaveEvent: (eventId) =>
    apiClient.post(`/events/${eventId}/toggle-save/`).then((res) => res.data),
  toggleHype: (eventId) =>
    apiClient.post(`/events/${eventId}/hype/`).then((res) => res.data),
  reportEvent: (eventId, payload) =>
    apiClient.post(`/events/${eventId}/report/`, payload).then((res) => res.data),
  subscribeNewsletter: (email) =>
    apiClient.post('/newsletter/subscribe/', { email }).then((res) => res.data),
}
