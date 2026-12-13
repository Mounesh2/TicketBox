import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { extractApiError } from '../api/client'
import { eventsApi } from '../api/eventsApi'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

const SavedEventsContext = createContext(null)

export function SavedEventsProvider({ children }) {
  const { isAuthenticated } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [savedEvents, setSavedEvents] = useState([])
  const [savedIds, setSavedIds] = useState([])
  const [hasLoaded, setHasLoaded] = useState(false)
  const [overrides, setOverrides] = useState({})
  const [loading, setLoading] = useState(false)

  const refreshSavedEvents = useCallback(async () => {
    if (!isAuthenticated || typeof eventsApi.getSavedEvents !== 'function') {
      setSavedEvents([])
      setSavedIds([])
      setHasLoaded(false)
      setOverrides({})
      return []
    }
    setLoading(true)
    try {
      const list = await eventsApi.getSavedEvents()
      const normalized = Array.isArray(list) ? list : []
      setSavedEvents(normalized)
      setSavedIds(normalized.map((ev) => ev.id))
      setHasLoaded(true)
      setOverrides({})
      return normalized
    } catch {
      return []
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    refreshSavedEvents()
  }, [refreshSavedEvents])

  const isEventSaved = useCallback(
    (eventId, fallbackSaved = false) => {
      if (!eventId || !isAuthenticated) return false
      if (Object.prototype.hasOwnProperty.call(overrides, eventId)) {
        return Boolean(overrides[eventId])
      }
      if (hasLoaded) return savedIds.includes(eventId)
      return savedIds.includes(eventId) || Boolean(fallbackSaved)
    },
    [hasLoaded, isAuthenticated, overrides, savedIds],
  )

  const toggleSaveEvent = useCallback(
    async (event) => {
      if (!event?.id) return null
      if (!isAuthenticated) {
        showToast({
          title: 'Sign in required',
          message: 'Sign in to save events to your wishlist.',
          variant: 'info',
        })
        navigate('/customer/login', { state: { from: location } })
        return null
      }
      if (typeof eventsApi.toggleSaveEvent !== 'function') return null

      try {
        const res = await eventsApi.toggleSaveEvent(event.id)
        const nowSaved = Boolean(res?.saved)
        setOverrides((prev) => ({ ...prev, [event.id]: nowSaved }))
        setSavedIds((prev) =>
          nowSaved
            ? prev.includes(event.id)
              ? prev
              : [event.id, ...prev]
            : prev.filter((id) => id !== event.id),
        )
        setSavedEvents((prev) =>
          nowSaved
            ? prev.some((ev) => ev.id === event.id)
              ? prev
              : [{ ...event, is_saved: true }, ...prev]
            : prev.filter((ev) => ev.id !== event.id),
        )
        showToast({
          title: nowSaved ? 'Saved to wishlist' : 'Removed from wishlist',
          message: nowSaved
            ? `${event.title} added to your Saved Events.`
            : `${event.title} removed from your Saved Events.`,
          variant: nowSaved ? 'success' : 'info',
        })
        return res
      } catch (err) {
        showToast({
          title: 'Wishlist update failed',
          message: extractApiError(err, 'Could not update saved events.'),
          variant: 'danger',
        })
        return null
      }
    },
    [isAuthenticated, location, navigate, showToast],
  )

  return (
    <SavedEventsContext.Provider
      value={{
        savedEvents,
        savedIds,
        loading,
        isEventSaved,
        toggleSaveEvent,
        refreshSavedEvents,
      }}
    >
      {children}
    </SavedEventsContext.Provider>
  )
}

export function useOptionalSavedEvents() {
  return useContext(SavedEventsContext)
}
