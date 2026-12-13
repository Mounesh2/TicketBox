import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { authApi } from '../api/authApi'
import { checkInApi } from '../api/checkInApi'
import { tokenStorage } from '../api/client'
import { eventsApi } from '../api/eventsApi'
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

vi.mock('../api/checkInApi', () => ({
  checkInApi: {
    getAuthorizedEvents: vi.fn(),
    validateTicket: vi.fn(),
    performCheckIn: vi.fn(),
    getHistory: vi.fn(),
    getStaff: vi.fn(),
    assignStaff: vi.fn(),
    removeStaff: vi.fn(),
  },
}))

function seedUser(role, isCheckInStaff = false) {
  const user = {
    id: 15,
    email: `${role.toLowerCase()}@example.com`,
    full_name: isCheckInStaff ? 'Gate Staff' : `User ${role}`,
    role,
    is_check_in_staff: isCheckInStaff,
  }
  tokenStorage.setSession({
    tokens: { access: 'acc-jwt', refresh: 'ref-jwt' },
    user,
  })
  authApi.getProfile.mockResolvedValue(user)
}

function renderCheckInRoute() {
  return render(
    <MemoryRouter initialEntries={['/check-in']}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

describe('Ticket Check-In Portal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([{ id: 1, name: 'Music', slug: 'music' }])
    checkInApi.getAuthorizedEvents.mockResolvedValue([
      {
        id: 41,
        title: 'Sunburn Bengaluru',
        venue_name: 'BIEC',
        city: 'Bengaluru',
        start_datetime: '2026-12-20T18:00:00Z',
        end_datetime: '2026-12-20T23:00:00Z',
        status: 'upcoming',
        approval_status: 'approved',
        is_published: true,
        tickets_count: 100,
        checked_in_count: 24,
      },
    ])
    checkInApi.getHistory.mockResolvedValue([])
    checkInApi.getStaff.mockResolvedValue([])
  })

  it('denies access to regular CUSTOMER who is not check-in staff', async () => {
    seedUser('CUSTOMER', false)
    renderCheckInRoute()

    expect(await screen.findByText('Access Denied')).toBeInTheDocument()
    expect(checkInApi.getAuthorizedEvents).not.toHaveBeenCalled()
  })

  it('allows assigned CheckInStaff to validate, check in, and view rejection messages', async () => {
    seedUser('CUSTOMER', true)
    checkInApi.validateTicket.mockResolvedValue({
      valid: true,
      ticket_code: 'TCK-SCAN-101',
      event: 41,
      event_title: 'Sunburn Bengaluru',
      ticket_type_name: 'VIP Pass',
      booking_reference: 'EE-SCAN-101',
      attendee_name: 'Meera Nair',
    })
    checkInApi.performCheckIn
      .mockResolvedValueOnce({
        id: 1,
        ticket_code: 'TCK-SCAN-101',
        event: 41,
        event_title: 'Sunburn Bengaluru',
        ticket_type_name: 'VIP Pass',
        attendee_name: 'Meera Nair',
        gate_name: 'North Gate',
        checked_in_at: '2026-12-20T18:05:00Z',
      })
      .mockRejectedValueOnce({
        response: {
          data: {
            detail: 'Ticket has already been checked in.',
            code: 'already_checked_in',
          },
        },
      })

    const user = userEvent.setup()
    renderCheckInRoute()

    expect(await screen.findByText('Ticket Check-In')).toBeInTheDocument()
    await screen.findByRole('option', { name: /Sunburn Bengaluru/i })

    // Lock scanner to event 41
    await user.selectOptions(screen.getByLabelText('Select event for check-in'), '41')

    // Staff should NOT see staff-assignment management panel
    expect(screen.queryByText('Authorized Check-In Staff')).not.toBeInTheDocument()

    // Validate Only via QR payload
    const qrValue = 'ticketbox://ticket/123e4567-e89b-12d3-a456-426614174000'
    await user.type(screen.getByLabelText('Ticket code or QR token'), qrValue)
    await user.clear(screen.getByLabelText('Gate name'))
    await user.type(screen.getByLabelText('Gate name'), 'North Gate')

    await user.click(screen.getByRole('button', { name: 'Validate Only' }))
    expect(await screen.findByText('Valid Ticket — Ready for Entry')).toBeInTheDocument()
    expect(screen.getByText('Meera Nair')).toBeInTheDocument()

    // Perform Check-In
    await user.click(screen.getByRole('button', { name: 'Check In' }))
    expect(await screen.findByText('Check-In Successful')).toBeInTheDocument()
    expect(checkInApi.performCheckIn).toHaveBeenCalledWith({
      ticket_code: '',
      qr_token: qrValue,
      gate_name: 'North Gate',
      notes: '',
      event_id: 41,
    })

    // Attempt duplicate ticket check-in -> rejected error card displayed
    await user.type(screen.getByLabelText('Ticket code or QR token'), 'TCK-SCAN-101')
    await user.click(screen.getByRole('button', { name: 'Check In' }))
    expect(await screen.findByText('Check-In Rejected')).toBeInTheDocument()
    expect(screen.getAllByText('Ticket has already been checked in.').length).toBeGreaterThanOrEqual(1)
  })

  it('allows ORGANIZER to manage event check-in staff and handles missing camera gracefully', async () => {
    seedUser('ORGANIZER', false)
    checkInApi.assignStaff.mockResolvedValue({
      id: 9,
      event: 41,
      event_title: 'Sunburn Bengaluru',
      user_email: 'door@example.com',
      user_full_name: 'Door Lead',
      is_active: true,
      notes: 'Gate 2',
    })

    const user = userEvent.setup()
    renderCheckInRoute()

    await user.click(await screen.findByRole('link', { name: /gate staff team/i }))
    expect(await screen.findByText('Authorized Check-In Staff')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Staff user email'), 'door@example.com')
    await user.type(screen.getByLabelText('Staff gate notes'), 'Gate 2')
    await user.click(screen.getByRole('button', { name: 'Add Staff' }))

    await waitFor(() => {
      expect(checkInApi.assignStaff).toHaveBeenCalledWith({
        event: 41,
        email: 'door@example.com',
        notes: 'Gate 2',
      })
    })

    // Navigate back to QR Ticket Scanner and trigger camera button without getUserMedia
    await user.click(screen.getByRole('link', { name: /qr ticket scanner/i }))
    await user.click(await screen.findByRole('button', { name: 'Start Camera Scan' }))
    expect(
      await screen.findByText(/Camera access is not supported in this browser/i),
    ).toBeInTheDocument()
  })
})
