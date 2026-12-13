import { useEffect, useState } from 'react'

function formatRemaining(ms) {
  if (ms <= 0) return '00:00'
  const totalSec = Math.floor(ms / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function CountdownTimer({ expiresAt, onExpire, dark = false }) {
  const [remainingMs, setRemainingMs] = useState(() =>
    expiresAt ? Math.max(0, new Date(expiresAt).getTime() - Date.now()) : 0,
  )

  useEffect(() => {
    if (!expiresAt) return undefined
    const target = new Date(expiresAt).getTime()
    const update = () => {
      const next = Math.max(0, target - Date.now())
      setRemainingMs(next)
      if (next === 0 && onExpire) {
        onExpire()
      }
    }
    update()
    const timer = setInterval(update, 1000)
    return () => clearInterval(timer)
  }, [expiresAt, onExpire])

  if (!expiresAt) return null

  const expired = remainingMs <= 0
  const badgeStyle = dark
    ? expired
      ? 'border border-rose-500/40 bg-rose-950/60 text-rose-300'
      : remainingMs < 120000
        ? 'border border-amber-500/40 bg-amber-950/60 text-amber-300'
        : 'border border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
    : expired
      ? 'bg-rose-100 text-rose-700'
      : remainingMs < 120000
        ? 'bg-amber-100 text-amber-800'
        : 'bg-blue-100 text-blue-800'

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${badgeStyle}`}
    >
      {expired ? 'Reservation Expired' : `Time left: ${formatRemaining(remainingMs)}`}
    </span>
  )
}
