import categoryComedyImg from '../assets/category-comedy.jpg'
import categoryMusicImg from '../assets/category-music.jpg'
import categorySportsImg from '../assets/category-sports.jpg'
import categoryTechImg from '../assets/category-tech.jpg'
import posterFallbackImg from '../assets/poster-festival-fallback.jpg'

const EDITORIAL_CTA = 'bg-rose-600 hover:bg-rose-500 text-white'
const EDITORIAL_BADGE = 'bg-zinc-900/90 text-zinc-200 border border-zinc-700'
const EDITORIAL_HOVER = 'hover:border-zinc-700'

export const CATEGORY_THEMES = {
  music: {
    image: categoryMusicImg,
    bandBg: 'bg-zinc-950',
    badgeClass: EDITORIAL_BADGE,
    accentText: 'text-zinc-400',
    ctaGradient: EDITORIAL_CTA,
    hoverBorder: EDITORIAL_HOVER,
  },
  festivals: {
    image: posterFallbackImg,
    bandBg: 'bg-[#0b0b0e]',
    badgeClass: EDITORIAL_BADGE,
    accentText: 'text-zinc-400',
    ctaGradient: EDITORIAL_CTA,
    hoverBorder: EDITORIAL_HOVER,
  },
  technology: {
    image: categoryTechImg,
    bandBg: 'bg-[#09090d]',
    badgeClass: EDITORIAL_BADGE,
    accentText: 'text-zinc-400',
    ctaGradient: EDITORIAL_CTA,
    hoverBorder: EDITORIAL_HOVER,
  },
  business: {
    image: categoryTechImg,
    bandBg: 'bg-[#0a0a0d]',
    badgeClass: EDITORIAL_BADGE,
    accentText: 'text-zinc-400',
    ctaGradient: EDITORIAL_CTA,
    hoverBorder: EDITORIAL_HOVER,
  },
  comedy: {
    image: categoryComedyImg,
    bandBg: 'bg-[#0c0a0b]',
    badgeClass: EDITORIAL_BADGE,
    accentText: 'text-zinc-400',
    ctaGradient: EDITORIAL_CTA,
    hoverBorder: EDITORIAL_HOVER,
  },
  cultural: {
    image: categoryComedyImg,
    bandBg: 'bg-[#0b0a0c]',
    badgeClass: EDITORIAL_BADGE,
    accentText: 'text-zinc-400',
    ctaGradient: EDITORIAL_CTA,
    hoverBorder: EDITORIAL_HOVER,
  },
  workshops: {
    image: categoryComedyImg,
    bandBg: 'bg-[#090a0c]',
    badgeClass: EDITORIAL_BADGE,
    accentText: 'text-zinc-400',
    ctaGradient: EDITORIAL_CTA,
    hoverBorder: EDITORIAL_HOVER,
  },
  sports: {
    image: categorySportsImg,
    bandBg: 'bg-[#090b0b]',
    badgeClass: EDITORIAL_BADGE,
    accentText: 'text-zinc-400',
    ctaGradient: EDITORIAL_CTA,
    hoverBorder: EDITORIAL_HOVER,
  },
}

export function getCategoryTheme(slugOrName = '') {
  const key = String(slugOrName || '').toLowerCase()
  if (CATEGORY_THEMES[key]) return CATEGORY_THEMES[key]
  if (key.includes('music') || key.includes('concert')) return CATEGORY_THEMES.music
  if (key.includes('fest')) return CATEGORY_THEMES.festivals
  if (key.includes('tech')) return CATEGORY_THEMES.technology
  if (key.includes('busin') || key.includes('conf')) return CATEGORY_THEMES.business
  if (key.includes('sport') || key.includes('cricket') || key.includes('foot')) return CATEGORY_THEMES.sports
  if (key.includes('cultur') || key.includes('art') || key.includes('theatre')) return CATEGORY_THEMES.cultural
  if (key.includes('work')) return CATEGORY_THEMES.workshops
  if (key.includes('com')) return CATEGORY_THEMES.comedy
  return CATEGORY_THEMES.music
}
