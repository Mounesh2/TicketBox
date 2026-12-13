import { Film, ImagePlus, Loader2, Pencil, Trash2, Video } from 'lucide-react'
import { useState } from 'react'
import { extractApiError } from '../../api/client'
import { organizerApi } from '../../api/organizerApi'
import { useToast } from '../../context/ToastContext'
import {
  formatEventDateTime,
  formatPaise,
  resolveEventPosterUrl,
  resolveMediaUrl,
} from '../../utils/formatters'
import { getYouTubeEmbedUrl } from '../../utils/youtube'
import OrganizerSeatingPanel from './OrganizerSeatingPanel'

const EMPTY_EVENT_FORM = {
  category: '',
  title: '',
  description: '',
  venue_name: '',
  address: '',
  city: '',
  state: '',
  start_datetime: '',
  end_datetime: '',
  capacity: '100',
  poster_url: '',
  promo_video_url: '',
  youtube_video_url: '',
}

const EMPTY_TICKET_FORM = {
  name: '',
  description: '',
  price_inr: '',
  total_quantity: '',
  max_per_booking: '10',
}

function toLocalDateTimeInput(isoValue) {
  if (!isoValue) return ''
  const parsed = new Date(isoValue)
  if (Number.isNaN(parsed.getTime())) return ''
  const offsetMs = parsed.getTimezoneOffset() * 60000
  return new Date(parsed.getTime() - offsetMs).toISOString().slice(0, 16)
}

const DARK_INPUT_CLASS =
  'mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none'

const DARK_LABEL_CLASS = 'block text-xs font-semibold text-zinc-300'

export default function OrganizerEventsTab({ events, categories, onRefresh }) {
  const { showToast } = useToast()
  const [eventForm, setEventForm] = useState(EMPTY_EVENT_FORM)
  const [posterFile, setPosterFile] = useState(null)
  const [posterPreviewUrl, setPosterPreviewUrl] = useState('')
  const [promoVideoFile, setPromoVideoFile] = useState(null)
  const [pendingGallery, setPendingGallery] = useState([])
  const [pendingPhotoUrl, setPendingPhotoUrl] = useState('')
  const [pendingPhotoCaption, setPendingPhotoCaption] = useState('')
  const [createError, setCreateError] = useState('')
  const [creatingEvent, setCreatingEvent] = useState(false)

  // Single active drawer per event card: { eventId, mode: 'edit' | 'seating' | 'gallery' } | null
  const [activePanel, setActivePanel] = useState(null)

  const [editCategory, setEditCategory] = useState('')
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editVenue, setEditVenue] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [editCity, setEditCity] = useState('')
  const [editState, setEditState] = useState('')
  const [editStartDatetime, setEditStartDatetime] = useState('')
  const [editEndDatetime, setEditEndDatetime] = useState('')
  const [editCapacity, setEditCapacity] = useState('')
  const [editPosterUrl, setEditPosterUrl] = useState('')
  const [editPosterFile, setEditPosterFile] = useState(null)
  const [editPromoVideoUrl, setEditPromoVideoUrl] = useState('')
  const [editPromoVideoFile, setEditPromoVideoFile] = useState(null)
  const [editYoutubeVideoUrl, setEditYoutubeVideoUrl] = useState('')
  const [editError, setEditError] = useState('')

  const [ticketForms, setTicketForms] = useState({})
  const [editingTier, setEditingTier] = useState(null)
  const [galleryUrlInputs, setGalleryUrlInputs] = useState({})
  const [busyId, setBusyId] = useState(null)

  const populateEditFields = (ev) => {
    setEditError('')
    setEditCategory(ev.category ? String(ev.category) : '')
    setEditTitle(ev.title || '')
    setEditDescription(ev.description || '')
    setEditVenue(ev.venue_name || '')
    setEditAddress(ev.address || '')
    setEditCity(ev.city || '')
    setEditState(ev.state || '')
    setEditStartDatetime(toLocalDateTimeInput(ev.start_datetime))
    setEditEndDatetime(toLocalDateTimeInput(ev.end_datetime))
    setEditCapacity(String(ev.capacity || ''))
    setEditPosterUrl(ev.poster_url || '')
    setEditPosterFile(null)
    setEditPromoVideoUrl(ev.promo_video_url || '')
    setEditYoutubeVideoUrl(ev.youtube_video_url || '')
  }

  const toggleEventPanel = (ev, mode) => {
    setActivePanel((prev) => {
      if (prev && prev.eventId === ev.id && prev.mode === mode) {
        return null
      }
      if (mode === 'edit') {
        populateEditFields(ev)
      }
      return { eventId: ev.id, mode }
    })
  }

  const handleCreateEvent = async (e) => {
    e.preventDefault()
    setCreateError('')
    if (
      !eventForm.category ||
      !eventForm.title.trim() ||
      !eventForm.venue_name.trim() ||
      !eventForm.city.trim() ||
      !eventForm.start_datetime ||
      !eventForm.end_datetime
    ) {
      const msg = 'Fill in category, title, venue, city, and event dates.'
      setCreateError(msg)
      showToast({ title: 'Validation error', message: msg, variant: 'danger' })
      return
    }

    const startDate = new Date(eventForm.start_datetime)
    const endDate = new Date(eventForm.end_datetime)
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      const msg = 'Enter valid start and end dates for the event.'
      setCreateError(msg)
      showToast({ title: 'Validation error', message: msg, variant: 'danger' })
      return
    }
    if (endDate <= startDate) {
      const msg = 'Event end date and time must be after the start date and time.'
      setCreateError(msg)
      showToast({ title: 'Validation error', message: msg, variant: 'danger' })
      return
    }
    if (eventForm.youtube_video_url.trim() && !getYouTubeEmbedUrl(eventForm.youtube_video_url)) {
      const msg = 'Provide a valid youtube.com or youtu.be video link.'
      setCreateError(msg)
      showToast({ title: 'Invalid YouTube link', message: msg, variant: 'danger' })
      return
    }

    setCreatingEvent(true)
    try {
      const created = await organizerApi.createEvent({
        category: Number(eventForm.category),
        title: eventForm.title.trim(),
        description: eventForm.description.trim() || eventForm.title.trim(),
        venue_name: eventForm.venue_name.trim(),
        address: eventForm.address.trim(),
        city: eventForm.city.trim(),
        state: eventForm.state.trim(),
        start_datetime: startDate.toISOString(),
        end_datetime: endDate.toISOString(),
        capacity: Number(eventForm.capacity),
        poster_url: eventForm.poster_url.trim() || null,
        promo_video_url: eventForm.promo_video_url.trim() || null,
        youtube_video_url: eventForm.youtube_video_url.trim() || null,
      })

      let mediaUploadError = ''
      try {
        if (created?.id && posterFile && typeof organizerApi.uploadPoster === 'function') {
          await organizerApi.uploadPoster(created.id, posterFile)
        }
        if (created?.id && promoVideoFile && typeof organizerApi.uploadPromoVideo === 'function') {
          await organizerApi.uploadPromoVideo(created.id, promoVideoFile)
        }
        if (
          created?.id &&
          pendingGallery.length > 0 &&
          typeof organizerApi.addGalleryImage === 'function'
        ) {
          for (let i = 0; i < pendingGallery.length; i += 1) {
            const item = pendingGallery[i]
            await organizerApi.addGalleryImage(created.id, {
              file: item.file || null,
              imageUrl: item.imageUrl || '',
              caption: item.caption || '',
              sortOrder: i,
            })
          }
        }
      } catch (mediaErr) {
        mediaUploadError = extractApiError(mediaErr, 'Some media files failed to upload.')
      }

      setEventForm(EMPTY_EVENT_FORM)
      setPosterFile(null)
      setPosterPreviewUrl('')
      setPromoVideoFile(null)
      setPendingGallery([])
      setPendingPhotoUrl('')
      setPendingPhotoCaption('')

      if (mediaUploadError) {
        setCreateError(
          `Event "${created?.title || 'Event'}" was created, but media upload failed: ${mediaUploadError}`,
        )
        showToast({
          title: 'Event created (media warning)',
          message: `Event saved, but poster/gallery upload failed: ${mediaUploadError}`,
          variant: 'danger',
        })
      } else {
        showToast({
          title: 'Event created',
          message: 'Submitted for admin approval.',
          variant: 'success',
        })
      }
      await onRefresh()
    } catch (err) {
      const msg = extractApiError(err, 'Could not create event.')
      setCreateError(msg)
      showToast({ title: 'Create event failed', message: msg, variant: 'danger' })
    } finally {
      setCreatingEvent(false)
    }
  }

  const handleSaveEdit = async (ev) => {
    const eventId = ev.id
    setEditError('')
    const parsedCapacity = Number(editCapacity)
    if (!editTitle.trim() || !editVenue.trim() || !editCity.trim()) {
      const msg = 'Event title, venue name, and city are required.'
      setEditError(msg)
      showToast({ title: 'Validation error', message: msg, variant: 'danger' })
      return
    }
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      const msg = 'Total capacity must be a positive whole number.'
      setEditError(msg)
      showToast({ title: 'Validation error', message: msg, variant: 'danger' })
      return
    }
    if (editYoutubeVideoUrl.trim() && !getYouTubeEmbedUrl(editYoutubeVideoUrl)) {
      const msg = 'Provide a valid youtube.com or youtu.be video link.'
      setEditError(msg)
      showToast({ title: 'Invalid YouTube link', message: msg, variant: 'danger' })
      return
    }

    const baseFields = {
      title: editTitle.trim(),
      description: editDescription.trim() || editTitle.trim(),
      venue_name: editVenue.trim(),
      address: editAddress.trim(),
      city: editCity.trim(),
      state: editState.trim(),
      capacity: parsedCapacity,
      poster_url: editPosterUrl.trim() || null,
      promo_video_url: editPromoVideoUrl.trim() || null,
      youtube_video_url: editYoutubeVideoUrl.trim() || null,
    }
    if (editCategory) {
      baseFields.category = Number(editCategory)
    }

    if (editStartDatetime && editEndDatetime) {
      const nextStart = new Date(editStartDatetime)
      const nextEnd = new Date(editEndDatetime)
      if (
        Number.isNaN(nextStart.getTime()) ||
        Number.isNaN(nextEnd.getTime()) ||
        nextEnd <= nextStart
      ) {
        const msg = 'Event end date and time must be after start date and time.'
        setEditError(msg)
        showToast({ title: 'Validation error', message: msg, variant: 'danger' })
        return
      }
      if (editStartDatetime !== toLocalDateTimeInput(ev.start_datetime)) {
        baseFields.start_datetime = nextStart.toISOString()
      }
      if (editEndDatetime !== toLocalDateTimeInput(ev.end_datetime)) {
        baseFields.end_datetime = nextEnd.toISOString()
      }
    }

    setBusyId(eventId)
    try {
      if (editPosterFile) {
        const formData = new FormData()
        Object.entries(baseFields).forEach(([key, value]) => {
          formData.append(key, value === null ? '' : String(value))
        })
        formData.append('banner_image', editPosterFile)
        await organizerApi.updateEvent(eventId, formData)
      } else {
        await organizerApi.updateEvent(eventId, baseFields)
      }
      if (editPromoVideoFile && typeof organizerApi.uploadPromoVideo === 'function') {
        await organizerApi.uploadPromoVideo(eventId, editPromoVideoFile)
      }
      setActivePanel(null)
      setEditPosterFile(null)
      setEditPromoVideoFile(null)
      showToast({ title: 'Event updated', message: 'Changes saved.', variant: 'success' })
      await onRefresh()
    } catch (err) {
      const msg = extractApiError(err, 'Could not update event.')
      setEditError(msg)
      showToast({ title: 'Update failed', message: msg, variant: 'danger' })
    } finally {
      setBusyId(null)
    }
  }

  const handleResubmitEvent = async (eventId) => {
    if (typeof organizerApi.resubmitEvent !== 'function') return
    setBusyId(eventId)
    try {
      await organizerApi.resubmitEvent(eventId)
      showToast({
        title: 'Resubmitted',
        message: 'Event moved back to pending admin approval.',
        variant: 'success',
      })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Resubmit failed',
        message: extractApiError(err, 'Could not resubmit event.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  const handleAddExistingGalleryFile = async (eventId, file) => {
    if (!file || typeof organizerApi.addGalleryImage !== 'function') return
    setBusyId(eventId)
    try {
      await organizerApi.addGalleryImage(eventId, { file })
      showToast({ title: 'Photo added', message: 'Gallery image uploaded.', variant: 'success' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Upload failed',
        message: extractApiError(err, 'Could not upload gallery photo.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  const handleAddExistingGalleryUrl = async (eventId) => {
    const entry = galleryUrlInputs[eventId] || { url: '', caption: '' }
    if (!entry.url.trim() || typeof organizerApi.addGalleryImage !== 'function') return
    setBusyId(eventId)
    try {
      await organizerApi.addGalleryImage(eventId, {
        imageUrl: entry.url.trim(),
        caption: entry.caption.trim(),
      })
      setGalleryUrlInputs((prev) => ({ ...prev, [eventId]: { url: '', caption: '' } }))
      showToast({ title: 'Photo added', message: 'Gallery image linked.', variant: 'success' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Add photo failed',
        message: extractApiError(err, 'Could not add gallery image URL.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteGalleryImage = async (eventId, imageId) => {
    if (typeof organizerApi.deleteGalleryImage !== 'function') return
    setBusyId(eventId)
    try {
      await organizerApi.deleteGalleryImage(eventId, imageId)
      showToast({ title: 'Photo removed', message: 'Gallery updated.', variant: 'info' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Remove failed',
        message: extractApiError(err, 'Could not delete gallery photo.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteEvent = async (eventId) => {
    setBusyId(eventId)
    try {
      await organizerApi.deleteEvent(eventId)
      showToast({ title: 'Event deleted', message: 'Event removed.', variant: 'info' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Delete blocked',
        message: extractApiError(err, 'Unable to delete event.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  const handlePosterChange = async (eventId, file) => {
    if (!file) return
    setBusyId(eventId)
    try {
      await organizerApi.uploadPoster(eventId, file)
      showToast({ title: 'Poster uploaded', message: 'Event banner updated.', variant: 'success' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Poster upload failed',
        message: extractApiError(err, 'Could not upload poster.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  const getTicketForm = (eventId) => ticketForms[eventId] || EMPTY_TICKET_FORM

  const updateTicketForm = (eventId, field, value) => {
    setTicketForms((prev) => ({
      ...prev,
      [eventId]: { ...getTicketForm(eventId), [field]: value },
    }))
  }

  const handleAddTicketType = async (e, eventId) => {
    e.preventDefault()
    const tf = getTicketForm(eventId)
    const priceInr = Number(tf.price_inr)
    const qty = Number(tf.total_quantity)
    const maxPer = Number(tf.max_per_booking || 10)
    if (
      !tf.name.trim() ||
      tf.price_inr === '' ||
      Number.isNaN(priceInr) ||
      priceInr < 0 ||
      !qty ||
      qty < 1 ||
      maxPer < 1 ||
      maxPer > qty
    ) {
      showToast({
        title: 'Invalid ticket category',
        message:
          'Provide a tier name, price (>= 0), quantity (>= 1), and max per booking (<= quantity).',
        variant: 'danger',
      })
      return
    }
    setBusyId(eventId)
    try {
      await organizerApi.createTicketType(eventId, {
        name: tf.name.trim(),
        description: tf.description.trim(),
        price_paise: Math.round(priceInr * 100),
        total_quantity: qty,
        max_per_booking: maxPer,
      })
      setTicketForms((prev) => ({ ...prev, [eventId]: EMPTY_TICKET_FORM }))
      showToast({ title: 'Ticket category added', message: `${tf.name} created.`, variant: 'success' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Ticket add failed',
        message: extractApiError(err, 'Could not create ticket category.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  const startEditTier = (eventId, tt) => {
    setEditingTier({
      eventId,
      id: tt.id,
      name: tt.name || '',
      description: tt.description || '',
      price_inr: String((tt.price_paise ?? 0) / 100),
      total_quantity: String(tt.total_quantity ?? 1),
      max_per_booking: String(tt.max_per_booking ?? 10),
    })
  }

  const handleSaveEditTier = async (e) => {
    e.preventDefault()
    if (!editingTier) return
    const priceInr = Number(editingTier.price_inr)
    const qty = Number(editingTier.total_quantity)
    const maxPer = Number(editingTier.max_per_booking || 10)
    if (
      !editingTier.name.trim() ||
      editingTier.price_inr === '' ||
      Number.isNaN(priceInr) ||
      priceInr < 0 ||
      !qty ||
      qty < 1 ||
      maxPer < 1 ||
      maxPer > qty
    ) {
      showToast({
        title: 'Invalid ticket category',
        message:
          'Provide a tier name, price (>= 0), quantity (>= 1), and max per booking (<= quantity).',
        variant: 'danger',
      })
      return
    }
    setBusyId(editingTier.eventId)
    try {
      await organizerApi.updateTicketType(editingTier.eventId, editingTier.id, {
        name: editingTier.name.trim(),
        description: editingTier.description.trim(),
        price_paise: Math.round(priceInr * 100),
        total_quantity: qty,
        max_per_booking: maxPer,
      })
      setEditingTier(null)
      showToast({ title: 'Ticket category updated', message: 'Changes saved.', variant: 'success' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Update failed',
        message: extractApiError(err, 'Could not update ticket category.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteTicketType = async (eventId, ticketTypeId) => {
    setBusyId(eventId)
    try {
      await organizerApi.deleteTicketType(eventId, ticketTypeId)
      showToast({ title: 'Ticket category removed', message: 'Deleted.', variant: 'info' })
      await onRefresh()
    } catch (err) {
      showToast({
        title: 'Delete failed',
        message: extractApiError(err, 'Cannot delete ticket category.'),
        variant: 'danger',
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-8">
      {/* Create Event Card */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
        <h2 className="mb-4 text-lg font-bold tracking-tight text-zinc-50">Create New Event</h2>
        {createError && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-300"
          >
            {createError}
          </div>
        )}
        <form onSubmit={handleCreateEvent} className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="org-ev-category" className={DARK_LABEL_CLASS}>
              Category
            </label>
            <select
              id="org-ev-category"
              value={eventForm.category}
              onChange={(e) => setEventForm((prev) => ({ ...prev, category: e.target.value }))}
              className={DARK_INPUT_CLASS}
            >
              <option value="">Select category</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="org-ev-title" className={DARK_LABEL_CLASS}>
              Event Title
            </label>
            <input
              id="org-ev-title"
              type="text"
              placeholder="Sunburn Arena Pune"
              value={eventForm.title}
              onChange={(e) => setEventForm((prev) => ({ ...prev, title: e.target.value }))}
              className={DARK_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="org-ev-capacity" className={DARK_LABEL_CLASS}>
              Capacity
            </label>
            <input
              id="org-ev-capacity"
              type="number"
              min="1"
              value={eventForm.capacity}
              onChange={(e) => setEventForm((prev) => ({ ...prev, capacity: e.target.value }))}
              className={`${DARK_INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="org-ev-venue" className={DARK_LABEL_CLASS}>
              Venue Name
            </label>
            <input
              id="org-ev-venue"
              type="text"
              placeholder="Mahalaxmi Lawns"
              value={eventForm.venue_name}
              onChange={(e) => setEventForm((prev) => ({ ...prev, venue_name: e.target.value }))}
              className={DARK_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="org-ev-city" className={DARK_LABEL_CLASS}>
              City
            </label>
            <input
              id="org-ev-city"
              type="text"
              placeholder="Pune"
              value={eventForm.city}
              onChange={(e) => setEventForm((prev) => ({ ...prev, city: e.target.value }))}
              className={DARK_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="org-ev-address" className={DARK_LABEL_CLASS}>
              Address
            </label>
            <input
              id="org-ev-address"
              type="text"
              placeholder="Kharadi Road"
              value={eventForm.address}
              onChange={(e) => setEventForm((prev) => ({ ...prev, address: e.target.value }))}
              className={DARK_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="org-ev-start" className={DARK_LABEL_CLASS}>
              Start Date &amp; Time
            </label>
            <input
              id="org-ev-start"
              type="datetime-local"
              value={eventForm.start_datetime}
              onChange={(e) => setEventForm((prev) => ({ ...prev, start_datetime: e.target.value }))}
              className={DARK_INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="org-ev-end" className={DARK_LABEL_CLASS}>
              End Date &amp; Time
            </label>
            <input
              id="org-ev-end"
              type="datetime-local"
              value={eventForm.end_datetime}
              onChange={(e) => setEventForm((prev) => ({ ...prev, end_datetime: e.target.value }))}
              className={DARK_INPUT_CLASS}
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="org-ev-desc" className={DARK_LABEL_CLASS}>
              Description
            </label>
            <textarea
              id="org-ev-desc"
              rows={2}
              placeholder="Describe the event..."
              value={eventForm.description}
              onChange={(e) => setEventForm((prev) => ({ ...prev, description: e.target.value }))}
              className={DARK_INPUT_CLASS}
            />
          </div>

          {/* Media & Previews Section */}
          <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 md:col-span-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-zinc-300">
              <ImagePlus size={15} strokeWidth={1.75} className="text-rose-500" aria-hidden="true" />
              <span>Media &amp; Previews</span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="org-ev-poster-url" className={DARK_LABEL_CLASS}>
                  Thumbnail Image URL (or Upload File)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="org-ev-poster-url"
                    type="url"
                    placeholder="https://cdn.example.com/poster.jpg"
                    value={eventForm.poster_url}
                    onChange={(e) =>
                      setEventForm((prev) => ({ ...prev, poster_url: e.target.value }))
                    }
                    className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                  />
                  <label className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                    Upload Thumbnail
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null
                        setPosterFile(file)
                        if (file && typeof URL.createObjectURL === 'function') {
                          setPosterPreviewUrl(URL.createObjectURL(file))
                        } else {
                          setPosterPreviewUrl('')
                        }
                      }}
                    />
                  </label>
                </div>
                {(posterPreviewUrl || eventForm.poster_url.trim()) && (
                  <img
                    src={posterPreviewUrl || eventForm.poster_url.trim()}
                    alt="Thumbnail preview"
                    className="h-24 w-40 rounded-lg border border-zinc-800 object-cover"
                  />
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="org-ev-promo-video"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300"
                  >
                    <Film size={13} strokeWidth={1.75} className="text-zinc-400" aria-hidden="true" />
                    <span>Short Hover Video URL (.mp4 or Upload File)</span>
                  </label>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <input
                      id="org-ev-promo-video"
                      type="url"
                      placeholder="https://cdn.example.com/teaser.mp4"
                      value={eventForm.promo_video_url}
                      onChange={(e) =>
                        setEventForm((prev) => ({ ...prev, promo_video_url: e.target.value }))
                      }
                      className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                    />
                    <label className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                      {promoVideoFile ? `Video: ${promoVideoFile.name}` : 'Upload Video'}
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        className="hidden"
                        onChange={(e) => setPromoVideoFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="org-ev-youtube-url"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300"
                  >
                    <Video size={14} strokeWidth={1.75} className="text-rose-500" aria-hidden="true" />
                    <span>YouTube Video Link (Inline Trailer)</span>
                  </label>
                  <input
                    id="org-ev-youtube-url"
                    type="url"
                    placeholder="https://www.youtube.com/watch?v=..."
                    value={eventForm.youtube_video_url}
                    onChange={(e) =>
                      setEventForm((prev) => ({ ...prev, youtube_video_url: e.target.value }))
                    }
                    className={DARK_INPUT_CLASS}
                  />
                  {eventForm.youtube_video_url.trim() &&
                    (getYouTubeEmbedUrl(eventForm.youtube_video_url) ? (
                      <div className="mt-2 aspect-video w-full max-w-xs overflow-hidden rounded-lg border border-zinc-700 bg-black">
                        <iframe
                          src={getYouTubeEmbedUrl(eventForm.youtube_video_url)}
                          title="YouTube preview"
                          className="h-full w-full"
                          allowFullScreen
                        />
                      </div>
                    ) : (
                      <p className="mt-1 text-xs font-medium text-rose-400">
                        Enter a valid youtube.com or youtu.be video link.
                      </p>
                    ))}
                </div>
              </div>
            </div>

            <div className="border-t border-zinc-800 pt-3">
              <div className="mb-2 text-xs font-semibold text-zinc-300">
                Extra Event Photos (Optional Gallery)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="url"
                  aria-label="Extra photo image URL"
                  placeholder="Paste photo URL (https://...)"
                  value={pendingPhotoUrl}
                  onChange={(e) => setPendingPhotoUrl(e.target.value)}
                  className="min-w-[200px] flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
                <input
                  type="text"
                  aria-label="Extra photo caption"
                  placeholder="Caption (optional)"
                  value={pendingPhotoCaption}
                  onChange={(e) => setPendingPhotoCaption(e.target.value)}
                  className="w-44 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!pendingPhotoUrl.trim()) return
                    setPendingGallery((prev) => [
                      ...prev,
                      {
                        id: `${Date.now()}-${prev.length}`,
                        imageUrl: pendingPhotoUrl.trim(),
                        previewUrl: pendingPhotoUrl.trim(),
                        caption: pendingPhotoCaption.trim(),
                      },
                    ])
                    setPendingPhotoUrl('')
                    setPendingPhotoCaption('')
                  }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                >
                  + Add Photo URL
                </button>
                <label className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                  + Upload Photos
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || [])
                      if (!files.length) return
                      setPendingGallery((prev) => [
                        ...prev,
                        ...files.map((file, idx) => ({
                          id: `${Date.now()}-${prev.length}-${idx}`,
                          file,
                          previewUrl:
                            typeof URL.createObjectURL === 'function'
                              ? URL.createObjectURL(file)
                              : '',
                          caption: '',
                        })),
                      ])
                    }}
                  />
                </label>
              </div>
              {pendingGallery.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {pendingGallery.map((item) => (
                    <div
                      key={item.id}
                      className="relative flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 pr-7 text-xs"
                    >
                      {item.previewUrl && (
                        <img
                          src={item.previewUrl}
                          alt={item.caption || 'Queued gallery'}
                          className="h-10 w-14 rounded object-cover"
                        />
                      )}
                      <span className="max-w-[120px] truncate text-zinc-300">
                        {item.caption || item.file?.name || 'Photo URL'}
                      </span>
                      <button
                        type="button"
                        aria-label="Remove queued photo"
                        onClick={() =>
                          setPendingGallery((prev) => prev.filter((g) => g.id !== item.id))
                        }
                        className="absolute right-1.5 top-1.5 text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={creatingEvent}
              className="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
            >
              {creatingEvent ? 'Creating...' : 'Create Event'}
            </button>
          </div>
        </form>
      </div>

      {/* Existing Events & Ticket Categories */}
      <div className="space-y-4">
        {events.map((ev) => {
          const posterUrl = resolveEventPosterUrl(ev)
          const tf = getTicketForm(ev.id)
          const galleryInput = galleryUrlInputs[ev.id] || { url: '', caption: '' }
          const existingGallery = ev.gallery_images || []
          const activeMode = activePanel?.eventId === ev.id ? activePanel.mode : null

          return (
            <div key={ev.id} className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  {posterUrl && (
                    <img
                      src={posterUrl}
                      alt={ev.title}
                      className="h-20 w-28 rounded-lg border border-zinc-800 object-cover"
                    />
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold tracking-tight text-zinc-50">{ev.title}</h3>
                      <span className="rounded-md bg-zinc-800 px-2.5 py-0.5 text-xs font-semibold capitalize text-zinc-200">
                        {ev.approval_status}
                      </span>
                      {ev.is_published && (
                        <span className="rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400">
                          Published
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-zinc-400">
                      {ev.venue_name}, {ev.city} · {formatEventDateTime(ev.start_datetime)} · Cap:{' '}
                      <span className="tabular-nums text-zinc-200">{ev.capacity}</span>
                    </p>
                    {ev.approval_status === 'rejected' && ev.rejection_reason && (
                      <p className="mt-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300">
                        Admin feedback: {ev.rejection_reason}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {ev.approval_status === 'rejected' && typeof organizerApi.resubmitEvent === 'function' && (
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() => handleResubmitEvent(ev.id)}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                    >
                      Resubmit for Approval
                    </button>
                  )}
                  <label className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                    Upload Poster
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handlePosterChange(ev.id, e.target.files?.[0])}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => toggleEventPanel(ev, 'gallery')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      activeMode === 'gallery'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                    }`}
                  >
                    {activeMode === 'gallery' ? 'Hide Gallery' : `Gallery (${existingGallery.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleEventPanel(ev, 'seating')}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      activeMode === 'seating'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                    }`}
                  >
                    {activeMode === 'seating' ? 'Hide Seat Map' : 'Seat Map'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleEventPanel(ev, 'edit')}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      activeMode === 'edit'
                        ? 'border-rose-600 bg-rose-600 text-white'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800'
                    }`}
                  >
                    <Pencil size={12} strokeWidth={1.75} aria-hidden="true" />
                    <span>{activeMode === 'edit' ? 'Close Edit' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === ev.id}
                    onClick={() => handleDeleteEvent(ev.id)}
                    className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {/* Single Active Drawer Tabs when open */}
              {activeMode && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-3">
                  <div role="tablist" aria-label="Event workspace tabs" className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeMode === 'edit'}
                      onClick={() => toggleEventPanel(ev, 'edit')}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                        activeMode === 'edit'
                          ? 'bg-rose-600 text-white'
                          : 'bg-zinc-950 text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      Edit Details
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeMode === 'seating'}
                      onClick={() => toggleEventPanel(ev, 'seating')}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                        activeMode === 'seating'
                          ? 'bg-rose-600 text-white'
                          : 'bg-zinc-950 text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      Seat Map
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeMode === 'gallery'}
                      onClick={() => toggleEventPanel(ev, 'gallery')}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                        activeMode === 'gallery'
                          ? 'bg-rose-600 text-white'
                          : 'bg-zinc-950 text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      Photo Gallery ({existingGallery.length})
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePanel(null)}
                    className="text-xs font-semibold text-zinc-400 hover:text-zinc-200"
                  >
                    Close Panel
                  </button>
                </div>
              )}

              {activeMode === 'gallery' && (
                <div className="mt-3 space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-zinc-300">
                    Event Photo Gallery
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[200px] flex-1">
                      <label htmlFor={`gal-url-${ev.id}`} className={DARK_LABEL_CLASS}>
                        Photo URL
                      </label>
                      <input
                        id={`gal-url-${ev.id}`}
                        type="url"
                        placeholder="https://images.example.com/photo.jpg"
                        value={galleryInput.url}
                        onChange={(e) =>
                          setGalleryUrlInputs((prev) => ({
                            ...prev,
                            [ev.id]: { ...galleryInput, url: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                    <div className="w-44">
                      <label htmlFor={`gal-cap-${ev.id}`} className={DARK_LABEL_CLASS}>
                        Caption
                      </label>
                      <input
                        id={`gal-cap-${ev.id}`}
                        type="text"
                        placeholder="Optional caption"
                        value={galleryInput.caption}
                        onChange={(e) =>
                          setGalleryUrlInputs((prev) => ({
                            ...prev,
                            [ev.id]: { ...galleryInput, caption: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busyId === ev.id || !galleryInput.url.trim()}
                      onClick={() => handleAddExistingGalleryUrl(ev.id)}
                      className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                    >
                      Add URL
                    </button>
                    <label className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                      Upload Photo
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) =>
                          handleAddExistingGalleryFile(ev.id, e.target.files?.[0])
                        }
                      />
                    </label>
                  </div>
                  {existingGallery.length > 0 && (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {existingGallery.map((photo) => {
                        const src = resolveMediaUrl(
                          photo.resolved_url || photo.image || photo.image_url,
                        )
                        return (
                          <div
                            key={photo.id}
                            className="relative overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900"
                          >
                            {src && (
                              <img
                                src={src}
                                alt={photo.caption || ev.title}
                                className="h-24 w-full object-cover"
                              />
                            )}
                            <div className="flex items-center justify-between gap-2 px-2 py-1 text-[11px] text-zinc-300">
                              <span className="truncate">{photo.caption || 'Photo'}</span>
                              <button
                                type="button"
                                aria-label="Delete gallery photo"
                                onClick={() => handleDeleteGalleryImage(ev.id, photo.id)}
                                className="text-rose-400 hover:underline"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeMode === 'seating' && (
                <OrganizerSeatingPanel event={ev} onRefresh={onRefresh} />
              )}

              {activeMode === 'edit' && (
                <div className="mt-3 space-y-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-zinc-300">
                    Edit Event Details
                  </div>
                  {editError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300"
                    >
                      {editError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor={`edit-category-${ev.id}`} className={DARK_LABEL_CLASS}>
                        Category
                      </label>
                      <select
                        id={`edit-category-${ev.id}`}
                        aria-label="Edit event category"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className={DARK_INPUT_CLASS}
                      >
                        <option value="">Select category</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`edit-title-${ev.id}`} className={DARK_LABEL_CLASS}>
                        Event Title
                      </label>
                      <input
                        id={`edit-title-${ev.id}`}
                        type="text"
                        aria-label="Edit event title"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Event title"
                        className={DARK_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-capacity-${ev.id}`} className={DARK_LABEL_CLASS}>
                        Total Capacity
                      </label>
                      <input
                        id={`edit-capacity-${ev.id}`}
                        type="number"
                        min="1"
                        aria-label="Edit event capacity"
                        value={editCapacity}
                        onChange={(e) => setEditCapacity(e.target.value)}
                        placeholder="100"
                        className={`${DARK_INPUT_CLASS} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-venue-${ev.id}`} className={DARK_LABEL_CLASS}>
                        Venue Name
                      </label>
                      <input
                        id={`edit-venue-${ev.id}`}
                        type="text"
                        aria-label="Edit event venue"
                        value={editVenue}
                        onChange={(e) => setEditVenue(e.target.value)}
                        placeholder="Venue name"
                        className={DARK_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-city-${ev.id}`} className={DARK_LABEL_CLASS}>
                        City
                      </label>
                      <input
                        id={`edit-city-${ev.id}`}
                        type="text"
                        aria-label="Edit event city"
                        value={editCity}
                        onChange={(e) => setEditCity(e.target.value)}
                        placeholder="City"
                        className={DARK_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-address-${ev.id}`} className={DARK_LABEL_CLASS}>
                        Address
                      </label>
                      <input
                        id={`edit-address-${ev.id}`}
                        type="text"
                        aria-label="Edit event address"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        placeholder="Street address"
                        className={DARK_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-state-${ev.id}`} className={DARK_LABEL_CLASS}>
                        State
                      </label>
                      <input
                        id={`edit-state-${ev.id}`}
                        type="text"
                        aria-label="Edit event state"
                        value={editState}
                        onChange={(e) => setEditState(e.target.value)}
                        placeholder="State"
                        className={DARK_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-start-${ev.id}`} className={DARK_LABEL_CLASS}>
                        Start Date &amp; Time
                      </label>
                      <input
                        id={`edit-start-${ev.id}`}
                        type="datetime-local"
                        aria-label="Edit start date and time"
                        value={editStartDatetime}
                        onChange={(e) => setEditStartDatetime(e.target.value)}
                        className={DARK_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-end-${ev.id}`} className={DARK_LABEL_CLASS}>
                        End Date &amp; Time
                      </label>
                      <input
                        id={`edit-end-${ev.id}`}
                        type="datetime-local"
                        aria-label="Edit end date and time"
                        value={editEndDatetime}
                        onChange={(e) => setEditEndDatetime(e.target.value)}
                        className={DARK_INPUT_CLASS}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label htmlFor={`edit-desc-${ev.id}`} className={DARK_LABEL_CLASS}>
                        Event Description
                      </label>
                      <textarea
                        id={`edit-desc-${ev.id}`}
                        rows={2}
                        aria-label="Edit event description"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Describe the event..."
                        className={DARK_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-poster-url-${ev.id}`} className={DARK_LABEL_CLASS}>
                        Thumbnail URL
                      </label>
                      <input
                        id={`edit-poster-url-${ev.id}`}
                        type="url"
                        value={editPosterUrl}
                        onChange={(e) => setEditPosterUrl(e.target.value)}
                        placeholder="https://cdn.example.com/poster.jpg"
                        className={DARK_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-promo-video-${ev.id}`} className={DARK_LABEL_CLASS}>
                        Short Hover Video URL (.mp4)
                      </label>
                      <input
                        id={`edit-promo-video-${ev.id}`}
                        type="url"
                        value={editPromoVideoUrl}
                        onChange={(e) => setEditPromoVideoUrl(e.target.value)}
                        placeholder="https://cdn.example.com/teaser.mp4"
                        className={DARK_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor={`edit-youtube-${ev.id}`} className={DARK_LABEL_CLASS}>
                        YouTube Video Link
                      </label>
                      <input
                        id={`edit-youtube-${ev.id}`}
                        type="url"
                        value={editYoutubeVideoUrl}
                        onChange={(e) => setEditYoutubeVideoUrl(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=..."
                        className={DARK_INPUT_CLASS}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-3">
                    <label className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                      {editPosterFile ? `Poster: ${editPosterFile.name}` : 'Replace Poster File'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => setEditPosterFile(e.target.files?.[0] || null)}
                      />
                    </label>
                    <label className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                      {editPromoVideoFile ? `Video: ${editPromoVideoFile.name}` : 'Upload Video File'}
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        className="hidden"
                        onChange={(e) => setEditPromoVideoFile(e.target.files?.[0] || null)}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busyId === ev.id}
                      onClick={() => handleSaveEdit(ev)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
                    >
                      {busyId === ev.id && (
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      )}
                      <span>{busyId === ev.id ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePanel(null)
                        setEditError('')
                      }}
                      className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Ticket Tiers Section */}
              <div className="mt-5 border-t border-zinc-800 pt-4">
                <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-zinc-400">
                  Ticket Categories
                </h4>
                {ev.ticket_types?.length > 0 && (
                  <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {ev.ticket_types.map((tt) => {
                      const isEditingThisTier =
                        editingTier &&
                        editingTier.eventId === ev.id &&
                        editingTier.id === tt.id
                      return (
                        <div
                          key={tt.id}
                          className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5 text-xs"
                        >
                          {isEditingThisTier ? (
                            <form onSubmit={handleSaveEditTier} className="space-y-2">
                              <div>
                                <label className="mb-1 block text-[11px] font-semibold text-zinc-400">
                                  Tier Name
                                </label>
                                <input
                                  type="text"
                                  aria-label="Edit tier name"
                                  value={editingTier.name}
                                  onChange={(e) =>
                                    setEditingTier((prev) => ({ ...prev, name: e.target.value }))
                                  }
                                  placeholder="Tier name"
                                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-100 focus:border-rose-500 focus:outline-none"
                                />
                              </div>
                              <div className="grid grid-cols-3 gap-1.5">
                                <div>
                                  <label className="mb-1 block text-[11px] text-zinc-400">
                                    Price (₹)
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    aria-label="Edit tier price INR"
                                    value={editingTier.price_inr}
                                    onChange={(e) =>
                                      setEditingTier((prev) => ({
                                        ...prev,
                                        price_inr: e.target.value,
                                      }))
                                    }
                                    placeholder="Price"
                                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs tabular-nums text-zinc-100 focus:border-rose-500 focus:outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[11px] text-zinc-400">Qty</label>
                                  <input
                                    type="number"
                                    min="1"
                                    aria-label="Edit tier total quantity"
                                    value={editingTier.total_quantity}
                                    onChange={(e) =>
                                      setEditingTier((prev) => ({
                                        ...prev,
                                        total_quantity: e.target.value,
                                      }))
                                    }
                                    placeholder="Qty"
                                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs tabular-nums text-zinc-100 focus:border-rose-500 focus:outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[11px] text-zinc-400">Max</label>
                                  <input
                                    type="number"
                                    min="1"
                                    aria-label="Edit tier max per booking"
                                    value={editingTier.max_per_booking}
                                    onChange={(e) =>
                                      setEditingTier((prev) => ({
                                        ...prev,
                                        max_per_booking: e.target.value,
                                      }))
                                    }
                                    placeholder="Max"
                                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs tabular-nums text-zinc-100 focus:border-rose-500 focus:outline-none"
                                  />
                                </div>
                              </div>
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingTier(null)}
                                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-300"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  disabled={busyId === ev.id}
                                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                                >
                                  Save Tier
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <div className="font-bold text-zinc-100">{tt.name}</div>
                                <div className="tabular-nums text-zinc-400">
                                  {formatPaise(tt.price_paise)} · Sold {tt.sold_quantity}/
                                  {tt.total_quantity}
                                  {tt.is_active === false ? ' (Inactive)' : ''}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  aria-label={`Edit tier ${tt.name}`}
                                  onClick={() => startEditTier(ev.id, tt)}
                                  className="font-semibold text-zinc-300 hover:text-white hover:underline"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTicketType(ev.id, tt.id)}
                                  className="font-semibold text-rose-400 hover:underline"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                <form
                  onSubmit={(e) => handleAddTicketType(e, ev.id)}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-5"
                >
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Tier Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. VIP"
                      value={tf.name}
                      onChange={(e) => updateTicketForm(ev.id, 'name', e.target.value)}
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Price (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="499"
                      value={tf.price_inr}
                      onChange={(e) => updateTicketForm(ev.id, 'price_inr', e.target.value)}
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs tabular-nums text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Quantity
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder="100"
                      value={tf.total_quantity}
                      onChange={(e) => updateTicketForm(ev.id, 'total_quantity', e.target.value)}
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs tabular-nums text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Max / Order
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder="10"
                      value={tf.max_per_booking}
                      onChange={(e) => updateTicketForm(ev.id, 'max_per_booking', e.target.value)}
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs tabular-nums text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={busyId === ev.id}
                      className="w-full rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
                    >
                      + Add Ticket Tier
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
