import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { adminApi } from '../api/adminApi'
import { authApi } from '../api/authApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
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
  },
}))

vi.mock('../api/adminApi', () => ({
  adminApi: {
    getAnalytics: vi.fn(),
    getUsers: vi.fn(),
    updateUser: vi.fn(),
    getOrganizers: vi.fn(),
    verifyOrganizer: vi.fn(),
    rejectOrganizer: vi.fn(),
    getEvents: vi.fn(),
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

function seedUser(role, id = 1) {
  const user = {
    id,
    email: `${role.toLowerCase()}@example.com`,
    full_name: `Platform ${role}`,
    role,
  }
  tokenStorage.setSession({
    tokens: { access: 'acc-jwt', refresh: 'ref-jwt' },
    user,
  })
  authApi.getProfile.mockResolvedValue(user)
}

function renderAdminRoute() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

describe('Admin Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([{ id: 1, name: 'Music', slug: 'music' }])
    adminApi.getAnalytics.mockResolvedValue({
      summary: {
        total_customers: 42,
        total_organizers: 7,
        total_events: 15,
        pending_approvals: 3,
        published_events: 10,
        total_bookings: 120,
        confirmed_bookings: 98,
        total_revenue_paise: 450000,
      },
      payment_stats: {
        total_payments: 110,
        succeeded_count: 98,
        failed_count: 7,
        pending_count: 3,
        refunded_count: 2,
        total_captured_paise: 450000,
      },
      revenue_by_event: [
        {
          event_id: 101,
          event_title: 'Sunburn Arena',
          organizer_name: 'LiveNation India',
          bookings_count: 2,
          tickets_sold: 4,
          revenue_paise: 450000,
        },
      ],
      revenue_by_organizer: [
        {
          organizer_id: 5,
          organization_name: 'LiveNation India',
          bookings_count: 2,
          tickets_sold: 4,
          revenue_paise: 450000,
        },
      ],
      revenue_trend: [
        {
          date: '2026-08-01',
          bookings_count: 2,
          revenue_paise: 450000,
        },
      ],
    })
    adminApi.getEvents.mockResolvedValue([
      {
        id: 101,
        title: 'Pending Tech Expo',
        organizer_name: 'LiveNation India',
        venue_name: 'BIEC',
        city: 'Bengaluru',
        start_datetime: '2026-09-15T10:00:00Z',
        approval_status: 'pending',
        is_published: false,
        rejection_reason: '',
      },
    ])
    adminApi.getUsers.mockResolvedValue([
      {
        id: 1,
        email: 'admin@example.com',
        full_name: 'Platform ADMIN',
        role: 'ADMIN',
        is_active: true,
      },
      {
        id: 22,
        email: 'buyer@example.com',
        full_name: 'Aarav Mehta',
        role: 'CUSTOMER',
        is_active: true,
      },
    ])
    adminApi.getOrganizers.mockResolvedValue([
      {
        id: 5,
        organization_name: 'LiveNation India',
        user_full_name: 'Riya Kapoor',
        user_email: 'riya@livenation.in',
        events_count: 3,
        verification_status: 'pending',
      },
    ])
    adminApi.getCategories.mockResolvedValue([
      { id: 1, name: 'Music', slug: 'music', description: 'Concerts & gigs', is_active: true },
    ])
    adminApi.getBookings.mockResolvedValue([
      {
        id: 77,
        booking_reference: 'EE-ADM-7701',
        event_title: 'Sunburn Arena',
        customer_name: 'Aarav Mehta',
        customer_email: 'buyer@example.com',
        total_amount_paise: 199800,
        currency: 'INR',
        status: 'CONFIRMED',
        created_at: '2026-08-01T09:00:00Z',
      },
    ])
    adminApi.approveEvent.mockResolvedValue({ id: 101, approval_status: 'approved' })
    adminApi.verifyOrganizer.mockResolvedValue({ id: 5, verification_status: 'verified' })
    adminApi.updateUser.mockResolvedValue({ id: 22, role: 'ORGANIZER', is_active: true })
    adminApi.createCategory.mockResolvedValue({
      id: 2,
      name: 'Workshops',
      slug: 'workshops',
      description: 'Hands-on learning',
      is_active: true,
    })
    adminApi.cancelBooking.mockResolvedValue({ id: 77, status: 'CANCELLED' })
  })

  it('denies access to CUSTOMER role without calling admin APIs', async () => {
    seedUser('CUSTOMER', 2)
    renderAdminRoute()

    expect(await screen.findByText('Access Denied')).toBeInTheDocument()
    expect(screen.getByText(/restricted to authorized ADMIN accounts/i)).toBeInTheDocument()
    expect(adminApi.getAnalytics).not.toHaveBeenCalled()
  })

  it('denies access to ORGANIZER role without calling admin APIs', async () => {
    seedUser('ORGANIZER', 3)
    renderAdminRoute()

    expect(await screen.findByText('Access Denied')).toBeInTheDocument()
    expect(adminApi.getAnalytics).not.toHaveBeenCalled()
  })

  it('renders KPI summary, payment stats, charts, and supports all admin management actions', async () => {
    seedUser('ADMIN', 1)
    const user = userEvent.setup()
    renderAdminRoute()

    expect(await screen.findByText('Admin Dashboard')).toBeInTheDocument()
    expect(await screen.findByText('42')).toBeInTheDocument()
    expect(screen.getByText('Total Customers')).toBeInTheDocument()
    expect(screen.getByText('Pending Approvals')).toBeInTheDocument()
    expect((await screen.findAllByText('₹4,500')).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Payment Statistics')).toBeInTheDocument()
    expect(screen.getByText('110')).toBeInTheDocument()
    expect(screen.getAllByTestId('recharts-container').length).toBeGreaterThanOrEqual(2)

    // Approve event
    await user.click(screen.getByRole('link', { name: 'Event Approvals' }))
    expect(await screen.findByText('Pending Tech Expo')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => {
      expect(adminApi.approveEvent).toHaveBeenCalledWith(101)
    })

    // Verify organizer
    await user.click(screen.getByRole('link', { name: 'Organizers' }))
    expect(await screen.findByText('LiveNation India')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Verify' }))
    await waitFor(() => {
      expect(adminApi.verifyOrganizer).toHaveBeenCalledWith(5)
    })

    // Update user role
    await user.click(screen.getByRole('link', { name: 'Users' }))
    const roleSelect = await screen.findByLabelText('Role for buyer@example.com')
    await user.selectOptions(roleSelect, 'ORGANIZER')
    await waitFor(() => {
      expect(adminApi.updateUser).toHaveBeenCalledWith(22, { role: 'ORGANIZER' })
    })

    // Create category
    await user.click(screen.getByRole('link', { name: 'Categories' }))
    await user.type(await screen.findByLabelText('Category name'), 'Workshops')
    await user.type(screen.getByLabelText('Category description'), 'Hands-on learning')
    await user.click(screen.getByRole('button', { name: 'Add Category' }))
    await waitFor(() => {
      expect(adminApi.createCategory).toHaveBeenCalledWith({
        name: 'Workshops',
        description: 'Hands-on learning',
      })
    })

    // Cancel booking
    await user.click(screen.getByRole('link', { name: 'Bookings' }))
    expect(await screen.findByText('EE-ADM-7701')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(adminApi.cancelBooking).toHaveBeenCalledWith(77)
    })
  })
})
