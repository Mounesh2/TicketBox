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
  },
}))

const SAMPLE_EVENTS = [1, 2, 3, 4].map((num) => ({
  id: num,
  title: `TicketBox Live Show ${num}`,
  slug: `ticketbox-live-show-${num}`,
  category: 1,
  category_name: 'Music',
  category_slug: 'music',
  organizer_name: 'Pulse Events',
  venue_name: `Arena ${num}`,
  city: num === 4 ? 'Bengaluru' : 'Pune',
  start_datetime: `2026-12-2${num}T18:30:00Z`,
  end_datetime: `2026-12-2${num}T22:00:00Z`,
  capacity: 300,
  starting_price_paise: 79900 * num,
  available_tickets_count: 45,
  banner_image: null,
  status: 'upcoming',
}))

function renderHome(path = '/') {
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

describe('Phase 1 Public Homepage Redesign', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([
      { id: 1, name: 'Music', slug: 'music', is_active: true },
      { id: 2, name: 'Technology', slug: 'technology', is_active: true },
    ])
    eventsApi.getPublishedEvents.mockResolvedValue(SAMPLE_EVENTS)
  })

  it('renders Navbar links, Hero search/city, Featured & Upcoming events with pricing, all 8 categories, Why TicketBox, and Footer legal links', async () => {
    renderHome('/')

    // Navbar links
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Explore Events' }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByRole('button', { name: /categories/i })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Login' }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByRole('link', { name: 'Register' }).length).toBeGreaterThanOrEqual(1)

    // Command Search Dock controls
    expect(screen.getByPlaceholderText(/search concerts, artists, events or venues/i)).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /select your city/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /explore events →/i })).toBeInTheDocument()

    // Featured Events & Upcoming Events sections
    expect(await screen.findByText('TicketBox Live Show 1')).toBeInTheDocument()
    expect(screen.getAllByText('TicketBox Live Show 4').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('From ₹799')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /explore event →/i }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByRole('link', { name: /book tickets/i }).length).toBe(3)

    // All 8 required categories
    for (const name of [
      'Music',
      'Technology',
      'Comedy',
      'Sports',
      'Workshops',
      'Festivals',
      'Cultural',
      'Business',
    ]) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument()
    }

    // Why Choose TicketBox? pillars
    expect(screen.getByRole('heading', { name: /why choose ticketbox\?/i })).toBeInTheDocument()
    expect(screen.getByText('Easy Booking')).toBeInTheDocument()
    expect(screen.getByText('Secure Payments')).toBeInTheDocument()
    expect(screen.getByText('Instant QR Tickets')).toBeInTheDocument()
    expect(screen.getByText('Simple Cancellation & Refunds')).toBeInTheDocument()

    // Footer FAQs, Terms, Privacy, and portals
    expect(screen.getByRole('link', { name: 'FAQs' })).toHaveAttribute('href', '/about#faqs')
    expect(screen.getByRole('link', { name: 'Terms and Conditions' })).toHaveAttribute(
      'href',
      '/about#terms',
    )
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      '/about#privacy',
    )
  })

  it('submits Hero search with city selection to Explore Events filters', async () => {
    const user = userEvent.setup()
    renderHome('/')

    await screen.findByText('TicketBox Live Show 1')
    await user.type(
      screen.getByPlaceholderText('Search concerts, artists, events or venues...'),
      'Acoustic',
    )
    await user.click(screen.getByRole('combobox', { name: /select your city/i }))
    await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Bengaluru' }))
    await user.click(screen.getByRole('button', { name: /explore events →/i }))

    await waitFor(() => {
      expect(eventsApi.getPublishedEvents).toHaveBeenCalledWith(
        expect.objectContaining({
          search: 'Acoustic',
          city: 'Bengaluru',
        }),
      )
    })
  })
})
