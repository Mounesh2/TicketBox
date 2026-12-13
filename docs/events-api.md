# TicketBox Event Management API Documentation

Base URL: `http://127.0.0.1:8000/api/events`

Protected organizer and admin endpoints require:

```http
Authorization: Bearer <access_token>
```

---

## Visibility & Access Rules

- **Public / Customer endpoints** return only events where `approval_status == "approved"`, `is_published == true`, and `status != "cancelled"`.
- **Organizer endpoints** require role `ORGANIZER`. Customers (`CUSTOMER`) and unauthenticated callers are denied (`403`/`401`), and organizers can only view, edit, upload posters for, manage ticket types for, or delete their own events.
- **Admin endpoints** require role `ADMIN`. Admins approve, reject, and publish/unpublish events. Only `approved` events can be published.

---

## Public / Customer Endpoints

### 1. List Active Categories
`GET /api/events/categories/` — **Public (`AllowAny`)**

### 2. List & Filter Published Events
`GET /api/events/` — **Public (`AllowAny`)**

Query parameters:
- `search`: case-insensitive match on `title`, `description`, `venue_name`, `city`, or `organizer.organization_name`
- `category`: category `slug` or numeric `id`
- `city`: case-insensitive city match
- `date`: `YYYY-MM-DD` (matches published events active on that date)
- `date_from`: `YYYY-MM-DD` (`start_datetime__date >= date_from`)
- `date_to`: `YYYY-MM-DD` (`start_datetime__date <= date_to`)

### 3. Published Event Details
`GET /api/events/<event_id>/` — **Public (`AllowAny`)**

Returns full event details (including `venue_type`, `has_seat_map`, `stage_label`) and active `ticket_types` (with `price_paise` and `available_quantity`). Returns `404` if unapproved or unpublished.

### 4. Real-Time Seat Map & WebSocket Stream
- `GET /api/events/<event_id>/seats/` — **Public (`AllowAny`)**: Releases expired holds and returns `stage_label`, `venue_type`, `counts` (`available`, `reserved`, `booked`, `unavailable`, `total`), and `sections` -> `rows` -> `seats`.
- `ws://127.0.0.1:8000/ws/events/<event_id>/seats/` — **WebSocket (Django Channels)**: Broadcasts `{ "type": "seat_updates", "event_id": <id>, "seats": [...] }` in real time whenever seats are reserved, booked, released, or toggled.

### 5. Organizer Venue Seating Configuration (`IsOrganizer`, `IsEventOwner`)
- `GET /api/events/organizer/<event_id>/seating/` — Returns the current seat layout for an owned event.
- `POST /api/events/organizer/<event_id>/seating/` — Configures `venue_type` (`auditorium`, `theatre`, `concert`, `stadium`, `conference`), `stage_label`, and `sections` (`name`, `category_name`, `price_paise`, `max_per_booking`, `rows`, `seats_per_row`), automatically syncing `TicketType` capacity (`400` if bookings/holds already exist or capacity exceeded).
- `PATCH /api/events/organizer/<event_id>/seats/<seat_id>/` — Toggles an unallocated seat between `available` and `unavailable`.

---

## Organizer Endpoints (`IsOrganizer` + `IsEventOwner`)

### 4. List Own Events / Create Event
- `GET /api/events/organizer/` — lists all events owned by the authenticated organizer.
- `POST /api/events/organizer/` — creates an event (JSON or `multipart/form-data` with optional `banner_image`).
  - Enforces `approval_status = "pending"` and `is_published = false`.
  - Validates `start_datetime > now`, `end_datetime > start_datetime`, and `capacity >= 1`.

### 5. View, Edit, or Delete Own Event
- `GET /api/events/organizer/<event_id>/`
- `PATCH /api/events/organizer/<event_id>/` / `PUT /api/events/organizer/<event_id>/`
- `DELETE /api/events/organizer/<event_id>/` — deletes the event only if no bookings, issued tickets, or reserved/sold ticket allocations exist (`400 Bad Request` otherwise).

### 6. Upload / Replace Event Poster
`POST /api/events/organizer/<event_id>/poster/` (`multipart/form-data`, field `banner_image`)

### 7. Manage Ticket Categories
- `POST /api/events/organizer/<event_id>/ticket-types/`
  - Validates `price_paise >= 0`, `total_quantity >= 1`, `1 <= max_per_booking <= total_quantity`, unique `name` per event, valid sale window (`sale_end > sale_start`, `sale_end <= event.end_datetime`), and combined `total_quantity <= event.capacity`.
- `PATCH /api/events/organizer/<event_id>/ticket-types/<ticket_type_id>/`
- `DELETE /api/events/organizer/<event_id>/ticket-types/<ticket_type_id>/` — blocked (`400`) if bookings/tickets/allocations exist.

---

## Admin Endpoints (`IsAdmin`)

- `GET /api/events/admin/` — list all events (filterable by `approval_status`, `is_published`).
- `POST /api/events/admin/categories/` — create an `EventCategory`.
- `POST /api/events/admin/<event_id>/approve/` — mark event `approved`.
- `POST /api/events/admin/<event_id>/reject/` — mark event `rejected`, unpublish it, and record `rejection_reason`.
- `POST /api/events/admin/<event_id>/publish/` — publish an `approved` event (`400` if not approved).
- `POST /api/events/admin/<event_id>/unpublish/` — unpublish an event.
- `POST /api/events/<event_id>/report/` — authenticated customer endpoint to flag a published event (`reason`, `details`) for admin moderation.
- `GET /api/events/admin/reports/` — admin moderation queue of reported events.
- `POST /api/events/admin/reports/<report_id>/resolve/` — resolve an event report (supports `{"unpublish": true, "admin_notes": "..."}`).
- `POST /api/events/admin/reports/<report_id>/dismiss/` — dismiss a report (`{"admin_notes": "..."}`).
