import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppRoutes } from '../App'
import { authApi } from '../api/authApi'
import { bookingsApi } from '../api/bookingsApi'
import { eventsApi } from '../api/eventsApi'
import { organizerApi } from '../api/organizerApi'
import EventCard from '../components/EventCard'
import OrganizerEventsTab from '../components/organizer/OrganizerEventsTab'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { getYouTubeEmbedUrl } from '../utils/youtube'

vi.mock('../api/authApi', () => ({
  authApi: {
    getProfile: vi.fn(),
  },
}))

vi.mock('../api/eventsApi', () => ({
  getSeatMapWsUrl: (id) => `ws://127.0.0.1:8000/ws/events/${id}/seats/`,
  eventsApi: {
    getCategories: vi.fn(),
    getPublishedEvents: vi.fn(),
    getEventDetail: vi.fn(),
    getSeatMap: vi.fn(),
    getOffers: vi.fn(),
  },
}))

vi.mock('../api/bookingsApi', () => ({
  bookingsApi: {
    getMyBookings: vi.fn(),
    createBooking: vi.fn(),
  },
}))

vi.mock('../api/organizerApi', () => ({
  organizerApi: {
    createEvent: vi.fn(),
    uploadPoster: vi.fn(),
    addGalleryImage: vi.fn(),
    deleteGalleryImage: vi.fn(),
    updateEvent: vi.fn(),
    deleteEvent: vi.fn(),
  },
}))

describe('Rich Event Media Support (Thumbnails, YouTube Embed & Gallery Lightbox)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    eventsApi.getCategories.mockResolvedValue([{ id: 1, name: 'Music', slug: 'music' }])
    eventsApi.getPublishedEvents.mockResolvedValue([])
    eventsApi.getOffers.mockResolvedValue([])
    bookingsApi.getMyBookings.mockResolvedValue([])
  })

  it('converts valid YouTube URLs into youtube-nocookie embed URLs and rejects unsafe hosts', () => {
    expect(getYouTubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
    )
    expect(getYouTubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ?si=share123')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
    )
    expect(getYouTubeEmbedUrl('https://www.youtube.com/shorts/abcDEF12345')).toBe(
      'https://www.youtube-nocookie.com/embed/abcDEF12345?rel=0',
    )
    expect(getYouTubeEmbedUrl('https://www.youtube.com/embed/xyz123456')).toBe(
      'https://www.youtube-nocookie.com/embed/xyz123456?rel=0',
    )
    expect(getYouTubeEmbedUrl('https://vimeo.com/123456')).toBeNull()
    expect(getYouTubeEmbedUrl('javascript:alert(1)')).toBeNull()
    expect(getYouTubeEmbedUrl('https://evil-youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull()
  })

  it('renders EventCard with effective_poster_url fallback when banner_image is null', () => {
    const ev = {
      id: 71,
      title: 'Url Poster Night',
      slug: 'url-poster-night',
      category_name: 'Music',
      venue_name: 'Hard Rock Cafe',
      city: 'Pune',
      start_datetime: '2026-12-28T20:00:00Z',
      banner_image: null,
      poster_url: 'https://cdn.example.com/posters/url-poster.jpg',
      effective_poster_url: 'https://cdn.example.com/posters/url-poster.jpg',
      starting_price_paise: 99900,
    }

    render(
      <MemoryRouter>
        <EventCard event={ev} />
      </MemoryRouter>,
    )

    expect(screen.getByAltText('Url Poster Night poster')).toHaveAttribute(
      'src',
      'https://cdn.example.com/posters/url-poster.jpg',
    )
  })

  it('auto-plays muted YouTube hero video, opens full trailer modal, and deduplicates poster from photo gallery lightbox', async () => {
    eventsApi.getEventDetail.mockResolvedValue({
      id: 72,
      title: 'Aftermovie Showcase',
      slug: 'aftermovie-showcase',
      category_name: 'Music',
      organizer_name: 'Pulse Live',
      venue_name: 'NSCI Dome',
      city: 'Mumbai',
      start_datetime: '2026-12-29T19:00:00Z',
      end_datetime: '2026-12-29T23:00:00Z',
      capacity: 300,
      has_seat_map: false,
      banner_image: null,
      effective_poster_url: 'https://cdn.example.com/posters/aftermovie.jpg',
      youtube_video_url: 'https://youtu.be/dQw4w9WgXcQ',
      gallery_images: [
        {
          id: 99,
          resolved_url: 'https://cdn.example.com/posters/aftermovie.jpg',
          caption: 'Duplicate Main Poster',
        },
        {
          id: 1,
          resolved_url: 'https://cdn.example.com/gal/crowd-1.jpg',
          caption: 'Main Stage Lights',
        },
        {
          id: 2,
          resolved_url: 'https://cdn.example.com/gal/crowd-2.jpg',
          caption: 'VIP Deck',
        },
      ],
      description: 'Live concert with official trailer.',
      ticket_types: [],
      similar_events: [],
    })

    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/events/aftermovie-showcase']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    )

    // Priority 2 hero auto-plays muted looping YouTube background video without duplicate middle box
    const heroYtIframe = await screen.findByTestId('event-hero-youtube-autoplay')
    expect(heroYtIframe).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&mute=1&loop=1&playlist=dQw4w9WgXcQ&controls=0&modestbranding=1&rel=0&playsinline=1',
    )
    expect(screen.queryByTestId('event-youtube-section')).not.toBeInTheDocument()

    // Watch Full Trailer opens cinema modal with full-audio autoplay iframe
    await user.click(screen.getByTestId('watch-full-trailer-btn'))
    const trailerModal = await screen.findByTestId('trailer-cinema-modal')
    expect(within(trailerModal).getByTitle(/Aftermovie Showcase full trailer/i)).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&autoplay=1',
    )
    await user.click(within(trailerModal).getByRole('button', { name: /close trailer modal/i }))

    // Photo gallery deduplicates the main poster, opens full-screen lightbox, and navigates Next/Prev
    const gallerySection = screen.getByTestId('event-gallery-section')
    expect(within(gallerySection).queryByText('Duplicate Main Poster')).not.toBeInTheDocument()
    expect(within(gallerySection).getByText('2 photos')).toBeInTheDocument()
    await user.click(within(gallerySection).getByRole('button', { name: /Open photo: Main Stage Lights/i }))
    const lightbox = await screen.findByTestId('gallery-lightbox')
    expect(within(lightbox).getByText('1 / 2')).toBeInTheDocument()
    expect(within(lightbox).getByText('Main Stage Lights')).toBeInTheDocument()

    await user.click(within(lightbox).getByRole('button', { name: /next photo/i }))
    expect(within(lightbox).getByText('2 / 2')).toBeInTheDocument()
    expect(within(lightbox).getByText('VIP Deck')).toBeInTheDocument()

    await user.click(within(lightbox).getByRole('button', { name: /close lightbox$/i }))
    expect(screen.queryByTestId('gallery-lightbox')).not.toBeInTheDocument()
  })

  it('supports thumbnail URL, hover video, YouTube live preview, and extra gallery photos in OrganizerEventsTab', async () => {
    organizerApi.createEvent.mockResolvedValue({ id: 505, title: 'Media Fest' })
    organizerApi.addGalleryImage.mockResolvedValue({ id: 1 })
    const onRefresh = vi.fn().mockResolvedValue(undefined)

    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ToastProvider>
          <OrganizerEventsTab
            events={[]}
            categories={[{ id: 1, name: 'Music' }]}
            onRefresh={onRefresh}
          />
        </ToastProvider>
      </MemoryRouter>,
    )

    await user.selectOptions(screen.getByLabelText('Category'), '1')
    await user.type(screen.getByLabelText('Event Title'), 'Media Fest')
    await user.type(screen.getByLabelText('Venue Name'), 'Phoenix Arena')
    await user.type(screen.getByLabelText('City'), 'Mumbai')
    await user.type(screen.getByLabelText(/Start Date & Time/i), '2026-12-28T18:00')
    await user.type(screen.getByLabelText(/End Date & Time/i), '2026-12-28T22:00')

    await user.type(
      screen.getByLabelText(/Thumbnail Image URL/i),
      'https://cdn.example.com/posters/media-fest.jpg',
    )
    expect(screen.getByAltText('Thumbnail preview')).toHaveAttribute(
      'src',
      'https://cdn.example.com/posters/media-fest.jpg',
    )

    await user.type(
      screen.getByLabelText(/Short Hover Video URL/i),
      'https://cdn.example.com/videos/hover.mp4',
    )
    await user.type(
      screen.getByLabelText(/YouTube Video Link/i),
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    )
    expect(screen.getByTitle('YouTube preview')).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
    )

    await user.type(screen.getByLabelText('Extra photo image URL'), 'https://cdn.example.com/gal/g1.jpg')
    await user.type(screen.getByLabelText('Extra photo caption'), 'Backstage')
    await user.click(screen.getByRole('button', { name: /\+ Add Photo URL/i }))

    await user.click(screen.getByRole('button', { name: 'Create Event' }))

    await waitFor(() => {
      expect(organizerApi.createEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Media Fest',
          poster_url: 'https://cdn.example.com/posters/media-fest.jpg',
          promo_video_url: 'https://cdn.example.com/videos/hover.mp4',
          youtube_video_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        }),
      )
    })

    await waitFor(() => {
      expect(organizerApi.addGalleryImage).toHaveBeenCalledWith(505, {
        file: null,
        imageUrl: 'https://cdn.example.com/gal/g1.jpg',
        caption: 'Backstage',
        sortOrder: 0,
      })
    })
  })
})
