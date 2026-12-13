const STEPS = [
  {
    step: '01',
    title: 'Discover Live Events',
    description: 'Search concerts, comedy, sports, and conferences by city, date, or category.',
  },
  {
    step: '02',
    title: 'Choose Seats or Passes',
    description: 'Pick exact venue seats from live seat maps or select preferred ticket categories.',
  },
  {
    step: '03',
    title: 'Pay Safely via Razorpay',
    description: 'Server-verified Razorpay checkout holds your reservation securely for 10–15 minutes.',
  },
  {
    step: '04',
    title: 'Unlock Instant QR Passes',
    description: 'Download PDF passes and scan tamper-proof QR tickets right at the venue gate.',
  },
]

export default function HowItWorks() {
  return (
    <section className="border-t border-zinc-800 bg-zinc-950 py-16 text-zinc-50 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
            How It Works
          </h2>
          <p className="mt-2 text-sm text-zinc-400 sm:text-base">
            From discovering a show to walking through the gate, TicketBox keeps every step fast.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 min-[540px]:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 transition-colors duration-200 hover:border-zinc-700"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-800 text-xs font-bold tabular-nums text-rose-500">
                {item.step}
              </span>
              <h3 className="mt-4 text-lg font-bold tracking-tight text-zinc-50">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
