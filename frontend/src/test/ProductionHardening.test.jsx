import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { authApi } from '../api/authApi'
import { bookingsApi } from '../api/bookingsApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { organizerApi } from '../api/organizerApi'
import SeatMapSelector from '../components/events/SeatMapSelector'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'

vi.mock('../api/authApi', () => ({
  authApi: {
    getProfile: vi.fn(),
  },
}))

vi.mock('../api/eventsApi', () => ({
  getSeatMapWsUrl: (id) => `ws://127.0.0.1:8000/ws/events/${id}/seats/`,
  eventsApi: {
    getCategories: vi.fn(),
    getPublishedEvents: vi.fn(),
    getEventDetail: vi.fn(),
    getSeatMap: vi.fn(),
  },
}))

vi.mock('../api/bookingsApi', () => ({
  bookingsApi: {
    getMyBookings: vi.fn(),
    createBooking: vi.fn(),
    validatePromoCode: vi.fn(),
  },
}))

vi.mock('../api/organizerApi', () => ({
  organizerApi: {
    getAnalytics: vi.fn(),
    getBookings: vi.fn(),
    getMyEvents: vi.fn(),
    getTickets: vi.fn(),
    getCheckIns: vi.fn(),
    exportSalesReportCsv: vi.fn(),
    getPromoCodes: vi.fn(),
    createPromoCode: vi.fn(),
    updatePromoCode: vi.fn(),
    deletePromoCode: vi.fn(),
  },
}))

const GROUP_SEAT_MAP = {
  event_id: 22,
  venue_type: 'auditorium',
  stage_label: 'STAGE',
  sections: [
    {
      id: 10,
      name: 'Royal VIP',
      display_order: 1,
      ticket_type: 201,
      ticket_type_name: 'VIP',
      price_paise: 150000,
      currency: 'INR',
      max_per_booking: 6,
      rows: [
        {
          row_label: 'A',
          seats: [
            { id: 1, seat_label: 'A1', row_label: 'A', seat_number: 1, status: 'available', ticket_type: 201, ticket_type_name: 'VIP', price_paise: 150000, currency: 'INR' },
            { id: 2, seat_label: 'A2', row_label: 'A', seat_number: 2, status: 'booked', ticket_type: 201, ticket_type_name: 'VIP', price_paise: 150000, currency: 'INR' },
            { id: 3, seat_label: 'A3', row_label: 'A', seat_number: 3, status: 'available', ticket_type: 201, ticket_type_name: 'VIP', price_paise: 150000, currency: 'INR' },
            { id: 4, seat_label: 'A4', row_label: 'A', seat_number: 4, status: 'available', ticket_type: 201, ticket_type_name: 'VIP', price_paise: 150000, currency: 'INR' },
            { id: 5, seat_label: 'A5', row_label: 'A', seat_number: 5, status: 'available', ticket_type: 201, ticket_type_name: 'VIP', price_paise: 150000, currency: 'INR' },
            { id: 6, seat_label: 'A6', row_label: 'A', seat_number: 6, status: 'booked', ticket_type: 201, ticket_type_name: 'VIP', price_paise: 150000, currency: 'INR' },
          ],
        },
        {
          row_label: 'B',
          seats: [
            { id: 7, seat_label: 'B1', row_label: 'B', seat_number: 1, status: 'available', ticket_type: 201, ticket_type_name: 'VIP', price_paise: 150000, currency: 'INR' },
            { id: 8, seat_label: 'B2', row_label: 'B', seat_number: 2, status: 'available', ticket_type: 201, ticket_type_name: 'VIP', price_paise: 150000, currency: 'INR' },
          ],
        },
      ],
    },
  ],
}

describe('Production Hardening: Group Seats, Promo Codes, CSV Export & Lazy Portals', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-csv')
    globalThis.URL.revokeObjectURL = vi.fn()
  })

  it('auto-selects contiguous center seats together and falls back to split suggestion when needed', async () => {
    eventsApi.getSeatMap.mockResolvedValue(GROUP_SEAT_MAP)
    const user = userEvent.setup()

    render(
      <ToastProvider>
        <SeatMapSelector eventId={22} onContinueBooking={vi.fn()} />
      </ToastProvider>,
    )

    expect(await screen.findByTestId('find-seats-together-bar')).toBeInTheDocument()

    // Tooltip contains section, row, seat, and INR price
    expect(screen.getByRole('button', { name: /Seat A3 Royal VIP/i })).toHaveAttribute(
      'title',
      'Royal VIP • Row A • Seat 3 • ₹1,500',
    )

    // Party size 3 picks A3, A4, A5 (closest center block to stage) -> ₹4,500
    await user.click(screen.getByRole('button', { name: '3' }))
    expect(screen.getByText(/Selected 3 adjacent seats together: Royal VIP • Row A/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Seat A3 Royal VIP/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Seat A4 Royal VIP/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Seat A5 Royal VIP/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('₹4,500')).toBeInTheDocument()

    // Party size 4 has no single-row contiguous block -> highlights split option with clear message
    await user.click(screen.getByRole('button', { name: '4' }))
    expect(screen.getByText(/No 4 adjacent seats available in a single row/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /select suggested split/i }))
    expect(screen.getByText('₹6,000')).toBeInTheDocument()
  })

  it('applies promo codes inside TicketSelectionDrawer with itemized discount before reservation', async () => {
    const customer = { id: 9, email: 'buyer@example.com', full_name: 'Buyer One', role: 'CUSTOMER' }
    tokenStorage.setSession({ tokens: { access: 'jwt', refresh: 'ref' }, user: customer })
    authApi.getProfile.mockResolvedValue(customer)
    eventsApi.getCategories.mockResolvedValue([])
    eventsApi.getPublishedEvents.mockResolvedValue([])
    eventsApi.getEventDetail.mockResolvedValue({
      id: 44,
      title: 'Synthwave Night',
      slug: 'synthwave-night',
      category_name: 'Music',
      organizer_name: 'Neon Live',
      venue_name: 'Blue Frog',
      city: 'Mumbai',
      start_datetime: '2026-12-28T20:00:00Z',
      end_datetime: '2026-12-28T23:00:00Z',
      capacity: 100,
      has_seat_map: false,
      description: 'Live concert.',
      ticket_types: [
        { id: 401, name: 'GA Pass', price_paise: 100000, currency: 'INR', available_quantity: 50, max_per_booking: 5 },
      ],
      similar_events: [],
    })
    bookingsApi.validatePromoCode.mockResolvedValue({
      code: 'EARLY20',
      discount_type: 'PERCENT',
      discount_value: 20,
      discount_paise: 20000,
      final_subtotal_paise: 80000,
    })
    bookingsApi.createBooking.mockResolvedValue({
      id: 808,
      booking_reference: 'TBX-PROMO-808',
      status: 'PENDING',
      total_quantity: 1,
      subtotal_paise: 100000,
      discount_paise: 20000,
      promo_code_text: 'EARLY20',
      total_amount_paise: 80000,
      currency: 'INR',
      expires_at: new Date(Date.now() + 14 * 60 * 1000).toISOString(),
    })

    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/events/synthwave-night']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    await screen.findByRole('heading', { name: 'Synthwave Night' })
    await user.click(screen.getByRole('button', { name: 'Select Tickets' }))
    await user.click(screen.getByRole('button', { name: 'Increase GA Pass quantity' }))
    await user.type(screen.getByLabelText(/apply promo code/i), 'EARLY20')
    await user.click(screen.getByRole('button', { name: 'Apply' }))

    expect(await screen.findByText(/Code EARLY20 applied! Saving ₹200/i)).toBeInTheDocument()
    expect(screen.getByText('-₹200')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /proceed to reserve/i }))
    await waitFor(() => {
      expect(bookingsApi.createBooking).toHaveBeenCalledWith(
        expect.objectContaining({ event_id: 44, promo_code: 'EARLY20' }),
        expect.any(String),
      )
    })

    const checkout = await screen.findByTestId('drawer-reservation-checkout')
    expect(checkout).toHaveTextContent('Promo Discount (EARLY20)')
    expect(checkout).toHaveTextContent('₹800')
  })

  it('supports organizer CSV export and promo code management in lazy-loaded Organizer Dashboard', async () => {
    const org = { id: 12, email: 'org@example.com', full_name: 'Org Host', role: 'ORGANIZER' }
    tokenStorage.setSession({ tokens: { access: 'jwt', refresh: 'ref' }, user: org })
    authApi.getProfile.mockResolvedValue(org)
    eventsApi.getCategories.mockResolvedValue([])
    organizerApi.getAnalytics.mockResolvedValue({
      summary: { total_events: 1 },
      revenue_by_event: [],
      sales_trend: [],
      sales_report: [],
    })
    organizerApi.getMyEvents.mockResolvedValue([{ id: 55, title: 'Indie Live', capacity: 100 }])
    organizerApi.getBookings.mockResolvedValue([])
    organizerApi.getTickets.mockResolvedValue([])
    organizerApi.getCheckIns.mockResolvedValue([])
    organizerApi.exportSalesReportCsv.mockResolvedValue(new Blob(['Booking Ref\nTBX-1\n'], { type: 'text/csv' }))
    organizerApi.getPromoCodes.mockResolvedValue([])
    organizerApi.createPromoCode.mockResolvedValue({
      id: 1,
      code: 'SAVE15',
      discount_type: 'PERCENT',
      discount_value: 15,
      used_count: 0,
      max_uses: 50,
      is_active: true,
    })

    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/organizer/dashboard/reports']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    await screen.findByText('Ticket Sales Report')
    await user.click(screen.getByRole('button', { name: /export csv/i }))
    await waitFor(() => {
      expect(organizerApi.exportSalesReportCsv).toHaveBeenCalled()
    })

    await user.click(screen.getByRole('link', { name: /promo codes/i }))
    expect(await screen.findByRole('heading', { name: /create promo code/i })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/promo code/i), 'SAVE15')
    await user.click(screen.getByRole('button', { name: /create promo code/i }))
    await waitFor(() => {
      expect(organizerApi.createPromoCode).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'SAVE15', discount_type: 'PERCENT' }),
      )
    })
  })
})
