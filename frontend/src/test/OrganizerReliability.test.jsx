import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { extractApiError } from '../api/client'
import { organizerApi } from '../api/organizerApi'
import OrganizerEventsTab from '../components/organizer/OrganizerEventsTab'
import OrganizerSeatingPanel from '../components/organizer/OrganizerSeatingPanel'
import { ToastProvider } from '../context/ToastContext'

vi.mock('../api/organizerApi', () => ({
  organizerApi: {
    createEvent: vi.fn(),
    updateEvent: vi.fn(),
    resubmitEvent: vi.fn(),
    deleteEvent: vi.fn(),
    uploadPoster: vi.fn(),
    addGalleryImage: vi.fn(),
    deleteGalleryImage: vi.fn(),
    createTicketType: vi.fn(),
    updateTicketType: vi.fn(),
    deleteTicketType: vi.fn(),
    getSeating: vi.fn(),
    configureSeating: vi.fn(),
    updateSeatStatus: vi.fn(),
  },
}))

const CATEGORIES = [{ id: 1, name: 'Music', slug: 'music' }]

const BASE_EVENTS = [
  {
    id: 41,
    category: 1,
    title: 'Rejected Rock Fest',
    description: 'Old desc',
    venue_name: 'Arena One',
    address: 'Sector 4',
    city: 'Pune',
    state: 'MH',
    start_datetime: '2026-12-28T18:00:00Z',
    end_datetime: '2026-12-28T22:00:00Z',
    capacity: 150,
    approval_status: 'rejected',
    rejection_reason: 'Need complete venue details',
    is_published: false,
    ticket_types: [
      {
        id: 701,
        name: 'VIP Pass',
        description: 'Front stage',
        price_paise: 149900,
        total_quantity: 50,
        sold_quantity: 5,
        max_per_booking: 4,
      },
    ],
  },
]

describe('Organizer Dashboard End-to-End Reliability', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('extractApiError formats nested DRF objects without [object Object]', () => {
    const msg = extractApiError({
      response: {
        data: {
          sections: [{ price_paise: ['Must be greater than or equal to 0.'] }],
        },
      },
    })
    expect(msg).not.toContain('[object Object]')
    expect(msg).toContain('sections · price paise: Must be greater than or equal to 0.')
  })

  it('prevents duplicate event creation if poster upload fails and supports edit, resubmit, and tier edit', async () => {
    const onRefresh = vi.fn().mockResolvedValue()
    organizerApi.createEvent.mockResolvedValue({ id: 99, title: 'Sunset Gig' })
    organizerApi.uploadPoster.mockRejectedValue({
      response: { data: { detail: 'Uploaded image exceeds 5 MB limit.' } },
    })
    organizerApi.updateEvent.mockResolvedValue({ id: 41 })
    organizerApi.resubmitEvent.mockResolvedValue({ id: 41, approval_status: 'pending' })
    organizerApi.updateTicketType.mockResolvedValue({ id: 701, price_paise: 199900 })

    const user = userEvent.setup()
    const { container } = render(
      <ToastProvider>
        <OrganizerEventsTab events={BASE_EVENTS} categories={CATEGORIES} onRefresh={onRefresh} />
      </ToastProvider>,
    )

    // Create event with poster upload failure -> event still refreshes, form resets, alert shown
    await user.selectOptions(screen.getByLabelText('Category'), '1')
    await user.type(screen.getByLabelText('Event Title'), 'Sunset Gig')
    await user.type(screen.getByLabelText('Venue Name'), 'Sky Deck')
    await user.type(screen.getByLabelText(/^City$/i), 'Mumbai')
    await user.type(screen.getByLabelText(/Start Date & Time/i), '2026-12-30T18:00')
    await user.type(screen.getByLabelText(/End Date & Time/i), '2026-12-30T22:00')

    const fileInput = container.querySelector('input[type="file"][accept="image/jpeg,image/png,image/webp"]')
    const fakePoster = new File(['poster'], 'big.png', { type: 'image/png' })
    await user.upload(fileInput, fakePoster)
    await user.click(screen.getByRole('button', { name: 'Create Event' }))

    await waitFor(() => {
      expect(organizerApi.createEvent).toHaveBeenCalledTimes(1)
      expect(onRefresh).toHaveBeenCalledTimes(1)
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(/Sunset Gig.*was created/i)
    expect(screen.getByLabelText('Event Title')).toHaveValue('')

    // Rejection reason visible and Resubmit triggers resubmitEvent
    expect(screen.getByText(/Need complete venue details/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Resubmit for Approval' }))
    await waitFor(() => {
      expect(organizerApi.resubmitEvent).toHaveBeenCalledWith(41)
    })

    // Full event edit (description + title + single drawer Save Changes)
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const descEdit = screen.getByLabelText('Edit event description')
    await user.clear(descEdit)
    await user.type(descEdit, 'Updated full venue description')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => {
      expect(organizerApi.updateEvent).toHaveBeenCalledWith(
        41,
        expect.objectContaining({ description: 'Updated full venue description' }),
      )
    })

    // Single active drawer: opening Gallery then Seat Map auto-closes Gallery
    organizerApi.getSeating.mockResolvedValue({ has_seat_map: false, sections: [] })
    await user.click(screen.getByRole('button', { name: /Gallery/i }))
    expect(await screen.findByText('Event Photo Gallery')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Seat Map' }))
    expect(await screen.findByText('Venue Seating Configuration')).toBeInTheDocument()
    expect(screen.queryByText('Event Photo Gallery')).not.toBeInTheDocument()
    expect(screen.getAllByText('Section Name').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Tier Name').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Row Labels').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Seats / Row').length).toBeGreaterThanOrEqual(1)

    // Edit existing ticket tier (converts INR to integer paise cleanly)
    await user.click(screen.getByRole('button', { name: 'Edit tier VIP Pass' }))
    const tierPrice = screen.getByLabelText('Edit tier price INR')
    await user.clear(tierPrice)
    await user.type(tierPrice, '1999')
    await user.click(screen.getByRole('button', { name: 'Save Tier' }))

    await waitFor(() => {
      expect(organizerApi.updateTicketType).toHaveBeenCalledWith(
        41,
        701,
        expect.objectContaining({
          name: 'VIP Pass',
          price_paise: 199900,
          total_quantity: 50,
          max_per_booking: 4,
        }),
      )
    })
  })

  it('surfaces seating API load error and blocks saving when planned seats exceed capacity', async () => {
    organizerApi.getSeating.mockRejectedValueOnce({
      response: { data: { detail: 'Permission check failed.' } },
    })

    const user = userEvent.setup()
    render(
      <ToastProvider>
        <OrganizerSeatingPanel event={{ id: 41, capacity: 10, venue_type: 'auditorium' }} />
      </ToastProvider>,
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Permission check failed.')

    // Preset has 25 seats which exceeds capacity 10 -> blocked client-side before API call
    await user.click(screen.getByRole('button', { name: 'Save Seat Layout' }))
    expect(organizerApi.configureSeating).not.toHaveBeenCalled()
    expect(await screen.findByText(/exceed event capacity/i)).toBeInTheDocument()
  })
})
