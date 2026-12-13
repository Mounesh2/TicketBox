# TicketBox – Project Inspection & Feature Gap Analysis

**Inspection Date:** 2026-12-12  
**Workspace:** `D:\EventEase`  
**Brand Transition:** `EventEase` → **TicketBox**

---

## 1. Existing Project Structure & Architecture

### Backend (`D:\EventEase\backend`)
- **Framework:** Django `6.1.4`, Django REST Framework `3.18.3`, SimpleJWT `5.5.1`, PostgreSQL (`psycopg 3.3.10`), Razorpay SDK `2.0.1`, QRCode `8.2`, ReportLab `5.1.3`, Pillow `13.0.0`.
- **Django Applications (`INSTALLED_APPS`):**
  1. `core` — Abstract `TimeStampedModel` (`created_at`, `updated_at`), `/api/` root overview, `/api/health/` readiness endpoint, and `seed_demo` management command.
  2. `accounts` — Custom email-based `User` (`CUSTOMER`, `ORGANIZER`, `ADMIN`), `UserProfile`, `OrganizerProfile`, JWT register/login/logout/refresh/profile/change-password, role permissions (`IsCustomer`, `IsOrganizer`, `IsAdmin`), and Admin user/organizer management APIs.
  3. `events` — `EventCategory`, `Event` (with `venue_type`, `has_seat_map`, `stage_label`, approval/publish workflow), `TicketType` (pricing in integer paise + reserved/sold inventory constraints), `SeatSection`, `Seat`, event organizer CRUD + poster upload security, and admin approval/category management.
  4. `bookings` — `Booking`, `BookingItem`, `BookingSeat` (with PostgreSQL partial `UniqueConstraint` on active holds), `Payment` (integer paise + unique succeeded payment constraint), `CancellationRequest` (model present), `PaymentWebhookEvent` (webhook idempotency ledger), transactional reservation/expiry release, Razorpay Checkout & raw-body HMAC webhook processing, organizer analytics/bookings, and admin analytics/booking cancellation.
  5. `tickets` — `Ticket` (unique `ticket_code`, unguessable UUID `qr_token`, optional `seat` FK + immutable seat snapshots), `CheckIn` (unique `OneToOneField` per ticket), `CheckInStaff` (event-scoped staff assignments), QR PNG & ReportLab PDF generation, and transactional check-in validation/gate-staff APIs.

### Frontend (`D:\EventEase\frontend\src`)
- **Stack:** React `19.3.1`, Vite `8.4.0`, Tailwind CSS `4.3.5`, React Router `7.18.7`, Axios `1.22.0`, Recharts `3.11.3`, `jsqr`, Vitest `5.1.2`, React Testing Library `16.3.3`, `oxlint`.
- **Pages (12):** `HomePage`, `EventListingPage`, `EventDetailsPage`, `SearchResultsPage`, `LoginPage`, `RegisterPage`, `CustomerDashboardPage`, `ProfilePage`, `BookingHistoryPage`, `OrganizerDashboardPage`, `AdminDashboardPage`, `CheckInPage` (+ 404 catch-all).
- **API Clients (8):** `client.js`, `authApi.js`, `eventsApi.js`, `bookingsApi.js`, `paymentsApi.js`, `ticketsApi.js`, `organizerApi.js`, `adminApi.js`, `checkInApi.js`.
- **Component Groups:** Common (`Navbar`, `Footer`, `Layout`, `EventCard`, `ProtectedRoute`, `RoleRoute`, `LoadingSpinner`, `ErrorAlert`, `EmptyState`), `admin/` (6 tabs), `organizer/` (5 tabs), `checkin/` (`QrScannerPanel`, `CheckInStaffPanel`).

### Real-Time / Async Dependencies Status
- **Not Yet Installed:** `channels`, `channels-redis`, `daphne`, `redis` are not present in `backend/requirements.txt` or the Python virtualenv, and `backend/config/asgi.py` currently exposes only `get_asgi_application()` without WebSocket `ProtocolTypeRouter`.

---

## 2. Feature Audit: Completed vs Partial vs Missing

### A. Completed Features
1. **Customer Authentication & Profiles:** Email-based registration (always forced to `CUSTOMER`), login, token refresh rotation + blacklist logout, profile view/update, password strength & change validation, PBKDF2 hashing.
2. **Role-Based Access Control:** Strict API + UI separation for `CUSTOMER`, `ORGANIZER`, `ADMIN`, and event-scoped `CheckInStaff`.
3. **Event Management & Moderation:** Organizer create/edit/delete (blocked if bookings exist), validated `.jpg`/`.png`/`.webp` poster uploads (5 MB cap), ticket category pricing & inventory constraints, Admin approve/reject/publish/unpublish, and public search + category/city/date filtering.
4. **General Admission Reservations:** Backend-computed totals in integer paise, PostgreSQL `SELECT ... FOR UPDATE` row locking, `Idempotency-Key` replay prevention, 15-minute reservation expiry & release command (`release_expired_reservations`), and customer cancellation of `PENDING` reservations.
5. **Razorpay Test Mode Integration:** Backend order creation, HMAC-SHA256 Checkout signature verification (`order_id|payment_id`), failed payment recording, raw-body HMAC webhook signature verification, `PaymentWebhookEvent` idempotency, amount/currency mismatch guard, and late-payment reconciliation.
6. **QR Electronic Tickets & PDF Download:** Unguessable UUID `qr_token` (`ticketbox://ticket/<uuid>`), PII/secret-free QR PNGs, ReportLab PDF generation, and owner-only downloads restricted to confirmed bookings.
7. **Core QR Ticket Check-In:** Camera (`jsQR`/`BarcodeDetector`), QR image upload, and manual/scanner validation; verifies token, event validity, booking/payment settlement, ownership, duplicate prevention inside `transaction.atomic()` + `SELECT ... FOR UPDATE`, and event-specific `CheckInStaff` assignment/revocation.
8. **Admin Dashboard:** Platform KPIs, gateway payment stats, Recharts revenue bar/area charts, CSV export, event approvals, user role/status updates, organizer verification, category CRUD, and admin booking cancellation.

### B. Partially Implemented Features
| Feature | Current State | Remaining Gap |
| :--- | :--- | :--- |
| **Interactive Seat Selection & Venue Seating** | **Phase 1 DB Models Complete:** `Event` (`venue_type`, `has_seat_map`, `stage_label`), `SeatSection`, `Seat`, `BookingSeat` (active uniqueness constraint), and `Ticket` seat snapshot fields are migrated and tested. | Organizer seating builder API/UI, public seat map API, WebSocket real-time updates, 10-minute seat reservation flow, Countdown timer, Customer interactive seat map UI, seat details on PDF tickets. |
| **Organizer Analytics** | KPIs, revenue by event, daily sales trend (Recharts), ticket-tier inventory/revenue report, and CSV export (`OrganizerSalesReportTab`) implemented. | Monthly sales breakdown, refund analytics, and downloadable **PDF reports** (requested in Feature 11). |
| **Multi-Entrance Check-In** | Supports optional free-text `gate_name`, QR scanning, and `CheckInStaff`. | Dedicated `Gate` configuration / gate-wise attendance analytics & downloadable check-in reports (Feature 12). |
| **Refund Management** | `bookings.CancellationRequest` model exists in PostgreSQL (`pending`, `approved`, `rejected`, `refunded`) with unique constraints; Admin can cancel confirmed bookings (releases inventory & cancels tickets without calling Razorpay Refund API). | Customer cancellation-request API & UI, refund eligibility rules, Admin approval/rejection workflow, Razorpay Refund API integration, webhook `refund.*` handling, and refund history UI. |
| **Organizer Registration** | Organizer login, `OrganizerProfile` model, and Admin promotion exist. | Dedicated self-serve organizer onboarding/registration flow (or application + verification flow) if public organizer sign-up is desired. |
| **Security & Audit** | Object permissions, JWT blacklisting, file upload checks, webhook idempotency ledger exist. | DRF API rate limiting (`DEFAULT_THROTTLE_CLASSES`), structured audit log tables (`BookingAuditLog`, `PaymentAuditLog`, `AdminActivityLog`), and longer `>= 32` byte `DJANGO_SECRET_KEY` in `.env` (currently PyJWT emits `InsecureKeyLengthWarning`). |
| **TicketBox Branding** | Logo, Navbar, Footer, Auth pages, core API responses, PDF header, QR scheme (`ticketbox://`), and `docs/*-api.md` updated to `TicketBox`. | Remaining `EventEase` references identified in Section 6 below (`README.md`, test passwords/fixtures, `DB_NAME` default `eventease_db`). |

### C. Missing Features (Not Yet Implemented)
1. **Real-Time Seat Updates (Feature 1):** Django Channels + Redis channel layer + WebSocket consumer broadcasting live `reserved` / `booked` / `available` transitions + 10-minute UI countdown timer + automatic expiry sweep/notifications.
2. **Smart Group Booking (Feature 2):** Contiguous/adjacent seat search algorithm within same row/section (`N` adjacent seats suggestions) and group seat selection helper.
3. **Waitlist Management (Feature 3):** Waitlist queue per event/tier, auto-queue position, timed reservation offers when inventory/seats free up, expiry of unclaimed offers.
4. **Wishlist & Recently Viewed (Feature 4):** Saved favourite events + recently viewed event tracking (per user/session) and UI page/shelf.
5. **Event Recommendations (Feature 5):** Rule/score-based recommender using preferred categories, past bookings, recently viewed events, and preferred cities.
6. **Promo Codes (Feature 6):** Coupon model (percentage/fixed discount, expiry, global/per-user usage limit, min amount), backend validation, discount snapshots on `Booking`, and checkout integration.
7. **Ticket Transfer (Feature 7):** Transfer request to registered user, accept/reject flow, ownership transfer on confirmed active tickets, **QR token regeneration** (invalidating old QR), transfer history log, and strict block after `CheckIn` or event end.
8. **Event Notifications (Feature 8):** Notification model + delivery service + frontend Notification bell/drawer UI for booking/payment confirmation, event reminders, event cancellation, ticket transfers, and waitlist offers.
9. **Dynamic Pricing (Feature 9):** Pricing rules (`early_bird`, `regular`, `last_minute`, `vip`, `group` discount tiers) evaluated securely on backend and price-locked into `Booking`/`BookingItem` while reservation hold is active.
10. **Audit Logs & Rate Limiting (Feature 13):** Explicit persistent audit trails for payment transitions, booking state changes, admin actions, plus API throttling.

---

## 3. Required Database Changes (Incremental Extensions)

To avoid duplicate models, all new tables integrate directly with `accounts.User`, `events.Event`, `events.TicketType`, `events.Seat`, `bookings.Booking`, `bookings.Payment`, and `tickets.Ticket`:

| Phase | App | Proposed Model / Model Change | Key Constraints & Notes |
| :--- | :--- | :--- | :--- |
| Phase 2 (Done in Phase 1) | `events`, `bookings`, `tickets` | `Event` (`venue_type`, `has_seat_map`, `stage_label`), `SeatSection`, `Seat`, `BookingSeat`, `Ticket` (`seat` FK + snapshots) | Already migrated; need expiry/service sync for 10-min seat holds |
| Phase 4 | `bookings` / `events` | `WaitlistEntry` (`user`, `event`, `ticket_type`, `requested_quantity`, `position`, `status`, `offer_expires_at`, `offered_booking`) | Partial unique active waitlist entry per `(user, event, ticket_type)` |
| Phase 5 | `events` / `accounts` | `WishlistItem` (`user`, `event`), `RecentlyViewedEvent` (`user`, `event`, `viewed_at`), optional `UserProfile.preferred_categories` / `preferred_city` | Unique `(user, event)` on wishlist & recent views |
| Phase 6 | `bookings` | `PromoCode` (`code`, `discount_type`, `discount_value`, `max_discount_paise`, `min_booking_paise`, `usage_limit`, `used_count`, `valid_from`, `valid_until`, `event` nullable), `PromoRedemption`, plus `Booking.promo_code` & `Booking.discount_paise` | Non-negative `discount_paise`, unique redemption constraint / usage check constraint |
| Phase 7 | `tickets` | `TicketTransfer` (`ticket`, `from_user`, `to_user`, `status`, `responded_at`, `previous_qr_token`) | Unique `pending` transfer per `ticket`; regenerate `ticket.qr_token` on acceptance |
| Phase 8 | `accounts` / `core` | `Notification` (`user`, `notification_type`, `title`, `message`, `is_read`, `related_event`, `related_booking`, `metadata`) | Indexed on `(user, is_read, created_at)` |
| Phase 9 | `events` | `PricingRule` (`event`, `ticket_type`, `rule_type`, `name`, `price_paise` or `discount_percent`, `min_quantity`, `starts_at`, `ends_at`, `priority`, `is_active`) | Backend-resolved effective unit price locked into `BookingItem.unit_price_paise` on reserve |
| Phase 10 | `bookings` | Extend existing `CancellationRequest` (reuse!) + `Payment` (`refunded_amount_paise`, `provider_refund_id`, `refunded_at`) | Reuse `CancellationRequest` — do **not** create a duplicate refund request model |
| Phase 12 | `tickets` | `EntranceGate` (`event`, `name`, `is_active`) + optional `CheckIn.gate` FK (preserving `gate_name` string backward-compatibility) | Unique `(event, name)` |
| Phase 13 | `core` / `bookings` | `AuditLog` (`actor`, `action`, `target_type`, `target_id`, `metadata`, `ip_address`, `created_at`) — or split `BookingAuditLog` / `PaymentAuditLog` / `AdminActivityLog` | Indexed on `(target_type, target_id, created_at)` |

---

## 4. Required API & Infrastructure Changes

1. **Infrastructure (Phase 2):**
   - Add `channels`, `channels-redis`, `daphne`, `redis` to `requirements.txt`.
   - Configure `ASGI_APPLICATION = 'config.asgi.application'` with `ProtocolTypeRouter` (`http` + `websocket`), JWT WebSocket auth middleware / public room `ws/events/<event_id>/seats/`, and `CHANNEL_LAYERS` (`RedisChannelLayer` with `InMemoryChannelLayer` fallback for tests when Redis is unavailable).
2. **New API Surface by Domain:**
   - **Seating & Group Booking:** `POST/GET/PATCH /api/events/organizer/<id>/seats/...`, `GET /api/events/<id>/seats/`, `GET /api/events/<id>/seats/suggest/?count=4`, `POST /api/bookings/` accepting `seat_ids`.
   - **Waitlist:** `POST /api/events/<id>/waitlist/`, `DELETE /api/events/<id>/waitlist/`, `GET /api/bookings/waitlist/` (customer's queue positions & active offers).
   - **Wishlist & Recommendations:** `GET/POST/DELETE /api/events/wishlist/`, `POST /api/events/<id>/view/`, `GET /api/events/recommendations/`.
   - **Promo Codes:** `POST /api/bookings/promo/validate/`, Organizer/Admin CRUD `/api/bookings/admin/promos/` (and/or organizer-scoped promos), discount calculation inside `create_booking_reservation`.
   - **Ticket Transfer:** `POST /api/tickets/<id>/transfer/`, `GET /api/tickets/transfers/`, `POST /api/tickets/transfers/<id>/accept/`, `POST /api/tickets/transfers/<id>/reject/`.
   - **Notifications:** `GET /api/auth/notifications/`, `POST /api/auth/notifications/<id>/read/`, `POST /api/auth/notifications/read-all/`.
   - **Dynamic Pricing:** Organizer CRUD `/api/events/organizer/<id>/pricing-rules/` + automatic backend pricing evaluation in public event detail & `create_booking_reservation`.
   - **Refunds:** `POST /api/bookings/<id>/cancel-request/`, `GET/POST /api/bookings/admin/cancellations/<id>/approve|reject/` triggering Razorpay `client.payment.refund(...)` & updating `CancellationRequest` / `Booking` / `Seat` / `Ticket`.
   - **Enhanced Analytics & Check-In:** Monthly trend + refund analytics + PDF export on `/api/bookings/organizer/analytics/report/pdf/`, `EntranceGate` CRUD + `/api/tickets/check-in/report/` gate-wise breakdown.
   - **Security:** DRF `AnonRateThrottle` / `UserRateThrottle` / scoped login & booking throttles + audit log endpoints for Admin (`GET /api/auth/admin/audit-logs/`).

---

## 5. Existing Test Coverage Audit

Verified test suites currently passing in the repository:
- **Backend (`pytest`, 59 tests total):**
  - `accounts/`: `tests.py`, `test_auth.py`, `test_admin.py` (**13 tests**)
  - `bookings/`: `tests.py`, `test_api.py`, `test_payments.py`, `test_organizer.py`, `test_admin.py` (**17 tests**, including multi-threaded booking oversell concurrency)
  - `events/`: `tests.py`, `test_api.py`, `test_admin.py`, `test_seat_models.py` (**12 tests**, including new seat schema & DB constraints)
  - `tickets/`: `tests.py`, `test_api.py`, `test_organizer.py`, `test_checkin.py` (**13 tests**, including multi-threaded duplicate check-in prevention)
  - `core/`: `tests.py` (**4 tests**, including health check and CORS `Idempotency-Key` preflight)
- **Frontend (`vitest run`, 4 suites / 18 tests under `jsdom` with mocked APIs):**
  - `App.test.jsx` (10 tests), `OrganizerDashboard.test.jsx` (2 tests), `AdminDashboard.test.jsx` (3 tests), `CheckInPage.test.jsx` (3 tests).
- **Coverage Gaps:** No tests yet for WebSocket consumers, interactive seating reservation & expiry, adjacent seat suggestions, or any Phase 3–13 features.

---

## 6. Remaining `EventEase` → `TicketBox` Branding Cleanup List

Frontend UI, logo assets, PDF ticket headers, QR URIs (`ticketbox://ticket/`), `core` API strings, and `docs/*-api.md` already use **TicketBox**. Remaining occurrences found:
1. **`D:\EventEase\README.md`:** Still titled `# EventEase` and references `EventEase/` paths.
2. **Backend test fixtures (`EventEase#2026` password & `'rzp_test_eventease123'` in `test_payments.py`):** Test-only credential strings across `accounts/`, `bookings/`, `events/`, `tickets/` tests (can be standardized to `TicketBox#2026` cleanly if desired).
3. **`tickets/checkin_services.py` (`eventease://ticket/` fallback) & `.env` / `.env.example` / `settings.py` (`DB_NAME=eventease_db`):**
   - Keeping backward-compatible QR prefix parsing is safe for previously generated tickets.
   - Changing `DB_NAME=eventease_db` in `.env` requires creating/migrating a new PostgreSQL DB (or renaming the DB), so `.env` DB naming should be changed deliberately only if PostgreSQL DB rename is included.

---

## 7. Recommended Development Sequence

1. **Immediate Branding Alignment (Optional quick pass with Phase 2 or Phase 14):** Update `README.md` and `Booking` reference prefix (`EVT-` → `TBX-` if desired, preserving existing tests).
2. **Phase 2 (Real-Time Seat Booking):** Organizer seating layout APIs (`auditorium`, `theatre`, `concert`, `stadium`, `conference`) + public seat map API + transactional 10-min seat reservation (`SELECT ... FOR UPDATE`) + Razorpay Checkout & seat-stamped PDFs + Django Channels/WebSocket real-time updates + Tailwind Seat Map UI + TDD tests.
3. **Phase 3 (Smart Group Booking):** Adjacent seat finder endpoint + group suggestion bar in the Seat Map UI.
4. **Phases 4 & 5 (Waitlist, Wishlist & Recommendations):** Queue + temporary waitlist holds -> Wishlist + Recently Viewed -> Recommendation scoring engine.
5. **Phases 6 & 9 (Promo Codes & Dynamic Pricing):** Order these carefully (or combine pricing rules before promo discounts) so backend price pipeline follows a clean single flow: `Base/Dynamic Tier Price → Group/Promo Discount → Trusted Booking Total`.
6. **Phases 7 & 8 (Ticket Transfer & Notifications):** Notifications first (or alongside Transfers) so Transfers, Waitlist offers, Confirmations, and Cancellations emit unified real-time/in-app notifications.
7. **Phases 10, 11 & 12 (Refunds, Enhanced Analytics & Multi-Entrance Check-In):** Razorpay Refund workflow using existing `CancellationRequest`, then monthly/refund analytics + PDF sales reports, and multi-gate reporting.
8. **Phase 13 (Security & Audit Logs):** Rate limiting (`DRF` throttles, disabled or tuned cleanly for tests), unified audit logging across payments/bookings/admin/transfers, and security regression suite.
9. **Phase 14 (Full QA & Deployment Prep):** `README.md` overhaul, production `settings.py` / ASGI / Redis / PostgreSQL checklist, full pytest + Vitest + build + lint verification.

---

## 8. Potential Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Redis / ASGI Setup on Windows Dev** | WebSocket server (`daphne`) fails if Redis is not installed or running locally on Windows. | Configure `CHANNEL_LAYERS` to use `RedisChannelLayer` when `REDIS_URL` is configured, with safe `InMemoryChannelLayer` fallback for local dev/pytest, and test Channel consumers via `channels.testing.WebsocketCommunicator`. |
| **Double Booking Under Concurrency** | Two users click the same seat simultaneously or race against a 10-minute expiry sweep. | Combine `BookingSeat` partial `UniqueConstraint` (`is_active=True`) + deterministic `SELECT ... FOR UPDATE` ordering by `Seat.id` inside `transaction.atomic()`, then broadcast WebSocket updates **inside `transaction.on_commit(...)`** so clients never receive un-committed holds. |
| **Seat Inventory vs `TicketType` Drift** | Disabling a seat or editing sections desyncs `TicketType.total_quantity`. | Make backend seat-layout endpoints the single writer that computes `TicketType.total_quantity` from bookable seats and blocks removing/editing `RESERVED`/`BOOKED` seats. |
| **Dynamic Pricing / Promo Price Drift** | Prices change while a user has an active 10-minute `PENDING` seat reservation. | Snapshot `unit_price_paise`, `discount_paise`, and `applied_promo` onto `Booking` / `BookingItem` at reservation time and lock Razorpay order creation to that snapshot until hold expiry. |
| **QR Replay After Ticket Transfer** | Original owner downloads old PDF/QR before transferring and attempts gate entry after transfer. | Inside `transaction.atomic()`, verify ticket is `ACTIVE` and not checked in, reassign `holder`, and **rotate `ticket.qr_token = uuid.uuid4()`** so previously shared QR codes immediately fail check-in. |
| **DRF Rate Limiting Breaking Fast Test Suites** | Adding global throttles causes rapid test requests (`APIClient`) to receive `429 Too Many Requests`. | Use generous/configurable throttle rates via environment settings or test-scoped overrides while keeping production defaults strict on login/register/checkout/check-in. |

---

**Phase 1 inspection is complete — no application functionality was altered.** Please confirm if you approve this gap analysis so I can proceed to **Phase 2: Real-Time Seat Booking** (following strict TDD).
