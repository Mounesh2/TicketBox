import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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

const MOBILE_SAMPLE_EVENTS = [
  {
    id: 1,
    title: 'Electric Sunburn Night',
    slug: 'electric-sunburn-night',
    category_name: 'Music',
    category_slug: 'music',
    venue_name: 'Phoenix Marketcity',
    city: 'Mumbai',
    start_datetime: '2026-12-25T19:00:00Z',
    capacity: 1500,
    starting_price_paise: 129900,
    banner_image: 'https://cdn.example.com/posters/sunburn.jpg',
  },
  {
    id: 2,
    title: 'React & AI Conf',
    slug: 'react-ai-conf',
    category_name: 'Technology',
    category_slug: 'technology',
    venue_name: 'Conrad Hall',
    city: 'Bengaluru',
    start_datetime: '2026-12-28T09:30:00Z',
    capacity: 500,
    starting_price_paise: 199900,
    banner_image: null,
  },
]

function renderMobileAt(path = '/') {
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

describe('TicketBox Mobile Experience & Responsive Safeguards', () => {
  const originalInnerWidth = window.innerWidth

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375, writable: true })
    eventsApi.getCategories.mockResolvedValue([
      { id: 1, name: 'Music', slug: 'music', is_active: true },
      { id: 2, name: 'Technology', slug: 'technology', is_active: true },
    ])
    eventsApi.getPublishedEvents.mockResolvedValue(MOBILE_SAMPLE_EVENTS)
  })

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: originalInnerWidth,
      writable: true,
    })
  })

  it('renders mobile navbar action bar with 44px Search, Account Login, Hamburger, and animated drawer', async () => {
    const user = userEvent.setup()
    renderMobileAt('/')

    await screen.findByText('Electric Sunburn Night')

    const mobileSearchBtn = screen.getByRole('button', { name: 'Open mobile search' })
    const accountLoginLink = screen.getByRole('link', { name: 'Account login' })
    const hamburgerBtn = screen.getByRole('button', { name: 'Toggle navigation' })

    expect(mobileSearchBtn.className).toContain('min-h-[44px]')
    expect(accountLoginLink.className).toContain('min-h-[44px]')
    expect(hamburgerBtn.className).toContain('min-h-[44px]')

    await user.click(mobileSearchBtn)
    const drawer = screen.getByTestId('mobile-nav-drawer')
    expect(drawer).toBeInTheDocument()
    expect(drawer.className).toContain('tbx-enter')
    await waitFor(() => {
      expect(screen.getByLabelText('Mobile search events')).toHaveFocus()
    })
  })

  it('renders horizontally scrollable popular city chips, 44px CTAs, and lazy-loaded event posters on mobile', async () => {
    renderMobileAt('/')

    await screen.findByText('Electric Sunburn Night')

    const chipRail = screen.getByTestId('popular-city-chips')
    expect(chipRail.className).toContain('overflow-x-auto')
    expect(chipRail.className).toContain('flex-nowrap')

    for (const cityName of ['Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Mumbai', 'Pune']) {
      expect(within(chipRail).getByRole('button', { name: cityName })).toBeInTheDocument()
    }

    const posterImg = screen.getByAltText('Electric Sunburn Night poster')
    expect(posterImg).toHaveAttribute('loading', 'lazy')
    expect(posterImg).toHaveAttribute('decoding', 'async')

    const exploreBtn = screen.getByRole('button', { name: /explore events →/i })
    expect(exploreBtn.className).toContain('w-full')
    expect(exploreBtn.className).toContain('min-h-[48px]')
  })
})
