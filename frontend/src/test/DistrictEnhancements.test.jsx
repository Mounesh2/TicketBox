import { render, screen, waitFor, within } from '@testing-library/react'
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
  getSeatMapWsUrl: (id) => `ws://127.0.0.1:8000/ws/events/${id}/seats/`,
  eventsApi: {
    getCategories: vi.fn(),
    getPublishedEvents: vi.fn(),
    getEventDetail: vi.fn(),
    getSeatMap: vi.fn(),
    getOffers: vi.fn(),
    getSavedEvents: vi.fn(),
    toggleSaveEvent: vi.fn(),
  },
}))

vi.mock('../api/bookingsApi', () => ({
  bookingsApi: {
    getMyBookings: vi.fn(),
    createBooking: vi.fn(),
    validatePromoCode: vi.fn(),
  },
}))

const DEMO_EVENTS = [1, 2, 3, 4, 5, 6].map((n) => ({
  id: n,
  title: `Showcase Event ${n}`,
  slug: `showcase-event-${n}`,
  category_name: n % 2 === 0 ? 'Comedy' : 'Music',
  category_slug: n % 2 === 0 ? 'comedy' : 'music',
  organizer_name: 'LiveNation India',
  venue_name: `Arena ${n}`,
  city: n === 2 ? 'Bengaluru' : 'Mumbai',
  start_datetime: `2026-12-2${n}T19:00:00Z`,
  capacity: 200,
  starting_price_paise: 79900,
  has_seat_map: false,
  is_saved: false,
}))

const DEMO_OFFERS = [
  {
    id: 11,
    code: 'TICKET20',
    title: '20% OFF · LiveNation India',
    description: 'Apply code TICKET20 at checkout for 20% off.',
    discount_summary: '20% OFF',
    discount_type: 'PERCENT',
    discount_value: 20,
    organizer_name: 'LiveNation India',
  },
]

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

describe('District-Inspired Enhancements, Offers Strip, Ranked Top-5 & Wishlist', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([
      { id: 1, name: 'Music', slug: 'music', is_active: true },
      { id: 2, name: 'Comedy', slug: 'comedy', is_active: true },
    ])
    eventsApi.getPublishedEvents.mockResolvedValue(DEMO_EVENTS)
    eventsApi.getOffers.mockResolvedValue(DEMO_OFFERS)
    eventsApi.getSavedEvents.mockResolvedValue([])
    bookingsApi.getMyBookings.mockResolvedValue([])
  })

  it('renders ambient Hero backdrop, Curated Collections Bento grid, Ranked Top-5 numerals, and Deals Strip copy', async () => {
    const user = userEvent.setup()
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined)

    renderRoute('/')

    expect(await screen.findByTestId('hero-ambient-backdrop')).toBeInTheDocument()
    expect(screen.getAllByTestId('public-navbar-header')).toHaveLength(1)
    expect(screen.getAllByTestId('hero-audio-waveform').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByTestId('tilt-card-surface').length).toBeGreaterThanOrEqual(3)

    // Events Near You defaults to Bengaluru on initial load and renders real cards
    expect(screen.getByText(/Showing events in Bengaluru/i)).toBeInTheDocument()
    const nearYouGrid = screen.getByTestId('events-near-you-grid')
    expect(within(nearYouGrid).getByText('Showcase Event 2')).toBeInTheDocument()

    const bento = screen.getByTestId('curated-collections-bento')
    expect(within(bento).getByRole('link', { name: /weekend gigs/i })).toHaveAttribute(
      'href',
      expect.stringContaining('/events?date_from='),
    )
    expect(within(bento).getByRole('link', { name: /under ₹999/i })).toHaveAttribute(
      'href',
      '/events?max_price_paise=99900',
    )
    expect(within(bento).getByRole('link', { name: /vip experiences/i })).toHaveAttribute(
      'href',
      '/events?sort=price_desc',
    )

    // Outlined Ranked Top-5 numerals appear behind trending cards
    const rank1 = screen.getByTestId('trending-rank-1')
    expect(rank1).toHaveTextContent('1')
    expect(rank1.className).toContain('text-transparent')
    expect(screen.getByTestId('trending-rank-5')).toHaveTextContent('5')

    // Deals & Offers strip has coupon notches and animated Copied state
    const offersStrip = screen.getByTestId('offers-strip')
    expect(within(offersStrip).getByTestId('coupon-notch-left')).toBeInTheDocument()
    expect(within(offersStrip).getByTestId('coupon-notch-right')).toBeInTheDocument()
    expect(within(offersStrip).getByText('TICKET20')).toBeInTheDocument()
    await user.click(within(offersStrip).getByRole('button', { name: /copy code/i }))
    expect(writeTextSpy).toHaveBeenCalledWith('TICKET20')
    expect(await within(offersStrip).findByText('Copied')).toBeInTheDocument()
  })

  it('supports one-tap Available Offers in TicketSelectionDrawer and 4-column More Events Like This', async () => {
    eventsApi.getEventDetail.mockResolvedValue({
      ...DEMO_EVENTS[0],
      description: 'Live show.',
      ticket_types: [
        { id: 101, name: 'GA', price_paise: 100000, currency: 'INR', available_quantity: 50, max_per_booking: 5 },
      ],
      similar_events: DEMO_EVENTS.slice(1, 5),
    })
    bookingsApi.validatePromoCode.mockResolvedValue({
      code: 'TICKET20',
      discount_type: 'PERCENT',
      discount_value: 20,
      discount_paise: 20000,
      final_subtotal_paise: 80000,
    })

    const user = userEvent.setup()
    renderRoute('/events/showcase-event-1')

    const similarSection = await screen.findByTestId('more-events-like-this')
    expect(within(similarSection).getByRole('heading', { name: /more events like this/i })).toBeInTheDocument()
    expect(within(similarSection).getAllByRole('article')).toHaveLength(4)

    await user.click(within(screen.getByTestId('sticky-booking-bar')).getByRole('button', { name: 'Select Tickets' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Increase GA quantity' }))

    const offersBox = within(dialog).getByTestId('drawer-available-offers')
    await user.click(within(offersBox).getByRole('button', { name: /TICKET20/i }))

    await waitFor(() => {
      expect(bookingsApi.validatePromoCode).toHaveBeenCalledWith({
        event_id: 1,
        code: 'TICKET20',
        subtotal_paise: 100000,
      })
    })
    expect(await within(dialog).findByText(/Code TICKET20 applied! Saving ₹200/i)).toBeInTheDocument()
  })

  it('redirects guests on Heart click and toggles/lists Saved Events for authenticated customers', async () => {
    const user = userEvent.setup()

    // Guest clicking Heart on EventCard redirects to /customer/login
    const firstRender = renderRoute('/events')
    const saveBtns = await screen.findAllByRole('button', { name: /Save Showcase Event 1/i })
    await user.click(saveBtns[0])
    expect(await screen.findByRole('heading', { name: /customer sign in/i })).toBeInTheDocument()
    firstRender.unmount()

    // Authenticated customer toggles save on /events/showcase-event-1 and sees it in Saved Events tab
    const customer = { id: 7, email: 'fan@example.com', full_name: 'Fan One', role: 'CUSTOMER' }
    tokenStorage.setSession({ tokens: { access: 'jwt', refresh: 'ref' }, user: customer })
    authApi.getProfile.mockResolvedValue(customer)
    eventsApi.toggleSaveEvent.mockResolvedValue({ saved: true, event_id: 1 })
    eventsApi.getSavedEvents
      .mockResolvedValueOnce([])
      .mockResolvedValue([{ ...DEMO_EVENTS[0], is_saved: true }])
    eventsApi.getEventDetail.mockResolvedValue({
      ...DEMO_EVENTS[0],
      description: 'Live show.',
      ticket_types: [],
      similar_events: [],
    })

    renderRoute('/events/showcase-event-1')
    const detailSaveBtn = await screen.findByRole('button', { name: /Save Showcase Event 1/i })
    await user.click(detailSaveBtn)
    await waitFor(() => {
      expect(eventsApi.toggleSaveEvent).toHaveBeenCalledWith(1)
    })
    expect(await screen.findByRole('button', { name: /Remove Showcase Event 1 from saved events/i })).toBeInTheDocument()

    // Navigate via Dashboard link or render Saved Events tab directly
    const savedRouteRender = renderRoute('/customer/dashboard/saved')
    expect(await within(savedRouteRender.container).findByRole('heading', { name: 'Saved Events' })).toBeInTheDocument()
    expect(await within(savedRouteRender.container).findByText('Showcase Event 1')).toBeInTheDocument()
  })
})
