export default function TicketBoxLogo({ className = '', iconClassName = 'h-6 w-6' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        viewBox="0 0 28 24"
        fill="none"
        role="img"
        aria-label="TicketBox logo"
        className={`shrink-0 ${iconClassName}`}
      >
        <path
          d="M3 3a2 2 0 0 0-2 2v3.6a3.4 3.4 0 0 1 0 6.8V19a2 2 0 0 0 2 2h22a2 2 0 0 0 2-2v-3.6a3.4 3.4 0 0 1 0-6.8V5a2 2 0 0 0-2-2H3Z"
          fill="#E11D48"
        />
        <line
          x1="18.5"
          y1="5.5"
          x2="18.5"
          y2="18.5"
          stroke="#09090B"
          strokeWidth="1.75"
          strokeDasharray="2.2 2.2"
          strokeLinecap="round"
        />
        <rect x="5.5" y="8" width="9" height="8" rx="1" stroke="#09090B" strokeWidth="1.6" />
      </svg>
      <span className="text-lg font-bold tracking-tight text-white">TicketBox</span>
    </span>
  )
}
