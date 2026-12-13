import apiClient from './client'

export const organizerApi = {
  getAnalytics: () => apiClient.get('/bookings/organizer/analytics/').then((res) => res.data),
  getBookings: (params = {}) =>
    apiClient.get('/bookings/organizer/', { params }).then((res) => res.data),
  getMyEvents: () => apiClient.get('/events/organizer/').then((res) => res.data),
  createEvent: (payload) => apiClient.post('/events/organizer/', payload).then((res) => res.data),
  updateEvent: (eventId, payload) => {
    const config =
      payload instanceof FormData
        ? { headers: { 'Content-Type': 'multipart/form-data' } }
        : undefined
    return apiClient.patch(`/events/organizer/${eventId}/`, payload, config).then((res) => res.data)
  },
  resubmitEvent: (eventId) =>
    apiClient.post(`/events/organizer/${eventId}/resubmit/`).then((res) => res.data),
  deleteEvent: (eventId) => apiClient.delete(`/events/organizer/${eventId}/`),
  uploadPoster: (eventId, file) => {
    const formData = new FormData()
    formData.append('banner_image', file)
    return apiClient
      .post(`/events/organizer/${eventId}/poster/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((res) => res.data)
  },
  uploadPromoVideo: (eventId, file) => {
    const formData = new FormData()
    formData.append('promo_video', file)
    return apiClient
      .post(`/events/organizer/${eventId}/promo-video/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((res) => res.data)
  },
  addGalleryImage: (eventId, { file = null, imageUrl = '', caption = '', sortOrder = 0 }) => {
    if (file) {
      const formData = new FormData()
      formData.append('image', file)
      if (caption) formData.append('caption', caption)
      formData.append('sort_order', String(sortOrder))
      return apiClient
        .post(`/events/organizer/${eventId}/gallery/`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then((res) => res.data)
    }
    return apiClient
      .post(`/events/organizer/${eventId}/gallery/`, {
        image_url: imageUrl,
        caption,
        sort_order: sortOrder,
      })
      .then((res) => res.data)
  },
  deleteGalleryImage: (eventId, imageId) =>
    apiClient.delete(`/events/organizer/${eventId}/gallery/${imageId}/`),
  createTicketType: (eventId, payload) =>
    apiClient.post(`/events/organizer/${eventId}/ticket-types/`, payload).then((res) => res.data),
  updateTicketType: (eventId, ticketTypeId, payload) =>
    apiClient
      .patch(`/events/organizer/${eventId}/ticket-types/${ticketTypeId}/`, payload)
      .then((res) => res.data),
  deleteTicketType: (eventId, ticketTypeId) =>
    apiClient.delete(`/events/organizer/${eventId}/ticket-types/${ticketTypeId}/`),
  getTickets: (params = {}) =>
    apiClient.get('/tickets/organizer/', { params }).then((res) => res.data),
  getCheckIns: (params = {}) =>
    apiClient.get('/tickets/organizer/check-ins/', { params }).then((res) => res.data),
  checkInTicket: (payload) =>
    apiClient.post('/tickets/organizer/check-in/', payload).then((res) => res.data),
  getSeating: (eventId) =>
    apiClient.get(`/events/organizer/${eventId}/seating/`).then((res) => res.data),
  configureSeating: (eventId, payload) =>
    apiClient.post(`/events/organizer/${eventId}/seating/`, payload).then((res) => res.data),
  updateSeatStatus: (eventId, seatId, status) =>
    apiClient
      .patch(`/events/organizer/${eventId}/seats/${seatId}/`, { status })
      .then((res) => res.data),
  exportSalesReportCsv: (params = {}) =>
    apiClient
      .get('/bookings/organizer/reports/sales/export/', { params, responseType: 'blob' })
      .then((res) => res.data),
  getPromoCodes: () =>
    apiClient.get('/bookings/organizer/promo-codes/').then((res) => res.data),
  createPromoCode: (payload) =>
    apiClient.post('/bookings/organizer/promo-codes/', payload).then((res) => res.data),
  updatePromoCode: (promoId, payload) =>
    apiClient.patch(`/bookings/organizer/promo-codes/${promoId}/`, payload).then((res) => res.data),
  deletePromoCode: (promoId) =>
    apiClient.delete(`/bookings/organizer/promo-codes/${promoId}/`),
}
