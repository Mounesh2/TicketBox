# TicketBox Ticket Check-In API

All check-in endpoints require authentication and restrict access to:
- The event's `ORGANIZER` owner
- Active `CheckInStaff` users assigned to that event
- Platform `ADMIN` users

Unauthorized users receive `403 Forbidden`. All check-in writes run inside `transaction.atomic()` with row-level locking (`SELECT ... FOR UPDATE` on `Ticket`) plus a `OneToOneField` constraint on `CheckIn.ticket` to prevent duplicate check-ins under concurrent scans.

---

## Scanner & Check-In Endpoints

### `GET /api/tickets/check-in/events/`
Lists events the authenticated organizer, check-in staff user, or admin is authorized to scan, including live `tickets_count` and `checked_in_count`.

### `POST /api/tickets/check-in/validate/`
Dry-run validation endpoint (`200 OK` if valid, `400`/`403`/`404` otherwise). Accepts `ticket_code` or `qr_token` (supports both `TicketBox://ticket/<uuid>` and raw `<uuid>`) and optional `event_id` lock.

Verifies:
1. Caller authorization for the target event (and `event_id` if supplied)
2. Ticket existence & QR token validity (`ticket_not_found`, `invalid_qr_token`)
3. Selected event association (`event_mismatch`)
4. Event validity (`event_not_published`, `event_cancelled`, `event_ended`)
5. Ticket status (`ticket_cancelled`, `ticket_expired`, `already_checked_in`)
6. Booking confirmation & succeeded payment (`booking_not_confirmed`, `payment_required`)
7. Ticket holder & event association consistency (`ownership_mismatch`)

### `POST /api/tickets/check-in/`
Atomically performs all checks above inside a PostgreSQL transaction (`SELECT FOR UPDATE`), creates a `CheckIn` record (`gate_name`, `notes`, `checked_in_by`, `checked_in_at`), and sets `Ticket.status = "used"`. Returns `201 Created`.

Also available for organizer portal workflows via `POST /api/tickets/organizer/check-in/`.

### `GET /api/tickets/check-in/history/`
Lists recent `CheckIn` records scoped to the caller's authorized events (optional `?event_id=` filter).

---

## Check-In Staff Management (`ORGANIZER` / `ADMIN`)

### `GET /api/tickets/check-in/staff/`
Lists `CheckInStaff` assignments owned by the organizer (optional `?event_id=` filter).

### `POST /api/tickets/check-in/staff/`
Assigns an active TicketBox user by `email` to an `event` (`{ "event": 41, "email": "staff@example.com", "notes": "Gate 2" }`).

### `DELETE /api/tickets/check-in/staff/<staff_id>/`
Revokes check-in permission for that user on that event (`204 No Content`).
