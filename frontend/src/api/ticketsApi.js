import apiClient from './client'

export const ticketsApi = {
  getMyTickets: (bookingId) =>
    apiClient
      .get('/tickets/', { params: bookingId ? { booking_id: bookingId } : undefined })
      .then((res) => res.data),
  downloadTicketPdf: (ticketId) =>
    apiClient
      .get(`/tickets/${ticketId}/download/`, { responseType: 'blob' })
      .then((res) => res.data),
  getTicketQrBlob: (ticketId) =>
    apiClient
      .get(`/tickets/${ticketId}/qr/`, { responseType: 'blob' })
      .then((res) => res.data),
}
