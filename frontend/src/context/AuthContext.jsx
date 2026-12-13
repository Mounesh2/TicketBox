import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { authApi } from '../api/authApi'
import { tokenStorage } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => tokenStorage.getStoredUser())
  const [isInitializing, setIsInitializing] = useState(() => Boolean(tokenStorage.getAccessToken()))

  const refreshProfile = useCallback(async () => {
    if (!tokenStorage.getAccessToken()) {
      setUser(null)
      setIsInitializing(false)
      return null
    }
    try {
      const profile = await authApi.getProfile()
      setUser(profile)
      tokenStorage.updateUser(profile)
      return profile
    } catch {
      tokenStorage.clearSession()
      setUser(null)
      return null
    } finally {
      setIsInitializing(false)
    }
  }, [])

  useEffect(() => {
    refreshProfile()
  }, [refreshProfile])

  const login = useCallback(async (credentials, portal = null) => {
    const data =
      portal && typeof authApi.loginPortal === 'function'
        ? await authApi.loginPortal(portal, credentials)
        : await authApi.login(credentials)
    tokenStorage.setSession({ tokens: data.tokens, user: data.user })
    setUser(data.user)
    return data
  }, [])

  const register = useCallback(async (payload) => {
    const data = await authApi.register(payload)
    tokenStorage.setSession({ tokens: data.tokens, user: data.user })
    setUser(data.user)
    return data
  }, [])

  const registerOrganizer = useCallback(async (payload) => {
    const data = await authApi.registerOrganizer(payload)
    tokenStorage.setSession({ tokens: data.tokens, user: data.user })
    setUser(data.user)
    return data
  }, [])

  const logout = useCallback(async () => {
    const refresh = tokenStorage.getRefreshToken()
    try {
      if (refresh) {
        await authApi.logout(refresh)
      }
    } finally {
      tokenStorage.clearSession()
      setUser(null)
    }
  }, [])

  const updateUserState = useCallback((updatedProfile) => {
    setUser(updatedProfile)
    tokenStorage.updateUser(updatedProfile)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user && tokenStorage.getAccessToken()),
        isInitializing,
        login,
        register,
        registerOrganizer,
        logout,
        refreshProfile,
        updateUserState,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}

export function useOptionalAuth() {
  return useContext(AuthContext)
}
