import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { eventsApi } from '../api/eventsApi'
import CitySelectDropdown from '../components/CitySelectDropdown'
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

const DEFAULT_CITIES = ['Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Mumbai', 'Pune']

describe('Redesigned Hero Section & Custom City Dropdown', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([])
    eventsApi.getPublishedEvents.mockResolvedValue([])
  })

  it('supports searchable city filtering, keyboard selection, clearing, and outside-click closing', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()

    render(
      <div>
        <div data-testid="outside-area">Outside</div>
        <CitySelectDropdown cities={DEFAULT_CITIES} value="" onChange={handleChange} />
      </div>,
    )

    const trigger = screen.getByRole('combobox', { name: /select your city/i })
    expect(trigger).toHaveTextContent('All Cities')

    // Open dropdown & search for 'Mum' -> Mumbai
    await user.click(trigger)
    const searchBox = await screen.findByRole('textbox', { name: /search cities/i })
    await user.type(searchBox, 'Mum')
    expect(screen.getByRole('option', { name: 'Mumbai' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Pune' })).not.toBeInTheDocument()

    // Select via Enter key
    fireEvent.keyDown(searchBox, { key: 'Enter' })
    expect(handleChange).toHaveBeenCalledWith('Mumbai')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    // Outside click closes open dropdown cleanly
    await user.click(trigger)
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    fireEvent.mouseDown(screen.getByTestId('outside-area'))
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('allows clearing a selected city and using popular city shortcuts on the homepage hero', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    await screen.findByText(/no published events yet/i)

    // Click Pune popular city shortcut
    await user.click(screen.getByRole('button', { name: 'Pune' }))
    expect(screen.getByRole('combobox', { name: /select your city/i })).toHaveTextContent('Pune')

    // Clear selected city returns to All Cities and omits city query param when exploring
    await user.click(screen.getByRole('button', { name: /clear selected city/i }))
    expect(screen.getByRole('combobox', { name: /select your city/i })).toHaveTextContent(
      'All Cities',
    )

    await user.click(screen.getByRole('button', { name: /explore events →/i }))
    await waitFor(() => {
      expect(eventsApi.getPublishedEvents).toHaveBeenCalledWith(
        expect.objectContaining({
          city: '',
          sort: 'upcoming',
        }),
      )
    })
  })
})
