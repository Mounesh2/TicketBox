import { useOutletContext } from 'react-router-dom'
import AdminBookingsTab from '../../components/admin/AdminBookingsTab'
import AdminCategoriesTab from '../../components/admin/AdminCategoriesTab'
import AdminEventsTab from '../../components/admin/AdminEventsTab'
import AdminOrganizersTab from '../../components/admin/AdminOrganizersTab'
import AdminOverviewTab from '../../components/admin/AdminOverviewTab'
import AdminUsersTab from '../../components/admin/AdminUsersTab'
import CheckInStaffPanel from '../../components/checkin/CheckInStaffPanel'
import QrScannerPanel from '../../components/checkin/QrScannerPanel'
import EmptyState from '../../components/EmptyState'
import OrganizerBookingsTab from '../../components/organizer/OrganizerBookingsTab'
import OrganizerCheckInTab from '../../components/organizer/OrganizerCheckInTab'
import OrganizerEventsTab from '../../components/organizer/OrganizerEventsTab'
import OrganizerOverviewTab from '../../components/organizer/OrganizerOverviewTab'
import OrganizerSalesReportTab from '../../components/organizer/OrganizerSalesReportTab'
import { formatEventDateTime } from '../../utils/formatters'

export function OrganizerAnalyticsOutlet() {
  const { analytics } = useOutletContext()
  return <OrganizerOverviewTab analytics={analytics} />
}

export function OrganizerEventsOutlet() {
  const { events, categories, loadAll } = useOutletContext()
  return <OrganizerEventsTab events={events} categories={categories} onRefresh={loadAll} />
}

export function OrganizerBookingsOutlet() {
  const { bookings, events } = useOutletContext()
  return <OrganizerBookingsTab bookings={bookings} events={events} />
}

export function OrganizerReportsOutlet() {
  const { analytics } = useOutletContext()
  return <OrganizerSalesReportTab salesReport={analytics?.sales_report || []} />
}

export function OrganizerCheckInOutlet() {
  const { tickets, checkIns, loadAll } = useOutletContext()
  return <OrganizerCheckInTab tickets={tickets} checkIns={checkIns} onRefresh={loadAll} />
}

export function AdminOverviewOutlet() {
  const { analytics } = useOutletContext()
  return <AdminOverviewTab analytics={analytics} />
}

export function AdminEventsOutlet() {
  const { events, reports = [], onOpenListEvent, loadAll } = useOutletContext()
  return (
    <AdminEventsTab
      events={events}
      reports={reports}
      onOpenListEvent={onOpenListEvent}
      onRefresh={loadAll}
    />
  )
}

export function AdminUsersOutlet() {
  const { users, organizers = [], currentUserId, loadAll } = useOutletContext()
  return (
    <AdminUsersTab
      users={users}
      organizers={organizers}
      currentUserId={currentUserId}
      onRefresh={loadAll}
    />
  )
}

export function AdminOrganizersOutlet() {
  const { organizers, loadAll } = useOutletContext()
  return <AdminOrganizersTab organizers={organizers} onRefresh={loadAll} />
}

export function AdminCategoriesOutlet() {
  const { categories, loadAll } = useOutletContext()
  return <AdminCategoriesTab categories={categories} onRefresh={loadAll} />
}

export function AdminBookingsOutlet() {
  const { bookings, cancellationRequests = [], loadAll } = useOutletContext()
  return (
    <AdminBookingsTab
      bookings={bookings}
      cancellationRequests={cancellationRequests}
      onRefresh={loadAll}
    />
  )
}

export function StaffScannerOutlet() {
  const { selectedEventId, loadData } = useOutletContext()
  return (
    <QrScannerPanel
      selectedEventId={selectedEventId ? Number(selectedEventId) : null}
      onCheckedIn={loadData}
    />
  )
}

export function StaffHistoryOutlet() {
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

export function StaffTeamOutlet() {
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
