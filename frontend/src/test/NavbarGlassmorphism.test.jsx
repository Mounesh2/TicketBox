import { fireEvent, render, screen } from '@testing-library/react'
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

function renderAt(path = '/') {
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

describe('Futuristic Frosted Glass Navbar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0, writable: true })
    eventsApi.getCategories.mockResolvedValue([])
    eventsApi.getPublishedEvents.mockResolvedValue([])
  })

  it('uses translucent zinc dark glass over hero and intensifies blur & opacity on scroll', async () => {
    renderAt('/')
    await screen.findByText(/no published events yet/i)

    const header = screen.getByTestId('public-navbar-header')
    const nav = screen.getByTestId('glass-navbar')

    expect(header.className).toContain('fixed')
    expect(nav).toHaveAttribute('data-scrolled', 'false')
    expect(nav.style.backdropFilter).toBe('blur(16px)')
    expect(nav.className).toContain('bg-zinc-950/80')

    // Simulate scrolling down
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 120, writable: true })
    fireEvent.scroll(window)

    expect(nav).toHaveAttribute('data-scrolled', 'true')
    expect(nav.style.backdropFilter).toBe('blur(20px)')
    expect(nav.className).toContain('bg-zinc-950/95')
  })

  it('keeps TicketBox logo, search, active link highlight, solid rose Register CTA, and mobile drawer functional', async () => {
    const user = userEvent.setup()
    renderAt('/events')
    await screen.findByText(/no matching events found/i)

    expect(screen.getAllByRole('img', { name: /ticketbox logo/i }).length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByLabelText('Search events')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /theme color mood switcher/i })).not.toBeInTheDocument()

    // Active link on /events should carry editorial zinc highlight + bottom rose indicator
    const exploreLinks = screen.getAllByRole('link', { name: 'Explore Events' })
    expect(exploreLinks[0].className).toContain('bg-zinc-800/90')
    expect(exploreLinks[0].className).toContain('text-zinc-50')

    // Register CTA uses single solid brand rose accent
    const registerLink = screen.getByRole('link', { name: 'Register' })
    expect(registerLink.className).toContain('bg-rose-600')

    // Toggle Categories dropdown
    await user.click(screen.getByRole('button', { name: /categories/i }))
    expect(screen.getByRole('link', { name: /browse all categories/i })).toBeInTheDocument()

    // Toggle Mobile menu drawer
    await user.click(screen.getByRole('button', { name: /toggle navigation/i }))
    expect(screen.getByLabelText('Mobile search events')).toBeInTheDocument()
  })
})
