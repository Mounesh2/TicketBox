export default function LoadingSpinner({ label = 'Loading...', dark = false }) {
  return (
    <div className="flex flex-col items-center justify-center py-14" role="status">
      <div
        className={`mb-3 h-9 w-9 animate-spin rounded-full border-4 ${
          dark ? 'border-zinc-800 border-t-rose-600' : 'border-rose-200 border-t-rose-600'
        }`}
        aria-hidden="true"
      />
      <span className={`text-sm font-medium ${dark ? 'text-zinc-400' : 'text-slate-600'}`}>
        {label}
      </span>
    </div>
  )
}
