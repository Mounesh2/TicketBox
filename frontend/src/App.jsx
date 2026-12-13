import { Suspense, lazy } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import IntroCurtain from './components/IntroCurtain'
import LoadingSpinner from './components/LoadingSpinner'
import MotionBackground from './components/motion/MotionBackground'
import RoleRoute from './components/RoleRoute'
import { AuthProvider } from './context/AuthContext'
import { SavedEventsProvider } from './context/SavedEventsContext'
import { ToastProvider } from './context/ToastContext'
import PublicLayout from './layouts/PublicLayout'
import AboutPage from './pages/AboutPage'
import ContactPage from './pages/ContactPage'
import EventListingPage from './pages/EventListingPage'
import HomePage from './pages/HomePage'
import RegisterPage from './pages/RegisterPage'
import SearchResultsPage from './pages/SearchResultsPage'
import OrganizerRegisterPage from './pages/auth/OrganizerRegisterPage'
import PortalLoginPage from './pages/auth/PortalLoginPage'

const EventDetailsPage = lazy(() => import('./pages/EventDetailsPage'))
const CustomerPortalRoutes = lazy(() => import('./pages/portals/CustomerPortalRoutes'))
const OrganizerPortalRoutes = lazy(() => import('./pages/portals/OrganizerPortalRoutes'))
const AdminPortalRoutes = lazy(() => import('./pages/portals/AdminPortalRoutes'))
const StaffPortalRoutes = lazy(() => import('./pages/portals/StaffPortalRoutes'))

function PortalLoadingFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-zinc-950 text-zinc-50">
      <LoadingSpinner dark label="Loading workspace..." />
    </div>
  )
}

export function AppRoutes() {
  return (
    <SavedEventsProvider>
      <MotionBackground />
      <Suspense fallback={<PortalLoadingFallback />}>
        <Routes>
          {/* Common Public Website */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/events" element={<EventListingPage />} />
            <Route path="/events/:slug" element={<EventDetailsPage />} />
            <Route path="/search" element={<SearchResultsPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Role-Specific Login Portals */}
            <Route path="/customer/login" element={<PortalLoginPage portal="customer" />} />
            <Route path="/organizer/login" element={<PortalLoginPage portal="organizer" />} />
            <Route path="/organizer/register" element={<OrganizerRegisterPage />} />
            <Route path="/admin/login" element={<PortalLoginPage portal="admin" />} />
            <Route path="/staff/login" element={<PortalLoginPage portal="staff" />} />
            <Route path="/login" element={<Navigate to="/customer/login" replace />} />
          </Route>

          {/* Independent Customer Dashboard (Lazy-Loaded) */}
          <Route
            path="/customer/dashboard/*"
            element={
              <RoleRoute allowedRoles={['CUSTOMER', 'ADMIN']} loginPath="/customer/login">
                <CustomerPortalRoutes />
              </RoleRoute>
            }
          />

          {/* Independent Organizer Dashboard (Lazy-Loaded) */}
          <Route
            path="/organizer/dashboard/*"
            element={
              <RoleRoute allowedRoles={['ORGANIZER', 'ADMIN']} loginPath="/organizer/login">
                <OrganizerPortalRoutes />
              </RoleRoute>
            }
          />

          {/* Independent Admin Dashboard (Lazy-Loaded) */}
          <Route
            path="/admin/dashboard/*"
            element={
              <RoleRoute allowedRoles={['ADMIN']} loginPath="/admin/login">
                <AdminPortalRoutes />
              </RoleRoute>
            }
          />

          {/* Independent Check-In Staff Dashboard (Lazy-Loaded) */}
          <Route
            path="/staff/dashboard/*"
            element={
              <RoleRoute
                allowedRoles={['ORGANIZER', 'ADMIN', 'STAFF']}
                allowCheckInStaff
                loginPath="/staff/login"
              >
                <StaffPortalRoutes />
              </RoleRoute>
            }
          />

          {/* Backward-Compatible Legacy Route Redirects */}
          <Route path="/dashboard" element={<Navigate to="/customer/dashboard" replace />} />
          <Route path="/bookings" element={<Navigate to="/customer/dashboard/bookings" replace />} />
          <Route path="/profile" element={<Navigate to="/customer/dashboard/profile" replace />} />
          <Route path="/organizer" element={<Navigate to="/organizer/dashboard" replace />} />
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/check-in" element={<Navigate to="/staff/dashboard" replace />} />

          {/* 404 Page */}
          <Route element={<PublicLayout />}>
            <Route
              path="*"
              element={
                <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-8 text-zinc-50">
                    <h1 className="text-2xl font-bold tracking-tight text-zinc-50">Page Not Found</h1>
                    <p className="mt-2 text-sm text-zinc-400">
                      The TicketBox page you requested does not exist.
                    </p>
                    <Link
                      to="/"
                      className="mt-6 inline-block rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500"
                    >
                      Back to Home
                    </Link>
                  </div>
                </div>
              }
            />
          </Route>
        </Routes>
      </Suspense>
    </SavedEventsProvider>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <IntroCurtain />
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
