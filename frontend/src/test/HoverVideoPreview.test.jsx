import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import EventCard from '../components/EventCard'
import TrendingEventsCarousel from '../components/carousels/TrendingEventsCarousel'

const BASE_EVENT = {
  id: 77,
  title: 'Zomato Live Arena',
  slug: 'zomato-live-arena',
  category_name: 'Music',
  category_slug: 'music',
  venue_name: 'Jio World Garden',
  city: 'Mumbai',
  start_datetime: '2026-12-24T19:30:00Z',
  banner_image: 'https://cdn.example.com/posters/arena.jpg',
  starting_price_paise: 149900,
  promo_video_url: null,
}

describe('District-style Hover Video Preview on EventCard & TrendingEventsCarousel', () => {
  let playMock
  let pauseMock

  beforeEach(() => {
    vi.useFakeTimers()
    playMock = vi.fn().mockResolvedValue(undefined)
    pauseMock = vi.fn()
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      writable: true,
      value: playMock,
    })
    Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
      configurable: true,
      writable: true,
      value: pauseMock,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('keeps static poster with hover zoom and no video controls when promo_video_url is null', () => {
    const { container } = render(
      <MemoryRouter>
        <EventCard event={BASE_EVENT} />
      </MemoryRouter>,
    )

    const poster = screen.getByAltText('Zomato Live Arena poster')
    expect(poster.className).toContain('group-hover:scale-105')
    expect(container.querySelector('video')).toBeNull()
    expect(screen.queryByText('PREVIEW')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /mute preview video/i })).not.toBeInTheDocument()
  })

  it('prevents network load before 150ms hover-intent, plays on hover, toggles mute without navigating, and resets on mouse leave', () => {
    const videoEvent = {
      ...BASE_EVENT,
      promo_video_url: 'https://cdn.example.com/teasers/arena-teaser.mp4',
    }

    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<EventCard event={videoEvent} />} />
          <Route path="/events/:slug" element={<div>Event Detail Navigated</div>} />
        </Routes>
      </MemoryRouter>,
    )

    const card = container.querySelector('article')
    expect(container.querySelector('video')).toBeNull()
    expect(screen.getByText('PREVIEW')).toBeInTheDocument()

    // Quick cursor sweep (<150ms) should cancel and never mount <video>
    fireEvent.mouseEnter(card)
    act(() => {
      vi.advanceTimersByTime(100)
    })
    fireEvent.mouseLeave(card)
    act(() => {
      vi.advanceTimersByTime(100)
    })
    expect(container.querySelector('video')).toBeNull()
    expect(playMock).not.toHaveBeenCalled()

    // Sustained hover (>=150ms) mounts <video preload="none"> and crossfades to opacity-100
    fireEvent.mouseEnter(card)
    act(() => {
      vi.advanceTimersByTime(150)
    })

    const video = container.querySelector('video')
    expect(video).not.toBeNull()
    expect(video).toHaveAttribute('src', 'https://cdn.example.com/teasers/arena-teaser.mp4')
    expect(video).toHaveAttribute('preload', 'none')
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(true)
    expect(video.playsInline).toBe(true)
    expect(video.className).toContain('opacity-100')
    expect(video.className).toContain('duration-300')
    expect(playMock).toHaveBeenCalledTimes(1)

    // Clicking mute toggle unmutes without triggering card link navigation
    const muteBtn = screen.getByRole('button', { name: /unmute preview video/i })
    fireEvent.click(muteBtn)
    expect(video.muted).toBe(false)
    expect(screen.getByRole('button', { name: /mute preview video/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Event Detail Navigated')).not.toBeInTheDocument()

    // Leaving card pauses, resets currentTime = 0, and fades video back to opacity-0
    video.currentTime = 4.2
    fireEvent.mouseLeave(card)
    expect(pauseMock).toHaveBeenCalledTimes(1)
    expect(video.currentTime).toBe(0)
    expect(video.className).toContain('opacity-0')
  })

  it('supports hover video preview on TrendingEventsCarousel horizontal cards too', () => {
    const trendingEvents = [
      {
        ...BASE_EVENT,
        id: 88,
        title: 'Sunburn Finale',
        slug: 'sunburn-finale',
        promo_video_url: 'https://cdn.example.com/teasers/sunburn.mp4',
      },
    ]

    const { container } = render(
      <MemoryRouter>
        <TrendingEventsCarousel events={trendingEvents} />
      </MemoryRouter>,
    )

    const card = container.querySelector('article')
    expect(container.querySelector('video')).toBeNull()

    fireEvent.mouseEnter(card)
    act(() => {
      vi.advanceTimersByTime(150)
    })

    const video = container.querySelector('video')
    expect(video).not.toBeNull()
    expect(video).toHaveAttribute('src', 'https://cdn.example.com/teasers/sunburn.mp4')
    expect(playMock).toHaveBeenCalledTimes(1)
  })

  it('starts playing preview video immediately on touchStart on mobile posters', () => {
    const videoEvent = {
      ...BASE_EVENT,
      id: 89,
      promo_video_url: 'https://cdn.example.com/teasers/touch-preview.mp4',
    }

    const { container } = render(
      <MemoryRouter>
        <EventCard event={videoEvent} />
      </MemoryRouter>,
    )

    const card = container.querySelector('article')
    expect(container.querySelector('video')).toBeNull()

    fireEvent.touchStart(card)

    const video = container.querySelector('video')
    expect(video).not.toBeNull()
    expect(video).toHaveAttribute('src', 'https://cdn.example.com/teasers/touch-preview.mp4')
    expect(video.className).toContain('opacity-100')
    expect(playMock).toHaveBeenCalledTimes(1)
  })
})
