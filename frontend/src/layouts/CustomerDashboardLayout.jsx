import { Outlet } from 'react-router-dom'
import DashboardShell from './DashboardShell'

const CUSTOMER_NAV = [
  { to: '/customer/dashboard', label: 'Overview', end: true },
  { to: '/customer/dashboard/bookings', label: 'My Bookings & Tickets' },
  { to: '/customer/dashboard/saved', label: 'Saved Events' },
  { to: '/customer/dashboard/profile', label: 'My Profile' },
  { to: '/events', label: 'Browse Events' },
]

export default function CustomerDashboardLayout() {
  return (
    <DashboardShell
      portalTitle="Customer Portal"
      badgeClass="bg-rose-50 text-rose-700"
      navItems={CUSTOMER_NAV}
      loginRedirect="/customer/login"
    >
      <Outlet />
    </DashboardShell>
  )
}
