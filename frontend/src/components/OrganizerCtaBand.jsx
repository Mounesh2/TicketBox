import { Link } from 'react-router-dom'

export default function OrganizerCtaBand() {
  return (
    <section className="border-t border-zinc-800 bg-zinc-900 py-14 text-zinc-50 sm:py-16">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
            Host Your Next Event on TicketBox
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400 sm:text-base">
            Configure custom auditorium and concert seat maps, track live revenue analytics, export
            sales reports, and validate entry passes cleanly at multiple gates.
          </p>
        </div>

        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link
            to="/organizer/register"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-200 ease-out hover:bg-rose-500"
          >
            Become an Organizer →
          </Link>
          <Link
            to="/organizer/login"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-zinc-200 transition-colors duration-200 hover:border-zinc-600 hover:bg-zinc-800"
          >
            Organizer Sign In
          </Link>
        </div>
      </div>
    </section>
  )
}
