import { Flame } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { extractApiError } from '../../api/client'
import { eventsApi } from '../../api/eventsApi'
import { useOptionalAuth } from '../../context/AuthContext'
import { useOptionalToast } from '../../context/ToastContext'

export default function HypeButton({
  event,
  variant = 'icon',
  onHypeChange,
  className = '',
}) {
  const auth = useOptionalAuth()
  const toast = useOptionalToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [busy, setBusy] = useState(false)
  const [override, setOverride] = useState(null)

  if (!event?.id) return null

  const hasOverride = override && override.eventId === event.id
  const isHyped = hasOverride ? override.isHyped : Boolean(event.is_hyped)
  const hypeCount = hasOverride ? override.hypeCount : Number(event.hype_count ?? 0)

  const handleClick = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (busy) return

    if (!auth?.isAuthenticated) {
      toast?.showToast?.({
        title: 'Sign in required',
        message: 'Sign in to join the hype for this event.',
        variant: 'info',
      })
      navigate('/customer/login', { state: { from: location } })
      return
    }

    setBusy(true)
    try {
      const data = await eventsApi.toggleHype(event.id)
      const nextState = {
        eventId: event.id,
        isHyped: Boolean(data.is_hyped),
        hypeCount: Number(data.hype_count ?? hypeCount),
      }
      setOverride(nextState)
      onHypeChange?.({ is_hyped: nextState.isHyped, hype_count: nextState.hypeCount })
    } catch (err) {
      toast?.showToast?.({
        title: 'Action failed',
        message: extractApiError(err, 'Could not update hype status.'),
        variant: 'danger',
      })
    } finally {
      setBusy(false)
    }
  }

  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        aria-pressed={isHyped}
        aria-label={isHyped ? `Remove hype for ${event.title}` : `Join the hype for ${event.title}`}
        data-testid={`hype-pill-${event.id}`}
        className={`inline-flex min-h-[38px] items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-60 ${
          isHyped
            ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500'
            : 'border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-rose-500/70 hover:text-rose-400'
        } ${className}`}
      >
        <Flame
          size={15}
          strokeWidth={1.75}
          className={isHyped ? 'fill-white text-white' : 'text-rose-500'}
          aria-hidden="true"
        />
        <span>{isHyped ? 'Hyped!' : 'Join the Hype'}</span>
        {hypeCount > 0 && (
          <span className="tabular-nums opacity-85">· {hypeCount.toLocaleString('en-IN')}</span>
        )}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      aria-pressed={isHyped}
      aria-label={isHyped ? `Remove hype for ${event.title}` : `Join the hype for ${event.title}`}
      data-testid={`hype-btn-${event.id}`}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-60 ${
        isHyped
          ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500'
          : 'border-zinc-700 bg-zinc-950/90 text-zinc-200 hover:border-rose-500/60 hover:text-rose-400'
      } ${className}`}
    >
      <Flame
        size={16}
        strokeWidth={1.75}
        className={isHyped ? 'fill-white text-white' : ''}
        aria-hidden="true"
      />
    </button>
  )
}
