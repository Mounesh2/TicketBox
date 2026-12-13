import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { adminApi } from '../api/adminApi'
import { authApi } from '../api/authApi'
import { bookingsApi } from '../api/bookingsApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { ticketsApi } from '../api/ticketsApi'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'

vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts')
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => <div data-testid="recharts-container">{children}</div>,
  }
})

vi.mock('../api/authApi', () => ({
  authApi: {
    register: vi.fn(),
    registerOrganizer: vi.fn(),
    login: vi.fn(),
    loginPortal: vi.fn(),
    logout: vi.fn(),
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
  },
}))

vi.mock('../api/eventsApi', () => ({
  eventsApi: {
    getCategories: vi.fn(),
    getPublishedEvents: vi.fn(),
    getEventDetail: vi.fn(),
    getSeatMap: vi.fn(),
    reportEvent: vi.fn(),
    subscribeNewsletter: vi.fn(),
  },
}))

vi.mock('../api/bookingsApi', () => ({
  bookingsApi: {
    getMyBookings: vi.fn(),
    createBooking: vi.fn(),
    getBookingDetail: vi.fn(),
    cancelBooking: vi.fn(),
    getMyCancellationRequests: vi.fn(),
    requestCancellation: vi.fn(),
  },
}))

vi.mock('../api/ticketsApi', () => ({
  ticketsApi: {
    getMyTickets: vi.fn(),
    downloadTicketPdf: vi.fn(),
    getTicketQrBlob: vi.fn(),
  },
}))

vi.mock('../api/adminApi', () => ({
  adminApi: {
    getAnalytics: vi.fn(),
    getUsers: vi.fn(),
    updateUser: vi.fn(),
    getOrganizers: vi.fn(),
    verifyOrganizer: vi.fn(),
    rejectOrganizer: vi.fn(),
    getEvents: vi.fn(),
    approveEvent: vi.fn(),
    rejectEvent: vi.fn(),
    publishEvent: vi.fn(),
    unpublishEvent: vi.fn(),
    getCategories: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
    getBookings: vi.fn(),
    cancelBooking: vi.fn(),
    getCancellationRequests: vi.fn(),
    approveCancellationRequest: vi.fn(),
    rejectCancellationRequest: vi.fn(),
    getEventReports: vi.fn(),
    resolveEventReport: vi.fn(),
    dismissEventReport: vi.fn(),
  },
}))

function renderRoute(initialEntry) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <ToastProvider>
          <AppRoutes />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('TicketBox Slice B & C Features', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([])
    eventsApi.getPublishedEvents.mockResolvedValue([])
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-qr-url')
    globalThis.URL.revokeObjectURL = vi.fn()
  })

  it('displays event terms/policy & lets signed-in customer report an event', async () => {
    const customer = {
      id: 2,
      email: 'cust@example.com',
      full_name: 'Maya Fan',
      role: 'CUSTOMER',
    }
    tokenStorage.setSession({
      tokens: { access: 'cust-token', refresh: 'cust-refresh' },
      user: customer,
    })
    authApi.getProfile.mockResolvedValue(customer)
    eventsApi.getEventDetail.mockResolvedValue({
      id: 11,
      title: 'Indie Monsoon Fest',
      slug: 'indie-monsoon-fest',
      category_name: 'Music',
      category_slug: 'music',
      organizer_name: 'Indie Works',
      organizer_verified: true,
      venue_name: 'Dome',
      city: 'Mumbai',
      start_datetime: '2026-12-28T18:00:00Z',
      end_datetime: '2026-12-28T22:00:00Z',
      capacity: 500,
      has_seat_map: false,
      description: 'Live music celebration.',
      ticket_types: [
        { id: 1, name: 'GA Pass', price_paise: 100000, currency: 'INR', available_quantity: 50, max_per_booking: 5 },
      ],
    })
    eventsApi.reportEvent.mockResolvedValue({ id: 9, status: 'open' })

    renderRoute('/events/indie-monsoon-fest')

    expect(
      await screen.findByText(/Terms, Entry Guidelines & Cancellation Policy/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/Booking Fees & Taxes/i)).toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Report Event/i }))
    await user.type(screen.getByLabelText(/Additional Details/i), 'Duplicate listing')
    await user.click(screen.getByRole('button', { name: /Submit Report/i }))

    await waitFor(() => {
      expect(eventsApi.reportEvent).toHaveBeenCalledWith(11, {
        reason: 'misleading',
        details: 'Duplicate listing',
      })
    })
  })

  it('renders booking fee breakdown, inline QR pass modal, and confirmed cancellation request flow', async () => {
    const customer = {
      id: 2,
      email: 'cust@example.com',
      full_name: 'Maya Fan',
      role: 'CUSTOMER',
    }
    tokenStorage.setSession({
      tokens: { access: 'cust-token', refresh: 'cust-refresh' },
      user: customer,
    })
    authApi.getProfile.mockResolvedValue(customer)
    bookingsApi.getMyBookings.mockResolvedValue([
      {
        id: 21,
        booking_reference: 'TBX-20261220-ABCD',
        event: 11,
        event_title: 'Indie Monsoon Fest',
        event_city: 'Mumbai',
        event_venue: 'Dome',
        event_start_datetime: '2026-12-28T18:00:00Z',
        status: 'confirmed',
        total_quantity: 1,
        subtotal_paise: 100000,
        convenience_fee_paise: 5000,
        tax_paise: 18000,
        total_amount_paise: 123000,
        cancellation_status: null,
        currency: 'INR',
        items: [{ id: 1, ticket_type_name: 'GA Pass', quantity: 1, subtotal_paise: 100000 }],
        seats: [],
      },
    ])
    ticketsApi.getMyTickets.mockResolvedValue([
      {
        id: 77,
        booking: 21,
        ticket_code: 'TKT-77-XYZ',
        ticket_type_name: 'GA Pass',
      },
    ])
    ticketsApi.getTicketQrBlob.mockResolvedValue(new Blob(['fake-png'], { type: 'image/png' }))
    bookingsApi.requestCancellation.mockResolvedValue({ id: 5, status: 'pending' })

    renderRoute('/customer/dashboard/bookings')

    expect(await screen.findByText('TBX-20261220-ABCD')).toBeInTheDocument()
    expect(screen.getByText(/Convenience Fee/i)).toBeInTheDocument()
    expect(screen.getByText(/Taxes & GST/i)).toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /View QR/i }))

    await waitFor(() => {
      expect(ticketsApi.getTicketQrBlob).toHaveBeenCalledWith(77)
    })
    expect(screen.getByAltText(/QR Code for TKT-77-XYZ/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Close$/i }))

    await user.click(screen.getByRole('button', { name: /Request Cancellation/i }))
    await user.type(screen.getByLabelText(/Reason for cancellation/i), 'Schedule conflict')
    await user.click(screen.getByRole('button', { name: /Submit Cancellation Request/i }))

    await waitFor(() => {
      expect(bookingsApi.requestCancellation).toHaveBeenCalledWith(21, 'Schedule conflict')
    })
    expect(screen.getByText(/Cancellation request: pending/i)).toBeInTheDocument()
  })

  it('registers a new organizer via /organizer/register', async () => {
    authApi.registerOrganizer.mockResolvedValue({
      user: { id: 30, email: 'org@horizon.in', full_name: 'Aarav', role: 'ORGANIZER' },
      organizer: { id: 4, organization_name: 'Horizon Live Co', verification_status: 'pending' },
      tokens: { access: 'org-access', refresh: 'org-refresh' },
    })
    eventsApi.getCategories.mockResolvedValue([])

    renderRoute('/organizer/register')

    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/Contact Name/i), 'Aarav')
    await user.type(screen.getByLabelText(/Organization \/ Brand Name/i), 'Horizon Live Co')
    await user.type(screen.getByLabelText(/Work Email/i), 'org@horizon.in')
    await user.type(screen.getByLabelText(/^Password$/i), 'StrongPassword#2026')
    await user.type(screen.getByLabelText(/Confirm Password/i), 'StrongPassword#2026')
    await user.click(screen.getByRole('button', { name: /Register as Organizer/i }))

    await waitFor(() => {
      expect(authApi.registerOrganizer).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'org@horizon.in',
          organization_name: 'Horizon Live Co',
        }),
      )
    })
  })

  it('lets Admin moderate reported events and approve cancellation requests', async () => {
    const adminUser = { id: 1, email: 'admin@ticketbox.com', full_name: 'Admin', role: 'ADMIN' }
    tokenStorage.setSession({
      tokens: { access: 'admin-token', refresh: 'admin-refresh' },
      user: adminUser,
    })
    authApi.getProfile.mockResolvedValue(adminUser)
    adminApi.getAnalytics.mockResolvedValue({ summary: {}, revenue_by_day: [], revenue_by_event: [] })
    adminApi.getUsers.mockResolvedValue([])
    adminApi.getOrganizers.mockResolvedValue([])
    adminApi.getCategories.mockResolvedValue([])
    adminApi.getEvents.mockResolvedValue([])
    adminApi.getBookings.mockResolvedValue([])
    adminApi.getEventReports.mockResolvedValue([
      {
        id: 88,
        event: 11,
        event_title: 'Questionable Fest',
        reporter_email: 'fan@example.com',
        reason: 'misleading',
        details: 'Wrong venue pin',
        status: 'open',
      },
    ])
    adminApi.getCancellationRequests.mockResolvedValue([
      {
        id: 55,
        booking_reference: 'TBX-CANC-999',
        event_title: 'Questionable Fest',
        customer_name: 'Maya Fan',
        customer_email: 'fan@example.com',
        refund_amount_paise: 123000,
        reason: 'Schedule conflict',
        status: 'pending',
      },
    ])
    adminApi.resolveEventReport.mockResolvedValue({ id: 88, status: 'resolved' })
    adminApi.approveCancellationRequest.mockResolvedValue({ id: 55, status: 'approved' })

    renderRoute('/admin/dashboard/events')

    expect(await screen.findByText(/Reported Events Moderation/i)).toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Resolve & Unpublish/i }))

    await waitFor(() => {
      expect(adminApi.resolveEventReport).toHaveBeenCalledWith(88, { unpublish: true })
    })

    await user.click(screen.getByRole('link', { name: /^Bookings$/i }))
    expect(await screen.findByText(/Cancellation & Refund Requests/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Approve Refund/i }))

    await waitFor(() => {
      expect(adminApi.approveCancellationRequest).toHaveBeenCalledWith(
        55,
        'Approved via Admin Dashboard.',
      )
    })
  })
})
