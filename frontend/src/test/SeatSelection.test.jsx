import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { authApi } from '../api/authApi'
import { bookingsApi } from '../api/bookingsApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { organizerApi } from '../api/organizerApi'
import { ticketsApi } from '../api/ticketsApi'
import EventCard from '../components/EventCard'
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
    login: vi.fn(),
    logout: vi.fn(),
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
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
    getBookingDetail: vi.fn(),
    cancelBooking: vi.fn(),
  },
}))

vi.mock('../api/ticketsApi', () => ({
  ticketsApi: {
    getMyTickets: vi.fn(),
    downloadTicketPdf: vi.fn(),
  },
}))

vi.mock('../api/organizerApi', () => ({
  organizerApi: {
    getAnalytics: vi.fn(),
    getBookings: vi.fn(),
    getMyEvents: vi.fn(),
    createEvent: vi.fn(),
    updateEvent: vi.fn(),
    deleteEvent: vi.fn(),
    uploadPoster: vi.fn(),
    createTicketType: vi.fn(),
    updateTicketType: vi.fn(),
    deleteTicketType: vi.fn(),
    getTickets: vi.fn(),
    getCheckIns: vi.fn(),
    checkInTicket: vi.fn(),
    getSeating: vi.fn(),
    configureSeating: vi.fn(),
    updateSeatStatus: vi.fn(),
  },
}))

let latestSocketInstance = null

class MockWebSocket {
  constructor(url) {
    this.url = url
    this.readyState = 1
    latestSocketInstance = this
    setTimeout(() => {
      if (this.onopen) this.onopen()
    }, 0)
  }

  close() {
    this.readyState = 3
  }
}

function seedUser(role) {
  const user = {
    id: 7,
    email: `${role.toLowerCase()}@ticketbox.test`,
    full_name: `Test ${role}`,
    role,
  }
  tokenStorage.setSession({
    tokens: { access: 'acc-jwt', refresh: 'ref-jwt' },
    user,
  })
  authApi.getProfile.mockResolvedValue(user)
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

const SEAT_MAP_DATA = {
  event_id: 10,
  event_title: 'Royal Symphony Night',
  venue_type: 'auditorium',
  has_seat_map: true,
  stage_label: 'MAIN STAGE',
  counts: { available: 2, reserved: 1, booked: 1, unavailable: 1, total: 5 },
  sections: [
    {
      id: 1,
      name: 'VIP Section',
      display_order: 1,
      ticket_type: 101,
      ticket_type_name: 'VIP',
      price_paise: 299900,
      currency: 'INR',
      max_per_booking: 4,
      rows: [
        {
          row_label: 'A',
          seats: [
            {
              id: 1001,
              seat_label: 'A1',
              row_label: 'A',
              seat_number: 1,
              status: 'available',
              ticket_type: 101,
              ticket_type_name: 'VIP',
              price_paise: 299900,
              currency: 'INR',
            },
            {
              id: 1002,
              seat_label: 'A2',
              row_label: 'A',
              seat_number: 2,
              status: 'reserved',
              ticket_type: 101,
              ticket_type_name: 'VIP',
              price_paise: 299900,
              currency: 'INR',
            },
            {
              id: 1003,
              seat_label: 'A3',
              row_label: 'A',
              seat_number: 3,
              status: 'booked',
              ticket_type: 101,
              ticket_type_name: 'VIP',
              price_paise: 299900,
              currency: 'INR',
            },
            {
              id: 1004,
              seat_label: 'A4',
              row_label: 'A',
              seat_number: 4,
              status: 'unavailable',
              ticket_type: 101,
              ticket_type_name: 'VIP',
              price_paise: 299900,
              currency: 'INR',
            },
          ],
        },
      ],
    },
    {
      id: 2,
      name: 'Economy Section',
      display_order: 2,
      ticket_type: 102,
      ticket_type_name: 'Economy',
      price_paise: 79900,
      currency: 'INR',
      max_per_booking: 6,
      rows: [
        {
          row_label: 'B',
          seats: [
            {
              id: 1005,
              seat_label: 'B1',
              row_label: 'B',
              seat_number: 1,
              status: 'available',
              ticket_type: 102,
              ticket_type_name: 'Economy',
              price_paise: 79900,
              currency: 'INR',
            },
          ],
        },
      ],
    },
  ],
}

describe('Interactive Seat Selection & Venue Configuration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    latestSocketInstance = null
    globalThis.WebSocket = MockWebSocket
    eventsApi.getCategories.mockResolvedValue([{ id: 1, name: 'Concerts', slug: 'concerts' }])
    eventsApi.getEventDetail.mockResolvedValue({
      id: 10,
      title: 'Royal Symphony Night',
      category_name: 'Concerts',
      organizer_name: 'Royal Stages',
      venue_name: 'NCPA',
      city: 'Mumbai',
      start_datetime: '2026-12-25T19:00:00Z',
      end_datetime: '2026-12-25T22:00:00Z',
      capacity: 100,
      status: 'upcoming',
      venue_type: 'auditorium',
      has_seat_map: true,
      stage_label: 'MAIN STAGE',
      description: 'Live concert.',
      ticket_types: [
        { id: 101, name: 'VIP', price_paise: 299900, currency: 'INR', available_quantity: 1 },
        { id: 102, name: 'Economy', price_paise: 79900, currency: 'INR', available_quantity: 1 },
      ],
    })
    eventsApi.getSeatMap.mockResolvedValue(SEAT_MAP_DATA)
    ticketsApi.getMyTickets.mockResolvedValue([])
  })

  it('allows customer to select seats, calculates total, handles live WS release/lock, and continues booking', async () => {
    seedUser('CUSTOMER')
    const futureExpiry = new Date(Date.now() + 9 * 60 * 1000).toISOString()
    const createdBooking = {
      id: 99,
      booking_reference: 'TBX-SEAT-9901',
      event: 10,
      event_title: 'Royal Symphony Night',
      event_venue: 'NCPA',
      event_city: 'Mumbai',
      event_start_datetime: '2026-12-25T19:00:00Z',
      status: 'PENDING',
      total_quantity: 2,
      total_amount_paise: 379800,
      currency: 'INR',
      expires_at: futureExpiry,
      items: [],
      seats: [
        {
          id: 1,
          seat_id: 1001,
          seat_label: 'A1',
          row_label: 'A',
          seat_number: 1,
          section_name: 'VIP Section',
          ticket_type_name: 'VIP',
          price_paise: 299900,
        },
        {
          id: 2,
          seat_id: 1005,
          seat_label: 'B1',
          row_label: 'B',
          seat_number: 1,
          section_name: 'Economy Section',
          ticket_type_name: 'Economy',
          price_paise: 79900,
        },
      ],
    }
    bookingsApi.createBooking.mockResolvedValue(createdBooking)
    bookingsApi.getMyBookings.mockResolvedValue([createdBooking])

    const user = userEvent.setup()
    renderAt('/events/10')

    expect(await screen.findByText('Select Your Seats')).toBeInTheDocument()
    expect(await screen.findByText('MAIN STAGE')).toBeInTheDocument()

    // Reserved, booked, and unavailable seats must be disabled
    const seatA1 = screen.getByRole('button', { name: /Seat A1 VIP Section/i })
    const seatA2 = screen.getByRole('button', { name: /Seat A2 VIP Section/i })
    const seatA3 = screen.getByRole('button', { name: /Seat A3 VIP Section/i })
    const seatA4 = screen.getByRole('button', { name: /Seat A4 VIP Section/i })
    const seatB1 = screen.getByRole('button', { name: /Seat B1 Economy Section/i })

    expect(seatA1).not.toBeDisabled()
    expect(seatA2).toBeDisabled()
    expect(seatA3).toBeDisabled()
    expect(seatA4).toBeDisabled()

    // Select A1 (₹2,999) and B1 (₹799) -> dynamic total ₹3,798
    await user.click(seatA1)
    await user.click(seatB1)
    expect(screen.getByText('₹3,798')).toBeInTheDocument()

    // Live WebSocket update marks A2 available!
    await act(async () => {
      latestSocketInstance.onmessage({
        data: JSON.stringify({
          type: 'seat_updates',
          event_id: 10,
          seats: [{ id: 1002, seat_label: 'A2', status: 'available' }],
        }),
      })
    })
    expect(screen.getByRole('button', { name: /Seat A2 VIP Section/i })).not.toBeDisabled()

    // Click Continue Booking -> submits seat_ids & redirects to /bookings with timer
    await user.click(screen.getByRole('button', { name: 'Continue Booking' }))
    await waitFor(() => {
      expect(bookingsApi.createBooking).toHaveBeenCalledWith(
        expect.objectContaining({
          event_id: 10,
          seat_ids: [1001, 1005],
        }),
        expect.any(String),
      )
    })

    expect(await screen.findByText('TBX-SEAT-9901')).toBeInTheDocument()
    expect(screen.getByText(/Time left:/i)).toBeInTheDocument()
  })

  it('allows organizer to configure auditorium seating layout in Organizer Dashboard', async () => {
    seedUser('ORGANIZER')
    organizerApi.getAnalytics.mockResolvedValue({
      summary: {},
      revenue_by_event: [],
      sales_trend: [],
      sales_report: [],
    })
    organizerApi.getBookings.mockResolvedValue([])
    organizerApi.getMyEvents.mockResolvedValue([
      {
        id: 10,
        title: 'Royal Symphony Night',
        venue_name: 'NCPA',
        city: 'Mumbai',
        start_datetime: '2026-12-25T19:00:00Z',
        capacity: 100,
        approval_status: 'approved',
        is_published: true,
        venue_type: 'general',
        has_seat_map: false,
        stage_label: 'STAGE',
        ticket_types: [],
      },
    ])
    organizerApi.getTickets.mockResolvedValue([])
    organizerApi.getCheckIns.mockResolvedValue([])
    organizerApi.getSeating.mockResolvedValue({
      event_id: 10,
      has_seat_map: false,
      sections: [],
    })
    organizerApi.configureSeating.mockResolvedValue(SEAT_MAP_DATA)

    const user = userEvent.setup()
    renderAt('/organizer')

    await user.click(await screen.findByRole('link', { name: /events & tickets/i }))
    await user.click(await screen.findByRole('button', { name: 'Seat Map' }))
    expect(await screen.findByText('Venue Seating Configuration')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save Seat Layout' }))
    await waitFor(() => {
      expect(organizerApi.configureSeating).toHaveBeenCalledWith(
        10,
        expect.objectContaining({
          venue_type: 'auditorium',
          stage_label: 'STAGE',
        }),
      )
    })
  })

  it('enforces seat selection inside TicketSelectionDrawer before reservation/payment for seated events', async () => {
    seedUser('CUSTOMER')
    const seatedCardEvent = {
      id: 10,
      title: 'Royal Symphony Night',
      slug: 'royal-symphony-night',
      category_name: 'Concerts',
      venue_name: 'NCPA',
      city: 'Mumbai',
      start_datetime: '2026-12-25T19:00:00Z',
      starting_price_paise: 79900,
      has_seat_map: true,
    }
    const { unmount } = render(
      <MemoryRouter>
        <EventCard event={seatedCardEvent} ctaLabel="Book Tickets" />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Book Tickets' })).toHaveAttribute(
      'href',
      '/events/royal-symphony-night#seat-selection-section',
    )
    unmount()

    const createdBooking = {
      id: 120,
      booking_reference: 'TBX-DRAWER-SEAT-120',
      event: 10,
      status: 'PENDING',
      total_quantity: 1,
      total_amount_paise: 299900,
      currency: 'INR',
      expires_at: new Date(Date.now() + 9 * 60 * 1000).toISOString(),
    }
    bookingsApi.createBooking.mockResolvedValue(createdBooking)

    const user = userEvent.setup()
    renderAt('/events/10')

    const stickyBar = await screen.findByTestId('sticky-booking-bar')
    const stickyBookBtn = within(stickyBar).getByRole('button', { name: 'Book Tickets' })
    await user.click(stickyBookBtn)

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByTestId('drawer-seat-map-step')).toBeInTheDocument()
    expect(
      within(dialog).getByText(/Select at least 1 seat on the map to continue/i),
    ).toBeInTheDocument()

    const proceedBtn = within(dialog).getByRole('button', { name: /proceed to pay/i })
    expect(proceedBtn).toBeDisabled()
    expect(bookingsApi.createBooking).not.toHaveBeenCalled()

    // Selecting seat A1 inside the drawer enables Proceed to Pay and reserves seat_ids
    await user.click(within(dialog).getByRole('button', { name: /Seat A1 VIP Section/i }))
    expect(proceedBtn).not.toBeDisabled()

    await user.click(proceedBtn)
    await waitFor(() => {
      expect(bookingsApi.createBooking).toHaveBeenCalledWith(
        expect.objectContaining({
          event_id: 10,
          seat_ids: [1001],
        }),
        expect.any(String),
      )
    })

    const checkoutHold = await within(dialog).findByTestId('drawer-reservation-checkout')
    expect(checkoutHold).toHaveTextContent('TBX-DRAWER-SEAT-120')
  })
})
