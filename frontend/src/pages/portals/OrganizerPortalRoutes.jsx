import { Route, Routes, useOutletContext } from 'react-router-dom'
import OrganizerBookingsTab from '../../components/organizer/OrganizerBookingsTab'
import OrganizerCheckInTab from '../../components/organizer/OrganizerCheckInTab'
import OrganizerEventsTab from '../../components/organizer/OrganizerEventsTab'
import OrganizerOverviewTab from '../../components/organizer/OrganizerOverviewTab'
import OrganizerPromoCodesTab from '../../components/organizer/OrganizerPromoCodesTab'
import OrganizerSalesReportTab from '../../components/organizer/OrganizerSalesReportTab'
import OrganizerDashboardLayout from '../../layouts/OrganizerDashboardLayout'

function OrganizerAnalyticsOutlet() {
  const { analytics } = useOutletContext()
  return <OrganizerOverviewTab analytics={analytics} />
}

function OrganizerEventsOutlet() {
  const { events, categories, loadAll } = useOutletContext()
  return <OrganizerEventsTab events={events} categories={categories} onRefresh={loadAll} />
}

function OrganizerPromoCodesOutlet() {
  const { events } = useOutletContext()
  return <OrganizerPromoCodesTab events={events} />
}

function OrganizerBookingsOutlet() {
  const { bookings, events } = useOutletContext()
  return <OrganizerBookingsTab bookings={bookings} events={events} />
}

function OrganizerReportsOutlet() {
  const { analytics } = useOutletContext()
  return <OrganizerSalesReportTab salesReport={analytics?.sales_report || []} />
}

function OrganizerCheckInOutlet() {
  const { tickets, checkIns, loadAll } = useOutletContext()
  return <OrganizerCheckInTab tickets={tickets} checkIns={checkIns} onRefresh={loadAll} />
}

export default function OrganizerPortalRoutes() {
  return (
    <Routes>
      <Route element={<OrganizerDashboardLayout />}>
        <Route index element={<OrganizerAnalyticsOutlet />} />
        <Route path="events" element={<OrganizerEventsOutlet />} />
        <Route path="promo-codes" element={<OrganizerPromoCodesOutlet />} />
        <Route path="bookings" element={<OrganizerBookingsOutlet />} />
        <Route path="reports" element={<OrganizerReportsOutlet />} />
        <Route path="check-in" element={<OrganizerCheckInOutlet />} />
      </Route>
    </Routes>
  )
}
