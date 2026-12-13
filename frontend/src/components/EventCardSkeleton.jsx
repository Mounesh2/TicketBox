export default function EventCardSkeleton({ count = 3, dark = false }) {
  return (
    <div
      className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Loading events"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className={`overflow-hidden border shadow-sm ${
            dark
              ? 'min-h-[27rem] rounded-3xl border-white/15 bg-white/[0.06] backdrop-blur-md'
              : 'rounded-2xl border-slate-200 bg-white'
          }`}
        >
          <div className={`h-60 w-full animate-pulse ${dark ? 'bg-white/10' : 'bg-slate-200'}`} />
          <div className="space-y-3 p-5">
            <div className={`h-3 w-32 animate-pulse rounded ${dark ? 'bg-white/15' : 'bg-slate-200'}`} />
            <div className={`h-5 w-3/4 animate-pulse rounded ${dark ? 'bg-white/20' : 'bg-slate-200'}`} />
            <div className={`h-4 w-1/2 animate-pulse rounded ${dark ? 'bg-white/10' : 'bg-slate-100'}`} />
            <div
              className={`flex items-center justify-between border-t pt-4 ${
                dark ? 'border-white/10' : 'border-slate-100'
              }`}
            >
              <div className={`h-3 w-20 animate-pulse rounded ${dark ? 'bg-white/10' : 'bg-slate-100'}`} />
              <div className={`h-8 w-24 animate-pulse rounded-xl ${dark ? 'bg-white/15' : 'bg-slate-200'}`} />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
