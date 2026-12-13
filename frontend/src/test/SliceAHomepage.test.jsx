import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { eventsApi } from '../api/eventsApi'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'

vi.mock('../api/eventsApi', () => ({
  eventsApi: {
    getCategories: vi.fn(),
    getPublishedEvents: vi.fn(),
    getEventDetail: vi.fn(),
    getSeatMap: vi.fn(),
    subscribeNewsletter: vi.fn(),
  },
}))

const SLICE_A_EVENTS = [
  {
    id: 1,
    title: 'Festival Opener',
    slug: 'festival-opener',
    category_name: 'Music',
    category_slug: 'music',
    venue_name: 'MMRDA',
    city: 'Mumbai',
    start_datetime: '2026-12-24T19:00:00Z',
    capacity: 1000,
    starting_price_paise: 149900,
  },
  {
    id: 2,
    title: 'Trending Acoustic Night',
    slug: 'trending-acoustic-night',
    category_name: 'Music',
    category_slug: 'music',
    venue_name: 'Phoenix',
    city: 'Pune',
    start_datetime: '2026-12-26T20:00:00Z',
    capacity: 400,
    starting_price_paise: 79900,
  },
  {
    id: 3,
    title: 'Trending AI Live',
    slug: 'trending-ai-live',
    category_name: 'Technology',
    category_slug: 'technology',
    venue_name: 'BIEC',
    city: 'Bengaluru',
    start_datetime: '2026-12-28T10:00:00Z',
    capacity: 600,
    starting_price_paise: 199900,
  },
  {
    id: 4,
    title: 'Derby Cup Final',
    slug: 'derby-cup-final',
    category_name: 'Sports',
    category_slug: 'sports',
    venue_name: 'Kanteerava',
    city: 'Bengaluru',
    start_datetime: '2026-12-30T18:00:00Z',
    capacity: 5000,
    starting_price_paise: 99900,
  },
]

function renderSliceA(path = '/') {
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

describe('Slice A — Navbar, Hero Date Filter, Homepage Sections, and Newsletter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([
      { id: 1, name: 'Music', slug: 'music', is_active: true },
      { id: 2, name: 'Technology', slug: 'technology', is_active: true },
      { id: 3, name: 'Sports', slug: 'sports', is_active: true },
    ])
    eventsApi.getPublishedEvents.mockResolvedValue(SLICE_A_EVENTS)
    eventsApi.subscribeNewsletter.mockResolvedValue({
      email: 'fan@ticketbox.in',
      subscribed: true,
      message: 'Subscribed to TicketBox event alerts.',
    })
  })

  it('renders Trending Events, Events Near You, How It Works, Organizer CTA, Navbar city/My Bookings, and subscribes via Newsletter API', async () => {
    const user = userEvent.setup()
    renderSliceA('/')

    expect(await screen.findByRole('heading', { name: /trending events/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /events near you/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /why choose ticketbox\?/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /how it works/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /host your next event on ticketbox/i })).toBeInTheDocument()

    // Minimal Navbar & docked city selector controls
    expect(screen.getByRole('link', { name: 'My Bookings' })).toHaveAttribute(
      'href',
      '/customer/dashboard/bookings',
    )
    expect(screen.getByRole('combobox', { name: /select your city/i })).toBeInTheDocument()

    // Submit Newsletter
    await user.type(screen.getByLabelText('Newsletter email address'), 'fan@ticketbox.in')
    await user.click(screen.getByRole('button', { name: 'Subscribe' }))

    await waitFor(() => {
      expect(eventsApi.subscribeNewsletter).toHaveBeenCalledWith('fan@ticketbox.in')
    })
    expect(await screen.findByText('Subscribed to TicketBox event alerts.')).toBeInTheDocument()
  })

  it('forwards Hero date selection alongside search and city to /events filters', async () => {
    const user = userEvent.setup()
    renderSliceA('/')

    await screen.findByText('Festival Opener')
    await user.type(
      screen.getByPlaceholderText('Search concerts, artists, events or venues...'),
      'Derby',
    )
    await user.click(screen.getByRole('combobox', { name: /select your city/i }))
    await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Bengaluru' }))
    await user.type(screen.getByLabelText(/select date/i), '2026-12-30')
    await user.click(screen.getByRole('button', { name: /explore events →/i }))

    await waitFor(() => {
      expect(eventsApi.getPublishedEvents).toHaveBeenCalledWith(
        expect.objectContaining({
          search: 'Derby',
          city: 'Bengaluru',
          date: '2026-12-30',
        }),
      )
    })
  })
})
