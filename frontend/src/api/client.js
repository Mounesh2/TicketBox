import axios from 'axios'

function normalizeApiBaseUrl(rawUrl) {
  const cleaned = (rawUrl || 'http://127.0.0.1:8000/api').trim().replace(/\/+$/, '')
  return cleaned.endsWith('/api') ? cleaned : `${cleaned}/api`
}

export const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL)

export const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '')

const ACCESS_KEY = 'ticketbox_access_token'
const REFRESH_KEY = 'ticketbox_refresh_token'
const USER_KEY = 'ticketbox_user'

export const tokenStorage = {
  getAccessToken: () => localStorage.getItem(ACCESS_KEY),
  getRefreshToken: () => localStorage.getItem(REFRESH_KEY),
  getStoredUser: () => {
    const raw = localStorage.getItem(USER_KEY)
    if (!raw) return null
    try {
      return JSON.parse(raw)
    } catch {
      return null
    }
  },
  setSession: ({ tokens, user }) => {
    if (tokens?.access) localStorage.setItem(ACCESS_KEY, tokens.access)
    if (tokens?.refresh) localStorage.setItem(REFRESH_KEY, tokens.refresh)
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
  },
  updateUser: (user) => {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
  },
  clearSession: () => {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
    localStorage.removeItem(USER_KEY)
  },
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  const token = tokenStorage.getAccessToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

let refreshPromise = null

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    const status = error.response?.status

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login/') &&
      !originalRequest.url?.includes('/auth/register/') &&
      !originalRequest.url?.includes('/auth/token/refresh/')
    ) {
      const refresh = tokenStorage.getRefreshToken()
      if (!refresh) {
        tokenStorage.clearSession()
        return Promise.reject(error)
      }

      originalRequest._retry = true
      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(`${API_BASE_URL}/auth/token/refresh/`, { refresh })
            .finally(() => {
              refreshPromise = null
            })
        }
        const refreshResp = await refreshPromise
        const tokens = {
          access: refreshResp.data.access,
          refresh: refreshResp.data.refresh || refresh,
        }
        tokenStorage.setSession({ tokens })
        originalRequest.headers.Authorization = `Bearer ${tokens.access}`
        return apiClient(originalRequest)
      } catch (refreshError) {
        tokenStorage.clearSession()
        return Promise.reject(refreshError)
      }
    }

    return Promise.reject(error)
  },
)

function flattenErrorValue(value, prefix = '') {
  if (value === null || value === undefined || value === '') return []
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return [prefix ? `${prefix}: ${value}` : String(value)]
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => flattenErrorValue(item, prefix))
  }
  if (typeof value === 'object') {
    return Object.entries(value).flatMap(([key, val]) => {
      const label = key.replace(/_/g, ' ')
      const nextPrefix = prefix ? `${prefix} · ${label}` : label
      return flattenErrorValue(val, nextPrefix)
    })
  }
  return [String(value)]
}

export function extractApiError(error, fallback = 'Something went wrong. Please try again.') {
  const data = error?.response?.data
  if (!data) {
    return error?.message || fallback
  }
  if (typeof data === 'string') {
    return data
  }
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return error?.message || fallback
  }
  if (data.detail) {
    return Array.isArray(data.detail) ? data.detail.join(' ') : String(data.detail)
  }
  if (Array.isArray(data.non_field_errors) && data.non_field_errors.length > 0) {
    return data.non_field_errors.join(' ')
  }
  const messages = Object.entries(data).flatMap(([field, value]) => {
    const label = field.replace(/_/g, ' ')
    return flattenErrorValue(value, label)
  })
  return messages.length > 0 ? messages.join(' ') : fallback
}

export default apiClient
