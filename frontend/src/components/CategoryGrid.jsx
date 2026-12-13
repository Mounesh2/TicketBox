import { motion } from 'framer-motion'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import CategoryCarousel from './carousels/CategoryCarousel'
import { prefersReducedMotion } from './carousels/carouselUtils'

const DEFAULT_CATEGORIES = [
  { name: 'Music', slug: 'music' },
  { name: 'Technology', slug: 'technology' },
  { name: 'Comedy', slug: 'comedy' },
  { name: 'Sports', slug: 'sports' },
  { name: 'Workshops', slug: 'workshops' },
  { name: 'Festivals', slug: 'festivals' },
  { name: 'Cultural', slug: 'cultural' },
  { name: 'Business', slug: 'business' },
]

export default function CategoryGrid({ categories = [], events = [], dark = false }) {
  const [reducedMotion] = useState(() => prefersReducedMotion())
  const canAnimateInView = !reducedMotion && typeof IntersectionObserver !== 'undefined'

  const merged = [...DEFAULT_CATEGORIES]
  for (const cat of categories) {
    const exists = merged.some(
      (item) =>
        item.slug.toLowerCase() === (cat.slug || '').toLowerCase() ||
        item.name.toLowerCase() === cat.name.toLowerCase(),
    )
    if (!exists) {
      merged.push({
        name: cat.name,
        slug: cat.slug,
      })
    }
  }

  return (
    <motion.section
      id="categories"
      initial={canAnimateInView ? { opacity: 0, y: 16 } : false}
      whileInView={canAnimateInView ? { opacity: 1, y: 0 } : undefined}
      viewport={canAnimateInView ? { once: true, amount: 0.15 } : undefined}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-zinc-800 pb-4">
        <h2
          className={`text-2xl font-bold tracking-tight sm:text-3xl ${
            dark ? 'text-zinc-50' : 'text-zinc-950'
          }`}
        >
          Browse by Event Category
        </h2>
        <Link
          to="/events"
          className="text-sm font-semibold text-rose-500 transition-colors duration-150 hover:text-rose-400"
        >
          Explore all events →
        </Link>
      </div>

      <CategoryCarousel
        categories={merged.map((cat) => {
          const matchedFromApi = categories.find(
            (c) =>
              (c.slug || '').toLowerCase() === cat.slug.toLowerCase() ||
              c.name.toLowerCase() === cat.name.toLowerCase(),
          )
          return {
            ...cat,
            slug: matchedFromApi?.slug || cat.slug,
          }
        })}
        events={events}
        dark={dark}
      />
    </motion.section>
  )
}
