import jsQR from 'jsqr'
import { useCallback, useEffect, useRef, useState } from 'react'
import { checkInApi } from '../../api/checkInApi'
import { extractApiError } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import { formatEventDateTime } from '../../utils/formatters'

function decodeImageDataToQr(ctx, width, height) {
  if (!width || !height) return null
  const imageData = ctx.getImageData(0, 0, width, height)
  const decoded = jsQR(imageData.data, width, height, { inversionAttempts: 'dontInvert' })
  return decoded?.data || null
}

function isQrTokenValue(value) {
  return (
    value.startsWith('ticketbox://ticket/') ||
    value.startsWith('eventease://ticket/') ||
    value.length > 24
  )
}

function buildLookupPayload({ ticketCode, qrToken, rawValue, selectedEventId, gateName, notes }) {
  const value = (rawValue || '').trim()
  const isQr = value ? isQrTokenValue(value) : false
  const resolvedCode = ticketCode || (value && !isQr ? value : '')
  const resolvedQr = qrToken || (value && isQr ? value : '')

  const payload = {
    ticket_code: resolvedCode,
    qr_token: resolvedQr,
    gate_name: gateName.trim(),
    notes: notes.trim(),
  }
  if (selectedEventId) {
    payload.event_id = Number(selectedEventId)
  }
  return payload
}

export default function QrScannerPanel({
  selectedEventId = null,
  onCheckedIn,
  onPerformCheckIn,
  onValidateTicket,
  showValidateButton = true,
  dark = false,
}) {
  const { showToast } = useToast()
  const [codeInput, setCodeInput] = useState('')
  const [gateName, setGateName] = useState('Main Gate')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [feedback, setFeedback] = useState(null)

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const timerRef = useRef(null)
  const lastScannedRef = useRef({ value: '', at: 0 })

  const stopCamera = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  useEffect(() => () => stopCamera(), [stopCamera])

  const submitCheckIn = useCallback(
    async (lookup) => {
      const payload = buildLookupPayload({
        ...lookup,
        selectedEventId,
        gateName,
        notes,
      })
      if (!payload.ticket_code && !payload.qr_token) return

      setSubmitting(true)
      try {
        const execFn = onPerformCheckIn || checkInApi.performCheckIn
        const result = await execFn(payload)
        setCodeInput('')
        setFeedback({
          type: 'success',
          mode: 'checked_in',
          title: 'Check-In Successful',
          detail: `${result.ticket_code} checked in at ${result.gate_name || 'Main Gate'}.`,
          data: result,
        })
        showToast({
          title: 'Checked in',
          message: `${result.ticket_code} (${result.attendee_name}) checked in.`,
          variant: 'success',
        })
        if (onCheckedIn) {
          await onCheckedIn(result)
        }
      } catch (err) {
        const message = extractApiError(err, 'Ticket check-in rejected.')
        setFeedback({
          type: 'error',
          title: 'Check-In Rejected',
          detail: message,
        })
        showToast({
          title: 'Check-in failed',
          message,
          variant: 'danger',
        })
      } finally {
        setSubmitting(false)
      }
    },
    [gateName, notes, onCheckedIn, onPerformCheckIn, selectedEventId, showToast],
  )

  const handleValidateOnly = async () => {
    const payload = buildLookupPayload({
      rawValue: codeInput,
      selectedEventId,
      gateName,
      notes,
    })
    if (!payload.ticket_code && !payload.qr_token) return

    setSubmitting(true)
    try {
      const validateFn = onValidateTicket || checkInApi.validateTicket
      const result = await validateFn(payload)
      setFeedback({
        type: 'success',
        mode: 'validated',
        title: 'Valid Ticket — Ready for Entry',
        detail: `${result.ticket_code} is valid for ${result.attendee_name} (${result.ticket_type_name}).`,
        data: result,
      })
      showToast({
        title: 'Ticket valid',
        message: `${result.ticket_code} verified for ${result.event_title}.`,
        variant: 'success',
      })
    } catch (err) {
      const message = extractApiError(err, 'Ticket validation rejected.')
      setFeedback({
        type: 'error',
        title: 'Validation Rejected',
        detail: message,
      })
      showToast({
        title: 'Validation failed',
        message,
        variant: 'danger',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleDetectedToken = useCallback(
    (qrValue) => {
      const now = Date.now()
      if (lastScannedRef.current.value === qrValue && now - lastScannedRef.current.at < 3500) {
        return
      }
      lastScannedRef.current = { value: qrValue, at: now }
      setCodeInput(qrValue)
      stopCamera()
      submitCheckIn({ rawValue: qrValue })
    },
    [stopCamera, submitCheckIn],
  )

  const startCamera = async () => {
    setCameraError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. Upload a QR image or enter Ticket ID below.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      streamRef.current = stream
      setCameraActive(true)
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }

      timerRef.current = setInterval(async () => {
        const video = videoRef.current
        const canvas = canvasRef.current
        if (!video || !canvas || video.readyState < 2) return
        const w = video.videoWidth
        const h = video.videoHeight
        if (!w || !h) return
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(video, 0, 0, w, h)

        let detected = decodeImageDataToQr(ctx, w, h)
        if (!detected && typeof window !== 'undefined' && 'BarcodeDetector' in window) {
          try {
            const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
            const codes = await detector.detect(canvas)
            if (codes?.length) {
              detected = codes[0].rawValue
            }
          } catch {
            // Fall through to next frame
          }
        }
        if (detected) {
          handleDetectedToken(detected)
        }
      }, 250)
    } catch (err) {
      setCameraError(err?.message || 'Unable to start camera. Check browser camera permissions.')
      stopCamera()
    }
  }

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setCameraError('')
    const objectUrl = URL.createObjectURL(file)
    try {
      const img = new Image()
      await new Promise((resolve, reject) => {
        img.onload = resolve
        img.onerror = reject
        img.src = objectUrl
      })
      const canvas = canvasRef.current || document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0)

      let detected = decodeImageDataToQr(ctx, img.width, img.height)
      if (!detected && typeof window !== 'undefined' && 'BarcodeDetector' in window) {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
        const codes = await detector.detect(canvas)
        if (codes?.length) detected = codes[0].rawValue
      }

      if (!detected) {
        const msg = 'No valid TicketBox QR code was detected in that image.'
        setFeedback({ type: 'error', title: 'QR Not Found', detail: msg })
        showToast({ title: 'Scan failed', message: msg, variant: 'danger' })
        return
      }
      setCodeInput(detected)
      await submitCheckIn({ rawValue: detected })
    } catch {
      const msg = 'Could not read QR image file.'
      setFeedback({ type: 'error', title: 'Image Read Failed', detail: msg })
      showToast({ title: 'Scan failed', message: msg, variant: 'danger' })
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  }

  const handleManualSubmit = (e) => {
    e.preventDefault()
    if (!codeInput.trim()) return
    submitCheckIn({ rawValue: codeInput })
  }

  return (
    <div
      className={`rounded-xl border p-6 ${
        dark ? 'border-zinc-800 bg-zinc-900 text-zinc-100' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={`text-lg font-bold ${dark ? 'text-zinc-50' : 'text-slate-900'}`}>
            QR Ticket Scanner & Entry Verification
          </h2>
          <p className={`text-xs ${dark ? 'text-zinc-400' : 'text-slate-500'}`}>
            Scan using device camera, upload a ticket QR image, or enter a Ticket ID / QR token.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!cameraActive ? (
            <button
              type="button"
              onClick={startCamera}
              className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-500"
            >
              Start Camera Scan
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className={`rounded-lg border px-3.5 py-2 text-xs font-semibold ${
                dark
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20'
                  : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
              }`}
            >
              Stop Camera
            </button>
          )}
          <label
            className={`cursor-pointer rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
              dark
                ? 'border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Scan QR Image
            <input
              type="file"
              accept="image/*"
              aria-label="Scan QR image"
              onChange={handleImageUpload}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {cameraError && (
        <div
          role="alert"
          className={`mb-4 rounded-lg border p-3 text-xs ${
            dark
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          {cameraError}
        </div>
      )}

      <div className={cameraActive ? 'mb-4 overflow-hidden rounded-xl border border-zinc-700 bg-black' : 'hidden'}>
        <video ref={videoRef} playsInline muted className="mx-auto max-h-72 w-full object-contain" />
      </div>
      <canvas ref={canvasRef} className="hidden" />

      <form onSubmit={handleManualSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-5">
          <input
            type="text"
            aria-label="Ticket code or QR token"
            placeholder="Ticket ID (TCK-...) or ticketbox://ticket/..."
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            className={`w-full rounded-lg border px-3.5 py-2.5 text-sm ${
              dark
                ? 'border-zinc-700 bg-zinc-950 text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none'
                : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
            }`}
          />
        </div>
        <div className="sm:col-span-3">
          <input
            type="text"
            aria-label="Gate name"
            placeholder="Gate name"
            value={gateName}
            onChange={(e) => setGateName(e.target.value)}
            className={`w-full rounded-lg border px-3.5 py-2.5 text-sm ${
              dark
                ? 'border-zinc-700 bg-zinc-950 text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none'
                : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
            }`}
          />
        </div>
        <div className="sm:col-span-4 flex gap-2">
          {showValidateButton && (
            <button
              type="button"
              onClick={handleValidateOnly}
              disabled={submitting || !codeInput.trim()}
              className={`flex-1 rounded-lg border px-3 py-2.5 text-xs font-semibold transition disabled:opacity-50 ${
                dark
                  ? 'border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              Validate Only
            </button>
          )}
          <button
            type="submit"
            disabled={submitting || !codeInput.trim()}
            className="flex-1 rounded-lg bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
          >
            {submitting ? 'Checking...' : 'Check In'}
          </button>
        </div>
        <div className="sm:col-span-12">
          <input
            type="text"
            aria-label="Check-in notes"
            placeholder="Optional gate notes (e.g. ID verified)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={`w-full rounded-lg border px-3.5 py-2 text-xs ${
              dark
                ? 'border-zinc-700 bg-zinc-950 text-zinc-200 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          />
        </div>
      </form>

      {feedback && (
        <div
          role={feedback.type === 'success' ? 'status' : 'alert'}
          className={`mt-4 rounded-xl border p-4 text-sm ${
            feedback.type === 'success'
              ? dark
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : dark
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold">{feedback.title}</div>
            {feedback.data?.ticket_code && (
              <span
                className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                  dark ? 'bg-zinc-950 text-zinc-100' : 'bg-white/80'
                }`}
              >
                {feedback.data.ticket_code}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs">{feedback.detail}</p>
          {feedback.type === 'success' && feedback.data && (
            <div
              className={`mt-2 grid grid-cols-1 gap-1 border-t pt-2 text-xs sm:grid-cols-3 ${
                dark ? 'border-emerald-500/20' : 'border-emerald-200/70'
              }`}
            >
              <div>
                <span className={dark ? 'text-emerald-400' : 'text-emerald-700'}>Attendee:</span>{' '}
                <strong>{feedback.data.attendee_name}</strong>
              </div>
              <div>
                <span className={dark ? 'text-emerald-400' : 'text-emerald-700'}>Event / Tier:</span>{' '}
                <strong>
                  {feedback.data.event_title} · {feedback.data.ticket_type_name}
                </strong>
              </div>
              <div>
                <span className={dark ? 'text-emerald-400' : 'text-emerald-700'}>
                  {feedback.mode === 'checked_in' ? 'Checked In At:' : 'Booking Ref:'}
                </span>{' '}
                <strong>
                  {feedback.mode === 'checked_in' && feedback.data.checked_in_at
                    ? formatEventDateTime(feedback.data.checked_in_at)
                    : feedback.data.booking_reference}
                </strong>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
