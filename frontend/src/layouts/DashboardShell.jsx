import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import ticketboxLogo from '../assets/ticketbox-logo.png'
import TicketBoxLogo from '../components/TicketBoxLogo'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

export default function DashboardShell({
  portalTitle,
  badgeClass = 'bg-slate-900 text-white',
  navItems = [],
  loginRedirect = '/customer/login',
  onRefresh,
  dark = false,
  children,
}) {
  const { user, logout } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const handleLogout = async () => {
    await logout()
    showToast({ title: 'Signed out', message: 'You have been logged out safely.', variant: 'info' })
    navigate(loginRedirect)
  }

  const linkClass = ({ isActive }) =>
    `flex items-center rounded-lg px-3.5 py-2.5 text-sm font-semibold transition ${
      isActive
        ? 'bg-rose-600 text-white'
        : dark
          ? 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-50'
          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
    }`

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="mb-6 flex items-center justify-between px-1">
          <Link to="/" className="flex items-center">
            {dark ? (
              <TicketBoxLogo />
            ) : (
              <img src={ticketboxLogo} alt="TicketBox" className="h-12 w-auto object-contain" />
            )}
          </Link>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className={`rounded-lg p-1 lg:hidden ${
              dark ? 'text-zinc-400 hover:bg-zinc-800' : 'text-slate-500 hover:bg-slate-100'
            }`}
          >
            ✕
          </button>
        </div>

        <div className="mb-5 px-1">
          <span className={`inline-block rounded-md px-2.5 py-1 text-xs font-semibold ${badgeClass}`}>
            {portalTitle}
          </span>
        </div>

        <nav aria-label={`${portalTitle} navigation`} className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={Boolean(item.end)}
              onClick={() => setSidebarOpen(false)}
              className={linkClass}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className={`space-y-2 border-t pt-4 ${dark ? 'border-zinc-800' : 'border-slate-200'}`}>
        <Link
          to="/"
          onClick={() => setSidebarOpen(false)}
          className={`block rounded-lg border px-3.5 py-2 text-center text-xs font-semibold transition ${
            dark
              ? 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50'
              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          View Public Website
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className={`w-full rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
            dark
              ? 'border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20'
              : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
          }`}
        >
          Logout
        </button>
      </div>
    </div>
  )

  return (
    <div className={`flex min-h-screen ${dark ? 'bg-zinc-950 text-zinc-50' : 'bg-slate-50'}`}>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden w-64 shrink-0 border-r lg:block ${
          dark ? 'border-zinc-800 bg-zinc-900' : 'border-slate-200 bg-white'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className={`relative z-10 w-64 shadow-xl ${dark ? 'bg-zinc-900' : 'bg-white'}`}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column with Independent Top Navbar */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={`sticky top-0 z-30 border-b backdrop-blur ${
            dark ? 'border-zinc-800 bg-zinc-950/95' : 'border-slate-200 bg-white/95'
          }`}
        >
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Open sidebar"
                onClick={() => setSidebarOpen(true)}
                className={`rounded-lg border p-2 lg:hidden ${
                  dark
                    ? 'border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              <span className={`text-sm font-bold sm:text-base ${dark ? 'text-zinc-50' : 'text-slate-900'}`}>
                {portalTitle}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    dark
                      ? 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Refresh Data
                </button>
              )}
              <div className="hidden text-right sm:block">
                <div className={`text-xs font-semibold ${dark ? 'text-zinc-100' : 'text-slate-900'}`}>
                  {user?.full_name}
                </div>
                <div className={`text-[11px] ${dark ? 'text-zinc-400' : 'text-slate-500'}`}>
                  {user?.email}
                </div>
              </div>
              <span className={`rounded-md px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}>
                {user?.is_check_in_staff && user?.role === 'CUSTOMER' ? 'STAFF' : user?.role}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
