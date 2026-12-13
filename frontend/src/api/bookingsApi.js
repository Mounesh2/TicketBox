import apiClient from './client'

export const bookingsApi = {
  getMyBookings: () => apiClient.get('/bookings/').then((res) => res.data),
  createBooking: (payload, idempotencyKey) =>
    apiClient
      .post('/bookings/', payload, {
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
      })
      .then((res) => res.data),
  getBookingDetail: (bookingId) =>
    apiClient.get(`/bookings/${bookingId}/`).then((res) => res.data),
  cancelBooking: (bookingId) =>
    apiClient.post(`/bookings/${bookingId}/cancel/`).then((res) => res.data),
  getMyCancellationRequests: () =>
    apiClient.get('/bookings/cancellation-requests/').then((res) => res.data),
  requestCancellation: (bookingId, reason) =>
    apiClient
      .post(`/bookings/${bookingId}/cancellation-request/`, { reason })
      .then((res) => res.data),
  validatePromoCode: (payload) =>
    apiClient.post('/bookings/promo-codes/validate/', payload).then((res) => res.data),
}
