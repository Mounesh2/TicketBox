import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import IntroCurtain, { INTRO_SESSION_KEY } from '../components/IntroCurtain'

describe('IntroCurtain Editorial Graphic-Motion Opening Sequence', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
    sessionStorage.clear()
  })

  it('bypasses automatically in test environment so main page rendering is never blocked', () => {
    render(
      <>
        <IntroCurtain />
        <main>
          <h1>Live Home Page</h1>
        </main>
      </>,
    )

    expect(screen.queryByTestId('intro-curtain')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Live Home Page' })).toBeVisible()
  })

  it('renders emblem, tagline, Skip button, and persists ticketbox_intro_seen in sessionStorage when dismissed', () => {
    const onComplete = vi.fn()
    render(<IntroCurtain forceShow onComplete={onComplete} />)

    expect(screen.getByTestId('intro-curtain')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'TicketBox intro emblem' })).toBeInTheDocument()
    expect(screen.getByText('TicketBox')).toBeInTheDocument()
    expect(screen.getByText('LIVE EVENTS • INSTANT ACCESS')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /skip/i }))

    expect(screen.queryByTestId('intro-curtain')).not.toBeInTheDocument()
    expect(sessionStorage.getItem(INTRO_SESSION_KEY)).toBe('true')
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('does not re-render when ticketbox_intro_seen is already stored in sessionStorage', () => {
    sessionStorage.setItem(INTRO_SESSION_KEY, 'true')
    render(<IntroCurtain forceShow />)

    expect(screen.queryByTestId('intro-curtain')).not.toBeInTheDocument()
  })

  it('bypasses automatically when prefers-reduced-motion: reduce is active', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))

    render(<IntroCurtain forceShow />)
    expect(screen.queryByTestId('intro-curtain')).not.toBeInTheDocument()
  })

  it('completes the split curtain sequence in ~1.6s and marks sessionStorage automatically', () => {
    vi.useFakeTimers()
    const onComplete = vi.fn()
    render(<IntroCurtain forceShow onComplete={onComplete} />)

    expect(screen.getByTestId('intro-curtain')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1150)
    })
    expect(screen.queryByRole('button', { name: /skip/i })).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(screen.queryByTestId('intro-curtain')).not.toBeInTheDocument()
    expect(sessionStorage.getItem(INTRO_SESSION_KEY)).toBe('true')
    expect(onComplete).toHaveBeenCalledTimes(1)
  })
})
