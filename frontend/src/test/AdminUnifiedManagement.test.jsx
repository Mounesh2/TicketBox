import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { adminApi } from '../api/adminApi'
import { authApi } from '../api/authApi'
import { bookingsApi } from '../api/bookingsApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { organizerApi } from '../api/organizerApi'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'

vi.mock('recharts', async () => {
  const actual = await vi.importActual('recharts')
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => <div data-testid="recharts-container">{children}</div>,
  }
})

vi.mock('../api/authApi', () => ({
  authApi: {
    register: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
  },
}))

vi.mock('../api/eventsApi', () => ({
  eventsApi: {
    getCategories: vi.fn(),
    getPublishedEvents: vi.fn(),
    getEventDetail: vi.fn(),
    getSavedEvents: vi.fn(),
  },
}))

vi.mock('../api/bookingsApi', () => ({
  bookingsApi: {
    getMyBookings: vi.fn(),
  },
}))

vi.mock('../api/organizerApi', () => ({
  organizerApi: {
    getAnalytics: vi.fn(),
    getMyEvents: vi.fn(),
    getBookings: vi.fn(),
    getTickets: vi.fn(),
    getCheckIns: vi.fn(),
  },
}))

vi.mock('../api/adminApi', () => ({
  adminApi: {
    getAnalytics: vi.fn(),
    getUsers: vi.fn(),
    createUser: vi.fn(),
    updateUser: vi.fn(),
    getOrganizers: vi.fn(),
    verifyOrganizer: vi.fn(),
    rejectOrganizer: vi.fn(),
    getEvents: vi.fn(),
    createEvent: vi.fn(),
    approveEvent: vi.fn(),
    rejectEvent: vi.fn(),
    publishEvent: vi.fn(),
    unpublishEvent: vi.fn(),
    getCategories: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
    getBookings: vi.fn(),
    cancelBooking: vi.fn(),
  },
}))

function seedAdmin() {
  const adminUser = {
    id: 1,
    email: 'admin@ticketbox.in',
    full_name: 'Super Admin',
    role: 'ADMIN',
  }
  tokenStorage.setSession({
    tokens: { access: 'adm-jwt', refresh: 'adm-ref' },
    user: adminUser,
  })
  authApi.getProfile.mockResolvedValue(adminUser)
}

function renderAt(path = '/admin/dashboard') {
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

describe('Admin Unified Role, User, Portal Switcher & Event Listing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    seedAdmin()

    eventsApi.getCategories.mockResolvedValue([{ id: 3, name: 'Music', slug: 'music' }])
    eventsApi.getPublishedEvents.mockResolvedValue([])
    eventsApi.getSavedEvents.mockResolvedValue([])
    bookingsApi.getMyBookings.mockResolvedValue([])

    organizerApi.getAnalytics.mockResolvedValue({
      summary: { total_events: 1, published_events: 1 },
      revenue_by_event: [],
      sales_trend: [],
      sales_report: [],
    })
    organizerApi.getMyEvents.mockResolvedValue([])
    organizerApi.getBookings.mockResolvedValue([])
    organizerApi.getTickets.mockResolvedValue([])
    organizerApi.getCheckIns.mockResolvedValue([])

    adminApi.getAnalytics.mockResolvedValue({
      summary: { total_customers: 5, total_organizers: 2, total_events: 4, pending_approvals: 1, total_bookings: 10, total_revenue_paise: 120000 },
      payment_stats: {},
      revenue_by_event: [],
      revenue_by_organizer: [],
      revenue_trend: [],
    })
    adminApi.getEvents.mockResolvedValue([])
    adminApi.getCategories.mockResolvedValue([{ id: 3, name: 'Music', slug: 'music', is_active: true }])
    adminApi.getOrganizers.mockResolvedValue([
      {
        id: 10,
        organization_name: 'Sunburn Live',
        user_email: 'sunburn@ticketbox.in',
        user_full_name: 'Karan',
        events_count: 2,
        verification_status: 'verified',
      },
    ])
    adminApi.getUsers.mockResolvedValue([
      {
        id: 1,
        email: 'admin@ticketbox.in',
        full_name: 'Super Admin',
        role: 'ADMIN',
        is_active: true,
        is_check_in_staff: false,
      },
      {
        id: 2,
        email: 'staff@ticketbox.in',
        full_name: 'Gate Lead',
        role: 'STAFF',
        is_active: true,
        is_check_in_staff: true,
        assigned_events_count: 2,
      },
    ])
    adminApi.getBookings.mockResolvedValue([])
    adminApi.createUser.mockResolvedValue({ id: 99, email: 'org-new@ticketbox.in', role: 'ORGANIZER' })
    adminApi.createEvent.mockResolvedValue({ id: 501, title: 'Admin Arena Night', is_published: true })
  })

  it('renders Quick Portal Switcher and lets Admin navigate to Organizer Portal cleanly', async () => {
    const user = userEvent.setup()
    renderAt('/admin/dashboard')

    const switcher = await screen.findByLabelText('Portal switcher')
    expect(switcher).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Admin Portal/i })).toHaveAttribute('href', '/admin/dashboard')
    expect(screen.getByRole('link', { name: /Organizer Portal/i })).toHaveAttribute('href', '/organizer/dashboard')
    expect(screen.getByRole('link', { name: /Check-in Staff/i })).toHaveAttribute('href', '/staff/dashboard')
    expect(screen.getByRole('link', { name: /Customer View/i })).toHaveAttribute('href', '/customer/dashboard')

    await user.click(screen.getByRole('link', { name: /Organizer Portal/i }))
    expect(await screen.findByRole('heading', { name: /Organizer Dashboard/i })).toBeInTheDocument()
  })

  it('supports Check-in Staff role filter and + Add User / Staff modal in Users tab', async () => {
    const user = userEvent.setup()
    renderAt('/admin/dashboard/users')

    expect(await screen.findByText('Gate Lead')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Check-in Staff' }))
    const usersTable = screen.getByRole('table')
    expect(within(usersTable).getByText('Gate Lead')).toBeInTheDocument()
    expect(within(usersTable).queryByText('Super Admin')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /\+ Add User \/ Staff/i }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Full Name/i), 'New Org')
    await user.type(screen.getByLabelText(/Email Address/i), 'org-new@ticketbox.in')
    await user.type(screen.getByLabelText(/Temporary Password/i), 'StrongPass#2026')
    await user.selectOptions(screen.getByLabelText(/Account Role/i), 'ORGANIZER')
    await user.type(screen.getByLabelText(/Organization Name/i), 'Neon Stage Co')
    await user.click(screen.getByRole('button', { name: /Create Account/i }))

    await waitFor(() => {
      expect(adminApi.createUser).toHaveBeenCalledWith({
        full_name: 'New Org',
        email: 'org-new@ticketbox.in',
        password: 'StrongPass#2026',
        role: 'ORGANIZER',
        organization_name: 'Neon Stage Co',
      })
    })
  })

  it('opens + List Your Event modal and publishes event on behalf of verified organizer', async () => {
    const user = userEvent.setup()
    renderAt('/admin/dashboard')

    await user.click(await screen.findByRole('button', { name: /\+ List Your Event/i }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText(/Host Organizer/i), '10')
    await user.selectOptions(screen.getByLabelText(/Category/i), '3')
    await user.type(screen.getByLabelText(/Event Title/i), 'Admin Arena Night')
    await user.type(screen.getByLabelText(/Description/i), 'Live DJ night')
    await user.type(screen.getByLabelText(/Venue Name/i), 'Main Dome')
    await user.type(screen.getByLabelText(/^City$/i), 'Mumbai')
    await user.type(screen.getByLabelText(/Start Date & Time/i), '2026-12-25T19:00')
    await user.type(screen.getByLabelText(/End Date & Time/i), '2026-12-25T23:00')

    await user.click(screen.getByRole('button', { name: /Create Event/i }))

    await waitFor(() => {
      expect(adminApi.createEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          organizer_id: 10,
          category: 3,
          title: 'Admin Arena Night',
          venue_name: 'Main Dome',
          city: 'Mumbai',
          publish_immediately: true,
          ticket_types: [
            expect.objectContaining({
              name: 'General Admission',
              price_paise: 49900,
              total_quantity: 100,
            }),
          ],
        }),
      )
    })
  })
})
