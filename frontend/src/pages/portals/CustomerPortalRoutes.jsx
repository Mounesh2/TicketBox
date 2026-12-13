import { Route, Routes } from 'react-router-dom'
import CustomerDashboardLayout from '../../layouts/CustomerDashboardLayout'
import BookingHistoryPage from '../BookingHistoryPage'
import CustomerDashboardPage from '../CustomerDashboardPage'
import ProfilePage from '../ProfilePage'
import SavedEventsPage from '../SavedEventsPage'

export default function CustomerPortalRoutes() {
  return (
    <Routes>
      <Route element={<CustomerDashboardLayout />}>
        <Route index element={<CustomerDashboardPage />} />
        <Route path="bookings" element={<BookingHistoryPage />} />
        <Route path="saved" element={<SavedEventsPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>
    </Routes>
  )
}
