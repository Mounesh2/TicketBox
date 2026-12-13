import apiClient from './client'

export const checkInApi = {
  getAuthorizedEvents: () =>
    apiClient.get('/tickets/check-in/events/').then((res) => res.data),
  validateTicket: (payload) =>
    apiClient.post('/tickets/check-in/validate/', payload).then((res) => res.data),
  performCheckIn: (payload) =>
    apiClient.post('/tickets/check-in/', payload).then((res) => res.data),
  getHistory: (params = {}) =>
    apiClient.get('/tickets/check-in/history/', { params }).then((res) => res.data),
  getStaff: (params = {}) =>
    apiClient.get('/tickets/check-in/staff/', { params }).then((res) => res.data),
  assignStaff: (payload) =>
    apiClient.post('/tickets/check-in/staff/', payload).then((res) => res.data),
  removeStaff: (staffId) =>
    apiClient.delete(`/tickets/check-in/staff/${staffId}/`),
}
