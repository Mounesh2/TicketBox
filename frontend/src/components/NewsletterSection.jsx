import { useState } from 'react'
import { extractApiError } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { useToast } from '../context/ToastContext'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function NewsletterSection() {
  const { showToast } = useToast()
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setStatusMessage('')
    setErrorMessage('')

    const trimmed = email.trim()
    if (!trimmed || !EMAIL_REGEX.test(trimmed)) {
      setErrorMessage('Please enter a valid email address.')
      return
    }

    setSubmitting(true)
    try {
      const data = await eventsApi.subscribeNewsletter(trimmed)
      setEmail('')
      setStatusMessage(data.message || 'Subscribed to TicketBox event alerts.')
      showToast({
        title: 'Subscribed',
        message: 'You are now subscribed to TicketBox event alerts.',
        variant: 'success',
      })
    } catch (err) {
      const msg = extractApiError(err, 'Unable to subscribe right now.')
      setErrorMessage(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="border-t border-zinc-800 bg-zinc-950 py-14 text-zinc-50 sm:py-16">
      <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
          Never Miss a Show in Your City
        </h2>
        <p className="mt-2 text-sm text-zinc-400 sm:text-base">
          Get curated weekend agendas, early-bird ticket drops, and headliner alerts from TicketBox.
        </p>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="mx-auto mt-6 flex max-w-xl flex-col gap-3 sm:flex-row"
        >
          <label htmlFor="newsletter-email" className="sr-only">
            Newsletter email address
          </label>
          <input
            id="newsletter-email"
            type="email"
            placeholder="Enter your email address..."
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-[44px] flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-3 text-base text-zinc-50 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] rounded-lg bg-rose-600 px-6 py-3 text-sm font-semibold text-white transition-colors duration-200 ease-out hover:bg-rose-500 disabled:opacity-60"
          >
            {submitting ? 'Subscribing...' : 'Subscribe'}
          </button>
        </form>

        {errorMessage && (
          <p className="mt-3 text-xs font-semibold text-rose-400">{errorMessage}</p>
        )}
        {statusMessage && (
          <p className="mt-3 text-xs font-semibold text-emerald-400">{statusMessage}</p>
        )}
      </div>
    </section>
  )
}
