import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { extractApiError } from '../api/client'
import TicketBoxLogo from '../components/TicketBoxLogo'
import ErrorAlert from '../components/ErrorAlert'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function RegisterPage() {
  const { register } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    phone_number: '',
    password: '',
    password_confirm: '',
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const validate = () => {
    const nextErrors = {}
    if (!formData.full_name.trim()) {
      nextErrors.full_name = 'Full name is required.'
    }
    if (!formData.email.trim()) {
      nextErrors.email = 'Email is required.'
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

  const handleSubmit = async (e) => {
    e.preventDefault()
    setServerError('')
    if (!validate()) return

    setSubmitting(true)
    try {
      const data = await register({
        full_name: formData.full_name.trim(),
        email: formData.email.trim(),
        phone_number: formData.phone_number.trim(),
        password: formData.password,
        password_confirm: formData.password_confirm,
      })
      showToast({
        title: 'Account created',
        message: `Welcome to TicketBox, ${data.user.full_name}!`,
        variant: 'success',
      })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      const message = extractApiError(err, 'Registration failed. Please check your details.')
      setServerError(message)
      showToast({ title: 'Registration error', message, variant: 'danger' })
    } finally {
      setSubmitting(false)
    }
  }

  const updateField = (field) => (e) =>
    setFormData((prev) => ({ ...prev, [field]: e.target.value }))

  const inputClass = (hasError) =>
    `mt-1.5 min-h-[44px] w-full rounded-lg border bg-zinc-950 px-3.5 py-2.5 text-base text-zinc-50 placeholder:text-zinc-500 transition-colors focus:outline-none sm:text-sm ${
      hasError ? 'border-rose-500 focus:border-rose-500' : 'border-zinc-800 focus:border-zinc-600'
    }`

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mb-3 flex justify-center">
            <TicketBoxLogo />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-50">
            Create your TicketBox account
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Join thousands of attendees discovering live events
          </p>
        </div>

        <ErrorAlert message={serverError} />

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="reg-full-name" className="block text-sm font-semibold text-zinc-200">
              Full name
            </label>
            <input
              id="reg-full-name"
              type="text"
              placeholder="Aarav Sharma"
              value={formData.full_name}
              onChange={updateField('full_name')}
              className={inputClass(errors.full_name)}
            />
            {errors.full_name && (
              <p className="mt-1 text-xs font-medium text-rose-500">{errors.full_name}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-sm font-semibold text-zinc-200">
              Email address
            </label>
            <input
              id="reg-email"
              type="email"
              placeholder="aarav@example.com"
              value={formData.email}
              onChange={updateField('email')}
              className={inputClass(errors.email)}
            />
            {errors.email && (
              <p className="mt-1 text-xs font-medium text-rose-500">{errors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-phone" className="block text-sm font-semibold text-zinc-200">
              Phone number <span className="font-normal text-zinc-500">(optional)</span>
            </label>
            <input
              id="reg-phone"
              type="tel"
              placeholder="+91 98765 43210"
              value={formData.phone_number}
              onChange={updateField('phone_number')}
              className={inputClass(false)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-password" className="block text-sm font-semibold text-zinc-200">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                placeholder="Min 8 characters"
                value={formData.password}
                onChange={updateField('password')}
                className={inputClass(errors.password)}
              />
              {errors.password && (
                <p className="mt-1 text-xs font-medium text-rose-500">{errors.password}</p>
              )}
            </div>
            <div>
              <label
                htmlFor="reg-password-confirm"
                className="block text-sm font-semibold text-zinc-200"
              >
                Confirm password
              </label>
              <input
                id="reg-password-confirm"
                type="password"
                placeholder="Re-enter password"
                value={formData.password_confirm}
                onChange={updateField('password_confirm')}
                className={inputClass(errors.password_confirm)}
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
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-zinc-400">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-rose-500 hover:text-rose-400">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
