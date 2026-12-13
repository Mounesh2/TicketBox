import { Link } from 'react-router-dom'

export default function EmptyState({
  title = 'Nothing here yet',
  description = '',
  actionLabel,
  actionTo,
  onAction,
  dark = false,
}) {
  return (
    <div
      className={`rounded-2xl border border-dashed px-6 py-12 text-center ${
        dark
          ? 'border-white/15 bg-white/[0.04] text-white backdrop-blur-xl'
          : 'border-slate-300 bg-white text-slate-900 shadow-sm'
      }`}
    >
      <div
        className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full ${
          dark ? 'bg-white/10 text-slate-300' : 'bg-slate-100 text-slate-500'
        }`}
      >
        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      </div>
      <h3 className={`text-lg font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>{title}</h3>
      {description && (
        <p className={`mx-auto mt-2 max-w-md text-sm ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
          {description}
        </p>
      )}
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="mt-5 inline-flex items-center rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-rose-500"
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-rose-500"
        >
          {actionLabel}
        </button>
      )}
    </div>
  )
}
