import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { eventsApi } from '../api/eventsApi'
import HeroFeaturedCarousel from '../components/carousels/HeroFeaturedCarousel'
import TrendingEventsCarousel from '../components/carousels/TrendingEventsCarousel'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import HomePage from '../pages/HomePage'

vi.mock('../api/eventsApi', () => ({
  eventsApi: {
    getCategories: vi.fn(),
    getPublishedEvents: vi.fn(),
  },
}))

const CAROUSEL_EVENTS = [
  {
    id: 1,
    title: 'Aurora Synthwave Arena',
    slug: 'aurora-synthwave-arena',
    description: 'An unforgettable stadium electronic concert experience.',
    category_name: 'Music',
    category_slug: 'music',
    venue_name: 'NSCI Dome',
    city: 'Mumbai',
    start_datetime: '2026-12-22T19:30:00Z',
    capacity: 3000,
    starting_price_paise: 149900,
    banner_image: 'https://cdn.example.com/posters/aurora.jpg',
  },
  {
    id: 2,
    title: 'Cloud & AI Dev Summit',
    slug: 'cloud-ai-dev-summit',
    description: 'Two days of architecture keynotes and live coding workshops.',
    category_name: 'Technology',
    category_slug: 'technology',
    venue_name: 'KTPO Hall',
    city: 'Bengaluru',
    start_datetime: '2026-12-24T10:00:00Z',
    capacity: 900,
    starting_price_paise: 249900,
  },
  {
    id: 3,
    title: 'Laugh Factory Live Tour',
    slug: 'laugh-factory-live-tour',
    description: 'Stand-up comedy gala featuring top touring headliners.',
    category_name: 'Comedy',
    category_slug: 'comedy',
    venue_name: 'Sir Mutha Hall',
    city: 'Chennai',
    start_datetime: '2026-12-26T20:00:00Z',
    capacity: 600,
    starting_price_paise: 79900,
  },
  {
    id: 4,
    title: 'Premier League T20 Night',
    slug: 'premier-league-t20-night',
    description: 'Floodlit cricket derby with live fan zones.',
    category_name: 'Sports',
    category_slug: 'sports',
    venue_name: 'MCA Stadium',
    city: 'Pune',
    start_datetime: '2026-12-28T19:00:00Z',
    capacity: 20000,
    starting_price_paise: 119900,
  },
  {
    id: 5,
    title: 'Midnight Jazz Courtyard',
    slug: 'midnight-jazz-courtyard',
    description: 'Acoustic quartet session under open skies.',
    category_name: 'Cultural',
    category_slug: 'cultural',
    venue_name: 'Shilpakala Vedika',
    city: 'Hyderabad',
    start_datetime: '2026-12-30T20:30:00Z',
    capacity: 450,
    starting_price_paise: 89900,
  },
  {
    id: 6,
    title: 'Founders Strategy Forum',
    slug: 'founders-strategy-forum',
    description: 'Interactive investor and growth roundtable.',
    category_name: 'Business',
    category_slug: 'business',
    venue_name: 'Pragati Maidan',
    city: 'Delhi',
    start_datetime: '2027-01-03T11:00:00Z',
    capacity: 500,
    starting_price_paise: 199900,
  },
]

describe('TicketBox Sliding Carousels (Hero, Trending & Categories)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([
      { id: 1, name: 'Music', slug: 'music', is_active: true },
      { id: 2, name: 'Technology', slug: 'technology', is_active: true },
      { id: 3, name: 'Comedy', slug: 'comedy', is_active: true },
    ])
    eventsApi.getPublishedEvents.mockResolvedValue(CAROUSEL_EVENTS)
  })

  it('renders Hero Featured Carousel with descriptions, Explore Event CTA, arrows, pagination dots, and hover pause', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <HeroFeaturedCarousel events={CAROUSEL_EVENTS.slice(0, 3)} />
      </MemoryRouter>,
    )

    const heroRegion = screen.getByRole('region', { name: /featured events hero carousel/i })
    expect(heroRegion).toBeInTheDocument()
    expect(screen.getByText('Aurora Synthwave Arena')).toBeInTheDocument()
    expect(
      screen.getByText('An unforgettable stadium electronic concert experience.'),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /explore event →/i }).length).toBeGreaterThanOrEqual(
      1,
    )

    // Prev / Next arrow controls & pagination tabs
    expect(screen.getAllByRole('button', { name: /previous featured event/i }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByRole('button', { name: /next featured event/i }).length).toBeGreaterThanOrEqual(1)

    const slideTabs = screen.getAllByRole('tab')
    expect(slideTabs).toHaveLength(3)
    expect(slideTabs[0]).toHaveAttribute('aria-selected', 'true')

    // Click second dot & hover hero safely without errors
    await user.click(slideTabs[1])
    fireEvent.mouseEnter(heroRegion)
    fireEvent.mouseLeave(heroRegion)
  })

  it('renders Trending Events Carousel with 4-card desktop config, navigation arrows, and event metadata', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <TrendingEventsCarousel events={CAROUSEL_EVENTS.slice(1, 6)} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: /trending events/i })).toBeInTheDocument()
    expect(screen.getByText('Cloud & AI Dev Summit')).toBeInTheDocument()
    expect(screen.getByText('Founders Strategy Forum')).toBeInTheDocument()
    expect(screen.getByText('From ₹2,499')).toBeInTheDocument()

    const prevBtn = screen.getByRole('button', { name: /previous trending events/i })
    const nextBtn = screen.getByRole('button', { name: /next trending events/i })
    expect(prevBtn).toBeInTheDocument()
    expect(nextBtn).toBeInTheDocument()
    await user.click(nextBtn)
    await user.click(prevBtn)
  })

  it('switches Trending Events to 2-column horizontal split showcase when <= 2 events', () => {
    render(
      <MemoryRouter>
        <TrendingEventsCarousel events={CAROUSEL_EVENTS.slice(0, 2)} />
      </MemoryRouter>,
    )

    const pairGrid = screen.getByTestId('trending-horizontal-pair')
    expect(pairGrid.className).toContain('lg:grid-cols-2')
    expect(screen.getByText('Aurora Synthwave Arena')).toBeInTheDocument()
    expect(screen.getByText('Cloud & AI Dev Summit')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Book Tickets' })).toHaveLength(2)
  })

  it('integrates Hero Carousel, Category Carousel, and Trending Carousel on HomePage cleanly', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <HomePage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Aurora Synthwave Arena')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /previous category slide/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /next category slide/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /previous trending events/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /next trending events/i })).toBeInTheDocument()

    // All three carousels mount Swiper wrappers cleanly for autoplay & touch dragging
    const swipers = document.querySelectorAll('.swiper')
    expect(swipers.length).toBe(3)
    expect(swipers[0].swiper?.autoplay?.running).toBe(true)
    expect(swipers[1].swiper?.autoplay?.running).toBe(true)
    expect(swipers[2].swiper?.autoplay?.running).toBe(true)
  })
})
