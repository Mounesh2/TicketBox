import { Download } from 'lucide-react'
import { useState } from 'react'
import { extractApiError } from '../../api/client'
import { organizerApi } from '../../api/organizerApi'
import { useToast } from '../../context/ToastContext'
import { formatPaise } from '../../utils/formatters'
import EmptyState from '../EmptyState'

export default function OrganizerSalesReportTab({ salesReport = [] }) {
  const { showToast } = useToast()
  const [exporting, setExporting] = useState(false)

  const handleExportCsv = async () => {
    setExporting(true)
    try {
      let blob
      if (typeof organizerApi.exportSalesReportCsv === 'function') {
        blob = await organizerApi.exportSalesReportCsv()
      } else {
        const headers = [
          'Event',
          'Ticket Tier',
          'Unit Price (INR)',
          'Total Qty',
          'Reserved',
          'Sold',
          'Available',
          'Revenue (INR)',
        ]
        const rows = salesReport.map((row) => [
          `"${row.event_title.replace(/"/g, '""')}"`,
          `"${row.ticket_type_name.replace(/"/g, '""')}"`,
          (row.price_paise / 100).toFixed(2),
          row.total_quantity,
          row.reserved_quantity,
          row.sold_quantity,
          row.available_quantity,
          (row.revenue_paise / 100).toFixed(2),
        ])
        blob = new Blob([[headers.join(','), ...rows.map((r) => r.join(','))].join('\n')], {
          type: 'text/csv;charset=utf-8;',
        })
      }

      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'ticketbox-sales-report.csv'
      document.body.appendChild(link)
      link.click()
      link.remove()
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(url)
      }
      showToast({
        title: 'Sales report exported',
        message: 'Downloaded ticketbox-sales-report.csv.',
        variant: 'success',
      })
    } catch (err) {
      let message = extractApiError(err, 'Could not export CSV sales report.')
      if (typeof Blob !== 'undefined' && err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text()
          const parsed = JSON.parse(text)
          if (parsed?.detail) message = String(parsed.detail)
        } catch {
          // Keep extracted fallback message
        }
      }
      showToast({
        title: 'Export failed',
        message,
        variant: 'danger',
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-zinc-50">Ticket Sales Report</h2>
          <p className="text-xs text-zinc-400">Inventory &amp; confirmed revenue by ticket category</p>
        </div>
        <button
          type="button"
          disabled={exporting}
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-100 transition hover:bg-zinc-800 disabled:opacity-50"
        >
          <Download size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
        </button>
      </div>

      {salesReport.length === 0 ? (
        <EmptyState
          dark
          title="No ticket tiers configured yet"
          description="Add ticket categories to your events to see detailed sales reports."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-800 bg-zinc-950/70 text-xs uppercase text-zinc-400">
              <tr>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Ticket Tier</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Reserved</th>
                <th className="px-4 py-3">Sold</th>
                <th className="px-4 py-3">Available</th>
                <th className="px-4 py-3 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {salesReport.map((row) => (
                <tr key={row.ticket_type_id} className="hover:bg-zinc-800/40">
                  <td className="px-4 py-3 font-semibold text-zinc-50">{row.event_title}</td>
                  <td className="px-4 py-3 text-zinc-200">{row.ticket_type_name}</td>
                  <td className="px-4 py-3 tabular-nums text-zinc-200">{formatPaise(row.price_paise)}</td>
                  <td className="px-4 py-3 tabular-nums text-zinc-300">{row.total_quantity}</td>
                  <td className="px-4 py-3 tabular-nums text-amber-400">{row.reserved_quantity}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums text-emerald-400">
                    {row.sold_quantity}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-zinc-300">{row.available_quantity}</td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums text-rose-500">
                    {formatPaise(row.revenue_paise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
