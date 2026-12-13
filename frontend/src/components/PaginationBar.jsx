export default function PaginationBar({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  dark = false,
}) {
  if (totalPages <= 1) return null

  const startItem = (currentPage - 1) * pageSize + 1
  const endItem = Math.min(currentPage * pageSize, totalItems)

  return (
    <nav
      aria-label="Events pagination"
      className={`mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-4 ${
        dark
          ? 'border-white/10 bg-white/[0.04] backdrop-blur-xl'
          : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <p className={`text-xs font-medium sm:text-sm ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
        Showing <span className={`font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>{startItem}</span>–
        <span className={`font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>{endItem}</span> of{' '}
        <span className={`font-bold ${dark ? 'text-white' : 'text-slate-900'}`}>{totalItems}</span> events
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
            dark
              ? 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/10'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Previous
        </button>

        {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((page) => (
          <button
            key={page}
            type="button"
            aria-label={`Page ${page}`}
            aria-current={page === currentPage ? 'page' : undefined}
            onClick={() => onPageChange(page)}
            className={`h-8 w-8 rounded-xl text-xs font-bold transition ${
              page === currentPage
                ? 'bg-rose-600 text-white'
                : dark
                  ? 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {page}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
            dark
              ? 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/10'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Next
        </button>
      </div>
    </nav>
  )
}
