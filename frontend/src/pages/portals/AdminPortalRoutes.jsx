import { Route, Routes, useOutletContext } from 'react-router-dom'
import AdminBookingsTab from '../../components/admin/AdminBookingsTab'
import AdminCategoriesTab from '../../components/admin/AdminCategoriesTab'
import AdminEventsTab from '../../components/admin/AdminEventsTab'
import AdminOrganizersTab from '../../components/admin/AdminOrganizersTab'
import AdminOverviewTab from '../../components/admin/AdminOverviewTab'
import AdminUsersTab from '../../components/admin/AdminUsersTab'
import AdminDashboardLayout from '../../layouts/AdminDashboardLayout'

function AdminOverviewOutlet() {
  const { analytics } = useOutletContext()
  return <AdminOverviewTab analytics={analytics} />
}

function AdminEventsOutlet() {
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

function AdminUsersOutlet() {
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

function AdminOrganizersOutlet() {
  const { organizers, loadAll } = useOutletContext()
  return <AdminOrganizersTab organizers={organizers} onRefresh={loadAll} />
}

function AdminCategoriesOutlet() {
  const { categories, loadAll } = useOutletContext()
  return <AdminCategoriesTab categories={categories} onRefresh={loadAll} />
}

function AdminBookingsOutlet() {
  const { bookings, cancellationRequests = [], loadAll } = useOutletContext()
  return (
    <AdminBookingsTab
      bookings={bookings}
      cancellationRequests={cancellationRequests}
      onRefresh={loadAll}
    />
  )
}

export default function AdminPortalRoutes() {
  return (
    <Routes>
      <Route element={<AdminDashboardLayout />}>
        <Route index element={<AdminOverviewOutlet />} />
        <Route path="events" element={<AdminEventsOutlet />} />
        <Route path="users" element={<AdminUsersOutlet />} />
        <Route path="organizers" element={<AdminOrganizersOutlet />} />
        <Route path="categories" element={<AdminCategoriesOutlet />} />
        <Route path="bookings" element={<AdminBookingsOutlet />} />
      </Route>
    </Routes>
  )
}
