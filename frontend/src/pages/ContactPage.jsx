import { useState } from 'react'
import { useToast } from '../context/ToastContext'

const ZINC_INPUT_CLASS =
  'mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-50 placeholder:text-zinc-500 transition-colors focus:border-zinc-600 focus:outline-none'

export default function ContactPage() {
  const { showToast } = useToast()
  const [formData, setFormData] = useState({ name: '', email: '', subject: '', message: '' })
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!formData.name.trim() || !formData.email.trim() || !formData.message.trim()) {
      showToast({
        title: 'Incomplete form',
        message: 'Please fill in your name, email, and message.',
        variant: 'danger',
      })
      return
    }
    setSubmitted(true)
    setFormData({ name: '', email: '', subject: '', message: '' })
    showToast({
      title: 'Message received',
      message: 'Our TicketBox support team will respond shortly.',
      variant: 'success',
    })
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
        <div className="space-y-4 md:col-span-5">
          <h1 className="text-3xl font-bold tracking-tight text-zinc-50">Contact TicketBox</h1>
          <p className="text-sm leading-relaxed text-zinc-400">
            Need help with a booking, PDF ticket, refund inquiry, or hosting an event on TicketBox?
            Reach out to our team.
          </p>
          <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900 p-5 text-sm text-zinc-50">
            <div>
              <div className="text-xs font-medium text-zinc-500">Customer Support</div>
              <div className="font-semibold text-zinc-50">support@ticketbox.in</div>
            </div>
            <div>
              <div className="text-xs font-medium text-zinc-500">Organizer Desk</div>
              <div className="font-semibold text-zinc-50">organizers@ticketbox.in</div>
            </div>
            <div>
              <div className="text-xs font-medium text-zinc-500">Operating Hours</div>
              <div className="tabular-nums text-zinc-400">Mon – Sun · 9:00 AM – 9:00 PM IST</div>
            </div>
          </div>
        </div>

        <div className="md:col-span-7">
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 sm:p-8"
          >
            {submitted && (
              <div className="rounded-lg border border-emerald-800 bg-emerald-950/60 p-3 text-sm font-medium text-emerald-300">
                Thank you for contacting TicketBox! We have logged your inquiry.
              </div>
            )}
            <div>
              <label htmlFor="contact-name" className="block text-xs font-semibold text-zinc-300">
                Your Name
              </label>
              <input
                id="contact-name"
                type="text"
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Aarav Mehta"
                className={ZINC_INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="contact-email" className="block text-xs font-semibold text-zinc-300">
                Email Address
              </label>
              <input
                id="contact-email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="you@example.com"
                className={ZINC_INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="contact-subject" className="block text-xs font-semibold text-zinc-300">
                Subject
              </label>
              <input
                id="contact-subject"
                type="text"
                value={formData.subject}
                onChange={(e) => setFormData((prev) => ({ ...prev, subject: e.target.value }))}
                placeholder="Booking inquiry or event partnership"
                className={ZINC_INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="contact-message" className="block text-xs font-semibold text-zinc-300">
                Message
              </label>
              <textarea
                id="contact-message"
                rows={4}
                value={formData.message}
                onChange={(e) => setFormData((prev) => ({ ...prev, message: e.target.value }))}
                placeholder="How can we help?"
                className={ZINC_INPUT_CLASS}
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-rose-500"
            >
              Send Message
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
