# TicketBox Organizer Dashboard API Documentation

All organizer endpoints require `role = "ORGANIZER"` (`IsOrganizer`) and strictly scope data to events owned by `request.user`'s `OrganizerProfile`. Attempting to filter or act on another organizer's event or ticket returns `403 Forbidden`.

## Analytics & Bookings

### 1. Organizer Analytics & Sales Reports
`GET /api/bookings/organizer/analytics/`

Returns:
- `summary`: `total_events`, `published_events`, `pending_events`, `rejected_events`, `total_bookings`, `confirmed_bookings`, `total_tickets_sold`, `total_revenue_paise`
- `revenue_by_event`: per-event bookings, tickets sold, and revenue in integer paise
- `sales_trend`: daily confirmed bookings, tickets sold, and revenue in paise
- `sales_report`: per-ticket-category inventory (`total_quantity`, `reserved_quantity`, `sold_quantity`, `available_quantity`) and revenue in paise

### 2. Organizer Booking List
`GET /api/bookings/organizer/` (optional `?event_id=<id>&status=<STATUS>`)

Returns bookings scoped to the organizer's own events including `customer_name`, `customer_email`, `booking_reference`, `total_quantity`, `total_amount_paise`, and `items`.

---

## Customer Tickets & Check-In Management

### 3. Organizer Issued Tickets
`GET /api/tickets/organizer/` (optional `?event_id=<id>&search=<query>`)

Lists confirmed tickets issued for the organizer's own events with attendee info (`attendee_name`, `attendee_email`, `ticket_code`, `ticket_type_name`, `booking_reference`, `checked_in`, `checked_in_at`, `gate_name`).

### 4. Perform Venue Check-In
`POST /api/tickets/organizer/check-in/`

Accepts `ticket_code` or `qr_token` (supports raw UUID or `TicketBox://ticket/<uuid>`) plus optional `gate_name` and `notes`.
- Rejects tickets owned by other organizers (`403 Forbidden`).
- Rejects unconfirmed or already checked-in/used tickets (`400 Bad Request`).
- Atomically records `CheckIn` and updates `Ticket.status` to `used`.

### 5. List Gate Check-Ins
`GET /api/tickets/organizer/check-ins/` (optional `?event_id=<id>`)
