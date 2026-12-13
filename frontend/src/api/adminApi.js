import apiClient from './client'

export const adminApi = {
  getAnalytics: () => apiClient.get('/bookings/admin/analytics/').then((res) => res.data),
  getUsers: (params = {}) =>
    apiClient.get('/admin/users/', { params }).then((res) => res.data),
  createUser: (payload) =>
    apiClient.post('/admin/users/', payload).then((res) => res.data),
  updateUser: (userId, payload) =>
    apiClient.patch(`/admin/users/${userId}/`, payload).then((res) => res.data),
  getOrganizers: (params = {}) =>
    apiClient.get('/auth/admin/organizers/', { params }).then((res) => res.data),
  verifyOrganizer: (organizerId) =>
    apiClient.post(`/auth/admin/organizers/${organizerId}/verify/`).then((res) => res.data),
  rejectOrganizer: (organizerId) =>
    apiClient.post(`/auth/admin/organizers/${organizerId}/reject/`).then((res) => res.data),
  getEvents: (params = {}) =>
    apiClient.get('/events/admin/', { params }).then((res) => res.data),
  createEvent: (payload) => {
    const config =
      payload instanceof FormData
        ? { headers: { 'Content-Type': 'multipart/form-data' } }
        : undefined
    return apiClient.post('/admin/events/', payload, config).then((res) => res.data)
  },
  approveEvent: (eventId) =>
    apiClient.post(`/events/admin/${eventId}/approve/`).then((res) => res.data),
  rejectEvent: (eventId, rejection_reason = '') =>
    apiClient
      .post(`/events/admin/${eventId}/reject/`, { rejection_reason })
      .then((res) => res.data),
  publishEvent: (eventId) =>
    apiClient.post(`/events/admin/${eventId}/publish/`).then((res) => res.data),
  unpublishEvent: (eventId) =>
    apiClient.post(`/events/admin/${eventId}/unpublish/`).then((res) => res.data),
  getCategories: () => apiClient.get('/events/admin/categories/').then((res) => res.data),
  createCategory: (payload) =>
    apiClient.post('/events/admin/categories/', payload).then((res) => res.data),
  updateCategory: (categoryId, payload) =>
    apiClient.patch(`/events/admin/categories/${categoryId}/`, payload).then((res) => res.data),
  deleteCategory: (categoryId) => apiClient.delete(`/events/admin/categories/${categoryId}/`),
  getBookings: (params = {}) =>
    apiClient.get('/bookings/admin/', { params }).then((res) => res.data),
  cancelBooking: (bookingId) =>
    apiClient.post(`/bookings/admin/${bookingId}/cancel/`).then((res) => res.data),
  getCancellationRequests: (params = {}) =>
    apiClient.get('/bookings/admin/cancellation-requests/', { params }).then((res) => res.data),
  approveCancellationRequest: (requestId, admin_notes = '') =>
    apiClient
      .post(`/bookings/admin/cancellation-requests/${requestId}/approve/`, { admin_notes })
      .then((res) => res.data),
  rejectCancellationRequest: (requestId, admin_notes = '') =>
    apiClient
      .post(`/bookings/admin/cancellation-requests/${requestId}/reject/`, { admin_notes })
      .then((res) => res.data),
  getEventReports: (params = {}) =>
    apiClient.get('/events/admin/reports/', { params }).then((res) => res.data),
  resolveEventReport: (reportId, payload = {}) =>
    apiClient.post(`/events/admin/reports/${reportId}/resolve/`, payload).then((res) => res.data),
  dismissEventReport: (reportId, admin_notes = '') =>
    apiClient
      .post(`/events/admin/reports/${reportId}/dismiss/`, { admin_notes })
      .then((res) => res.data),
}
