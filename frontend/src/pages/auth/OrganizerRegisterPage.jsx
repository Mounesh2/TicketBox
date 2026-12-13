import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { extractApiError } from '../../api/client'
import TicketBoxLogo from '../../components/TicketBoxLogo'
import ErrorAlert from '../../components/ErrorAlert'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function OrganizerRegisterPage() {
  const { registerOrganizer } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [formData, setFormData] = useState({
    full_name: '',
    organization_name: '',
    email: '',
    phone_number: '',
    website: '',
    description: '',
    password: '',
    password_confirm: '',
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const validate = () => {
    const nextErrors = {}
    if (!formData.full_name.trim()) {
      nextErrors.full_name = 'Contact person name is required.'
    }
    if (!formData.organization_name.trim()) {
      nextErrors.organization_name = 'Organization name is required.'
    }
    if (!formData.email.trim()) {
      nextErrors.email = 'Work email is required.'
    } else if (!EMAIL_REGEX.test(formData.email.trim())) {
      nextErrors.email = 'Enter a valid email address.'
    }
    if (!formData.password) {
      nextErrors.password = 'Password is required.'
    } else if (formData.password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.'
    }
    if (formData.password_confirm !== formData.password) {
      nextErrors.password_confirm = 'Passwords do not match.'
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleChange = (field) => (e) => {
    setFormData((prev) => ({ ...prev, [field]: e.target.value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setServerError('')
    if (!validate()) return

    setSubmitting(true)
    try {
      await registerOrganizer({
        full_name: formData.full_name.trim(),
        organization_name: formData.organization_name.trim(),
        email: formData.email.trim(),
        phone_number: formData.phone_number.trim(),
        website: formData.website.trim(),
        description: formData.description.trim(),
        password: formData.password,
        password_confirm: formData.password_confirm,
      })
      showToast({
        title: 'Organizer account created',
        message: 'Welcome to TicketBox Studio! Your organization verification is pending review.',
        variant: 'success',
      })
      navigate('/organizer/dashboard', { replace: true })
    } catch (err) {
      setServerError(extractApiError(err, 'Organizer registration failed. Please review your details.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col justify-center px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mb-3 flex justify-center">
            <TicketBoxLogo />
          </div>
          <span className="inline-block rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-200">
            Organizer Onboarding
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-50">
            Create an Organizer Account
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Host live concerts, conferences, and festivals with built-in Razorpay checkout and QR check-in
          </p>
        </div>

        <ErrorAlert message={serverError} />

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="org-full-name" className="block text-sm font-semibold text-zinc-200">
                Contact Name
              </label>
              <input
                id="org-full-name"
                type="text"
                placeholder="Aarav Mehta"
                value={formData.full_name}
                onChange={handleChange('full_name')}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
              />
              {errors.full_name && (
                <p className="mt-1 text-xs font-medium text-rose-500">{errors.full_name}</p>
              )}
            </div>

            <div>
              <label htmlFor="org-name" className="block text-sm font-semibold text-zinc-200">
                Organization / Brand Name
              </label>
              <input
                id="org-name"
                type="text"
                placeholder="Horizon Live Co"
                value={formData.organization_name}
                onChange={handleChange('organization_name')}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
              />
              {errors.organization_name && (
                <p className="mt-1 text-xs font-medium text-rose-500">{errors.organization_name}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="org-email" className="block text-sm font-semibold text-zinc-200">
                Work Email
              </label>
              <input
                id="org-email"
                type="email"
                placeholder="events@horizonlive.in"
                value={formData.email}
                onChange={handleChange('email')}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
              />
              {errors.email && (
                <p className="mt-1 text-xs font-medium text-rose-500">{errors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="org-phone" className="block text-sm font-semibold text-zinc-200">
                Support Phone (optional)
              </label>
              <input
                id="org-phone"
                type="tel"
                placeholder="+91 9876543210"
                value={formData.phone_number}
                onChange={handleChange('phone_number')}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="org-website" className="block text-sm font-semibold text-zinc-200">
              Website (optional)
            </label>
            <input
              id="org-website"
              type="url"
              placeholder="https://horizonlive.in"
              value={formData.website}
              onChange={handleChange('website')}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="org-description" className="block text-sm font-semibold text-zinc-200">
              About Your Events (optional)
            </label>
            <textarea
              id="org-description"
              rows={2}
              placeholder="Tell attendees about the shows and experiences you produce..."
              value={formData.description}
              onChange={handleChange('description')}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="org-password" className="block text-sm font-semibold text-zinc-200">
                Password
              </label>
              <input
                id="org-password"
                type="password"
                placeholder="At least 8 characters"
                value={formData.password}
                onChange={handleChange('password')}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
              />
              {errors.password && (
                <p className="mt-1 text-xs font-medium text-rose-500">{errors.password}</p>
              )}
            </div>

            <div>
              <label htmlFor="org-password-confirm" className="block text-sm font-semibold text-zinc-200">
                Confirm Password
              </label>
              <input
                id="org-password-confirm"
                type="password"
                placeholder="Repeat password"
                value={formData.password_confirm}
                onChange={handleChange('password_confirm')}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
              />
              {errors.password_confirm && (
                <p className="mt-1 text-xs font-medium text-rose-500">{errors.password_confirm}</p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] w-full rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-rose-500 disabled:opacity-60"
          >
            {submitting ? 'Creating Organizer Account...' : 'Register as Organizer'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-zinc-400">
          Already have an organizer account?{' '}
          <Link to="/organizer/login" className="font-semibold text-rose-500 hover:underline">
            Organizer Sign In
          </Link>
        </p>
      </div>
    </div>
  )
}
