import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { authApi } from '../api/authApi'
import { bookingsApi } from '../api/bookingsApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { ticketsApi } from '../api/ticketsApi'
import EventCard from '../components/EventCard'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'

vi.mock('../api/authApi', () => ({
  authApi: {
    getProfile: vi.fn(),
  },
}))

vi.mock('../api/eventsApi', () => ({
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
  },
}))

vi.mock('../api/ticketsApi', () => ({
  ticketsApi: {
    getMyTickets: vi.fn(),
    downloadTicketPdf: vi.fn(),
    getTicketQrBlob: vi.fn(),
  },
}))

function renderRoute(path) {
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

describe('TicketBox High-Converting Enhancements & Trending Features', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([
      { id: 1, name: 'Music', slug: 'music', is_active: true },
      { id: 2, name: 'Comedy', slug: 'comedy', is_active: true },
    ])
    eventsApi.getPublishedEvents.mockResolvedValue([])
    bookingsApi.getMyBookings.mockResolvedValue([])
    ticketsApi.getMyTickets.mockResolvedValue([])
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-url')
    globalThis.URL.revokeObjectURL = vi.fn()
  })

  it('renders scarcity badges on EventCard for Filling Fast (<=10 or <=25%) and Sold Out (0)', () => {
    const fillingFast = {
      id: 1,
      title: 'Underground Jazz',
      slug: 'underground-jazz',
      category_name: 'Music',
      venue_name: 'The Piano Man',
      city: 'Delhi',
      start_datetime: '2026-12-20T19:00:00Z',
      capacity: 100,
      available_tickets: 6,
      is_filling_fast: true,
      starting_price_paise: 79900,
    }
    const soldOut = {
      ...fillingFast,
      id: 2,
      title: 'Warehouse Techno',
      slug: 'warehouse-techno',
      available_tickets: 0,
      is_filling_fast: false,
    }

    render(
      <MemoryRouter>
        <EventCard event={fillingFast} />
        <EventCard event={soldOut} />
      </MemoryRouter>,
    )

    expect(screen.getByText('Only 6 left')).toBeInTheDocument()
    expect(screen.getByText('Sold Out')).toBeInTheDocument()
  })

  it('filters events from Home and Explore mood & time quick-filter chips', async () => {
    const user = userEvent.setup()
    renderRoute('/')

    await screen.findByTestId('home-mood-chips')
    for (const label of [
      'All Events',
      'Tonight',
      'This Weekend',
      'Under ₹999',
      'Free Entry',
      'Comedy',
      'Live Music',
    ]) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }

    // Clicking "Under ₹999" navigates to /events and forwards max_price_paise=99900
    await user.click(screen.getByRole('button', { name: 'Under ₹999' }))
    await waitFor(() => {
      expect(eventsApi.getPublishedEvents).toHaveBeenCalledWith(
        expect.objectContaining({ max_price_paise: '99900' }),
      )
    })

    // Clicking "Free Entry" on /events forwards is_free=true
    await user.click(screen.getByRole('button', { name: 'Free Entry' }))
    await waitFor(() => {
      expect(eventsApi.getPublishedEvents).toHaveBeenCalledWith(
        expect.objectContaining({ is_free: 'true' }),
      )
    })
  })

  it('supports sticky booking bar, slide-over drawer with countdown, Share with Squad, and Google Maps directions', async () => {
    const customer = { id: 5, email: 'alex@example.com', full_name: 'Alex Rao', role: 'CUSTOMER' }
    tokenStorage.setSession({
      tokens: { access: 'jwt-access', refresh: 'jwt-refresh' },
      user: customer,
    })
    authApi.getProfile.mockResolvedValue(customer)

    eventsApi.getEventDetail.mockResolvedValue({
      id: 95,
      title: 'Midnight Comedy Club',
      slug: 'midnight-comedy-club',
      category: 2,
      category_name: 'Comedy',
      category_slug: 'comedy',
      organizer_name: 'Laugh Co',
      venue_name: 'Habitat Studio',
      address: 'Khar West',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      start_datetime: '2026-12-28T21:00:00Z',
      end_datetime: '2026-12-28T23:00:00Z',
      capacity: 100,
      available_tickets: 15,
      is_filling_fast: true,
      starting_price_paise: 49900,
      has_seat_map: false,
      description: 'Standup special taping.',
      ticket_types: [
        {
          id: 701,
          name: 'Front Row',
          description: 'Closest to stage',
          price_paise: 49900,
          currency: 'INR',
          available_quantity: 15,
          max_per_booking: 4,
        },
      ],
      similar_events: [],
    })

    const futureExpiry = new Date(Date.now() + 12 * 60 * 1000).toISOString()
    bookingsApi.createBooking.mockResolvedValue({
      id: 404,
      booking_reference: 'TBX-HOLD-404',
      status: 'PENDING',
      total_quantity: 1,
      subtotal_paise: 49900,
      convenience_fee_paise: 2500,
      tax_paise: 9432,
      total_amount_paise: 61832,
      currency: 'INR',
      expires_at: futureExpiry,
    })

    const user = userEvent.setup()
    renderRoute('/events/midnight-comedy-club')

    expect(await screen.findByRole('heading', { name: 'Midnight Comedy Club' })).toBeInTheDocument()
    expect(screen.getAllByText('Filling Fast').length).toBeGreaterThanOrEqual(1)

    // Share with Squad + Google Maps Venue & Directions
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined)
    await user.click(screen.getByRole('button', { name: /copy link/i }))
    expect(writeTextSpy).toHaveBeenCalled()
    expect(await screen.findByText(/event link copied to clipboard/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /share on whatsapp/i })).toHaveAttribute(
      'href',
      expect.stringContaining('https://wa.me/?text='),
    )
    expect(screen.getByRole('link', { name: /open in google maps/i })).toHaveAttribute(
      'href',
      expect.stringContaining('https://www.google.com/maps/search/?api=1&query='),
    )

    // Sticky booking bar opens Slide-Over Drawer
    const stickyBar = screen.getByTestId('sticky-booking-bar')
    expect(stickyBar).toHaveTextContent('From ₹499')
    await user.click(screen.getByRole('button', { name: 'Select Tickets' }))

    await user.click(screen.getByRole('button', { name: 'Increase Front Row quantity' }))
    await user.click(screen.getByRole('button', { name: /proceed to reserve/i }))

    await waitFor(() => {
      expect(bookingsApi.createBooking).toHaveBeenCalledWith(
        expect.objectContaining({
          event_id: 95,
          items: [{ ticket_type_id: 701, quantity: 1 }],
        }),
        expect.any(String),
      )
    })

    // Live countdown timer & checkout hold details inside drawer
    const checkoutPanel = await screen.findByTestId('drawer-reservation-checkout')
    expect(checkoutPanel).toHaveTextContent('TBX-HOLD-404')
    expect(checkoutPanel).toHaveTextContent(/Time left:/i)
  })

  it('renders Wallet-Style Digital Ticket Pass modal with PDF download and Add to Calendar (.ics / Google)', async () => {
    const customer = { id: 5, email: 'alex@example.com', full_name: 'Alex Rao', role: 'CUSTOMER' }
    tokenStorage.setSession({
      tokens: { access: 'jwt-access', refresh: 'jwt-refresh' },
      user: customer,
    })
    authApi.getProfile.mockResolvedValue(customer)
    bookingsApi.getMyBookings.mockResolvedValue([
      {
        id: 501,
        booking_reference: 'TBX-PASS-501',
        event: 95,
        event_title: 'Midnight Comedy Club',
        event_venue: 'Habitat Studio',
        event_city: 'Mumbai',
        event_start_datetime: '2026-12-28T21:00:00Z',
        status: 'confirmed',
        total_quantity: 1,
        total_amount_paise: 49900,
        currency: 'INR',
        items: [{ id: 1, ticket_type_name: 'Front Row', quantity: 1, subtotal_paise: 49900 }],
        seats: [],
      },
    ])
    ticketsApi.getMyTickets.mockResolvedValue([
      {
        id: 801,
        booking: 501,
        ticket_code: 'TKT-WALLET-801',
        ticket_type_name: 'Front Row',
        section_name: 'VIP',
        seat_label: 'A1',
      },
    ])
    ticketsApi.getTicketQrBlob.mockResolvedValue(new Blob(['qr'], { type: 'image/png' }))
    ticketsApi.downloadTicketPdf.mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' }))

    const user = userEvent.setup()
    renderRoute('/customer/dashboard/bookings')

    await screen.findByText('TKT-WALLET-801')
    await user.click(screen.getByRole('button', { name: /view qr/i }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('TicketBox Digital Pass')
    expect(dialog).toHaveTextContent('TKT-WALLET-801')
    expect(dialog).toHaveTextContent('VIP · Seat A1')
    expect(screen.getByRole('link', { name: /open in google calendar/i })).toHaveAttribute(
      'href',
      expect.stringContaining('https://calendar.google.com/calendar/render?action=TEMPLATE'),
    )

    // Test Add to Calendar (.ics) inside wallet modal
    await user.click(screen.getByRole('button', { name: /add to calendar \(\.ics\)/i }))
    expect(globalThis.URL.createObjectURL).toHaveBeenCalled()

    // Test Download PDF inside wallet modal
    const modalButtons = dialog.querySelectorAll('button')
    const pdfBtn = Array.from(modalButtons).find((b) => /download pdf/i.test(b.textContent || ''))
    await user.click(pdfBtn)
    await waitFor(() => {
      expect(ticketsApi.downloadTicketPdf).toHaveBeenCalledWith(801)
    })
  })
})
