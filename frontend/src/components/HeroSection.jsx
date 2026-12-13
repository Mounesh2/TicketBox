import { Search } from 'lucide-react'
import { MOOD_TIME_CHIPS } from '../utils/quickFilters'
import CitySelectDropdown from './CitySelectDropdown'

const POPULAR_CITY_SHORTCUTS = [
  'All Cities',
  'Bengaluru',
  'Chennai',
  'Delhi',
  'Hyderabad',
  'Mumbai',
  'Pune',
]

export default function HeroSection({
  search,
  onSearchChange,
  city,
  onCityChange,
  date,
  onDateChange,
  cityOptions = [],
  onSubmit,
  onMoodChipSelect,
}) {
  return (
    <section
      data-testid="hero-stage-band"
      aria-label="Event search command dock"
      className="relative z-20 -mt-8 mx-auto max-w-5xl px-3.5 pb-10 sm:px-6 lg:px-8"
    >
      {/* Clean Single-Row Zinc Command Search Dock */}
      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-2 rounded-xl border border-zinc-800 bg-zinc-900/95 p-2.5 shadow-xl backdrop-blur-md md:flex-row md:items-center"
      >
        {/* Search Input */}
        <div className="relative flex flex-1 items-center">
          <Search
            size={16}
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3.5 text-zinc-400"
            aria-hidden="true"
          />
          <input
            id="home-search"
            type="text"
            aria-label="Search events"
            placeholder="Search concerts, artists, events or venues..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="min-h-[46px] w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-3.5 text-base text-zinc-50 placeholder:text-zinc-500 transition-colors duration-200 focus:border-zinc-600 focus:outline-none sm:text-sm"
          />
        </div>

        {/* City Dropdown */}
        <div className="w-full md:w-44 lg:w-48">
          <CitySelectDropdown
            cities={cityOptions}
            value={city}
            onChange={onCityChange}
            label="Select your city"
            compact
          />
        </div>

        {/* Date Input */}
        <div className="w-full md:w-40">
          <input
            id="home-date"
            type="date"
            aria-label="Select date"
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
            className="min-h-[46px] w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-base text-zinc-50 tabular-nums transition-colors duration-200 focus:border-zinc-600 focus:outline-none sm:text-sm [color-scheme:dark]"
          />
        </div>

        {/* Explore Events CTA */}
        <button
          type="submit"
          className="flex min-h-[48px] w-full shrink-0 items-center justify-center rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-200 ease-out hover:bg-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500 md:w-auto"
        >
          Explore Events →
        </button>
      </form>

      {/* Clean Floating City Pills (no outer box) */}
      <div
        data-testid="popular-city-chips"
        className="tbx-no-scrollbar mt-4 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:justify-center sm:overflow-visible sm:pb-0"
      >
        {POPULAR_CITY_SHORTCUTS.map((cityLabel) => {
          const targetVal = cityLabel === 'All Cities' ? '' : cityLabel
          const isActive = city.toLowerCase() === targetVal.toLowerCase()
          return (
            <button
              key={cityLabel}
              type="button"
              onClick={() => onCityChange(targetVal)}
              className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors duration-200 ease-out ${
                isActive
                  ? 'bg-rose-600 text-white'
                  : 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-50'
              }`}
            >
              {cityLabel}
            </button>
          )
        })}
      </div>

      {/* Mood & Time Quick-Filter Chips */}
      {onMoodChipSelect && (
        <div
          data-testid="home-mood-chips"
          aria-label="Quick event filters"
          className="tbx-no-scrollbar mt-2.5 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:justify-center sm:overflow-visible sm:pb-0"
        >
          {MOOD_TIME_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => onMoodChipSelect(chip.id)}
              className="min-h-[36px] shrink-0 whitespace-nowrap rounded-lg border border-zinc-800 bg-zinc-950/90 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors duration-150 hover:border-rose-600/60 hover:bg-zinc-900 hover:text-zinc-50"
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
