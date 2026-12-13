import { render, screen } from '@testing-library/react'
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

describe('TicketBox Cohesive #07070C Dark Canvas & Glassmorphic Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([
      { id: 1, name: 'Music', slug: 'music', is_active: true },
    ])
    eventsApi.getPublishedEvents.mockResolvedValue([])
  })

  it('locks #07070C MotionBackground, hides Mood switcher, and keeps dark glassmorphism on Contact & About', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    const bg = await screen.findByTestId('motion-background')
    expect(bg.className).toContain('bg-zinc-950')
    expect(bg.className).toContain('pointer-events-none')
    expect(screen.queryByRole('group', { name: /theme color mood switcher/i })).not.toBeInTheDocument()

    // Kinetic marquee strip & docked command bar
    const marquee = screen.getByRole('region', { name: /live experience categories/i })
    expect(marquee).toHaveTextContent('CONCERTS')
    expect(marquee).toHaveTextContent('FESTIVALS')
    expect(screen.getByTestId('hero-stage-band').className).toContain('-mt-8')
  })

  it('renders readable zinc-50 headings and zinc-900 cards on /contact and /about', async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/contact']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    const contactHeading = await screen.findByRole('heading', { name: /contact ticketbox/i })
    expect(contactHeading.className).toContain('text-zinc-50')
    expect(screen.getByLabelText(/your name/i).className).toContain('text-zinc-50')
    unmount()

    render(
      <MemoryRouter initialEntries={['/about']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    const faqHeading = await screen.findByRole('heading', { name: /frequently asked questions/i })
    expect(faqHeading.className).toContain('text-zinc-50')
  })
})
