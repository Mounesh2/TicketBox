import { createContext, useCallback, useContext, useState } from 'react'

const ToastContext = createContext(null)

const VARIANT_CLASSES = {
  success: 'bg-emerald-600 text-white',
  danger: 'bg-rose-600 text-white',
  warning: 'bg-amber-500 text-slate-950',
  info: 'bg-indigo-600 text-white',
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    ({ title = 'Notice', message, variant = 'info', duration = 4000 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      setToasts((prev) => [...prev, { id, title, message, variant }])
      if (duration > 0) {
        setTimeout(() => dismissToast(id), duration)
      }
    },
    [dismissToast],
  )

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div
        className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2"
        aria-live="polite"
        aria-atomic="true"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="alert"
            className={`flex items-start justify-between gap-3 rounded-xl px-4 py-3 text-sm shadow-lg ${
              VARIANT_CLASSES[toast.variant] || VARIANT_CLASSES.info
            }`}
          >
            <div>
              <strong className="mr-1.5 font-semibold">{toast.title}:</strong>
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              aria-label="Close notification"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-0.5 opacity-80 transition hover:opacity-100"
            >
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  fillRule="evenodd"
                  d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return ctx
}

export function useOptionalToast() {
  return useContext(ToastContext)
}
