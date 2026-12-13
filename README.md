# TicketBox

An Event Ticket Booking & Management System built with React, Vite, Tailwind CSS v4, Django, Django REST Framework, Django Channels, Razorpay Test Mode, ReportLab, and PostgreSQL.

## Technology Stack

- **Frontend:** React.js, Vite, JavaScript, Tailwind CSS v4, React Router, Axios, Recharts, Framer Motion, Swiper
- **Backend:** Python 3.12+, Django, Django REST Framework (Scoped Rate Limiting), Django Channels (WebSockets)
- **Database:** PostgreSQL
- **Authentication:** JWT (`djangorestframework-simplejwt`) with portal-specific RBAC login
- **Payments & Tickets:** Razorpay Test Mode, Promo Codes, QRCode, ReportLab PDF Tickets, Wallet Ticket Pass, Calendar Export (`.ics`)
- **Testing:** Pytest, pytest-django, Vitest, React Testing Library

## Portal & Route Structure

- **Common Public Website:** `/`, `/events`, `/events/:slug`, `/search`, `/about`, `/contact`, `/register`
- **Role-Specific Login Portals:**
  - Customer Login: `/customer/login` (`POST /api/auth/customer/login/`)
  - Organizer Login: `/organizer/login` (`POST /api/auth/organizer/login/`)
  - Admin Login: `/admin/login` (`POST /api/auth/admin/login/`)
  - Check-In Staff Login: `/staff/login` (`POST /api/auth/staff/login/`)
- **Independent Role Dashboards (Lazy-Loaded Sidebar + Navbar Layouts):**
  - Customer Dashboard: `/customer/dashboard` (`/bookings`, `/profile`)
  - Organizer Dashboard: `/organizer/dashboard` (`/events`, `/promo-codes`, `/bookings`, `/reports`, `/check-in`)
  - Admin Dashboard: `/admin/dashboard` (`/events`, `/users`, `/organizers`, `/categories`, `/bookings`)
  - Check-In Staff Dashboard: `/staff/dashboard` (`/history`, `/team`)

## Project Structure

```text
TicketBox/
├── backend/       # Django + DRF + Channels backend and Python venv
├── frontend/      # React + Vite + Tailwind CSS v4 frontend
├── docs/          # API documentation and architecture reports
├── .env.example   # Example environment variables
├── .gitignore     # Git ignore rules
└── README.md      # Project overview and setup instructions
```

## Getting Started

### 1. Start the Backend (Django)

1. Open a terminal in `backend/`:
   ```powershell
   .\venv\Scripts\Activate.ps1
   ```
2. Apply migrations and start the development server:
   ```powershell
   .\venv\Scripts\python.exe manage.py migrate
   .\venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
   ```
3. Verify the health endpoint at `http://127.0.0.1:8000/api/health/`.

### 2. Start the Frontend (React + Vite)

1. Open a second terminal in `frontend/`:
   ```powershell
   npm install
   npm run dev
   ```
2. Open `http://localhost:5173/` in your browser.

### Demo Accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@ticketbox.test` | `TicketBox#2026` |
| Organizer | `organizer@ticketbox.test` | `TicketBox#2026` |
| Customer | `customer@ticketbox.test` | `TicketBox#2026` |
| Check-In Staff (`CUSTOMER` + assigned gate staff) | `staff@ticketbox.test` | `TicketBox#2026` |
