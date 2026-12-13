import { AlertTriangle } from 'lucide-react'

export default function ErrorAlert({ message, onRetry, dark = false }) {
  if (!message) return null
  return (
    <div
      role="alert"
      className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
        dark
          ? 'border-rose-900/60 bg-zinc-900 text-rose-300'
          : 'border-rose-200 bg-rose-50 text-rose-800'
      }`}
    >
      <div className="flex items-center gap-2">
        <AlertTriangle
          size={18}
          strokeWidth={1.75}
          className={`shrink-0 ${dark ? 'text-rose-500' : 'text-rose-600'}`}
          aria-hidden="true"
        />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
            dark
              ? 'border-zinc-700 bg-zinc-950 text-zinc-100 hover:border-zinc-600 hover:bg-zinc-800'
              : 'border-rose-300 bg-white text-rose-700 hover:bg-rose-100'
          }`}
        >
          Try Again
        </button>
      )}
    </div>
  )
}
