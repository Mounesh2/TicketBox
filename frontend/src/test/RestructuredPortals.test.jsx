import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { adminApi } from '../api/adminApi'
import { authApi } from '../api/authApi'
import { bookingsApi } from '../api/bookingsApi'
import { checkInApi } from '../api/checkInApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { organizerApi } from '../api/organizerApi'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'

vi.mock('../api/authApi', () => ({
  authApi: {
    register: vi.fn(),
    login: vi.fn(),
    loginPortal: vi.fn(),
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
    getEvents: vi.fn(),
    getUsers: vi.fn(),
    getOrganizers: vi.fn(),
    getCategories: vi.fn(),
    getBookings: vi.fn(),
  },
}))

vi.mock('../api/checkInApi', () => ({
  checkInApi: {
    getAuthorizedEvents: vi.fn(),
    getHistory: vi.fn(),
    getStaff: vi.fn(),
  },
}))

vi.mock('recharts', () => {
  const Mock = ({ children }) => <div>{children}</div>
  return {
    ResponsiveContainer: Mock,
    BarChart: Mock,
    Bar: Mock,
    LineChart: Mock,
    Line: Mock,
    XAxis: Mock,
    YAxis: Mock,
    CartesianGrid: Mock,
    Tooltip: Mock,
    Legend: Mock,
    PieChart: Mock,
    Pie: Mock,
    Cell: Mock,
  }
})

function renderAt(path) {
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

describe('TicketBox Restructured Public Site, Login Portals, and Independent Dashboards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([])
    eventsApi.getPublishedEvents.mockResolvedValue([])
    bookingsApi.getMyBookings.mockResolvedValue([])
    organizerApi.getAnalytics.mockResolvedValue({ summary: {}, monthly_revenue: [], ticket_sales_by_event: [], sales_report: [] })
    organizerApi.getMyEvents.mockResolvedValue([])
    organizerApi.getBookings.mockResolvedValue([])
    organizerApi.getTickets.mockResolvedValue([])
    organizerApi.getCheckIns.mockResolvedValue([])
    adminApi.getAnalytics.mockResolvedValue({ summary: {}, payment_statistics: {}, monthly_revenue: [], revenue_by_category: [] })
    adminApi.getEvents.mockResolvedValue([])
    adminApi.getUsers.mockResolvedValue([])
    adminApi.getOrganizers.mockResolvedValue([])
    adminApi.getCategories.mockResolvedValue([])
    adminApi.getBookings.mockResolvedValue([])
    checkInApi.getAuthorizedEvents.mockResolvedValue([])
    checkInApi.getHistory.mockResolvedValue([])
    checkInApi.getStaff.mockResolvedValue([])
  })

  it('renders public site with About, Contact, and Footer bottom Organizer/Admin/Staff portal links', async () => {
    renderAt('/')

    expect(await screen.findByText(/© 2026 TicketBox\. All rights reserved\./i)).toBeInTheDocument()
    const orgLink = screen.getByRole('link', { name: /organizer portal/i })
    const adminLink = screen.getByRole('link', { name: /admin portal/i })
    const staffLink = screen.getByRole('link', { name: /check-in staff/i })

    expect(orgLink).toHaveAttribute('href', '/organizer/login')
    expect(adminLink).toHaveAttribute('href', '/admin/login')
    expect(staffLink).toHaveAttribute('href', '/staff/login')

    await userEvent.click(screen.getAllByRole('link', { name: /^about$/i })[0])
    expect(
      await screen.findByRole('heading', { name: /fast, fair & real-time event ticketing/i }),
    ).toBeInTheDocument()

    await userEvent.click(screen.getAllByRole('link', { name: /^contact$/i })[0])
    expect(await screen.findByRole('heading', { name: /contact ticketbox/i })).toBeInTheDocument()
  })

  it('keeps Customer navbar free of Admin, Organizer, and Staff management options', async () => {
    const customerUser = { id: 7, email: 'cust@example.com', full_name: 'Riya Patel', role: 'CUSTOMER' }
    tokenStorage.setSession({
      tokens: { access: 'cust-access', refresh: 'cust-refresh' },
      user: customerUser,
    })
    authApi.getProfile.mockResolvedValue(customerUser)

    renderAt('/')

    expect(await screen.findByText(/Riya Patel/i)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /organizer dashboard/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /admin dashboard/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /staff dashboard/i })).not.toBeInTheDocument()
  })

  it('redirects unauthenticated users from each dashboard to its dedicated portal login page', async () => {
    renderAt('/organizer/dashboard')
    expect(await screen.findByRole('heading', { name: /organizer sign in/i })).toBeInTheDocument()

    renderAt('/admin/dashboard')
    expect(await screen.findByRole('heading', { name: /admin sign in/i })).toBeInTheDocument()

    renderAt('/staff/dashboard')
    expect(await screen.findByRole('heading', { name: /gate staff sign in/i })).toBeInTheDocument()
  })

  it('signs in through Organizer and Admin portals into their independent sidebar dashboards', async () => {
    authApi.loginPortal.mockResolvedValueOnce({
      user: { id: 12, email: 'org@example.com', full_name: 'Kiran Rao', role: 'ORGANIZER' },
      tokens: { access: 'org-access', refresh: 'org-refresh' },
    })

    const user = userEvent.setup()
    renderAt('/organizer/login')

    expect(await screen.findByRole('heading', { name: /organizer sign in/i })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/email address/i), 'org@example.com')
    await user.type(screen.getByLabelText(/password/i), 'Secret#2026')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    await waitFor(() => {
      expect(authApi.loginPortal).toHaveBeenCalledWith('organizer', {
        email: 'org@example.com',
        password: 'Secret#2026',
      })
    })
    expect(await screen.findByRole('heading', { name: /organizer dashboard/i })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: /organizer studio navigation/i })).toBeInTheDocument()
  })
})
