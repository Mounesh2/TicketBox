import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { authApi } from '../api/authApi'
import { bookingsApi } from '../api/bookingsApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import EventCard from '../components/EventCard'
import HeroFeaturedCarousel from '../components/carousels/HeroFeaturedCarousel'
import EventMediaShowcase from '../components/events/EventMediaShowcase'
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
    toggleHype: vi.fn(),
  },
}))

vi.mock('../api/bookingsApi', () => ({
  bookingsApi: {
    getMyBookings: vi.fn(),
    createBooking: vi.fn(),
    validatePromoCode: vi.fn(),
  },
}))

const SPOTLIGHT_EVENTS = [
  {
    id: 201,
    title: 'Neon Horizon Live',
    slug: 'neon-horizon-live',
    description:
      'A multi-sensory electronic festival experience featuring international headliners, synced 360-degree lighting rigs, artisan food courts, VIP skybox viewing decks, interactive spatial audio installations, and late-night afterparty stages across an open-air Mumbai stadium.',
    category_name: 'Music',
    category_slug: 'music',
    organizer_name: 'District Live',
    venue_name: 'Mahalaxmi Grounds',
    city: 'Mumbai',
    start_datetime: '2026-12-28T19:00:00Z',
    end_datetime: '2026-12-29T00:00:00Z',
    capacity: 1000,
    starting_price_paise: 149900,
    available_tickets_count: 150,
    is_filling_fast: false,
    hype_count: 1240,
    is_hyped: false,
    promo_video_url: 'https://cdn.example.com/videos/neon-spotlight.mp4',
    youtube_video_url: 'https://youtu.be/dQw4w9WgXcQ',
    effective_poster_url: 'https://cdn.example.com/posters/neon.jpg',
    buzz_highlights: [
      {
        icon: 'sparkles',
        title: '360 Laser Rig',
        subtitle: 'Synchronized stage visuals across every section.',
      },
      {
        icon: 'music',
        title: '5-Hour Headliner Set',
        subtitle: 'Nonstop curated electronic performances.',
      },
    ],
    gallery_images: Array.from({ length: 8 }, (_, idx) => ({
      id: idx + 1,
      resolved_url: `https://cdn.example.com/gal/photo-${idx + 1}.jpg`,
      caption: `Stage Moment ${idx + 1}`,
    })),
    ticket_types: [
      {
        id: 901,
        name: 'General Admission',
        price_paise: 149900,
        currency: 'INR',
        available_quantity: 150,
        max_per_booking: 5,
      },
    ],
    similar_events: [],
  },
  {
    id: 202,
    title: 'Comedy Club Midnight',
    slug: 'comedy-club-midnight',
    description: 'Stand-up showcase with surprise special guests.',
    category_name: 'Comedy',
    category_slug: 'comedy',
    organizer_name: 'District Live',
    venue_name: 'Habibganj Hall',
    city: 'Bengaluru',
    start_datetime: '2026-12-30T20:00:00Z',
    capacity: 120,
    starting_price_paise: 79900,
    available_tickets_count: 8,
    is_filling_fast: true,
    hype_count: 340,
    is_hyped: false,
    effective_poster_url: 'https://cdn.example.com/posters/comedy.jpg',
  },
]

const SAMPLE_OFFERS = [
  {
    id: 55,
    code: 'SPOT200',
    title: '₹200 OFF · District Live',
    description: 'Save ₹200 instantly on checkout.',
    discount_summary: '₹200 OFF',
    organizer_name: 'District Live',
    event_id: 201,
  },
]

describe('District Spotlight Carousel, Hype Toggle, Bento Gallery & Immersive Event Details', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([{ id: 1, name: 'Music', slug: 'music' }])
    eventsApi.getPublishedEvents.mockResolvedValue(SPOTLIGHT_EVENTS)
    eventsApi.getOffers.mockResolvedValue(SAMPLE_OFFERS)
    eventsApi.getSavedEvents.mockResolvedValue([])
    bookingsApi.getMyBookings.mockResolvedValue([])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders In the Spotlight carousel with Bookings Open badge, offer strip, and 1.2s muted video crossfade', async () => {
    vi.useFakeTimers()

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <HeroFeaturedCarousel events={SPOTLIGHT_EVENTS} offers={SAMPLE_OFFERS} />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    expect(screen.getByText(/in the spotlight/i)).toBeInTheDocument()
    expect(screen.getByText('Bookings Open')).toBeInTheDocument()
    expect(screen.getByTestId('spotlight-offer-201')).toHaveTextContent('SPOT200')
    expect(screen.getAllByRole('button', { name: 'Book Tickets' }).length).toBeGreaterThanOrEqual(1)

    const videoEl = screen.getByTestId('spotlight-video-layer')
    expect(videoEl).toHaveAttribute('src', 'https://cdn.example.com/videos/neon-spotlight.mp4')
    expect(videoEl.className).toContain('opacity-0')

    act(() => {
      vi.advanceTimersByTime(1250)
    })

    expect(videoEl.className).toContain('opacity-100')
  })

  it('updates EventCard hype counter and state when authenticated user toggles HypeButton', async () => {
    tokenStorage.setSession({
      tokens: { access: 'tok-1', refresh: 'ref-1' },
      user: { id: 9, email: 'fan@example.com', role: 'CUSTOMER', full_name: 'Fan' },
    })
    authApi.getProfile.mockResolvedValue({
      id: 9,
      email: 'fan@example.com',
      role: 'CUSTOMER',
      full_name: 'Fan',
    })
    eventsApi.toggleHype.mockResolvedValue({
      event_id: 201,
      is_hyped: true,
      hype_count: 1241,
    })

    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <EventCard event={SPOTLIGHT_EVENTS[0]} offers={SAMPLE_OFFERS} />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    expect(screen.getByTestId('event-card-offer-201')).toHaveTextContent('SPOT200')
    expect(screen.getByText('1,240 are hyped!')).toBeInTheDocument()

    await user.click(screen.getByTestId('hype-btn-201'))

    await waitFor(() => {
      expect(eventsApi.toggleHype).toHaveBeenCalledWith(201)
    })
    expect(screen.getByText('1,241 are hyped!')).toBeInTheDocument()
    expect(screen.getByTestId('hype-btn-201')).toHaveAttribute('aria-pressed', 'true')
  })

  it('renders 1+2+3 Bento photo gallery with +2 overflow badge opening lightbox at index 5', async () => {
    const user = userEvent.setup()
    render(
      <EventMediaShowcase
        eventTitle="Neon Horizon Live"
        galleryImages={SPOTLIGHT_EVENTS[0].gallery_images}
      />,
    )

    expect(screen.getByTestId('bento-photo-gallery')).toBeInTheDocument()
    const overflowBadge = screen.getByTestId('gallery-overflow-badge')
    expect(overflowBadge).toHaveTextContent('+2')

    await user.click(overflowBadge.closest('button'))

    const lightbox = await screen.findByTestId('gallery-lightbox')
    expect(within(lightbox).getByText('6 / 8')).toBeInTheDocument()
    expect(within(lightbox).getByText('Stage Moment 6')).toBeInTheDocument()
  })

  it('renders immersive EventDetailsPage with hero video, trailer modal, hype toggle, buzz cards, collapsible description, and sticky offer dock', async () => {
    tokenStorage.setSession({
      tokens: { access: 'tok-1', refresh: 'ref-1' },
      user: { id: 9, email: 'fan@example.com', role: 'CUSTOMER', full_name: 'Fan' },
    })
    authApi.getProfile.mockResolvedValue({
      id: 9,
      email: 'fan@example.com',
      role: 'CUSTOMER',
      full_name: 'Fan',
    })
    eventsApi.getEventDetail.mockResolvedValue(SPOTLIGHT_EVENTS[0])
    eventsApi.toggleHype.mockResolvedValue({
      event_id: 201,
      is_hyped: true,
      hype_count: 1241,
    })

    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/events/neon-horizon-live']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByTestId('event-hero-promo-video')).toHaveAttribute(
      'src',
      'https://cdn.example.com/videos/neon-spotlight.mp4',
    )
    const heroMediaBox = screen.getByTestId('event-hero-media-box')
    expect(heroMediaBox.className).toContain('aspect-[9/16]')
    expect(heroMediaBox.className).toContain('md:aspect-video')

    // Tapping/clicking hero poster/media surface opens fullscreen trailer player automatically
    await user.click(heroMediaBox)
    const tappedModal = await screen.findByTestId('trailer-cinema-modal')
    expect(tappedModal).toBeInTheDocument()
    await user.click(within(tappedModal).getByRole('button', { name: /close trailer modal/i }))
    expect(screen.queryByTestId('trailer-cinema-modal')).not.toBeInTheDocument()

    // Toggle hype pill
    await user.click(screen.getByTestId('hype-pill-201'))
    await waitFor(() => {
      expect(screen.getByTestId('detail-hype-summary')).toHaveTextContent('1,241 fans are hyped!')
    })

    // Collapsible long description
    const descToggle = screen.getByTestId('description-toggle-btn')
    expect(descToggle).toHaveTextContent('View more')
    await user.click(descToggle)
    expect(descToggle).toHaveTextContent('View less')

    // Buzz around this event horizontal cards
    const buzzSection = screen.getByTestId('event-buzz-section')
    expect(within(buzzSection).getByText('360 Laser Rig')).toBeInTheDocument()
    expect(within(buzzSection).getByText('5-Hour Headliner Set')).toBeInTheDocument()

    // Watch Full Trailer modal
    await user.click(screen.getByTestId('watch-full-trailer-btn'))
    const trailerModal = await screen.findByTestId('trailer-cinema-modal')
    expect(within(trailerModal).getByTitle(/Neon Horizon Live full trailer/i)).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&autoplay=1',
    )
    await user.click(within(trailerModal).getByRole('button', { name: /close trailer modal/i }))
    expect(screen.queryByTestId('trailer-cinema-modal')).not.toBeInTheDocument()

    // Ambient blurred backdrop, structured 2x2 spec grid, and mobile-only sticky bar
    expect(screen.getByTestId('event-hero-ambient')).toBeInTheDocument()
    const specGrid = screen.getByTestId('event-spec-grid')
    expect(within(specGrid).getByRole('link', { name: /open in google maps/i })).toBeInTheDocument()

    // Sticky offer bar (mobile/tablet lg:hidden) & offers modal
    const stickyBar = screen.getByTestId('sticky-booking-bar')
    expect(stickyBar.className).toContain('lg:hidden')
    expect(stickyBar).toHaveTextContent('SPOT200')
    await user.click(screen.getByTestId('detail-offers-trigger'))
    const offersModal = await screen.findByTestId('offers-modal')
    expect(within(offersModal).getByText('Save ₹200 instantly on checkout.')).toBeInTheDocument()
    expect(tokenStorage.getAccessToken()).toBe('tok-1')
  })
})
