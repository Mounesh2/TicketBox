import { motion } from 'framer-motion'
import { useState } from 'react'
import { prefersReducedMotion } from './carousels/carouselUtils'

const PILLARS = [
  {
    title: 'Easy Booking',
    description:
      'Pick general passes or interactive auditorium & concert seats in seconds with a 10-minute protected hold.',
  },
  {
    title: 'Secure Payments',
    description:
      'Verified Razorpay checkout with server-calculated totals and HMAC signature verification on every order.',
  },
  {
    title: 'Instant QR Tickets',
    description:
      'Receive tamper-proof QR tokens and downloadable PDF passes immediately after payment confirmation.',
  },
  {
    title: 'Simple Cancellation & Refunds',
    description:
      'Cancel pending reservations anytime before payment, with clear organizer refund & status tracking.',
  },
]

export default function WhyTicketBox() {
  const [reducedMotion] = useState(() => prefersReducedMotion())
  const canAnimateInView = !reducedMotion && typeof IntersectionObserver !== 'undefined'

  return (
    <section className="relative border-t border-zinc-800 bg-zinc-950 py-16 text-zinc-50 sm:py-20">
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={canAnimateInView ? { opacity: 0, y: 14 } : false}
          whileInView={canAnimateInView ? { opacity: 1, y: 0 } : undefined}
          viewport={canAnimateInView ? { once: true, amount: 0.15 } : undefined}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="flex flex-col justify-between gap-4 border-b border-zinc-800 pb-8 md:flex-row md:items-end"
        >
          <h2 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
            Why Choose TicketBox?
          </h2>
          <p className="max-w-xl text-sm text-zinc-400 sm:text-base">
            Reliable real-time seat inventory, trusted Razorpay checkout, and instant cryptographic QR
            entry passes across every venue.
          </p>
        </motion.div>

        <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((item, idx) => (
            <motion.div
              key={item.title}
              initial={canAnimateInView ? { opacity: 0, y: 16 } : false}
              whileInView={canAnimateInView ? { opacity: 1, y: 0 } : undefined}
              viewport={canAnimateInView ? { once: true, amount: 0.15 } : undefined}
              transition={{ duration: 0.26, delay: idx * 0.08, ease: 'easeOut' }}
              className="border-l-2 border-zinc-800 pl-5 transition-colors duration-200 hover:border-rose-600"
            >
              <span className="text-xs font-bold tabular-nums text-rose-500">0{idx + 1}</span>
              <h3 className="mt-2 text-lg font-bold tracking-tight text-zinc-50">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.description}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
