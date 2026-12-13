import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import LoadingSpinner from './LoadingSpinner'

export default function RoleRoute({
  allowedRoles = [],
  allowCheckInStaff = false,
  loginPath = '/customer/login',
  children,
}) {
  const { user, isAuthenticated, isInitializing } = useAuth()
  const location = useLocation()

  if (isInitializing) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <LoadingSpinner label="Checking permissions..." />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to={loginPath} replace state={{ from: location }} />
  }

  const isAuthorized =
    allowedRoles.includes(user?.role) || (allowCheckInStaff && Boolean(user?.is_check_in_staff))

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-8 text-zinc-50">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-50">Access Denied</h1>
          <p className="mt-2 text-sm text-zinc-400">
            This area is restricted to authorized {allowedRoles.join(' / ')} accounts.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-5 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-zinc-800"
            >
              Back to Home
            </Link>
            <Link
              to={loginPath}
              className="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500"
            >
              Switch Portal Account
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return children
}
