import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { authApi } from '../api/authApi'
import { bookingsApi } from '../api/bookingsApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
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

const SLUG_EVENT = {
  id: 88,
  title: 'Symphony Gala Mumbai',
  slug: 'symphony-gala-mumbai',
  category: 1,
  category_name: 'Music',
  category_slug: 'music',
  organizer_name: 'Encore Philharmonia',
  organizer_description: 'Curating classical and fusion concerts across India.',
  organizer_website: 'https://encore.example.com',
  organizer_verified: true,
  venue_name: 'NCPA Jamshed Bhabha Theatre',
  address: 'Nariman Point',
  city: 'Mumbai',
  state: 'Maharashtra',
  country: 'India',
  is_online: false,
  has_seat_map: false,
  banner_image: 'https://cdn.example.com/posters/symphony.jpg',
  start_datetime: '2026-12-28T19:00:00Z',
  end_datetime: '2026-12-28T22:00:00Z',
  capacity: 600,
  starting_price_paise: 149900,
  available_tickets_count: 85,
  status: 'upcoming',
  description: 'An unforgettable orchestra evening featuring soloists.',
  ticket_types: [
    {
      id: 501,
      name: 'Royal Balcony',
      description: 'Elevated acoustic view',
      price_paise: 149900,
      currency: 'INR',
      available_quantity: 40,
      max_per_booking: 6,
    },
  ],
  similar_events: [
    {
      id: 89,
      title: 'Jazz Nights Bandra',
      slug: 'jazz-nights-bandra',
      category_name: 'Music',
      category_slug: 'music',
      organizer_name: 'Blue Note Collective',
      venue_name: 'Antisocial',
      city: 'Mumbai',
      start_datetime: '2026-12-30T20:00:00Z',
      capacity: 150,
      starting_price_paise: 99900,
      available_tickets_count: 30,
      banner_image: null,
    },
  ],
}

function renderSlugRoute(path) {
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

describe('Phase 3 Event Details Page (/events/:slug)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([])
    eventsApi.getPublishedEvents.mockResolvedValue([])
    eventsApi.getEventDetail.mockResolvedValue(SLUG_EVENT)
    bookingsApi.getMyBookings.mockResolvedValue([])
  })

  it('fetches event by slug and displays poster, organizer card, ticket tiers, Book Tickets CTA, and Similar Events', async () => {
    renderSlugRoute('/events/symphony-gala-mumbai')

    await waitFor(() => {
      expect(eventsApi.getEventDetail).toHaveBeenCalledWith('symphony-gala-mumbai')
    })

    expect(
      await screen.findByRole('heading', { name: 'Symphony Gala Mumbai' }),
    ).toBeInTheDocument()
    expect(screen.getByAltText('Symphony Gala Mumbai poster')).toHaveAttribute(
      'src',
      'https://cdn.example.com/posters/symphony.jpg',
    )
    expect(screen.getByText('Encore Philharmonia')).toBeInTheDocument()
    expect(screen.getByText('Verified Organizer')).toBeInTheDocument()
    expect(screen.getByText(/85 passes remaining/i)).toBeInTheDocument()
    expect(screen.getByText('Royal Balcony')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reserve Tickets' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /share event/i })).toBeInTheDocument()

    // Similar Events section links cleanly by slug
    expect(screen.getByRole('heading', { name: /similar events/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Jazz Nights Bandra' })).toHaveAttribute(
      'href',
      '/events/jazz-nights-bandra',
    )
  })

  it('connects Reserve Tickets cleanly to booking flow when authenticated', async () => {
    const custUser = { id: 1, email: 'fan@example.com', full_name: 'Maya Verma', role: 'CUSTOMER' }
    tokenStorage.setSession({
      tokens: { access: 'cust-jwt', refresh: 'cust-refresh' },
      user: custUser,
    })
    authApi.getProfile.mockResolvedValue(custUser)
    bookingsApi.createBooking.mockResolvedValue({
      id: 901,
      booking_reference: 'TBX-SLUG-901',
      status: 'PENDING',
    })

    const user = userEvent.setup()
    renderSlugRoute('/events/symphony-gala-mumbai')

    await screen.findByText('Royal Balcony')
    await user.click(screen.getByRole('button', { name: '+' }))
    await user.click(screen.getByRole('button', { name: /reserve tickets/i }))

    await waitFor(() => {
      expect(bookingsApi.createBooking).toHaveBeenCalledWith(
        expect.objectContaining({
          event_id: 88,
          items: [{ ticket_type_id: 501, quantity: 1 }],
        }),
        expect.any(String),
      )
    })
  })
})
