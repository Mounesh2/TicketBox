import { useCallback, useEffect, useState } from 'react'
import { authApi } from '../api/authApi'
import { extractApiError } from '../api/client'
import ErrorAlert from '../components/ErrorAlert'
import LoadingSpinner from '../components/LoadingSpinner'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

export default function ProfilePage() {
  const { updateUserState } = useAuth()
  const { showToast } = useToast()

  const [profileForm, setProfileForm] = useState({
    email: '',
    role: '',
    full_name: '',
    phone_number: '',
    city: '',
    state: '',
    country: 'India',
    date_of_birth: '',
    preferred_language: 'en',
    bio: '',
  })
  const [profileErrors, setProfileErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)

  const [passwordForm, setPasswordForm] = useState({
    old_password: '',
    new_password: '',
    new_password_confirm: '',
  })
  const [passwordErrors, setPasswordErrors] = useState({})
  const [passwordServerError, setPasswordServerError] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  const loadProfile = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const data = await authApi.getProfile()
      setProfileForm({
        email: data.email || '',
        role: data.role || '',
        full_name: data.full_name || '',
        phone_number: data.phone_number || '',
        city: data.city || '',
        state: data.state || '',
        country: data.country || 'India',
        date_of_birth: data.date_of_birth || '',
        preferred_language: data.preferred_language || 'en',
        bio: data.bio || '',
      })
      updateUserState(data)
    } catch (err) {
      setLoadError(extractApiError(err, 'Unable to load your profile.'))
    } finally {
      setLoading(false)
    }
  }, [updateUserState])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  const handleProfileSubmit = async (e) => {
    e.preventDefault()
    if (!profileForm.full_name.trim()) {
      setProfileErrors({ full_name: 'Full name cannot be blank.' })
      return
    }
    setProfileErrors({})
    setSavingProfile(true)
    try {
      const payload = {
        full_name: profileForm.full_name.trim(),
        phone_number: profileForm.phone_number.trim(),
        city: profileForm.city.trim(),
        state: profileForm.state.trim(),
        country: profileForm.country.trim(),
        date_of_birth: profileForm.date_of_birth || null,
        preferred_language: profileForm.preferred_language.trim() || 'en',
        bio: profileForm.bio.trim(),
      }
      const updated = await authApi.updateProfile(payload)
      updateUserState(updated)
      showToast({
        title: 'Profile updated',
        message: 'Your profile changes have been saved.',
        variant: 'success',
      })
    } catch (err) {
      const msg = extractApiError(err, 'Could not update profile.')
      showToast({ title: 'Update failed', message: msg, variant: 'danger' })
    } finally {
      setSavingProfile(false)
    }
  }

  const handlePasswordSubmit = async (e) => {
    e.preventDefault()
    setPasswordServerError('')
    const nextErrors = {}
    if (!passwordForm.old_password) {
      nextErrors.old_password = 'Current password is required.'
    }
    if (!passwordForm.new_password || passwordForm.new_password.length < 8) {
      nextErrors.new_password = 'New password must be at least 8 characters.'
    }
    if (passwordForm.new_password !== passwordForm.new_password_confirm) {
      nextErrors.new_password_confirm = 'New passwords do not match.'
    }
    setPasswordErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSavingPassword(true)
    try {
      await authApi.changePassword(passwordForm)
      setPasswordForm({ old_password: '', new_password: '', new_password_confirm: '' })
      showToast({
        title: 'Password changed',
        message: 'Your password has been updated.',
        variant: 'success',
      })
    } catch (err) {
      const msg = extractApiError(err, 'Unable to change password.')
      setPasswordServerError(msg)
      showToast({ title: 'Password change failed', message: msg, variant: 'danger' })
    } finally {
      setSavingPassword(false)
    }
  }

  const inputClass = (hasError = false) =>
    `mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
      hasError
        ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
        : 'border-slate-300 focus:border-rose-500 focus:ring-rose-500/20'
    }`

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <LoadingSpinner label="Loading profile..." />
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <ErrorAlert message={loadError} onRetry={loadProfile} />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-3xl font-bold tracking-tight text-slate-900">My Profile</h1>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="mb-5 text-lg font-bold text-slate-900">Personal Information</h2>
            <form onSubmit={handleProfileSubmit} noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-email" className="block text-sm font-semibold text-slate-700">
                    Email
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    disabled
                    value={profileForm.email}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
                  />
                </div>
                <div>
                  <label htmlFor="profile-role" className="block text-sm font-semibold text-slate-700">
                    Role
                  </label>
                  <input
                    id="profile-role"
                    type="text"
                    disabled
                    value={profileForm.role}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="profile-full-name"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Full name
                  </label>
                  <input
                    id="profile-full-name"
                    type="text"
                    value={profileForm.full_name}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, full_name: e.target.value }))
                    }
                    className={inputClass(profileErrors.full_name)}
                  />
                  {profileErrors.full_name && (
                    <p className="mt-1 text-xs font-medium text-rose-600">
                      {profileErrors.full_name}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="profile-phone" className="block text-sm font-semibold text-slate-700">
                    Phone number
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    value={profileForm.phone_number}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, phone_number: e.target.value }))
                    }
                    className={inputClass()}
                  />
                </div>
                <div>
                  <label htmlFor="profile-city" className="block text-sm font-semibold text-slate-700">
                    City
                  </label>
                  <input
                    id="profile-city"
                    type="text"
                    value={profileForm.city}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, city: e.target.value }))
                    }
                    className={inputClass()}
                  />
                </div>
                <div>
                  <label htmlFor="profile-state" className="block text-sm font-semibold text-slate-700">
                    State
                  </label>
                  <input
                    id="profile-state"
                    type="text"
                    value={profileForm.state}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, state: e.target.value }))
                    }
                    className={inputClass()}
                  />
                </div>
                <div>
                  <label htmlFor="profile-country" className="block text-sm font-semibold text-slate-700">
                    Country
                  </label>
                  <input
                    id="profile-country"
                    type="text"
                    value={profileForm.country}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, country: e.target.value }))
                    }
                    className={inputClass()}
                  />
                </div>
                <div>
                  <label htmlFor="profile-dob" className="block text-sm font-semibold text-slate-700">
                    Date of birth
                  </label>
                  <input
                    id="profile-dob"
                    type="date"
                    value={profileForm.date_of_birth || ''}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, date_of_birth: e.target.value }))
                    }
                    className={inputClass()}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="profile-lang" className="block text-sm font-semibold text-slate-700">
                    Preferred language
                  </label>
                  <input
                    id="profile-lang"
                    type="text"
                    value={profileForm.preferred_language}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, preferred_language: e.target.value }))
                    }
                    className={inputClass()}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="profile-bio" className="block text-sm font-semibold text-slate-700">
                    Bio
                  </label>
                  <textarea
                    id="profile-bio"
                    rows={3}
                    value={profileForm.bio}
                    onChange={(e) =>
                      setProfileForm((prev) => ({ ...prev, bio: e.target.value }))
                    }
                    className={inputClass()}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="mt-6 rounded-xl bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-60"
              >
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="mb-5 text-lg font-bold text-slate-900">Change Password</h2>
            <ErrorAlert message={passwordServerError} />
            <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="old-password" className="block text-sm font-semibold text-slate-700">
                  Current password
                </label>
                <input
                  id="old-password"
                  type="password"
                  value={passwordForm.old_password}
                  onChange={(e) =>
                    setPasswordForm((prev) => ({ ...prev, old_password: e.target.value }))
                  }
                  className={inputClass(passwordErrors.old_password)}
                />
                {passwordErrors.old_password && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {passwordErrors.old_password}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="new-password" className="block text-sm font-semibold text-slate-700">
                  New password
                </label>
                <input
                  id="new-password"
                  type="password"
                  value={passwordForm.new_password}
                  onChange={(e) =>
                    setPasswordForm((prev) => ({ ...prev, new_password: e.target.value }))
                  }
                  className={inputClass(passwordErrors.new_password)}
                />
                {passwordErrors.new_password && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {passwordErrors.new_password}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="new-password-confirm"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Confirm new password
                </label>
                <input
                  id="new-password-confirm"
                  type="password"
                  value={passwordForm.new_password_confirm}
                  onChange={(e) =>
                    setPasswordForm((prev) => ({
                      ...prev,
                      new_password_confirm: e.target.value,
                    }))
                  }
                  className={inputClass(passwordErrors.new_password_confirm)}
                />
                {passwordErrors.new_password_confirm && (
                  <p className="mt-1 text-xs font-medium text-rose-600">
                    {passwordErrors.new_password_confirm}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={savingPassword}
                className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
