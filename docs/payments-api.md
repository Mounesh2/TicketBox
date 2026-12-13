# TicketBox Razorpay Test Mode Payment API Documentation

Base URL: `http://127.0.0.1:8000/api/payments`

## Security & Configuration

Set Test Mode environment variables in `.env` (never commit secrets or expose `RAZORPAY_KEY_SECRET` in React):

```env
RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_KEY_SECRET=your_razorpay_test_key_secret
RAZORPAY_WEBHOOK_SECRET=your_razorpay_webhook_secret
```

- Payment amounts are derived exclusively from the backend `Booking` and `BookingItem` totals (`total_amount_paise`), never from client input.
- Checkout signatures (`HMAC-SHA256(order_id + "|" + payment_id, RAZORPAY_KEY_SECRET)`) and webhook signatures (`HMAC-SHA256(raw_request_body, RAZORPAY_WEBHOOK_SECRET)`) are verified using `hmac.compare_digest`.
- Bookings transition from `PENDING` -> `CONFIRMED` (moving `reserved_quantity` -> `sold_quantity` and issuing `Ticket` rows) only after trusted signature verification.
- Webhooks are deduplicated via `PaymentWebhookEvent.event_id` (`X-Razorpay-Event-Id` or raw payload SHA-256) and support late-payment reconciliation for `EXPIRED` bookings when inventory remains available.

---

## Endpoints

### 1. Create Razorpay Order
`POST /api/payments/orders/` — **Protected (`IsAuthenticated`)**

**Request**
```json
{ "booking_id": 10 }
```

**Response (`201 Created`)**
```json
{
  "payment_id": 1,
  "booking_id": 10,
  "booking_reference": "EVT-20261211-A1B2C3D4",
  "razorpay_key_id": "rzp_test_...",
  "razorpay_order_id": "order_...",
  "amount_paise": 500000,
  "currency": "INR"
}
```

### 2. Verify Checkout Signature
`POST /api/payments/verify/` — **Protected (`IsAuthenticated`)**

**Request**
```json
{
  "razorpay_order_id": "order_...",
  "razorpay_payment_id": "pay_...",
  "razorpay_signature": "<hex_hmac_sha256>"
}
```
Returns `200 OK` with the confirmed booking, or `400 Bad Request` on invalid signature.

### 3. Record Failed Checkout Payment
`POST /api/payments/failed/` — **Protected (`IsAuthenticated`)**

**Request**
```json
{
  "razorpay_order_id": "order_...",
  "razorpay_payment_id": "pay_...",
  "error_description": "Payment declined by bank"
}
```
Marks the `Payment` as `failed` without confirming the `Booking`.

### 4. Razorpay Webhook
`POST /api/payments/webhook/` — **Public (`AllowAny`, verified via `X-Razorpay-Signature`)**

Verifies `X-Razorpay-Signature` against the raw request body (`request.body`), deduplicates using `X-Razorpay-Event-Id`, and processes `payment.captured`, `order.paid`, and `payment.failed`.
