import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { authApi } from '../api/authApi'
import { bookingsApi } from '../api/bookingsApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { paymentsApi } from '../api/paymentsApi'
import { ticketsApi } from '../api/ticketsApi'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'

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

vi.mock('../api/bookingsApi', () => ({
  bookingsApi: {
    getMyBookings: vi.fn(),
    createBooking: vi.fn(),
    getBookingDetail: vi.fn(),
    cancelBooking: vi.fn(),
  },
}))

vi.mock('../api/paymentsApi', () => ({
  paymentsApi: {
    createOrder: vi.fn(),
    verifyPayment: vi.fn(),
    recordFailedPayment: vi.fn(),
  },
}))

vi.mock('../api/ticketsApi', () => ({
  ticketsApi: {
    getMyTickets: vi.fn(),
    downloadTicketPdf: vi.fn(),
  },
}))

const SAMPLE_CATEGORIES = [
  { id: 1, name: 'Music', slug: 'music', description: '', is_active: true },
  { id: 2, name: 'Technology', slug: 'technology', description: '', is_active: true },
]

const SAMPLE_EVENT = {
  id: 10,
  title: 'Indie Nights Pune',
  slug: 'indie-nights-pune',
  category: 1,
  category_name: 'Music',
  category_slug: 'music',
  organizer_name: 'Pulse Events',
  venue_name: 'Mahalaxmi Lawns',
  address: 'Kharadi',
  city: 'Pune',
  state: 'Maharashtra',
  country: 'India',
  is_online: false,
  online_url: '',
  banner_image: null,
  start_datetime: '2026-12-25T18:00:00Z',
  end_datetime: '2026-12-25T22:00:00Z',
  capacity: 500,
  status: 'upcoming',
  description: 'Live acoustic and indie rock evening.',
  ticket_types: [
    {
      id: 101,
      name: 'VIP Pass',
      description: 'Front stage access',
      price_paise: 199900,
      currency: 'INR',
      available_quantity: 25,
      max_per_booking: 5,
    },
  ],
}

const SAMPLE_BOOKING = {
  id: 50,
  booking_reference: 'EVT-2026-5001',
  event: 10,
  event_title: 'Indie Nights Pune',
  event_city: 'Pune',
  event_venue: 'Mahalaxmi Lawns',
  event_start_datetime: '2026-12-25T18:00:00Z',
  status: 'CONFIRMED',
  total_quantity: 2,
  total_amount_paise: 399800,
  currency: 'INR',
  items: [
    {
      id: 1,
      ticket_type: 101,
      ticket_type_name: 'VIP Pass',
      quantity: 2,
      unit_price_paise: 199900,
      subtotal_paise: 399800,
    },
  ],
}

function renderRoute(initialEntry = '/') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

function seedAuthenticatedUser() {
  const user = {
    id: 7,
    email: 'customer@example.com',
    full_name: 'Aarav Sharma',
    phone_number: '+919876543210',
    role: 'CUSTOMER',
    city: 'Pune',
    state: 'Maharashtra',
    country: 'India',
    bio: 'Event enthusiast',
    preferred_language: 'en',
  }
  tokenStorage.setSession({
    tokens: { access: 'fake-access-jwt', refresh: 'fake-refresh-jwt' },
    user,
  })
  authApi.getProfile.mockResolvedValue(user)
  return user
}

describe('TicketBox Customer Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue(SAMPLE_CATEGORIES)
    eventsApi.getPublishedEvents.mockResolvedValue([SAMPLE_EVENT])
    eventsApi.getEventDetail.mockResolvedValue(SAMPLE_EVENT)
    bookingsApi.getMyBookings.mockResolvedValue([SAMPLE_BOOKING])
    ticketsApi.getMyTickets.mockResolvedValue([])
  })

  it('renders Home page with categories and featured events, and handles error retry', async () => {
    eventsApi.getPublishedEvents.mockRejectedValueOnce(new Error('Network error'))
    renderRoute('/')

    expect(await screen.findByText(/network error/i)).toBeInTheDocument()
    eventsApi.getPublishedEvents.mockResolvedValueOnce([SAMPLE_EVENT])

    await userEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByText('Indie Nights Pune')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Music' })).toBeInTheDocument()
  })

  it('validates Login form and signs in via API with toast notification', async () => {
    authApi.login.mockResolvedValue({
      user: {
        id: 1,
        email: 'aarav@example.com',
        full_name: 'Aarav Sharma',
        role: 'CUSTOMER',
      },
      tokens: { access: 'access-123', refresh: 'refresh-123' },
    })

    renderRoute('/login')

    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
    expect(screen.getByText('Email is required.')).toBeInTheDocument()
    expect(screen.getByText('Password is required.')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/email address/i), 'aarav@example.com')
    await userEvent.type(screen.getByLabelText(/password/i), 'EventEase#2026')
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(authApi.login).toHaveBeenCalledWith({
        email: 'aarav@example.com',
        password: 'EventEase#2026',
      })
    })
    expect(await screen.findByText(/Welcome, Aarav Sharma/i)).toBeInTheDocument()
    expect(screen.getByText(/Signed in as Aarav Sharma/i)).toBeInTheDocument()
  })

  it('validates Registration form and registers a new customer', async () => {
    authApi.register.mockResolvedValue({
      user: {
        id: 2,
        email: 'priya@example.com',
        full_name: 'Priya Nair',
        role: 'CUSTOMER',
      },
      tokens: { access: 'access-456', refresh: 'refresh-456' },
    })

    renderRoute('/register')

    await userEvent.type(screen.getByLabelText(/full name/i), 'Priya Nair')
    await userEvent.type(screen.getByLabelText(/email address/i), 'priya@example.com')
    await userEvent.type(screen.getByLabelText(/^password$/i), 'EventEase#2026')
    await userEvent.type(screen.getByLabelText(/confirm password/i), 'Mismatch123')
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))

    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument()

    const confirmInput = screen.getByLabelText(/confirm password/i)
    await userEvent.clear(confirmInput)
    await userEvent.type(confirmInput, 'EventEase#2026')
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() => {
      expect(authApi.register).toHaveBeenCalledWith({
        full_name: 'Priya Nair',
        email: 'priya@example.com',
        phone_number: '',
        password: 'EventEase#2026',
        password_confirm: 'EventEase#2026',
      })
    })
    expect(await screen.findByText(/Welcome, Priya Nair/i)).toBeInTheDocument()
  })

  it('renders Event Listing and Search Results pages with API filters', async () => {
    renderRoute('/events')
    expect(await screen.findByText('Indie Nights Pune')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText(/category/i), 'music')
    await waitFor(() => {
      expect(eventsApi.getPublishedEvents).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'music' }),
      )
    })

    renderRoute('/search?search=Indie')
    await waitFor(() => {
      expect(eventsApi.getPublishedEvents).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'Indie' }),
      )
    })
  })

  it('renders Event Details page with INR ticket prices, quantity selector, and reserves tickets', async () => {
    seedAuthenticatedUser()
    bookingsApi.createBooking.mockResolvedValue({
      ...SAMPLE_BOOKING,
      status: 'PENDING',
      booking_reference: 'EVT-2026-NEW1',
    })

    renderRoute('/events/10')

    expect(await screen.findByRole('heading', { name: 'Indie Nights Pune' })).toBeInTheDocument()
    expect(screen.getByText('VIP Pass')).toBeInTheDocument()
    expect(screen.getByText('₹1,999')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '+' }))
    expect(screen.getByText('₹1,999', { selector: 'strong' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /reserve tickets/i }))
    await waitFor(() => {
      expect(bookingsApi.createBooking).toHaveBeenCalledWith(
        expect.objectContaining({
          event_id: 10,
          items: [{ ticket_type_id: 101, quantity: 1 }],
        }),
        expect.any(String),
      )
    })
    expect(await screen.findByRole('heading', { name: /booking history/i })).toBeInTheDocument()
  })

  it('redirects unauthenticated visitors from protected routes to Login', async () => {
    renderRoute('/bookings')
    expect(await screen.findByRole('heading', { name: /customer sign in/i })).toBeInTheDocument()
  })

  it('renders Customer Dashboard, Profile updates/password change, and Booking History', async () => {
    seedAuthenticatedUser()
    authApi.updateProfile.mockResolvedValue({
      id: 7,
      email: 'customer@example.com',
      full_name: 'Aarav S.',
      phone_number: '+919876543210',
      role: 'CUSTOMER',
      city: 'Mumbai',
      state: 'Maharashtra',
      country: 'India',
      bio: 'Event enthusiast',
      preferred_language: 'en',
    })
    authApi.changePassword.mockResolvedValue({ detail: 'Password updated successfully.' })

    renderRoute('/dashboard')
    expect(await screen.findByText(/Welcome, Aarav Sharma/i)).toBeInTheDocument()
    expect(await screen.findByText(/EVT-2026-5001/)).toBeInTheDocument()

    // Navigate to Profile page
    await userEvent.click(screen.getByRole('link', { name: /edit profile/i }))
    expect(await screen.findByRole('heading', { name: /my profile/i })).toBeInTheDocument()

    const nameInput = screen.getByLabelText(/full name/i)
    await userEvent.clear(nameInput)
    await userEvent.type(nameInput, 'Aarav S.')
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }))

    await waitFor(() => {
      expect(authApi.updateProfile).toHaveBeenCalled()
    })
    expect(await screen.findByText(/Your profile changes have been saved/i)).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/current password/i), 'OldPassword#2026')
    await userEvent.type(screen.getByLabelText(/^new password$/i), 'NewStrongPassword#2026')
    await userEvent.type(screen.getByLabelText(/confirm new password/i), 'NewStrongPassword#2026')
    await userEvent.click(screen.getByRole('button', { name: /update password/i }))

    await waitFor(() => {
      expect(authApi.changePassword).toHaveBeenCalledWith({
        old_password: 'OldPassword#2026',
        new_password: 'NewStrongPassword#2026',
        new_password_confirm: 'NewStrongPassword#2026',
      })
    })

    // Navigate to Booking History page via sidebar
    await userEvent.click(screen.getByRole('link', { name: /my bookings & tickets/i }))
    expect(await screen.findByRole('heading', { name: /booking history/i })).toBeInTheDocument()
    expect(screen.getByText('EVT-2026-5001')).toBeInTheDocument()
    expect(screen.getAllByText('₹3,998').length).toBeGreaterThanOrEqual(1)

    await userEvent.click(screen.getByRole('button', { name: 'Cancelled' }))
    expect(await screen.findByText(/No cancelled bookings/i)).toBeInTheDocument()
  })

  it('opens Razorpay Checkout for a PENDING booking and verifies signature on backend', async () => {
    seedAuthenticatedUser()
    const pendingBooking = {
      ...SAMPLE_BOOKING,
      id: 99,
      booking_reference: 'EVT-2026-PAY1',
      status: 'PENDING',
    }
    bookingsApi.getMyBookings.mockResolvedValue([pendingBooking])
    paymentsApi.createOrder.mockResolvedValue({
      payment_id: 12,
      booking_id: 99,
      booking_reference: 'EVT-2026-PAY1',
      razorpay_key_id: 'rzp_test_key_only',
      razorpay_order_id: 'order_rzp_99',
      amount_paise: 399800,
      currency: 'INR',
    })
    paymentsApi.verifyPayment.mockResolvedValue({
      ...pendingBooking,
      status: 'CONFIRMED',
    })

    let capturedOptions = null
    window.Razorpay = function MockRazorpay(options) {
      capturedOptions = options
      this.on = vi.fn()
      this.open = vi.fn()
    }

    renderRoute('/bookings')
    expect(await screen.findByText('EVT-2026-PAY1')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /pay now/i }))
    await waitFor(() => {
      expect(paymentsApi.createOrder).toHaveBeenCalledWith(99)
    })
    expect(capturedOptions.key).toBe('rzp_test_key_only')
    expect(capturedOptions.order_id).toBe('order_rzp_99')

    await act(async () => {
      await capturedOptions.handler({
        razorpay_order_id: 'order_rzp_99',
        razorpay_payment_id: 'pay_rzp_99',
        razorpay_signature: 'sig_99',
      })
    })

    await waitFor(() => {
      expect(paymentsApi.verifyPayment).toHaveBeenCalledWith({
        razorpay_order_id: 'order_rzp_99',
        razorpay_payment_id: 'pay_rzp_99',
        razorpay_signature: 'sig_99',
      })
    })
    expect(await screen.findByText('CONFIRMED')).toBeInTheDocument()
    delete window.Razorpay
  })

  it('downloads PDF electronic ticket for a CONFIRMED booking', async () => {
    seedAuthenticatedUser()
    ticketsApi.getMyTickets.mockResolvedValue([
      {
        id: 701,
        ticket_code: 'TCK-DEMO-701',
        ticket_type_name: 'VIP Pass',
        booking: 50,
        booking_reference: 'EVT-2026-5001',
        status: 'active',
      },
    ])
    ticketsApi.downloadTicketPdf.mockResolvedValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' }))
    URL.createObjectURL = vi.fn(() => 'blob:mock-ticket')
    URL.revokeObjectURL = vi.fn()

    renderRoute('/bookings')
    expect(await screen.findByText('TCK-DEMO-701')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /download pdf/i }))
    await waitFor(() => {
      expect(ticketsApi.downloadTicketPdf).toHaveBeenCalledWith(701)
    })
    expect(await screen.findByText(/Saved PDF for TCK-DEMO-701/i)).toBeInTheDocument()
  })

  it('renders 404 Page Not Found view for unknown routes', async () => {
    renderRoute('/unknown-route-xyz')
    expect(await screen.findByText('Page Not Found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to home/i })).toBeInTheDocument()
  })
})
