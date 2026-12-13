# TicketBox Electronic Ticket & PDF API Documentation

Base URL: `http://127.0.0.1:8000/api/tickets`

All endpoints require JWT authentication:

```http
Authorization: Bearer <access_token>
```

---

## Security Rules

- Tickets are issued **only** for `CONFIRMED` bookings.
- Each ticket has a unique `ticket_code` (`TCK-...`) and an unguessable CSPRNG `qr_token` (`UUID4`).
- The QR code payload encodes **only** `ticketbox://ticket/<qr_token>` and never exposes personal information (name, email, phone) or payment secrets.
- For seated events, each issued `Ticket` and generated PDF also includes immutable `section_name`, `row_label`, `seat_number`, and `seat_label` metadata.
- Object-level ownership (`IsTicketOwner`) ensures only the ticket holder can view or download their ticket (`403 Forbidden` otherwise).

---

## Endpoints

### 1. List My Confirmed Tickets
`GET /api/tickets/` (optional `?booking_id=<id>`)

Returns all electronic tickets belonging to the authenticated user for confirmed bookings.

### 2. Get Ticket Details
`GET /api/tickets/<ticket_id>/`

Returns ticket metadata for the ticket owner.

### 3. Get Ticket QR Code Image
`GET /api/tickets/<ticket_id>/qr/`

Returns `image/png` QR code bytes for the ticket owner (`403` for non-owners, `400` if booking is not `CONFIRMED`).

### 4. Download Electronic Ticket PDF
`GET /api/tickets/<ticket_id>/download/`

Returns `application/pdf` (`Content-Disposition: attachment; filename="ticket-<ticket_code>.pdf"`) generated with ReportLab containing:
- Event name
- Event date & time
- Venue & city
- Ticket type
- Booking reference
- Unique ticket ID
- Embedded QR code image
