import { Route, Routes, useOutletContext } from 'react-router-dom'
import CheckInStaffPanel from '../../components/checkin/CheckInStaffPanel'
import QrScannerPanel from '../../components/checkin/QrScannerPanel'
import EmptyState from '../../components/EmptyState'
import StaffDashboardLayout from '../../layouts/StaffDashboardLayout'
import { formatEventDateTime } from '../../utils/formatters'

function StaffScannerOutlet() {
  const { selectedEventId, loadData } = useOutletContext()
  return (
    <QrScannerPanel
      selectedEventId={selectedEventId ? Number(selectedEventId) : null}
      onCheckedIn={loadData}
    />
  )
}

function StaffHistoryOutlet() {
  const { history } = useOutletContext()

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="mb-4 text-lg font-bold text-slate-900">
        Recent Gate Check-Ins ({history.length})
      </h2>
      {history.length === 0 ? (
        <EmptyState
          title="No check-ins recorded yet"
          description="Verified ticket scans will appear here in real time."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-4">Ticket ID</th>
                <th className="py-2 pr-4">Attendee</th>
                <th className="py-2 pr-4">Event / Tier</th>
                <th className="py-2 pr-4">Gate</th>
                <th className="py-2 text-right">Checked In At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((ci) => (
                <tr key={ci.id}>
                  <td className="py-2.5 pr-4 font-semibold text-slate-900">{ci.ticket_code}</td>
                  <td className="py-2.5 pr-4">{ci.attendee_name}</td>
                  <td className="py-2.5 pr-4">
                    {ci.event_title} · <span className="text-slate-500">{ci.ticket_type_name}</span>
                  </td>
                  <td className="py-2.5 pr-4">{ci.gate_name || 'Main Gate'}</td>
                  <td className="py-2.5 text-right text-xs text-slate-500">
                    {formatEventDateTime(ci.checked_in_at)}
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

function StaffTeamOutlet() {
  const { events, staffList, canManageStaff, loadData } = useOutletContext()
  if (!canManageStaff) {
    return (
      <EmptyState
        title="Staff management restricted"
        description="Only event organizers and administrators can assign gate staff."
      />
    )
  }
  return <CheckInStaffPanel events={events} staffList={staffList} onRefresh={loadData} />
}

export default function StaffPortalRoutes() {
  return (
    <Routes>
      <Route element={<StaffDashboardLayout />}>
        <Route index element={<StaffScannerOutlet />} />
        <Route path="history" element={<StaffHistoryOutlet />} />
        <Route path="team" element={<StaffTeamOutlet />} />
      </Route>
    </Routes>
  )
}
