import apiClient from './client'

export const paymentsApi = {
  createOrder: (bookingId) =>
    apiClient.post('/payments/orders/', { booking_id: bookingId }).then((res) => res.data),
  verifyPayment: (payload) =>
    apiClient.post('/payments/verify/', payload).then((res) => res.data),
  recordFailedPayment: (payload) =>
    apiClient.post('/payments/failed/', payload).then((res) => res.data),
}
