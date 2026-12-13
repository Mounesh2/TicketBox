import { Laugh, Monitor, Music, Sparkles, Trophy } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { A11y, Autoplay, FreeMode, Keyboard, Navigation } from 'swiper/modules'
import { Swiper, SwiperSlide } from 'swiper/react'
import 'swiper/css'
import 'swiper/css/free-mode'

import { getCategoryTheme } from '../../utils/categoryVisuals'
import { CarouselArrowButton, prefersReducedMotion } from './carouselUtils'

function CategoryIcon({ slug }) {
  const key = (slug || '').toLowerCase()
  if (key.includes('music') || key.includes('fest')) {
    return <Music size={16} strokeWidth={1.75} aria-hidden="true" />
  }
  if (key.includes('tech') || key.includes('busin')) {
    return <Monitor size={16} strokeWidth={1.75} aria-hidden="true" />
  }
  if (key.includes('sport')) {
    return <Trophy size={16} strokeWidth={1.75} aria-hidden="true" />
  }
  if (key.includes('com') || key.includes('cultur')) {
    return <Laugh size={16} strokeWidth={1.75} aria-hidden="true" />
  }
  return <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
}

export default function CategoryCarousel({ categories = [], events = [], dark = false }) {
  const swiperRef = useRef(null)
  const [reducedMotion] = useState(() => prefersReducedMotion())

  return (
    <div
      aria-roledescription="carousel"
      aria-label="Event Categories Carousel"
      className="relative"
    >
      <div className="mb-4 flex justify-end gap-2">
        <CarouselArrowButton
          direction="prev"
          label="Previous category slide"
          onClick={() => swiperRef.current?.slidePrev()}
          className={dark ? '' : '!border-zinc-300 !bg-white !text-zinc-900 hover:!bg-zinc-100'}
        />
        <CarouselArrowButton
          direction="next"
          label="Next category slide"
          onClick={() => swiperRef.current?.slideNext()}
          className={dark ? '' : '!border-zinc-300 !bg-white !text-zinc-900 hover:!bg-zinc-100'}
        />
      </div>

      <Swiper
        modules={[Autoplay, FreeMode, Navigation, Keyboard, A11y]}
        freeMode={{ enabled: true, sticky: false }}
        grabCursor
        rewind
        speed={550}
        keyboard={{ enabled: true }}
        autoplay={
          reducedMotion || categories.length <= 1
            ? false
            : {
                delay: 3200,
                disableOnInteraction: false,
                pauseOnMouseEnter: true,
              }
        }
        spaceBetween={12}
        slidesPerView={2.15}
        breakpoints={{
          480: { slidesPerView: 2.6, spaceBetween: 14 },
          640: { slidesPerView: 3.5, spaceBetween: 16 },
          768: { slidesPerView: 4.5, spaceBetween: 16 },
          1024: { slidesPerView: 6, spaceBetween: 16 },
        }}
        onSwiper={(swiper) => {
          swiperRef.current = swiper
        }}
        className="overflow-hidden"
      >
        {categories.map((cat) => {
          const theme = getCategoryTheme(cat.slug)
          const count = events.filter(
            (ev) =>
              (ev.category_slug || '').toLowerCase() === cat.slug.toLowerCase() ||
              (ev.category_name || '').toLowerCase() === cat.name.toLowerCase(),
          ).length

          return (
            <SwiperSlide key={cat.slug}>
              <Link
                to={`/events?category=${encodeURIComponent(cat.slug)}`}
                aria-label={cat.name}
                className="group relative flex h-36 flex-col justify-between overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 p-3.5 transition-colors duration-200 ease-out hover:border-zinc-700 sm:h-44 sm:p-4"
              >
                <img
                  src={theme.image}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover opacity-55 transition duration-200 ease-out group-hover:scale-105 group-hover:opacity-65"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-zinc-950/20" />

                <span className="relative z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900/90 text-rose-500">
                  <CategoryIcon slug={cat.slug} />
                </span>

                <div className="relative z-10 min-w-0">
                  <span className="block truncate text-base font-bold tracking-tight text-zinc-50 sm:text-lg">
                    {cat.name}
                  </span>
                  <span className="text-xs font-medium tabular-nums text-zinc-400">
                    {count > 0 ? `${count} upcoming` : 'View events →'}
                  </span>
                </div>
              </Link>
            </SwiperSlide>
          )
        })}
      </Swiper>
    </div>
  )
}
