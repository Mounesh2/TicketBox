import { Heart } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useOptionalSavedEvents } from '../../context/SavedEventsContext'

export default function SaveEventButton({ event, showLabel = false, className = '' }) {
  const savedCtx = useOptionalSavedEvents()
  const navigate = useNavigate()
  const location = useLocation()
  const [busy, setBusy] = useState(false)

  if (!event?.id) return null

  const saved = savedCtx ? savedCtx.isEventSaved(event.id, event.is_saved) : Boolean(event.is_saved)

  const handleClick = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (busy) return
    if (!savedCtx) {
      navigate('/customer/login', { state: { from: location } })
      return
    }
    setBusy(true)
    try {
      await savedCtx.toggleSaveEvent(event)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      aria-label={saved ? `Remove ${event.title} from saved events` : `Save ${event.title}`}
      aria-pressed={saved}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-60 ${
        saved
          ? 'border-rose-500/80 bg-rose-600/20 text-rose-400 hover:bg-rose-600/30'
          : 'border-zinc-700 bg-zinc-950/90 text-zinc-200 hover:border-rose-500/60 hover:text-rose-400'
      } ${showLabel ? 'min-h-[38px] px-3 py-1.5 text-xs font-semibold' : 'h-9 w-9'} ${className}`}
    >
      <Heart
        size={16}
        strokeWidth={1.75}
        className={saved ? 'fill-rose-500 text-rose-500' : ''}
        aria-hidden="true"
      />
      {showLabel && <span>{saved ? 'Saved' : 'Save'}</span>}
    </button>
  )
}
