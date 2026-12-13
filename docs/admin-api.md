# TicketBox Admin Dashboard API

All admin endpoints require a valid JWT access token belonging to a user with `role = "ADMIN"`. Requests from `CUSTOMER` or `ORGANIZER` users receive `403 Forbidden`; unauthenticated requests receive `401 Unauthorized`.

---

## Analytics & Revenue

### `GET /api/bookings/admin/analytics/`
Returns platform-wide KPIs, payment gateway breakdown, event/organizer revenue tables, and daily revenue trend.

**Response (`200 OK`)**
```json
{
  "summary": {
    "total_customers": 42,
    "total_organizers": 7,
    "total_events": 15,
    "pending_approvals": 3,
    "published_events": 10,
    "total_bookings": 120,
    "confirmed_bookings": 98,
    "total_revenue_paise": 450000
  },
  "payment_stats": {
    "total_payments": 110,
    "succeeded_count": 98,
    "failed_count": 7,
    "pending_count": 3,
    "refunded_count": 2,
    "total_captured_paise": 450000
  },
  "revenue_by_event": [
    {
      "event_id": 101,
      "event_title": "Sunburn Arena",
      "organizer_name": "LiveNation India",
      "bookings_count": 2,
      "tickets_sold": 4,
      "revenue_paise": 450000
    }
  ],
  "revenue_by_organizer": [
    {
      "organizer_id": 5,
      "organization_name": "LiveNation India",
      "bookings_count": 2,
      "tickets_sold": 4,
      "revenue_paise": 450000
    }
  ],
  "revenue_trend": [
    {
      "date": "2026-08-01",
      "bookings_count": 2,
      "revenue_paise": 450000
    }
  ]
}
```

---

## Booking Management

### `GET /api/bookings/admin/`
Lists all bookings across the platform. Supports optional query filters: `status`, `search`, `event`.

### `POST /api/bookings/admin/<booking_id>/cancel/`
Atomically cancels a `PENDING` or `CONFIRMED` booking, releasing reserved or sold ticket inventory and marking associated `Ticket` records as `cancelled`. Rejects already `CANCELLED` or `EXPIRED` bookings with `400 Bad Request`.

---

## User Management

### `GET /api/auth/admin/users/`
Lists all user accounts. Supports optional query filters: `role`, `is_active`, `search`.

### `PATCH /api/auth/admin/users/<user_id>/`
Updates `role` (`CUSTOMER`, `ORGANIZER`, `ADMIN`) and/or `is_active` (`true`/`false`). Blocks an admin from demoting or deactivating their own account (`400 Bad Request`).

---

## Organizer Management

### `GET /api/auth/admin/organizers/`
Lists all `OrganizerProfile` records with event counts and verification statuses. Supports optional query filter: `verification_status`.

### `POST /api/auth/admin/organizers/<organizer_id>/verify/`
Sets `verification_status` to `verified` and records `verified_at`.

### `POST /api/auth/admin/organizers/<organizer_id>/reject/`
Sets `verification_status` to `rejected`.

---

## Category Management

### `GET /api/events/admin/categories/`
Lists all event categories (active and inactive) with event counts.

### `POST /api/events/admin/categories/`
Creates a new event category (`name`, optional `description`, optional `is_active`).

### `PATCH /api/events/admin/categories/<category_id>/`
Updates category `name`, `description`, or `is_active`.

### `DELETE /api/events/admin/categories/<category_id>/`
Deletes a category if no events reference it; otherwise returns `400 Bad Request`.

---

## Event Approvals & Publishing

- `GET /api/events/admin/` — Lists all events across statuses (`pending`, `approved`, `rejected`, `draft`).
- `POST /api/events/admin/<event_id>/approve/` — Approves an event.
- `POST /api/events/admin/<event_id>/reject/` — Rejects an event with optional `rejection_reason`.
- `POST /api/events/admin/<event_id>/publish/` — Publishes an approved event.
- `POST /api/events/admin/<event_id>/unpublish/` — Unpublishes a published event.

---

## Event Reports & Cancellation Moderation

- `GET /api/events/admin/reports/` — Lists reported events for content moderation (optional `status` filter).
- `POST /api/events/admin/reports/<report_id>/resolve/` — Resolves a report and optionally unpublishes the target event (`{"unpublish": true, "admin_notes": "..."}`).
- `POST /api/events/admin/reports/<report_id>/dismiss/` — Dismisses a report (`{"admin_notes": "..."}`).
- `GET /api/bookings/admin/cancellation-requests/` — Lists customer cancellation & refund requests (optional `status` filter).
- `POST /api/bookings/admin/cancellation-requests/<request_id>/approve/` — Approves a pending cancellation request, cancels the booking, marks tickets cancelled, and releases ticket inventory/seats.
- `POST /api/bookings/admin/cancellation-requests/<request_id>/reject/` — Rejects a pending cancellation request (`{"admin_notes": "..."}`).
