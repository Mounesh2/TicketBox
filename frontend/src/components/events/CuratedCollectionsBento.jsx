import { motion } from 'framer-motion'
import { ArrowUpRight, CalendarDays, Sparkles, Ticket } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import categoryComedyImg from '../../assets/category-comedy.jpg'
import categoryMusicImg from '../../assets/category-music.jpg'
import categoryTechImg from '../../assets/category-tech.jpg'
import { getThisWeekendRange } from '../../utils/quickFilters'
import { prefersReducedMotion } from '../carousels/carouselUtils'
import TiltCard from '../motion/TiltCard'

export default function CuratedCollectionsBento() {
  const [reducedMotion] = useState(() => prefersReducedMotion())
  const canAnimateInView = !reducedMotion && typeof IntersectionObserver !== 'undefined'

  const weekend = getThisWeekendRange()
  const weekendParams = new URLSearchParams({
    date_from: weekend.date_from,
    date_to: weekend.date_to,
  }).toString()

  const collections = [
    {
      id: 'weekend-gigs',
      title: 'Weekend Gigs',
      subtitle: 'Live concerts, comedy nights, and curated showcases happening this Saturday & Sunday.',
      to: `/events?${weekendParams}`,
      tag: 'Sat – Sun Lineup',
      image: categoryMusicImg,
      Icon: CalendarDays,
      spanClass: 'md:col-span-2 md:row-span-2 min-h-[260px] md:min-h-[340px]',
    },
    {
      id: 'under-999',
      title: 'Under ₹999',
      subtitle: 'High-energy live experiences and open mics without breaking the bank.',
      to: '/events?max_price_paise=99900',
      tag: 'Value Picks',
      image: categoryComedyImg,
      Icon: Ticket,
      spanClass: 'min-h-[160px]',
    },
    {
      id: 'vip-experiences',
      title: 'VIP Experiences',
      subtitle: 'Front-row theatre seating, backstage lounges, and flagship summit passes.',
      to: '/events?sort=price_desc',
      tag: 'Premium Access',
      image: categoryTechImg,
      Icon: Sparkles,
      spanClass: 'min-h-[160px]',
    },
  ]

  return (
    <section
      data-testid="curated-collections-bento"
      className="border-t border-zinc-800 bg-zinc-950 py-14 text-zinc-50"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800 pb-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
              Curated Collections
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Jump straight into weekend plans, budget-friendly passes, and VIP seating.
            </p>
          </div>
          <Link
            to="/events"
            className="text-xs font-semibold text-rose-500 transition-colors hover:text-rose-400"
          >
            View all events →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:grid-rows-2">
          {collections.map((item, idx) => {
            const Icon = item.Icon
            return (
              <motion.div
                key={item.id}
                initial={canAnimateInView ? { opacity: 0, y: 16 } : false}
                whileInView={canAnimateInView ? { opacity: 1, y: 0 } : undefined}
                viewport={canAnimateInView ? { once: true, amount: 0.15 } : undefined}
                transition={{ duration: 0.28, delay: idx * 0.08, ease: 'easeOut' }}
                className={item.spanClass}
              >
                <TiltCard className="h-full">
                  <Link
                    to={item.to}
                    className="group relative flex h-full flex-col justify-between overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 p-6 transition-colors duration-200 hover:border-zinc-700"
                  >
                    <img
                      src={item.image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/80 to-zinc-950/35" />

                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950/90 px-2.5 py-1 text-[11px] font-semibold text-zinc-200">
                        <Icon size={13} strokeWidth={1.75} className="text-rose-500" aria-hidden="true" />
                        <span className="tabular-nums">{item.tag}</span>
                      </span>
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950/90 text-zinc-300 transition-colors group-hover:border-rose-600 group-hover:bg-rose-600 group-hover:text-white">
                        <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
                      </span>
                    </div>

                    <div className="relative z-10 mt-8">
                      <h3 className="text-xl font-bold tracking-tight text-zinc-50 sm:text-2xl">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
                        {item.subtitle}
                      </p>
                    </div>
                  </Link>
                </TiltCard>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
