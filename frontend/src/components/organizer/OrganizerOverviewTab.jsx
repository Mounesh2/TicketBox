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
import EmptyState from '../EmptyState'
import { formatPaise } from '../../utils/formatters'

export default function OrganizerOverviewTab({ analytics }) {
  const revenueChartData = (analytics?.revenue_by_event || []).map((item) => ({
    name: item.event_title.length > 18 ? `${item.event_title.slice(0, 18)}…` : item.event_title,
    revenue_inr: Math.round(item.revenue_paise / 100),
    tickets_sold: item.tickets_sold,
  }))

  const trendChartData = (analytics?.sales_trend || []).map((item) => ({
    date: item.date,
    revenue_inr: Math.round(item.revenue_paise / 100),
    tickets_sold: item.tickets_sold,
  }))

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
        <h2 className="mb-1 text-lg font-bold text-zinc-50">Revenue by Event (INR)</h2>
        <p className="mb-4 text-xs text-zinc-400">Confirmed revenue across your events</p>
        {revenueChartData.length === 0 ? (
          <EmptyState
            dark
            title="No event revenue data yet"
            description="Create and publish events to track revenue performance."
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueChartData}>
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
        <h2 className="mb-1 text-lg font-bold text-zinc-50">Ticket Sales &amp; Revenue Trend</h2>
        <p className="mb-4 text-xs text-zinc-400">Daily confirmed booking performance</p>
        {trendChartData.length === 0 ? (
          <EmptyState
            dark
            title="No sales trend data yet"
            description="Confirmed bookings will chart your daily revenue and ticket velocity."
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
                  formatter={(value, name) => [
                    name === 'revenue_inr' ? `₹${value}` : value,
                    name === 'revenue_inr' ? 'Revenue' : 'Tickets Sold',
                  ]}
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

      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 lg:col-span-2">
        <h2 className="mb-4 text-lg font-bold text-zinc-50">Event Performance Summary</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-800 text-xs uppercase text-zinc-400">
              <tr>
                <th className="py-2 pr-4">Event</th>
                <th className="py-2 pr-4">Approval</th>
                <th className="py-2 pr-4">Published</th>
                <th className="py-2 pr-4">Bookings</th>
                <th className="py-2 pr-4">Tickets Sold</th>
                <th className="py-2 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {(analytics?.revenue_by_event || []).map((row) => (
                <tr key={row.event_id}>
                  <td className="py-3 pr-4 font-semibold text-zinc-50">{row.event_title}</td>
                  <td className="py-3 pr-4 capitalize text-zinc-300">{row.approval_status}</td>
                  <td className="py-3 pr-4 text-zinc-300">{row.is_published ? 'Yes' : 'No'}</td>
                  <td className="py-3 pr-4 tabular-nums text-zinc-300">{row.bookings_count}</td>
                  <td className="py-3 pr-4 tabular-nums text-zinc-300">{row.tickets_sold}</td>
                  <td className="py-3 text-right font-semibold tabular-nums text-rose-500">
                    {formatPaise(row.revenue_paise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
