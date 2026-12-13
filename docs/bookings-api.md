# TicketBox Ticket Booking API Documentation

Base URL: `http://127.0.0.1:8000/api/bookings`

All endpoints require JWT authentication:

```http
Authorization: Bearer <access_token>
```

---

## Business & Concurrency Rules

- Prices are **never accepted from the client**. `unit_price_paise`, `subtotal_paise`, and `total_amount_paise` are computed strictly from `TicketType.price_paise` in Django.
- Bookings are created in `PENDING` status inside `transaction.atomic()` using `SELECT ... FOR UPDATE` (`select_for_update()`) ordered deterministically by `TicketType.id` (and `Seat.id` for seated events) to prevent overselling under concurrent requests.
- General-admission holds reserve inventory for `15` minutes; seated reservations (`seat_ids`) reserve seats and inventory for **`10` minutes** (`expires_at`).
- Seated bookings accept `seat_ids: [1, 2, ...]` instead of `items`, compute totals strictly from `TicketType.price_paise` on the backend, enforce `BookingSeat(is_active=True)` partial uniqueness in PostgreSQL, and broadcast live status changes over WebSockets.
- Expired `PENDING` holds are automatically released back into inventory when checking event availability, viewing bookings, or running:
  ```powershell
  python manage.py release_expired_reservations
  ```
- Duplicate requests with the same `(user, idempotency_key)` (via `Idempotency-Key` header or body `idempotency_key`) return the existing reservation (`200 OK`) without double-reserving inventory.

---

## Endpoints

### 1. List My Bookings
`GET /api/bookings/`

Releases any expired `PENDING` holds for the current user and returns their bookings ordered newest first.

### 2. Create Booking Reservation
`POST /api/bookings/`

Optional header: `Idempotency-Key: <uuid>`

**Request Body**
```json
{
  "event_id": 10,
  "idempotency_key": "req-uuid-123",
  "notes": "Front row preferred",
  "items": [
    { "ticket_type_id": 101, "quantity": 2 }
  ]
}
```

**Response (`201 Created`, or `200 OK` on idempotent replay)**
```json
{
  "id": 1,
  "booking_reference": "EVT-20261211-A1B2C3D4",
  "event": 10,
  "event_title": "Arena Live 2026",
  "event_city": "Mumbai",
  "event_venue": "DY Patil Stadium",
  "event_start_datetime": "2026-12-18T10:00:00Z",
  "status": "PENDING",
  "total_quantity": 2,
  "total_amount_paise": 500000,
  "currency": "INR",
  "expires_at": "2026-12-11T10:40:00Z",
  "confirmed_at": null,
  "cancelled_at": null,
  "created_at": "2026-12-11T10:25:00Z",
  "items": [
    {
      "id": 1,
      "ticket_type": 101,
      "ticket_type_name": "VIP",
      "quantity": 2,
      "unit_price_paise": 250000,
      "subtotal_paise": 500000
    }
  ]
}
```

### 3. Get Booking Details
`GET /api/bookings/<booking_id>/`

Returns details for a booking owned by the authenticated user (releasing it as `EXPIRED` if `expires_at` has passed).

### 4. Cancel Pending Reservation
`POST /api/bookings/<booking_id>/cancel/`

Cancels an active `PENDING` reservation owned by the authenticated user, transitions status to `CANCELLED`, and releases `reserved_quantity`.

### 5. Submit & List Booking Cancellation Requests (Confirmed Bookings)
- `GET /api/bookings/cancellation-requests/` — Lists cancellation/refund requests submitted by the authenticated customer.
- `POST /api/bookings/<booking_id>/cancellation-request/` — Submits a cancellation request (`{"reason": "..."}`) for a `CONFIRMED` booking owned by the customer (blocked if already checked in or if a pending/approved request exists). Booking responses include itemized `subtotal_paise`, `convenience_fee_paise`, `tax_paise`, `total_amount_paise`, and `cancellation_status`.
