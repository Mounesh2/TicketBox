const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
])

const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{6,20}$/

/**
 * Safely extract a YouTube video ID from watch, youtu.be, shorts, live, or embed URLs.
 */
export function getYouTubeVideoId(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null
  let parsed
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null

  const host = parsed.hostname.toLowerCase()
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) return null

  const segments = parsed.pathname.split('/').filter(Boolean)
  let videoId = null

  if (host === 'youtu.be') {
    videoId = segments[0] || null
  } else if (segments.length >= 2 && ['embed', 'shorts', 'live'].includes(segments[0])) {
    videoId = segments[1]
  } else if (parsed.pathname === '/watch' || parsed.pathname === '/watch/' || parsed.pathname === '/') {
    videoId = parsed.searchParams.get('v')
  }

  if (!videoId || !VIDEO_ID_REGEX.test(videoId)) return null
  return videoId
}

/**
 * Build a privacy-enhanced youtube-nocookie.com embed URL, or null when invalid.
 */
export function getYouTubeEmbedUrl(rawUrl, { autoplay = false } = {}) {
  const videoId = getYouTubeVideoId(rawUrl)
  if (!videoId) return null
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0${autoplay ? '&autoplay=1' : ''}`
}

/**
 * Build a muted, looping, chrome-free YouTube background embed URL for hero auto-play.
 */
export function getYouTubeHeroBackgroundUrl(rawUrl) {
  const videoId = getYouTubeVideoId(rawUrl)
  if (!videoId) return null
  return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&loop=1&playlist=${videoId}&controls=0&modestbranding=1&rel=0&playsinline=1`
}

/**
 * Return YouTube's static hqdefault thumbnail image for click-to-play cinema facades.
 */
export function getYouTubeThumbnailUrl(rawUrl) {
  const videoId = getYouTubeVideoId(rawUrl)
  if (!videoId) return null
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
}
