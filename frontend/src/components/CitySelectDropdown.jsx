import { Check, ChevronDown, MapPin, Search, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

export default function CitySelectDropdown({
  cities = [],
  value = '',
  onChange,
  label = 'Select your city',
  compact = false,
}) {
  const [open, setOpen] = useState(false)
  const [filterText, setFilterText] = useState('')
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  const containerRef = useRef(null)
  const searchInputRef = useRef(null)
  const labelId = useId()
  const listboxId = useId()

  const options = useMemo(() => {
    const unique = Array.from(new Set(cities.filter(Boolean))).sort((a, b) => a.localeCompare(b))
    return [{ label: 'All Cities', value: '' }, ...unique.map((city) => ({ label: city, value: city }))]
  }, [cities])

  const filteredOptions = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return options
    return options.filter((opt) => opt.label.toLowerCase().includes(q))
  }, [filterText, options])

  useEffect(() => {
    if (!open) return undefined
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus()
    }, 10)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const selectedLabel = value || 'All Cities'

  const selectOption = (opt) => {
    onChange(opt.value)
    setOpen(false)
    setFilterText('')
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false)
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) {
        setOpen(true)
        setHighlightedIndex(0)
      } else {
        setHighlightedIndex((prev) =>
          filteredOptions.length ? (prev + 1) % filteredOptions.length : 0,
        )
      }
      return
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) {
        setOpen(true)
        setHighlightedIndex(Math.max(0, filteredOptions.length - 1))
      } else {
        setHighlightedIndex((prev) =>
          filteredOptions.length
            ? (prev - 1 + filteredOptions.length) % filteredOptions.length
            : 0,
        )
      }
      return
    }

    if (e.key === 'Enter' && open) {
      e.preventDefault()
      const chosen = filteredOptions[highlightedIndex]
      if (chosen) selectOption(chosen)
    }
  }

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <label
        id={labelId}
        className={
          compact
            ? 'sr-only'
            : 'mb-1.5 block text-left text-xs font-semibold uppercase tracking-wider text-cyan-200'
        }
      >
        {label}
      </label>

      <div className="relative flex items-center">
        <button
          type="button"
          role="combobox"
          aria-labelledby={labelId}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={listboxId}
          onClick={() => {
            setOpen((prev) => !prev)
            setHighlightedIndex(0)
          }}
          className={`flex w-full items-center justify-between gap-2 rounded-lg border text-left text-base font-medium transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-rose-500/40 sm:text-sm ${
            compact ? 'min-h-[46px] px-3.5 py-2.5' : 'min-h-[44px] px-4 py-3'
          } ${
            open
              ? 'border-zinc-600 bg-zinc-900 text-zinc-50'
              : 'border-zinc-800 bg-zinc-950 text-zinc-100 hover:border-zinc-700'
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <MapPin size={16} strokeWidth={1.75} className="shrink-0 text-zinc-400" aria-hidden="true" />
            <span className={value ? 'font-semibold text-zinc-50' : 'text-zinc-400'}>
              {selectedLabel}
            </span>
          </span>

          <ChevronDown
            size={16}
            strokeWidth={1.75}
            className={`shrink-0 text-zinc-400 transition-transform duration-200 ${
              open ? 'rotate-180 text-zinc-100' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {value && (
          <button
            type="button"
            aria-label="Clear selected city"
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
              setFilterText('')
            }}
            className="absolute right-9 flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-50"
          >
            <X size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div className="tbx-enter absolute left-0 right-0 z-40 mt-2 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 p-2 shadow-xl">
          <div className="mb-2 border-b border-zinc-800 pb-2">
            <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5">
              <Search size={16} strokeWidth={1.75} className="shrink-0 text-zinc-500" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="text"
                aria-label="Search cities"
                placeholder="Search city..."
                value={filterText}
                onChange={(e) => {
                  setFilterText(e.target.value)
                  setHighlightedIndex(0)
                }}
                className="min-h-[36px] w-full bg-transparent text-base text-zinc-50 placeholder:text-zinc-500 focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          <ul id={listboxId} role="listbox" aria-labelledby={labelId} className="max-h-52 space-y-1 overflow-y-auto">
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-2 text-xs text-zinc-500">No matching city found.</li>
            ) : (
              filteredOptions.map((opt, index) => {
                const isSelected = opt.value === value
                const isHighlighted = index === highlightedIndex
                return (
                  <li key={opt.label} role="none">
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(index)}
                      onClick={() => selectOption(opt)}
                      className={`flex min-h-[40px] w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors duration-150 ${
                        isSelected
                          ? 'bg-rose-600 font-semibold text-white'
                          : isHighlighted
                            ? 'bg-zinc-800 text-zinc-50'
                            : 'text-zinc-300 hover:bg-zinc-800 hover:text-zinc-50'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {isSelected && <Check size={14} strokeWidth={2} aria-hidden="true" />}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
