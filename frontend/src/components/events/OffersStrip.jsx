import { AnimatePresence, motion } from 'framer-motion'
import { Check, Copy, Tag } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { prefersReducedMotion } from '../carousels/carouselUtils'

export default function OffersStrip({ offers = [] }) {
  const { showToast } = useToast()
  const [copiedCode, setCopiedCode] = useState('')
  const [reducedMotion] = useState(() => prefersReducedMotion())
  const canAnimateInView = !reducedMotion && typeof IntersectionObserver !== 'undefined'

  if (!Array.isArray(offers) || offers.length === 0) {
    return null
  }

  const handleCopy = async (code) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(code)
      }
      setCopiedCode(code)
      showToast({
        title: 'Promo code copied',
        message: `Use ${code} at ticket checkout.`,
        variant: 'success',
      })
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? '' : prev))
      }, 2000)
    } catch {
      showToast({
        title: 'Promo code ready',
        message: `Apply code ${code} at checkout.`,
        variant: 'info',
      })
    }
  }

  return (
    <section
      data-testid="offers-strip"
      className="border-t border-zinc-800 bg-zinc-950 py-12 text-zinc-50"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Tag size={18} strokeWidth={1.75} className="text-rose-500" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-bold tracking-tight text-zinc-50 sm:text-2xl">
                Deals &amp; Offers
              </h2>
              <p className="text-xs text-zinc-400">
                Copy an active offer code and apply it in your ticket drawer before checkout.
              </p>
            </div>
          </div>
        </div>

        <div className="tbx-no-scrollbar flex gap-4 overflow-x-auto pb-2">
          {offers.map((offer, idx) => {
            const isCopied = copiedCode === offer.code
            return (
              <motion.div
                key={offer.id || offer.code}
                initial={canAnimateInView ? { opacity: 0, y: 14 } : false}
                whileInView={canAnimateInView ? { opacity: 1, y: 0 } : undefined}
                viewport={canAnimateInView ? { once: true, amount: 0.15 } : undefined}
                transition={{ duration: 0.25, delay: idx * 0.07, ease: 'easeOut' }}
                className="relative flex min-w-[280px] max-w-[330px] shrink-0 flex-col justify-between overflow-hidden rounded-xl border border-dashed border-zinc-700 bg-zinc-900 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-rose-600 px-2.5 py-0.5 text-xs font-bold tabular-nums text-white">
                      {offer.discount_summary}
                    </span>
                    <span className="truncate text-[11px] font-medium text-zinc-400">
                      {offer.organizer_name || 'TicketBox Offer'}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-zinc-50">{offer.title}</h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                    {offer.description}
                  </p>
                </div>

                {/* Perforated Dashed Divider with Semicircular #09090B Stub Notches */}
                <div className="relative mt-4 border-t border-dashed border-zinc-700 pt-3">
                  <span
                    data-testid="coupon-notch-left"
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-[25px] -top-2.5 h-5 w-5 rounded-full border border-zinc-700 bg-[#09090B]"
                  />
                  <span
                    data-testid="coupon-notch-right"
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-[25px] -top-2.5 h-5 w-5 rounded-full border border-zinc-700 bg-[#09090B]"
                  />

                  <div className="flex items-center justify-between gap-2">
                    <code className="rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-zinc-100">
                      {offer.code}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy(offer.code)}
                      className={`inline-flex min-h-[34px] min-w-[104px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isCopied
                          ? 'border-emerald-500 bg-emerald-950/60 text-emerald-300'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-100 hover:border-rose-600 hover:bg-rose-600 hover:text-white'
                      }`}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {isCopied ? (
                          <motion.span
                            key="copied"
                            initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                            transition={{ duration: 0.15 }}
                            className="inline-flex items-center gap-1"
                          >
                            <span>Copied</span>
                            <Check size={13} strokeWidth={2.2} aria-hidden="true" />
                          </motion.span>
                        ) : (
                          <motion.span
                            key="copy"
                            initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                            transition={{ duration: 0.15 }}
                            className="inline-flex items-center gap-1.5"
                          >
                            <Copy size={13} strokeWidth={1.75} aria-hidden="true" />
                            <span>Copy Code</span>
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </button>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
