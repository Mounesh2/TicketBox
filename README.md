# EventEase

An Event Ticket Booking System built with React, Vite, Bootstrap 5, Django, Django REST Framework, and PostgreSQL.

## Technology Stack

- **Frontend:** React.js, Vite, JavaScript, Bootstrap 5, React Router, Axios
- **Backend:** Python 3.12+, Django, Django REST Framework
- **Database:** PostgreSQL
- **Authentication:** JWT
- **Testing:** Pytest, pytest-django, Vitest, React Testing Library

## Project Structure

```text
EventEase/
├── backend/       # Django + Django REST Framework backend and Python venv
├── frontend/      # React + Vite frontend
├── docs/          # Project documentation
├── .env.example   # Example environment variables
├── .gitignore     # Git ignore rules
└── README.md      # Project overview and setup instructions
```

## Getting Started

### 1. Start the Backend (Django)

1. Open a terminal in `d:\EventEase\backend`.
2. Activate the virtual environment:
   ```powershell
   .\venv\Scripts\Activate.ps1
   ```
3. Run the development server:
   ```powershell
   python manage.py runserver
   ```
4. Open `http://127.0.0.1:8000/` in your browser.

### 2. Start the Frontend (React + Vite)

1. Open a second terminal in `d:\EventEase\frontend`.
2. Run the development server:
   ```powershell
   npm run dev
   ```
3. Open the local URL printed in the terminal (usually `http://localhost:5173/`).
