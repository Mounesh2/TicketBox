# TicketBox Authentication API Documentation

Base URL: `http://127.0.0.1:8000/api`

All private endpoints require a valid JWT access token in the `Authorization` header:

```http
Authorization: Bearer <access_token>
```

---

## Roles & Security Model

| Role | Description | Assignment |
| --- | --- | --- |
| `CUSTOMER` | Default role for all registered users | Assigned automatically at registration (client-supplied `role` is ignored) |
| `ORGANIZER` | Event creator / organizer role | Assigned by an `ADMIN` via `/api/auth/admin/users/<user_id>/role/` |
| `ADMIN` | Platform administrator / superuser | Created via `createsuperuser` or assigned by an `ADMIN` |

- Passwords are hashed using Django's configured password hashers (`set_password` / `create_user`) and validated with `AUTH_PASSWORD_VALIDATORS`.
- Plain-text passwords are never stored or returned in API responses.
- Emails are trimmed, normalized to lowercase, and enforced unique case-insensitively.
- Refresh tokens rotate on refresh (`ROTATE_REFRESH_TOKENS = True`) and are blacklisted after rotation or logout.

---

## Endpoints

### 1. Register Customer
`POST /api/auth/register/` — **Public (`AllowAny`)**

Creates a new user account with `role: "CUSTOMER"` and an associated `UserProfile`. Any `role`, `is_staff`, or `is_superuser` supplied in the request body is ignored.

**Request Body**
```json
{
  "email": "jane@example.com",
  "full_name": "Jane Doe",
  "phone_number": "+919876543210",
  "password": "StrongPassword#2026",
  "password_confirm": "StrongPassword#2026"
}
```
- `phone_number` is optional.

**Response (`201 Created`)**
```json
{
  "user": {
    "id": 1,
    "email": "jane@example.com",
    "full_name": "Jane Doe",
    "phone_number": "+919876543210",
    "role": "CUSTOMER",
    "is_verified": false,
    "created_at": "2026-12-11T09:00:00Z"
  },
  "tokens": {
    "refresh": "<jwt_refresh_token>",
    "access": "<jwt_access_token>"
  }
}
```

**Error Responses**
- `400 Bad Request`: Invalid/duplicate email, blank `full_name`, mismatched `password_confirm`, or weak password.

---

### 2. Login
`POST /api/auth/login/` — **Public (`AllowAny`)**

Authenticates an active user by email (case-insensitive) and password.

**Request Body**
```json
{
  "email": "jane@example.com",
  "password": "StrongPassword#2026"
}
```

**Response (`200 OK`)**
```json
{
  "user": {
    "id": 1,
    "email": "jane@example.com",
    "full_name": "Jane Doe",
    "phone_number": "+919876543210",
    "role": "CUSTOMER",
    "is_verified": false,
    "created_at": "2026-12-11T09:00:00Z"
  },
  "tokens": {
    "refresh": "<jwt_refresh_token>",
    "access": "<jwt_access_token>"
  }
}
```

**Error Responses**
- `401 Unauthorized`: Invalid credentials or inactive account (`{"detail": "Invalid email or password."}`).

---

### 2b. Role-Specific Portal Login Endpoints (RBAC)
Enforce role authorization during login before issuing JWT tokens:

- `POST /api/auth/customer/login/` — **Public (`AllowAny`)** — Permits `CUSTOMER` role only (`403 Forbidden` for `ORGANIZER` or `ADMIN`).
- `POST /api/auth/organizer/login/` — **Public (`AllowAny`)** — Permits `ORGANIZER` role only (`403 Forbidden` for `CUSTOMER` or `ADMIN`).
- `POST /api/auth/admin/login/` — **Public (`AllowAny`)** — Permits `ADMIN` or `is_superuser` accounts only (`403 Forbidden` for `CUSTOMER` or `ORGANIZER`).
- `POST /api/auth/staff/login/` — **Public (`AllowAny`)** — Permits active `CheckInStaff` assignees, `ORGANIZER`, or `ADMIN` (`403 Forbidden` for regular `CUSTOMER` without active staff assignment).

Request body and `200 OK` response payload match `POST /api/auth/login/` above.

**Portal Error Responses**
- `401 Unauthorized`: Invalid email or password.
- `403 Forbidden`: Authenticated credentials belong to a role not permitted on this portal (e.g. `{"detail": "Organizer access is required for this login portal."}`).

### 2c. Organizer Self-Registration
`POST /api/auth/organizer/register/` — **Public (`AllowAny`)**

Creates an `ORGANIZER` account paired with a `pending` `OrganizerProfile` and returns JWT tokens alongside user and organizer metadata. Supports `email`, `full_name`, `phone_number`, `organization_name`, optional `description`, optional `website`, `password`, and `password_confirm`.

---

### 3. Refresh JWT Access Token
`POST /api/auth/token/refresh/` — **Public (`AllowAny`)**

Exchanges a valid refresh token for a new access token and a rotated refresh token (the previous refresh token is blacklisted).

**Request Body**
```json
{
  "refresh": "<jwt_refresh_token>"
}
```

**Response (`200 OK`)**
```json
{
  "access": "<new_jwt_access_token>",
  "refresh": "<new_jwt_refresh_token>"
}
```

**Error Responses**
- `401 Unauthorized`: Invalid, expired, or blacklisted refresh token.

---

### 4. Logout
`POST /api/auth/logout/` — **Protected (`IsAuthenticated`)**

Blacklists the supplied refresh token so it can no longer be used to obtain new access tokens.

**Request Body**
```json
{
  "refresh": "<jwt_refresh_token>"
}
```

**Response (`200 OK`)**
```json
{
  "detail": "Successfully logged out."
}
```

**Error Responses**
- `401 Unauthorized`: Missing or invalid access token.
- `400 Bad Request`: Missing, invalid, or already blacklisted refresh token.

---

### 5. Get / Update User Profile
- `GET /api/auth/profile/` — **Protected (`IsAuthenticated`)**
- `PATCH /api/auth/profile/` — **Protected (`IsAuthenticated`)**
- `PUT /api/auth/profile/` — **Protected (`IsAuthenticated`)**

Retrieves or updates the authenticated user's account and `UserProfile` fields. `id`, `email`, `role`, `is_verified`, `created_at`, and `updated_at` are read-only and cannot be modified.

**Updatable Fields (`PATCH` / `PUT`)**
```json
{
  "full_name": "Jane Doe",
  "phone_number": "+919876543210",
  "bio": "Live music and tech events.",
  "city": "Pune",
  "state": "Maharashtra",
  "country": "India",
  "date_of_birth": "1998-05-15",
  "preferred_language": "en"
}
```

**Response (`200 OK`)**
```json
{
  "id": 1,
  "email": "jane@example.com",
  "role": "CUSTOMER",
  "is_verified": false,
  "full_name": "Jane Doe",
  "phone_number": "+919876543210",
  "bio": "Live music and tech events.",
  "city": "Pune",
  "state": "Maharashtra",
  "country": "India",
  "date_of_birth": "1998-05-15",
  "preferred_language": "en",
  "created_at": "2026-12-11T09:00:00Z",
  "updated_at": "2026-12-11T09:05:00Z"
}
```

---

### 6. Change Password
`POST /api/auth/change-password/` — **Protected (`IsAuthenticated`)**

Verifies the current password, validates the new password against Django's password validators, and stores the newly hashed password.

**Request Body**
```json
{
  "old_password": "StrongPassword#2026",
  "new_password": "NewStrongPassword#2026",
  "new_password_confirm": "NewStrongPassword#2026"
}
```

**Response (`200 OK`)**
```json
{
  "detail": "Password updated successfully."
}
```

**Error Responses**
- `401 Unauthorized`: Unauthenticated request.
- `400 Bad Request`: Incorrect `old_password`, mismatched confirmation, unchanged password, or failed password strength rules.

---

### 7. Role-Based Access Endpoints
- `GET /api/auth/roles/customer/` — **Protected (`IsCustomer`)** — returns `200 OK` only for `CUSTOMER`.
- `GET /api/auth/roles/organizer/` — **Protected (`IsOrganizer`)** — returns `200 OK` only for `ORGANIZER`.
- `PATCH /api/auth/admin/users/<user_id>/role/` — **Protected (`IsAdmin`)** — allows `ADMIN` users to assign `CUSTOMER`, `ORGANIZER`, or `ADMIN` to a user:

**Request Body**
```json
{
  "role": "ORGANIZER"
}
```

**Response (`200 OK`)**
```json
{
  "id": 1,
  "email": "jane@example.com",
  "full_name": "Jane Doe",
  "phone_number": "+919876543210",
  "role": "ORGANIZER",
  "is_verified": false,
  "created_at": "2026-12-11T09:00:00Z"
}
```
