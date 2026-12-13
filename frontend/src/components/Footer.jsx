import { QrCode } from 'lucide-react'
import { Link } from 'react-router-dom'
import TicketBoxLogo from './TicketBoxLogo'

function SocialIcons() {
  return (
    <div className="mt-4 flex items-center gap-3.5 text-neutral-300">
      <a
        href="#social-facebook"
        aria-label="TicketBox on Facebook"
        onClick={(e) => e.preventDefault()}
        className="transition hover:text-white"
      >
        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M22 12.07C22 6.5 17.52 2 12 2S2 6.5 2 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.03H7.9v-2.9h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.1 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.44 2.9h-2.34V22c4.78-.75 8.43-4.91 8.43-9.93z" />
        </svg>
      </a>
      <a
        href="#social-instagram"
        aria-label="TicketBox on Instagram"
        onClick={(e) => e.preventDefault()}
        className="transition hover:text-white"
      >
        <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      </a>
      <a
        href="#social-x"
        aria-label="TicketBox on X"
        onClick={(e) => e.preventDefault()}
        className="transition hover:text-white"
      >
        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18.244 2H21l-6.56 7.5L22 22h-6.06l-4.74-6.2L5.77 22H3l7.02-8.02L2.8 2h6.21l4.29 5.67L18.24 2zm-1.06 18h1.53L7.97 3.9H6.33L17.18 20z" />
        </svg>
      </a>
      <a
        href="#social-youtube"
        aria-label="TicketBox on YouTube"
        onClick={(e) => e.preventDefault()}
        className="transition hover:text-white"
      >
        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M23.5 6.2a3.01 3.01 0 00-2.12-2.13C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.57A3.01 3.01 0 00.5 6.2 31.2 31.2 0 000 12a31.2 31.2 0 00.5 5.8 3.01 3.01 0 002.12 2.13c1.88.57 9.38.57 9.38.57s7.5 0 9.38-.57a3.01 3.01 0 002.12-2.13A31.2 31.2 0 0024 12a31.2 31.2 0 00-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
        </svg>
      </a>
    </div>
  )
}

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-zinc-800 bg-zinc-950 text-zinc-400">
      <div className="mx-auto max-w-7xl px-4 pb-8 pt-10 sm:px-8 sm:pt-12 lg:px-10">
        {/* Top Multi-Column Directory */}
        <div className="grid grid-cols-1 gap-10 border-b border-zinc-800 pb-12 sm:grid-cols-2 lg:grid-cols-12">
          {/* Brand + Socials */}
          <div className="lg:col-span-2">
            <Link to="/" className="inline-flex items-center">
              <TicketBoxLogo />
            </Link>
            <SocialIcons />
          </div>

          {/* Categories / Explore */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-wide text-white">Explore Events</h3>
            <ul className="mt-4 space-y-2.5 text-xs">
              <li>
                <Link to="/events" className="transition hover:text-white">
                  All Live Events
                </Link>
              </li>
              <li>
                <Link to="/search?search=Concert" className="transition hover:text-white">
                  Concerts &amp; Music
                </Link>
              </li>
              <li>
                <Link to="/search?search=Theatre" className="transition hover:text-white">
                  Theatre &amp; Shows
                </Link>
              </li>
              <li>
                <Link to="/search?search=Tech" className="transition hover:text-white">
                  Tech &amp; Conferences
                </Link>
              </li>
              <li>
                <Link to="/search?search=Comedy" className="transition hover:text-white">
                  Comedy Specials
                </Link>
              </li>
              <li>
                <Link to="/search?search=Sports" className="transition hover:text-white">
                  Stadium &amp; Sports
                </Link>
              </li>
            </ul>
          </div>

          {/* Help & Company */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-wide text-white">Help</h3>
            <ul className="mt-4 space-y-2.5 text-xs">
              <li>
                <Link to="/about" className="transition hover:text-white">
                  About
                </Link>
              </li>
              <li>
                <Link to="/contact" className="transition hover:text-white">
                  Contact
                </Link>
              </li>
              <li>
                <Link to="/about#faqs" className="transition hover:text-white">
                  FAQs
                </Link>
              </li>
              <li>
                <Link to="/customer/dashboard/bookings" className="transition hover:text-white">
                  My Bookings &amp; Passes
                </Link>
              </li>
              <li>
                <Link to="/customer/login" className="transition hover:text-white">
                  Customer Login
                </Link>
              </li>
              <li>
                <Link to="/register" className="transition hover:text-white">
                  Create Account
                </Link>
              </li>
            </ul>
          </div>

          {/* Partner & Operations Portals */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-wide text-white">Quick Links</h3>
            <ul className="mt-4 space-y-2.5 text-xs">
              <li>
                <Link to="/organizer/login" className="transition hover:text-white">
                  Organizer Portal
                </Link>
              </li>
              <li>
                <Link to="/staff/login" className="transition hover:text-white">
                  Check-in Staff
                </Link>
              </li>
              <li>
                <Link to="/admin/login" className="transition hover:text-white">
                  Admin Portal
                </Link>
              </li>
              <li>
                <Link to="/organizer/login" className="transition hover:text-white">
                  List Your Events
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Account Links */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-wide text-white">Useful Links</h3>
            <ul className="mt-4 space-y-2.5 text-xs">
              <li>
                <Link to="/customer/dashboard" className="transition hover:text-white">
                  Customer Dashboard
                </Link>
              </li>
              <li>
                <Link to="/customer/dashboard/profile" className="transition hover:text-white">
                  My Profile
                </Link>
              </li>
              <li>
                <Link to="/events" className="transition hover:text-white">
                  Interactive Seat Maps
                </Link>
              </li>
              <li>
                <Link to="/about" className="transition hover:text-white">
                  QR Ticket Verification
                </Link>
              </li>
            </ul>
          </div>

          {/* Right QR Card */}
          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-wide text-white">Mobile Tickets</h3>
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-rose-500">
                <QrCode size={22} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="text-[11px] leading-snug">
                <div className="font-semibold text-zinc-50">Instant QR Passes</div>
                <div className="mt-1 text-zinc-400">Available on Web &amp; Mobile PDF</div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Legal Bar */}
        <div className="pt-6 text-xs text-neutral-500">
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <p className="text-neutral-400">© 2026 TicketBox. All rights reserved.</p>
            <div className="flex flex-wrap items-center gap-6 text-neutral-400">
              <Link to="/organizer/login" className="transition hover:text-white">
                Organizer Login
              </Link>
              <Link to="/admin/login" className="transition hover:text-white">
                Admin Login
              </Link>
              <Link to="/about#terms" className="transition hover:text-white">
                Terms and Conditions
              </Link>
              <Link to="/about#privacy" className="transition hover:text-white">
                Privacy Policy
              </Link>
            </div>
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-neutral-500">
            By accessing this page, you confirm that you have read, understood, and agreed to
            TicketBox Terms of Service, Cookie Policy, Privacy Policy, and Event Booking Guidelines.
          </p>
        </div>
      </div>
    </footer>
  )
}
