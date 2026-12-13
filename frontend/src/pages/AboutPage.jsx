import { Link } from 'react-router-dom'

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-8 text-zinc-50 sm:p-12">
        <span className="inline-block rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white">
          About TicketBox
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
          Fast, Fair &amp; Real-Time Event Ticketing
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
          TicketBox connects live audiences with concerts, auditoriums, theatres, stadiums, and
          conferences across India with interactive seat selection, secure Razorpay checkout, and
          tamper-proof QR entry passes.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50">
          <h2 className="text-lg font-bold tracking-tight text-zinc-50">Real-Time Seat Maps</h2>
          <p className="mt-2 text-sm text-zinc-400">
            Browse VIP, Premium, and Economy sections with live availability updates and 10-minute
            protected seat holds.
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50">
          <h2 className="text-lg font-bold tracking-tight text-zinc-50">Verified Organizers</h2>
          <p className="mt-2 text-sm text-zinc-400">
            Every listed event is reviewed and approved by TicketBox administrators before tickets
            go live to the public.
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50">
          <h2 className="text-lg font-bold tracking-tight text-zinc-50">Instant QR &amp; PDF Tickets</h2>
          <p className="mt-2 text-sm text-zinc-400">
            Download cryptographic QR PDF passes immediately after payment verification for fast
            gate check-in.
          </p>
        </div>
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50">
        <div>
          <h3 className="text-base font-bold tracking-tight text-zinc-50">Ready to explore live shows?</h3>
          <p className="text-sm text-zinc-400">Discover upcoming events near your city.</p>
        </div>
        <div className="flex gap-3">
          <Link
            to="/events"
            className="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-rose-500"
          >
            Browse Events
          </Link>
          <Link
            to="/contact"
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-zinc-50"
          >
            Contact Us
          </Link>
        </div>
      </div>

      {/* FAQs Section */}
      <section
        id="faqs"
        className="mt-12 rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 sm:p-8"
      >
        <h2 className="text-xl font-bold tracking-tight text-zinc-50">Frequently Asked Questions</h2>
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <h3 className="text-sm font-bold text-zinc-50">How do I receive my tickets?</h3>
            <p className="mt-1 text-sm text-zinc-400">
              As soon as Razorpay verifies payment, your unique QR pass and downloadable PDF ticket
              appear under My Bookings &amp; Tickets.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold text-zinc-50">How long are selected seats held?</h3>
            <p className="mt-1 text-sm text-zinc-400">
              Selected seats and ticket inventory are locked temporarily for 10 minutes during
              checkout so another user cannot book your seats.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold text-zinc-50">Can I cancel a pending reservation?</h3>
            <p className="mt-1 text-sm text-zinc-400">
              Pending reservations can be cancelled before payment. Refunds for confirmed events follow
              the organizer policy shown on the event listing.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold text-zinc-50">Are event organizers verified?</h3>
            <p className="mt-1 text-sm text-zinc-400">
              Every organizer and submitted event is reviewed by TicketBox admins before becoming
              publicly visible.
            </p>
          </div>
        </div>
      </section>

      {/* Terms & Privacy Summary */}
      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        <section id="terms" className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50">
          <h2 className="text-base font-bold tracking-tight text-zinc-50">Terms and Conditions</h2>
          <p className="mt-2 text-sm text-zinc-400">
            All ticket prices are calculated transparently on TicketBox servers. Entry passes carry a
            single-use cryptographic QR code verified at venue check-in gates.
          </p>
        </section>
        <section id="privacy" className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50">
          <h2 className="text-base font-bold tracking-tight text-zinc-50">Privacy Policy</h2>
          <p className="mt-2 text-sm text-zinc-400">
            Personal profile data is stored solely for booking delivery and support. Ticket QR codes
            never embed sensitive personal data or payment secrets.
          </p>
        </section>
      </div>
    </div>
  )
}
