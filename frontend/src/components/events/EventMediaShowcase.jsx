import { ChevronLeft, ChevronRight, Images, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { resolveMediaUrl } from '../../utils/formatters'

function normalizeMediaComparable(url) {
  if (typeof url !== 'string') return ''
  const trimmed = url.trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed, 'http://localhost')
    return `${parsed.pathname.replace(/\/+$/, '').toLowerCase()}${parsed.search}`
  } catch {
    return trimmed.toLowerCase()
  }
}

export default function EventMediaShowcase({
  eventTitle = '',
  posterUrl = '',
  galleryImages = [],
}) {
  const [lightboxIndex, setLightboxIndex] = useState(null)

  const posterComparable = normalizeMediaComparable(posterUrl)
  const seenComparable = new Set()

  const photos = (Array.isArray(galleryImages) ? galleryImages : [])
    .map((img) => ({
      ...img,
      src: resolveMediaUrl(img.resolved_url || img.image || img.image_url),
    }))
    .filter((img) => {
      if (!img.src) return false
      const key = normalizeMediaComparable(img.src)
      if (!key) return false
      if (posterComparable && (img.src === posterUrl || key === posterComparable)) {
        return false
      }
      if (seenComparable.has(key)) return false
      seenComparable.add(key)
      return true
    })

  useEffect(() => {
    if (lightboxIndex === null || photos.length === 0) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null)
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % photos.length))
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + photos.length) % photos.length,
        )
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxIndex, photos.length])

  if (photos.length === 0) {
    return null
  }

  const activePhoto = lightboxIndex !== null ? photos[lightboxIndex] || null : null

  return (
    <div className="mt-8">
      {/* Asymmetric Bento Photo Gallery */}
      <div data-testid="event-gallery-section">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">
            <Images size={15} strokeWidth={1.75} className="text-rose-500" aria-hidden="true" />
            <span>Event Photo Gallery</span>
          </div>
          <span className="text-xs font-medium tabular-nums text-zinc-500">
            {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
          </span>
        </div>

        {photos.length <= 2 ? (
          <div className={`grid gap-3 ${photos.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {photos.map((photo, idx) => (
              <button
                key={photo.id || `${photo.src}-${idx}`}
                type="button"
                onClick={() => setLightboxIndex(idx)}
                aria-label={
                  photo.caption ? `Open photo: ${photo.caption}` : `Open event photo ${idx + 1}`
                }
                className="group relative aspect-[16/10] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 text-left focus:outline-none focus:ring-2 focus:ring-rose-500"
              >
                <img
                  src={photo.src}
                  alt={photo.caption || `${eventTitle} gallery ${idx + 1}`}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                {photo.caption && (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950/95 via-zinc-950/60 to-transparent px-3 py-2 text-[11px] font-medium text-zinc-200">
                    <span className="line-clamp-1">{photo.caption}</span>
                  </div>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div data-testid="bento-photo-gallery" className="space-y-3">
            {/* Top Row: 1 Large Left Feature Tile + 2 Stacked Right Tiles */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:grid-rows-2">
              {photos.slice(0, 3).map((photo, idx) => (
                <button
                  key={photo.id || `${photo.src}-${idx}`}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  aria-label={
                    photo.caption
                      ? `Open photo: ${photo.caption}`
                      : `Open event photo ${idx + 1}`
                  }
                  className={`group relative overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 text-left focus:outline-none focus:ring-2 focus:ring-rose-500 ${
                    idx === 0
                      ? 'col-span-2 aspect-[16/10] md:row-span-2 md:aspect-auto md:min-h-[260px]'
                      : 'aspect-[16/10]'
                  }`}
                >
                  <img
                    src={photo.src}
                    alt={photo.caption || `${eventTitle} gallery ${idx + 1}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  {photo.caption && (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950/95 via-zinc-950/60 to-transparent px-3 py-2 text-[11px] font-medium text-zinc-200">
                      <span className="line-clamp-1">{photo.caption}</span>
                    </div>
                  )}
                </button>
              ))}
            </div>

            {/* Bottom Row: Up to 3 Tiles with +N Overflow Trigger on the 6th Tile */}
            {photos.length > 3 && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {photos.slice(3, 6).map((photo, offsetIdx) => {
                  const idx = 3 + offsetIdx
                  const overflowCount = photos.length - 6
                  const showOverflow = idx === 5 && overflowCount > 0
                  return (
                    <button
                      key={photo.id || `${photo.src}-${idx}`}
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      aria-label={
                        showOverflow
                          ? `Open photo: ${photo.caption || `photo ${idx + 1}`} (+${overflowCount} more)`
                          : photo.caption
                            ? `Open photo: ${photo.caption}`
                            : `Open event photo ${idx + 1}`
                      }
                      className="group relative aspect-[16/10] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 text-left focus:outline-none focus:ring-2 focus:ring-rose-500"
                    >
                      <img
                        src={photo.src}
                        alt={photo.caption || `${eventTitle} gallery ${idx + 1}`}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {showOverflow ? (
                        <div
                          data-testid="gallery-overflow-badge"
                          className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/75 text-center backdrop-blur-[2px] transition-colors group-hover:bg-zinc-950/60"
                        >
                          <span className="text-2xl font-bold tabular-nums text-white">
                            +{overflowCount}
                          </span>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                            View All Photos
                          </span>
                        </div>
                      ) : (
                        photo.caption && (
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950/95 via-zinc-950/60 to-transparent px-3 py-2 text-[11px] font-medium text-zinc-200">
                            <span className="line-clamp-1">{photo.caption}</span>
                          </div>
                        )
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full-Screen Dark Gallery Lightbox */}
      {activePhoto && (
        <div
          data-testid="gallery-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Event photo gallery lightbox"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            aria-label="Close lightbox backdrop"
            onClick={() => setLightboxIndex(null)}
            className="absolute inset-0 cursor-default"
            tabIndex={-1}
          />

          <div className="relative z-10 flex w-full max-w-4xl flex-col items-center">
            <div className="mb-3 flex w-full items-center justify-between text-xs text-zinc-300">
              <span className="font-semibold tabular-nums">
                {lightboxIndex + 1} / {photos.length}
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close lightbox"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
              <img
                src={activePhoto.src}
                alt={activePhoto.caption || `${eventTitle} gallery ${lightboxIndex + 1}`}
                className="max-h-[75vh] w-auto max-w-full object-contain"
              />

              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() =>
                      setLightboxIndex((prev) => (prev - 1 + photos.length) % photos.length)
                    }
                    className="absolute left-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 bg-zinc-950/90 text-zinc-100 transition hover:border-rose-500 hover:bg-rose-600"
                  >
                    <ChevronLeft size={20} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() => setLightboxIndex((prev) => (prev + 1) % photos.length)}
                    className="absolute right-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 bg-zinc-950/90 text-zinc-100 transition hover:border-rose-500 hover:bg-rose-600"
                  >
                    <ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {activePhoto.caption && (
              <p className="mt-3 text-center text-sm text-zinc-300">{activePhoto.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
