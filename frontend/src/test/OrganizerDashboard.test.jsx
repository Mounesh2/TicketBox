import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { authApi } from '../api/authApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { organizerApi } from '../api/organizerApi'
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
  eventsApi: {
    getCategories: vi.fn(),
    getPublishedEvents: vi.fn(),
    getEventDetail: vi.fn(),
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
  },
}))

function seedUser(role) {
  const user = {
    id: 11,
    email: `${role.toLowerCase()}@example.com`,
    full_name: `Test ${role}`,
    role,
  }
  tokenStorage.setSession({
    tokens: { access: 'acc-jwt', refresh: 'ref-jwt' },
    user,
  })
  authApi.getProfile.mockResolvedValue(user)
}

function renderOrganizerRoute() {
  return render(
    <MemoryRouter initialEntries={['/organizer']}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

describe('Organizer Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([{ id: 1, name: 'Music', slug: 'music' }])
    organizerApi.getAnalytics.mockResolvedValue({
      summary: {
        total_events: 3,
        published_events: 2,
        pending_events: 1,
        rejected_events: 0,
        total_bookings: 4,
        confirmed_bookings: 3,
        total_tickets_sold: 8,
        total_revenue_paise: 1600000,
      },
      revenue_by_event: [
        {
          event_id: 21,
          event_title: 'Rock Night Pune',
          is_published: true,
          approval_status: 'approved',
          bookings_count: 3,
          tickets_sold: 8,
          revenue_paise: 1600000,
        },
      ],
      sales_trend: [
        { date: '2026-12-11', bookings_count: 3, tickets_sold: 8, revenue_paise: 1600000 },
      ],
      sales_report: [
        {
          event_id: 21,
          event_title: 'Rock Night Pune',
          ticket_type_id: 201,
          ticket_type_name: 'VIP Pass',
          price_paise: 200000,
          total_quantity: 50,
          reserved_quantity: 2,
          sold_quantity: 8,
          available_quantity: 40,
          revenue_paise: 1600000,
        },
      ],
    })
    organizerApi.getMyEvents.mockResolvedValue([
      {
        id: 21,
        title: 'Rock Night Pune',
        venue_name: 'Open Air Arena',
        city: 'Pune',
        start_datetime: '2026-12-20T18:00:00Z',
        capacity: 200,
        approval_status: 'approved',
        is_published: true,
        banner_image: null,
        ticket_types: [
          {
            id: 201,
            name: 'VIP Pass',
            price_paise: 200000,
            total_quantity: 50,
            sold_quantity: 8,
          },
        ],
      },
    ])
    organizerApi.getBookings.mockResolvedValue([
      {
        id: 301,
        booking_reference: 'EVT-ORG-301',
        event: 21,
        event_title: 'Rock Night Pune',
        customer_name: 'Aarav Sharma',
        customer_email: 'aarav@example.com',
        total_quantity: 2,
        total_amount_paise: 400000,
        currency: 'INR',
        status: 'CONFIRMED',
        created_at: '2026-12-11T10:00:00Z',
      },
    ])
    organizerApi.getTickets.mockResolvedValue([
      {
        id: 401,
        ticket_code: 'TCK-GATE-401',
        event: 21,
        event_title: 'Rock Night Pune',
        ticket_type_name: 'VIP Pass',
        booking_reference: 'EVT-ORG-301',
        attendee_name: 'Aarav Sharma',
        attendee_email: 'aarav@example.com',
        status: 'active',
        checked_in: false,
      },
    ])
    organizerApi.getCheckIns.mockResolvedValue([])
  })

  it('denies CUSTOMER accounts access to /organizer', async () => {
    seedUser('CUSTOMER')
    renderOrganizerRoute()

    expect(await screen.findByRole('heading', { name: /access denied/i })).toBeInTheDocument()
    expect(organizerApi.getAnalytics).not.toHaveBeenCalled()
  })

  it('renders KPIs, Recharts analytics, events, bookings, sales report, and check-in for ORGANIZER', async () => {
    seedUser('ORGANIZER')
    organizerApi.checkInTicket.mockResolvedValue({
      id: 901,
      ticket_code: 'TCK-GATE-401',
      attendee_name: 'Aarav Sharma',
      event_title: 'Rock Night Pune',
      gate_name: 'Main Gate',
      checked_in_at: '2026-12-11T18:00:00Z',
    })

    renderOrganizerRoute()

    expect(await screen.findByRole('heading', { name: /organizer dashboard/i })).toBeInTheDocument()
    const revMatches = await screen.findAllByText('₹16,000')
    expect(revMatches.length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByTestId('recharts-container').length).toBe(2)

    // Switch to Events & Tickets sidebar route
    await userEvent.click(screen.getByRole('link', { name: /events & tickets/i }))
    expect(await screen.findByText('Rock Night Pune')).toBeInTheDocument()

    // Switch to Bookings sidebar route
    await userEvent.click(screen.getByRole('link', { name: /^bookings$/i }))
    expect(await screen.findByText('EVT-ORG-301')).toBeInTheDocument()
    expect(screen.getByText('Aarav Sharma')).toBeInTheDocument()

    // Switch to Sales Reports sidebar route
    await userEvent.click(screen.getByRole('link', { name: /sales reports/i }))
    expect(await screen.findByText('Ticket Sales Report')).toBeInTheDocument()

    // Switch to Check-In sidebar route and check in a ticket
    await userEvent.click(screen.getByRole('link', { name: /check-in/i }))
    expect(await screen.findByText('TCK-GATE-401')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Check in TCK-GATE-401' }))
    await waitFor(() => {
      expect(organizerApi.checkInTicket).toHaveBeenCalledWith({
        ticket_code: 'TCK-GATE-401',
        qr_token: '',
        gate_name: 'Main Gate',
      })
    })
  })
})
