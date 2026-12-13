import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { extractApiError } from '../../api/client'
import TicketBoxLogo from '../../components/TicketBoxLogo'
import ErrorAlert from '../../components/ErrorAlert'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const PORTAL_META = {
  customer: {
    badge: 'Customer Portal',
    badgeClass: 'bg-rose-50 text-rose-700',
    title: 'Customer Sign In',
    subtitle: 'Access your bookings, seat reservations, and PDF tickets',
    defaultRedirect: '/customer/dashboard',
    showRegister: true,
  },
  organizer: {
    badge: 'Organizer Portal',
    badgeClass: 'bg-indigo-50 text-indigo-700',
    title: 'Organizer Sign In',
    subtitle: 'Manage your events, venue seat maps, ticket sales, and check-ins',
    defaultRedirect: '/organizer/dashboard',
    showRegister: false,
  },
  admin: {
    badge: 'Admin Portal',
    badgeClass: 'bg-slate-900 text-white',
    title: 'Admin Sign In',
    subtitle: 'Platform governance, event approvals, users, and financial analytics',
    defaultRedirect: '/admin/dashboard',
    showRegister: false,
  },
  staff: {
    badge: 'Check-In Staff Portal',
    badgeClass: 'bg-emerald-50 text-emerald-700',
    title: 'Gate Staff Sign In',
    subtitle: 'Scan QR passes and validate attendee entry at assigned venues',
    defaultRedirect: '/staff/dashboard',
    showRegister: false,
  },
}

export default function PortalLoginPage({ portal = 'customer' }) {
  const { login } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const meta = PORTAL_META[portal] || PORTAL_META.customer

  const rawFrom = location.state?.from
  const candidateFrom = rawFrom
    ? `${rawFrom.pathname || ''}${rawFrom.search || ''}`
    : meta.defaultRedirect
  const redirectTarget =
    candidateFrom.startsWith('/') && !candidateFrom.startsWith('//')
      ? candidateFrom
      : meta.defaultRedirect

  const [formData, setFormData] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const validate = () => {
    const nextErrors = {}
    if (!formData.email.trim()) {
      nextErrors.email = 'Email is required.'
    } else if (!EMAIL_REGEX.test(formData.email.trim())) {
      nextErrors.email = 'Enter a valid email address.'
    }
    if (!formData.password) {
      nextErrors.password = 'Password is required.'
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setServerError('')
    if (!validate()) return

    setSubmitting(true)
    try {
      const data = await login(
        {
          email: formData.email.trim(),
          password: formData.password,
        },
        portal,
      )
      showToast({
        title: 'Welcome back',
        message: `Signed in as ${data.user.full_name}`,
        variant: 'success',
      })
      navigate(redirectTarget, { replace: true })
    } catch (err) {
      const message = extractApiError(err, 'Invalid credentials or unauthorized for this portal.')
      setServerError(message)
      showToast({ title: 'Login failed', message, variant: 'danger' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mb-3 flex justify-center">
            <TicketBoxLogo />
          </div>
          <span className="inline-block rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-200">
            {meta.badge}
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-zinc-50">{meta.title}</h1>
          <p className="mt-1 text-sm text-zinc-400">{meta.subtitle}</p>
        </div>

        <ErrorAlert message={serverError} />

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor={`${portal}-email`} className="block text-sm font-semibold text-zinc-200">
              Email address
            </label>
            <input
              id={`${portal}-email`}
              type="email"
              placeholder="you@example.com"
              value={formData.email}
              onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
              className={`mt-1.5 min-h-[44px] w-full rounded-lg border bg-zinc-950 px-3.5 py-2.5 text-base text-zinc-50 placeholder:text-zinc-500 transition-colors focus:outline-none sm:text-sm ${
                errors.email ? 'border-rose-500 focus:border-rose-500' : 'border-zinc-800 focus:border-zinc-600'
              }`}
            />
            {errors.email && <p className="mt-1 text-xs font-medium text-rose-500">{errors.email}</p>}
          </div>

          <div>
            <label htmlFor={`${portal}-password`} className="block text-sm font-semibold text-zinc-200">
              Password
            </label>
            <input
              id={`${portal}-password`}
              type="password"
              placeholder="Enter your password"
              value={formData.password}
              onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
              className={`mt-1.5 min-h-[44px] w-full rounded-lg border bg-zinc-950 px-3.5 py-2.5 text-base text-zinc-50 placeholder:text-zinc-500 transition-colors focus:outline-none sm:text-sm ${
                errors.password ? 'border-rose-500 focus:border-rose-500' : 'border-zinc-800 focus:border-zinc-600'
              }`}
            />
            {errors.password && (
              <p className="mt-1 text-xs font-medium text-rose-500">{errors.password}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] w-full rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-rose-500 disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        {meta.showRegister && (
          <p className="mt-6 text-center text-sm text-zinc-400">
            New to TicketBox?{' '}
            <Link to="/register" className="font-semibold text-rose-500 hover:text-rose-400">
              Create an account
            </Link>
          </p>
        )}

        {portal === 'organizer' && (
          <p className="mt-6 text-center text-sm text-zinc-400">
            Want to host events on TicketBox?{' '}
            <Link to="/organizer/register" className="font-semibold text-rose-500 hover:text-rose-400">
              Register as Organizer
            </Link>
          </p>
        )}

        <div className="mt-6 border-t border-zinc-800 pt-4 text-center text-xs text-zinc-500">
          Other portals:{' '}
          <Link to="/customer/login" className="font-semibold text-zinc-300 hover:text-zinc-50">
            Customer
          </Link>{' '}
          ·{' '}
          <Link to="/organizer/login" className="font-semibold text-zinc-300 hover:text-zinc-50">
            Organizer
          </Link>{' '}
          ·{' '}
          <Link to="/staff/login" className="font-semibold text-zinc-300 hover:text-zinc-50">
            Staff
          </Link>{' '}
          ·{' '}
          <Link to="/admin/login" className="font-semibold text-rose-500 hover:text-rose-400">
            Admin
          </Link>
        </div>
      </div>
    </div>
  )
}
