const MARQUEE_ITEMS = ['CONCERTS', 'COMEDY', 'FESTIVALS', 'WORKSHOPS', 'SPORTS']

export default function KineticMarquee() {
  return (
    <section
      aria-label="Live experience categories"
      className="tbx-marquee-wrap relative overflow-hidden border-y border-zinc-800 bg-zinc-950 py-3"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-zinc-950 to-transparent sm:w-24"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-zinc-950 to-transparent sm:w-24"
      />

      <div className="tbx-marquee-track flex items-center gap-8 px-4 text-xs font-semibold uppercase tracking-[0.22em] text-zinc-400 sm:text-sm">
        {[0, 1].map((dupIndex) => (
          <div key={dupIndex} aria-hidden={dupIndex === 1} className="flex shrink-0 items-center gap-8">
            {MARQUEE_ITEMS.map((item) => (
              <span key={`${dupIndex}-${item}`} className="inline-flex items-center gap-8">
                <span className="transition-colors duration-150 hover:text-zinc-50">{item}</span>
                <span aria-hidden="true" className="inline-block h-1 w-1 rounded-full bg-rose-600" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
