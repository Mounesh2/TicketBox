import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatPaise } from '../../utils/formatters'
import EmptyState from '../EmptyState'

export default function AdminOverviewTab({ analytics }) {
  const paymentStats = analytics?.payment_stats || {}
  const eventRows = analytics?.revenue_by_event || []
  const organizerRows = analytics?.revenue_by_organizer || []
  const trendRows = analytics?.revenue_trend || []

  const eventChartData = eventRows.map((row) => ({
    name: row.event_title.length > 18 ? `${row.event_title.slice(0, 18)}…` : row.event_title,
    revenue_inr: Math.round(row.revenue_paise / 100),
  }))

  const trendChartData = trendRows.map((row) => ({
    date: row.date,
    revenue_inr: Math.round(row.revenue_paise / 100),
  }))

  const handleExportRevenueCsv = () => {
    const headers = ['Event', 'Organizer', 'Confirmed Bookings', 'Tickets Sold', 'Revenue (INR)']
    const rows = eventRows.map((row) => [
      `"${row.event_title.replace(/"/g, '""')}"`,
      `"${(row.organizer_name || '').replace(/"/g, '""')}"`,
      row.bookings_count,
      row.tickets_sold,
      (row.revenue_paise / 100).toFixed(2),
    ])
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'ticketbox-platform-revenue-report.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      {/* Payment Statistics */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-zinc-50">Payment Statistics</h2>
            <p className="text-xs text-zinc-400">Gateway transaction breakdown across TicketBox</p>
          </div>
          {eventRows.length > 0 && (
            <button
              type="button"
              onClick={handleExportRevenueCsv}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              Export Revenue CSV
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
            <div className="text-xs text-zinc-400">Total Payments</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-zinc-50">
              {paymentStats.total_payments ?? 0}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
            <div className="text-xs text-emerald-400">Succeeded</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-emerald-400">
              {paymentStats.succeeded_count ?? 0}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
            <div className="text-xs text-rose-400">Failed</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-rose-400">
              {paymentStats.failed_count ?? 0}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
            <div className="text-xs text-amber-400">Pending</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-amber-400">
              {paymentStats.pending_count ?? 0}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
            <div className="text-xs text-zinc-400">Captured Volume</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-rose-500">
              {formatPaise(paymentStats.total_captured_paise ?? 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Recharts Visualizations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
          <h3 className="mb-1 text-lg font-bold text-zinc-50">Top Revenue Events (INR)</h3>
          <p className="mb-4 text-xs text-zinc-400">Confirmed platform sales by event</p>
          {eventChartData.length === 0 ? (
            <EmptyState
              dark
              title="No confirmed event revenue yet"
              description="Revenue charts populate automatically as bookings are confirmed."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={eventChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#a1a1aa' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#a1a1aa' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121215',
                      borderColor: '#27272a',
                      color: '#fafafa',
                    }}
                    formatter={(val) => [`₹${val}`, 'Revenue']}
                  />
                  <Bar dataKey="revenue_inr" fill="#e11d48" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
          <h3 className="mb-1 text-lg font-bold text-zinc-50">Platform Revenue Trend</h3>
          <p className="mb-4 text-xs text-zinc-400">Daily confirmed booking volume</p>
          {trendChartData.length === 0 ? (
            <EmptyState
              dark
              title="No revenue trend data yet"
              description="Confirmed booking dates will appear here over time."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#a1a1aa' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#a1a1aa' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#121215',
                      borderColor: '#27272a',
                      color: '#fafafa',
                    }}
                    formatter={(val) => [`₹${val}`, 'Revenue']}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue_inr"
                    stroke="#e11d48"
                    fill="#e11d48"
                    fillOpacity={0.2}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Revenue by Organizer Report */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
        <h3 className="mb-4 text-lg font-bold text-zinc-50">Revenue by Organizer</h3>
        {organizerRows.length === 0 ? (
          <EmptyState
            dark
            title="No organizer revenue recorded"
            description="Confirmed bookings will appear broken down by organizer."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-800 text-xs uppercase text-zinc-400">
                <tr>
                  <th className="py-2 pr-4">Organizer</th>
                  <th className="py-2 pr-4">Confirmed Bookings</th>
                  <th className="py-2 pr-4">Tickets Sold</th>
                  <th className="py-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {organizerRows.map((row) => (
                  <tr key={row.organizer_id}>
                    <td className="py-3 pr-4 font-semibold text-zinc-50">
                      {row.organization_name}
                    </td>
                    <td className="py-3 pr-4 tabular-nums text-zinc-300">{row.bookings_count}</td>
                    <td className="py-3 pr-4 tabular-nums text-zinc-300">{row.tickets_sold}</td>
                    <td className="py-3 text-right font-bold tabular-nums text-rose-500">
                      {formatPaise(row.revenue_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
