import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { eventsApi } from '../api/eventsApi'
import ParallaxSectionBand from '../components/motion/ParallaxSectionBand'
import RevealOnScroll from '../components/motion/RevealOnScroll'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import HomePage from '../pages/HomePage'
import { getCategoryTheme } from '../utils/categoryVisuals'

vi.mock('../api/eventsApi', () => ({
  eventsApi: {
    getCategories: vi.fn(),
    getPublishedEvents: vi.fn(),
  },
}))

const MULTI_CATEGORY_EVENTS = [
  {
    id: 1,
    title: 'Neon Horizon Music Fest',
    slug: 'neon-horizon-music-fest',
    category_name: 'Music',
    category_slug: 'music',
    venue_name: 'MMRDA Grounds',
    city: 'Mumbai',
    start_datetime: '2026-12-25T19:00:00Z',
    capacity: 2000,
    starting_price_paise: 149900,
  },
  {
    id: 2,
    title: 'AI India Summit',
    slug: 'ai-india-summit',
    category_name: 'Technology',
    category_slug: 'technology',
    venue_name: 'BIEC',
    city: 'Bengaluru',
    start_datetime: '2026-12-27T10:00:00Z',
    capacity: 800,
    starting_price_paise: 249900,
  },
  {
    id: 3,
    title: 'Midnight Comedy Club',
    slug: 'midnight-comedy-club',
    category_name: 'Comedy',
    category_slug: 'comedy',
    venue_name: 'Canvas Laugh Club',
    city: 'Mumbai',
    start_datetime: '2026-12-28T21:00:00Z',
    capacity: 200,
    starting_price_paise: 69900,
  },
  {
    id: 4,
    title: 'Pro Arena Finals',
    slug: 'pro-arena-finals',
    category_name: 'Sports',
    category_slug: 'sports',
    venue_name: 'Balewadi Stadium',
    city: 'Pune',
    start_datetime: '2026-12-30T18:00:00Z',
    capacity: 5000,
    starting_price_paise: 99900,
  },
]

describe('TicketBox Visual Poster & Category-Themed Homepage', () => {
  const originalMatchMedia = window.matchMedia
  const originalIntersectionObserver = window.IntersectionObserver

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([
      { id: 1, name: 'Music', slug: 'music', is_active: true },
      { id: 2, name: 'Technology', slug: 'technology', is_active: true },
      { id: 3, name: 'Comedy', slug: 'comedy', is_active: true },
      { id: 4, name: 'Sports', slug: 'sports', is_active: true },
    ])
    eventsApi.getPublishedEvents.mockResolvedValue(MULTI_CATEGORY_EVENTS)
  })

  afterEach(() => {
    window.matchMedia = originalMatchMedia
    window.IntersectionObserver = originalIntersectionObserver
  })

  it('assigns distinct visual backgrounds and imagery by event category', () => {
    const music = getCategoryTheme('music')
    const tech = getCategoryTheme('technology')
    const comedy = getCategoryTheme('comedy')
    const sports = getCategoryTheme('sports')

    expect(music.bandBg).not.toBe(tech.bandBg)
    expect(comedy.bandBg).not.toBe(sports.bandBg)
    expect(music.image).not.toBe(sports.image)
  })

  it('respects prefers-reduced-motion: reduce on RevealOnScroll and ParallaxSectionBand', () => {
    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))

    render(
      <ParallaxSectionBand testId="reduced-band">
        <RevealOnScroll delayMs={100}>
          <p>Accessible Visual Band</p>
        </RevealOnScroll>
      </ParallaxSectionBand>,
    )

    expect(screen.getByTestId('reduced-band')).toBeInTheDocument()
    expect(screen.getByText('Accessible Visual Band').parentElement).toHaveClass('opacity-100')
  })

  it('reveals sections when IntersectionObserver triggers visibility', () => {
    let observerCallback = null
    window.IntersectionObserver = class MockObserver {
      constructor(cb) {
        observerCallback = cb
      }
      observe() {}
      disconnect() {}
    }

    render(
      <RevealOnScroll>
        <p>Poster Reveal Target</p>
      </RevealOnScroll>,
    )

    const wrapper = screen.getByText('Poster Reveal Target').parentElement
    expect(wrapper).toHaveClass('opacity-0')

    act(() => {
      observerCallback([{ isIntersecting: true }])
    })
    expect(wrapper).toHaveClass('opacity-100')
  })

  it('renders Headliner Spotlight, visual category tiles, and category-themed upcoming agenda bands without particle clutter', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <HomePage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    expect(screen.getByTestId('hero-stage-band')).toBeInTheDocument()
    expect(screen.getByTestId('featured-events-band')).toBeInTheDocument()
    expect(screen.getByTestId('categories-stage-band')).toBeInTheDocument()
    expect(screen.queryByTestId('three-stage-canvas')).not.toBeInTheDocument()

    expect(await screen.findByText('Headliner Spotlight')).toBeInTheDocument()
    expect(screen.getByText('Neon Horizon Music Fest')).toBeInTheDocument()
    expect(screen.getByTestId('upcoming-agenda-sections')).toBeInTheDocument()
    expect(screen.getByText('Upcoming Events · Sports')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /explore event →/i }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByRole('link', { name: 'Book Tickets' }).length).toBe(3)
  })
})
