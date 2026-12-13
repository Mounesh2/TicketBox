import { render, screen, waitFor } from '@testing-library/react'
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

const MANY_EVENTS = Array.from({ length: 10 }, (_, idx) => {
  const num = idx + 1
  return {
    id: num,
    title: `Explore Event ${String(num).padStart(2, '0')}`,
    slug: `explore-event-${num}`,
    category: num % 2 === 0 ? 2 : 1,
    category_name: num % 2 === 0 ? 'Technology' : 'Music',
    category_slug: num % 2 === 0 ? 'technology' : 'music',
    organizer_name: 'Pulse Live',
    venue_name: `Hall ${num}`,
    city: num === 10 ? 'Mumbai' : 'Pune',
    start_datetime: `2026-12-${String(10 + num).padStart(2, '0')}T18:00:00Z`,
    end_datetime: `2026-12-${String(10 + num).padStart(2, '0')}T22:00:00Z`,
    capacity: 200,
    starting_price_paise: (11 - num) * 50000, // reverse prices to verify sorting
    available_tickets_count: 50,
    banner_image: null,
    status: 'upcoming',
  }
})

function renderExplore(path = '/events') {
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

describe('Phase 2 Explore Events Page (/events)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([
      { id: 1, name: 'Music', slug: 'music', is_active: true },
      { id: 2, name: 'Technology', slug: 'technology', is_active: true },
    ])
    eventsApi.getPublishedEvents.mockResolvedValue(MANY_EVENTS)
  })

  it('renders Featured Events, More Upcoming Events, and supports Pagination', async () => {
    const user = userEvent.setup()
    renderExplore('/events')

    expect(await screen.findByRole('heading', { name: /featured events/i })).toBeInTheDocument()
    expect(screen.getByText('Explore Event 01')).toBeInTheDocument()
    // Items 4..9 are on page 1 of More Upcoming Events; item 10 is on page 2
    expect(screen.getByText('Explore Event 04')).toBeInTheDocument()
    expect(screen.queryByText('Explore Event 10')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Page 2' }))
    expect(await screen.findByText('Explore Event 10')).toBeInTheDocument()
  })

  it('supports keyword, city, category, date filters, price sorting, and Clear Filters', async () => {
    const user = userEvent.setup()
    renderExplore('/events')

    await screen.findByText('Explore Event 01')

    // Sort by price ascending -> cheapest event (Explore Event 10 = ₹500) appears first
    await user.selectOptions(screen.getByLabelText(/sort by/i), 'price_asc')
    await waitFor(() => {
      expect(eventsApi.getPublishedEvents).toHaveBeenCalledWith(
        expect.objectContaining({ sort: 'price_asc' }),
      )
    })

    const headings = await screen.findAllByRole('heading', { level: 3 })
    expect(headings[0]).toHaveTextContent('Explore Event 10')

    // Apply search, city, category, and date filters
    await user.type(screen.getByLabelText(/event name \/ keyword/i), 'Acoustic')
    await user.type(screen.getByLabelText(/^city$/i), 'Mumbai')
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    await user.selectOptions(screen.getByLabelText(/^category$/i), 'music')
    await user.type(screen.getByLabelText(/event date/i), '2026-12-20')

    await waitFor(() => {
      expect(eventsApi.getPublishedEvents).toHaveBeenCalledWith(
        expect.objectContaining({
          search: 'Acoustic',
          city: 'Mumbai',
          category: 'music',
          date: '2026-12-20',
          sort: 'price_asc',
        }),
      )
    })

    // Clear all filters
    const clearBtn = await screen.findByRole('button', { name: /clear filters/i })
    await user.click(clearBtn)

    expect(screen.getByLabelText(/event name \/ keyword/i)).toHaveValue('')
    expect(screen.getByLabelText(/^city$/i)).toHaveValue('')
    expect(screen.getByLabelText(/sort by/i)).toHaveValue('upcoming')
  })
})
