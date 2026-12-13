import { ArrowRight, ChevronDown, Menu, Search, User, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import TicketBoxLogo from './TicketBoxLogo'

const NAV_CATEGORY_ITEMS = [
  { name: 'Music', slug: 'music' },
  { name: 'Technology', slug: 'technology' },
  { name: 'Comedy', slug: 'comedy' },
  { name: 'Sports', slug: 'sports' },
  { name: 'Workshops', slug: 'workshops' },
  { name: 'Festivals', slug: 'festivals' },
  { name: 'Cultural', slug: 'cultural' },
  { name: 'Business', slug: 'business' },
]

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const mobileSearchInputRef = useRef(null)
  const [query, setQuery] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  const isHomeOverlay = location.pathname === '/'

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onScroll = () => {
      setScrolled((window.scrollY || 0) > 16)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const handleMobileSearch = (e) => {
    e.preventDefault()
    const trimmed = query.trim()
    setMobileOpen(false)
    navigate(trimmed ? `/search?search=${encodeURIComponent(trimmed)}` : '/search')
  }

  const handleOpenMobileSearch = () => {
    setMobileOpen(true)
    window.setTimeout(() => {
      mobileSearchInputRef.current?.focus()
    }, 30)
  }

  const handleLogout = async () => {
    setMenuOpen(false)
    setMobileOpen(false)
    await logout()
    showToast({ title: 'Signed out', message: 'You have been logged out safely.', variant: 'info' })
    navigate('/')
  }

  const getDashboardPath = () => {
    if (user?.role === 'ADMIN') return '/admin/dashboard'
    if (user?.role === 'ORGANIZER') return '/organizer/dashboard'
    if (user?.is_check_in_staff) return '/staff/dashboard'
    return '/customer/dashboard'
  }

  const navLinkClass = ({ isActive }) =>
    `min-h-[44px] flex items-center rounded-lg px-3.5 py-2 text-sm font-medium transition-colors duration-200 ease-out md:min-h-0 md:py-1.5 ${
      isActive
        ? 'bg-zinc-800/90 text-zinc-50 border-b-2 border-rose-600'
        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-50'
    }`

  return (
    <header
      data-testid="public-navbar-header"
      className={`${
        isHomeOverlay ? 'fixed inset-x-0 top-0 pointer-events-none' : 'sticky top-0 bg-zinc-950/95'
      } z-50 px-2.5 py-2 transition-colors duration-200 sm:px-6 sm:py-2.5 lg:px-8`}
    >
      <div className="pointer-events-auto mx-auto max-w-7xl rounded-xl border border-zinc-800">
        <nav
          data-testid="glass-navbar"
          data-scrolled={scrolled ? 'true' : 'false'}
          style={{ backdropFilter: scrolled ? 'blur(20px)' : 'blur(16px)' }}
          className={`rounded-xl px-3 transition-colors duration-200 sm:px-5 ${
            scrolled ? 'bg-zinc-950/95' : 'bg-zinc-950/80'
          }`}
        >
          <div className="flex h-14 items-center justify-between gap-4 sm:h-16">
            {/* Left Transparent Inline SVG Brand Logo */}
            <Link to="/" className="flex min-h-[44px] shrink-0 items-center">
              <TicketBoxLogo />
            </Link>

            {/* Centered Navigation Links */}
            <div className="hidden flex-1 items-center justify-center gap-1 md:flex">
              <NavLink to="/" end className={navLinkClass}>
                Home
              </NavLink>
              <NavLink to="/events" className={navLinkClass}>
                Explore Events
              </NavLink>

              <div className="relative">
                <button
                  type="button"
                  aria-expanded={categoriesOpen}
                  onClick={() => setCategoriesOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors duration-200 ease-out ${
                    categoriesOpen
                      ? 'bg-zinc-800 text-zinc-50'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-50'
                  }`}
                >
                  <span>Categories</span>
                  <ChevronDown size={16} strokeWidth={1.75} className="opacity-80" aria-hidden="true" />
                </button>
                {categoriesOpen && (
                  <div className="absolute left-0 mt-2.5 grid w-64 grid-cols-2 gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-2 shadow-xl">
                    {NAV_CATEGORY_ITEMS.map((cat) => (
                      <Link
                        key={cat.slug}
                        to={`/events?category=${encodeURIComponent(cat.slug)}`}
                        onClick={() => setCategoriesOpen(false)}
                        className="rounded-lg px-3 py-2 text-xs font-medium text-zinc-300 transition-colors duration-150 hover:bg-zinc-800 hover:text-zinc-50"
                      >
                        {cat.name}
                      </Link>
                    ))}
                    <Link
                      to="/#categories"
                      onClick={() => setCategoriesOpen(false)}
                      className="col-span-2 mt-1 flex items-center justify-center gap-1 border-t border-zinc-800 px-3 py-2 text-xs font-semibold text-rose-500 transition-colors duration-150 hover:bg-zinc-800 hover:text-rose-400"
                    >
                      <span>Browse All Categories</span>
                      <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </div>

              {(!isAuthenticated || user?.role === 'CUSTOMER') && (
                <NavLink to="/customer/dashboard/bookings" className={navLinkClass}>
                  My Bookings
                </NavLink>
              )}
            </div>

            {/* Right Auth / Profile Controls */}
            <div className="hidden shrink-0 items-center gap-2 md:flex">
              {isAuthenticated ? (
                <>
                  <NavLink to={getDashboardPath()} className={navLinkClass}>
                    Dashboard
                  </NavLink>
                  <div className="relative">
                    <button
                      type="button"
                      aria-expanded={menuOpen}
                      onClick={() => setMenuOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm font-medium text-zinc-50 transition-colors duration-150 hover:border-zinc-700 hover:bg-zinc-800"
                    >
                      <span>{user?.full_name || user?.email}</span>
                      <ChevronDown size={16} strokeWidth={1.75} className="text-zinc-400" aria-hidden="true" />
                    </button>
                    {menuOpen && (
                      <div className="absolute right-0 mt-2.5 w-48 rounded-xl border border-zinc-800 bg-zinc-900 py-1.5 shadow-xl">
                        <Link
                          to={getDashboardPath()}
                          onClick={() => setMenuOpen(false)}
                          className="block px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50"
                        >
                          My Dashboard
                        </Link>
                        {user?.role === 'CUSTOMER' && (
                          <>
                            <Link
                              to="/customer/dashboard/profile"
                              onClick={() => setMenuOpen(false)}
                              className="block px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50"
                            >
                              My Profile
                            </Link>
                            <Link
                              to="/customer/dashboard/bookings"
                              onClick={() => setMenuOpen(false)}
                              className="block px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50"
                            >
                              Booking History
                            </Link>
                          </>
                        )}
                        <hr className="my-1 border-zinc-800" />
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="block w-full px-4 py-2 text-left text-sm font-medium text-rose-500 hover:bg-zinc-800"
                        >
                          Logout
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <NavLink to="/customer/login" className={navLinkClass}>
                    Login
                  </NavLink>
                  <Link
                    to="/register"
                    className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors duration-200 ease-out hover:bg-rose-500"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>

            {/* Mobile Action Bar: Search Icon, Login/Profile Icon, and 44px Hamburger */}
            <div className="flex items-center gap-1.5 md:hidden">
              <button
                type="button"
                onClick={handleOpenMobileSearch}
                aria-label="Open mobile search"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-200 transition-colors duration-150 hover:bg-zinc-800"
              >
                <Search size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>

              <Link
                to={isAuthenticated ? getDashboardPath() : '/customer/login'}
                aria-label={isAuthenticated ? 'Account dashboard' : 'Account login'}
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-200 transition-colors duration-150 hover:bg-zinc-800"
              >
                <User size={18} strokeWidth={1.75} aria-hidden="true" />
              </Link>

              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label="Toggle navigation"
                aria-expanded={mobileOpen}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-200 transition-colors duration-150 hover:bg-zinc-800"
              >
                {mobileOpen ? (
                  <X size={18} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileOpen && (
            <div
              data-testid="mobile-nav-drawer"
              className="tbx-enter max-h-[80vh] overflow-y-auto border-t border-zinc-800 py-4 md:hidden"
            >
              <form role="search" onSubmit={handleMobileSearch} className="mb-4 flex gap-2">
                <input
                  ref={mobileSearchInputRef}
                  type="search"
                  aria-label="Mobile search events"
                  placeholder="Search events, artists..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-base text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none sm:text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[44px] shrink-0 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-500"
                >
                  Go
                </button>
              </form>

              <div className="flex flex-col gap-1">
                <NavLink to="/" end onClick={() => setMobileOpen(false)} className={navLinkClass}>
                  Home
                </NavLink>
                <NavLink to="/events" onClick={() => setMobileOpen(false)} className={navLinkClass}>
                  Explore Events
                </NavLink>
                <Link
                  to="/#categories"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center rounded-lg px-3.5 py-2 text-sm font-medium text-zinc-400 hover:bg-zinc-900 hover:text-zinc-50"
                >
                  Categories
                </Link>
                {(!isAuthenticated || user?.role === 'CUSTOMER') && (
                  <NavLink
                    to="/customer/dashboard/bookings"
                    onClick={() => setMobileOpen(false)}
                    className={navLinkClass}
                  >
                    My Bookings
                  </NavLink>
                )}

                {isAuthenticated ? (
                  <>
                    <NavLink
                      to={getDashboardPath()}
                      onClick={() => setMobileOpen(false)}
                      className={navLinkClass}
                    >
                      Dashboard
                    </NavLink>
                    {user?.role === 'CUSTOMER' && (
                      <NavLink
                        to="/customer/dashboard/profile"
                        onClick={() => setMobileOpen(false)}
                        className={navLinkClass}
                      >
                        My Profile
                      </NavLink>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="mt-2 flex min-h-[44px] items-center rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-left text-sm font-semibold text-rose-500 hover:bg-zinc-800"
                    >
                      Logout
                    </button>
                  </>
                ) : (
                  <div className="mt-2 grid grid-cols-2 gap-2 border-t border-zinc-800 pt-3">
                    <Link
                      to="/customer/login"
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-800"
                    >
                      Login
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-[44px] items-center justify-center rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-500"
                    >
                      Register
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}
        </nav>
      </div>
    </header>
  )
}
