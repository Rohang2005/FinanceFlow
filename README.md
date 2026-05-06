# FinanceFlow

A full-stack personal finance tracker with AI-powered receipt scanning, budget forecasting, and a modern fintech dashboard UI. Built with React + Vite on the frontend and Node.js + Express + MongoDB on the backend.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [Scripts](#scripts)

---

## Features

| Feature | Description |
|---------|-------------|
| **Authentication** | Email/password signup and login with JWT-based session tokens. Role-based access (user / admin). |
| **Dashboard** | At-a-glance financial summary: income, expenses, savings, and budget utilization with interactive charts. |
| **Transactions** | Full CRUD for income and expense records. Categorized, date-stamped, with optional recurring flag. |
| **Receipt Scanning** | Upload a receipt image and Google Gemini Vision AI extracts merchant, total, date, line items, and category automatically. Supports dry-run preview or one-click save. |
| **Budgets** | Set monthly spending limits per category. Real-time progress bars and forecast status indicators. |
| **Savings Goals** | Track progress toward financial targets with deadlines and visual progress bars. |
| **Forecast Alerts** | Predictive model blends current-month pace with 3-month history to flag budgets likely to overshoot. Browser notification support. |
| **Analytics** | Period-selectable charts: income vs. expenses trend, category breakdown (pie + bar), savings trend, weekly spending, radar pattern analysis. |
| **CSV Exports** | Download transactions (date-filtered), budgets, and goals as CSV files. |
| **Admin Dashboard** | Platform-wide statistics, signup trends, user management, and read-only per-user analytics drill-down. |
| **Multi-Currency** | Configurable display currency (USD, INR, EUR) stored per user and applied app-wide via `Intl.NumberFormat`. |
| **Light / Dark Mode** | Toggle between light and dark themes from the Profile page. Preference persists in the database and localStorage. |
| **Animations** | Staggered entrance animations, hover lift effects, and smooth theme transitions across all pages. |

---

## Tech Stack

### Frontend

| Layer | Technology |
|-------|------------|
| Framework | React 18, TypeScript |
| Build | Vite 6 |
| Styling | Tailwind CSS 4, CSS custom properties (light/dark themes) |
| UI Components | Radix UI primitives, Lucide icons, Recharts |
| Routing | React Router DOM 7 |
| Animation | CSS keyframe animations, motion library |
| State | React Context (preferences, currency), local component state |

### Backend

| Layer | Technology |
|-------|------------|
| Runtime | Node.js (ESM), TypeScript |
| Server | Express 5 |
| Database | MongoDB via Mongoose 9 |
| Auth | JWT (`jsonwebtoken`), bcrypt (`bcryptjs`) |
| Validation | Zod |
| File Upload | Multer (in-memory) |
| AI / Vision | Google Generative AI SDK (`gemini-2.5-flash-lite`) |
| Security | Helmet, CORS |

---

## Architecture

```
┌──────────────────────────────────────────────────────────┐
│                       Client (Browser)                   │
│                                                          │
│  React SPA ─── Vite Dev Server (port 5173)               │
│  ├── BrowserRouter                                       │
│  │   ├── /login, /signup          (public)               │
│  │   └── /* ─── RequireAuth                              │
│  │       ├── PreferencesProvider                         │
│  │       ├── CurrencyProvider                            │
│  │       └── AppLayout                                   │
│  │           ├── Sidebar                                 │
│  │           └── <Routes>                                │
│  │               ├── /dashboard       Dashboard          │
│  │               ├── /add-transaction  AddTransaction    │
│  │               ├── /budget           Budget            │
│  │               ├── /forecast-alerts  ForecastAlerts    │
│  │               ├── /analytics        Analytics         │
│  │               ├── /profile          Profile           │
│  │               └── /admin            Admin (guarded)   │
│  │                                                       │
│  └── api/client.ts ──── fetch() ────────────────┐        │
└──────────────────────────────────────────────────┼────────┘
                                                   │
                                          HTTP (JSON / multipart)
                                                   │
┌──────────────────────────────────────────────────┼────────┐
│                  Backend (port 3001)              │        │
│                                                  ▼        │
│  Express App                                              │
│  ├── Middleware: CORS, Helmet, JSON parser                 │
│  ├── /auth          ── auth-routes.ts                     │
│  ├── /me            ── me-routes.ts                       │
│  ├── /transactions  ── transactions-routes.ts             │
│  ├── /budgets       ── budgets-routes.ts                  │
│  ├── /goals         ── goals-routes.ts                    │
│  ├── /analytics     ── analytics-routes.ts                │
│  ├── /receipts      ── receipts-routes.ts                 │
│  ├── /exports       ── exports-routes.ts                  │
│  ├── /admin         ── admin-routes.ts                    │
│  └── /health                                              │
│                                                           │
│  Auth: JWT sign/verify ── requireAuth / requireAdmin      │
│  AI:   receipt-ocr.ts ── Gemini Vision API                │
│  Data: analytics-aggregates.ts, budget-insights.ts        │
│                                                           │
│  ┌─────────────────────────────────────────────┐          │
│  │              MongoDB (Mongoose)             │          │
│  │  Collections: users, transactions,          │          │
│  │               budgets, goals                │          │
│  └─────────────────────────────────────────────┘          │
└───────────────────────────────────────────────────────────┘
```

### Data Flow

1. **Auth**: Client sends credentials to `/auth/login` or `/auth/signup`. Backend hashes passwords with bcrypt, returns a signed JWT. Client stores the token in `localStorage` and attaches it as a `Bearer` header on all subsequent requests.

2. **Transactions**: CRUD operations on `/transactions`. Amounts are stored as integers (cents) in MongoDB and converted to display currency on read. The dashboard and analytics endpoints aggregate these records.

3. **Receipt Scanning**: Client uploads an image via multipart `POST /receipts/scan`. The backend base64-encodes the image and sends it to Gemini Vision with a structured extraction prompt. The AI returns JSON with merchant, date, total, line items, and category. With `?dryRun=1`, the preview is returned without saving; without it, a transaction is created automatically.

4. **Budget Forecasting**: `/budgets/insights` computes current-month spending per budget category, blends it with 3-month historical averages weighted by how far into the month we are, and returns a predicted month-end spend with status flags (good / watch / at_risk / over).

5. **Theme Switching**: The `PreferencesProvider` toggles the `.dark` CSS class on `<html>` based on the user's `darkMode` preference. CSS custom properties in `theme.css` define all colors for both modes, and Tailwind's `@theme inline` maps them to utility classes.

---

## Project Structure

```
Finance-Flow-main/
├── backend/
│   ├── src/
│   │   ├── index.ts                 # Express app entry point
│   │   ├── env.ts                   # Environment variable loader
│   │   ├── mongo.ts                 # Mongoose connection + schemas
│   │   ├── auth.ts                  # JWT helpers + middleware
│   │   ├── http.ts                  # Error handlers
│   │   ├── ids.ts                   # ID generation (tx_, bud_, goal_, usr_)
│   │   ├── money.ts                 # Cents ↔ dollars conversion
│   │   ├── csv.ts                   # CSV serialization
│   │   ├── receipt-ocr.ts           # Gemini Vision receipt parser
│   │   ├── analytics-aggregates.ts  # Summary/monthly/category queries
│   │   ├── budget-insights.ts       # Forecast engine
│   │   └── routes/
│   │       ├── auth-routes.ts
│   │       ├── me-routes.ts
│   │       ├── transactions-routes.ts
│   │       ├── budgets-routes.ts
│   │       ├── goals-routes.ts
│   │       ├── analytics-routes.ts
│   │       ├── receipts-routes.ts
│   │       ├── exports-routes.ts
│   │       └── admin-routes.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── .env.example
│
├── src/
│   ├── main.tsx                     # React entry point
│   ├── app/
│   │   ├── App.tsx                  # Router + layout
│   │   ├── api/client.ts            # HTTP client + auth helpers
│   │   ├── preferences.ts           # Preference types + defaults
│   │   ├── preferences-context.tsx   # PreferencesProvider
│   │   ├── currency.ts              # Currency symbol helper
│   │   ├── currency-context.tsx      # CurrencyProvider
│   │   ├── budget-forecast.ts       # Client-side forecast utilities
│   │   ├── lib/currency.ts          # Currency codes + options
│   │   └── components/
│   │       ├── Dashboard.tsx
│   │       ├── AddTransaction.tsx
│   │       ├── Budget.tsx
│   │       ├── ForecastAlerts.tsx
│   │       ├── Analytics.tsx
│   │       ├── Profile.tsx
│   │       ├── Admin.tsx
│   │       ├── Sidebar.tsx
│   │       ├── Login.tsx
│   │       ├── Signup.tsx
│   │       ├── RequireAuth.tsx
│   │       ├── RequireAdmin.tsx
│   │       ├── BudgetAlertsGate.tsx
│   │       └── ui/                  # Radix-based UI primitives
│   └── styles/
│       ├── index.css                # Tailwind + theme imports
│       └── theme.css                # Light/dark CSS variables + animations
│
├── index.html
├── vite.config.ts
├── package.json
└── README.md
```

---

## Getting Started

### Prerequisites

- **Node.js** 18+
- **MongoDB** running locally (or a MongoDB Atlas connection string)
- **Google Gemini API key** (for receipt scanning — optional)

### Installation

```bash
# Install frontend dependencies
npm install

# Install backend dependencies
cd backend
npm install
cd ..
```

### Configuration

Copy the example env file and fill in your values:

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`:

```env
PORT=3001
JWT_SECRET=your_long_random_secret_here
MONGODB_URI=mongodb://localhost:27017/financeflow
FRONTEND_ORIGIN=http://localhost:5173
GEMINI_API_KEY=your_gemini_api_key_here
```

### Running

Open two terminals:

```bash
# Terminal 1 — Backend
cd backend
npm run dev
```

```bash
# Terminal 2 — Frontend
npm run dev
```

The app will be available at **http://localhost:5173**.

### Creating an Admin User

```bash
cd backend
npx tsx src/scripts/create-admin.ts
```

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `3001` | Backend server port |
| `JWT_SECRET` | **Yes** | — | Secret key for signing JWTs |
| `MONGODB_URI` | No | `mongodb://localhost:27017/fds` | MongoDB connection string |
| `FRONTEND_ORIGIN` | No | `http://localhost:5173` | Allowed CORS origin |
| `GEMINI_API_KEY` | No | `""` | Google Gemini API key for receipt scanning |
| `VITE_API_BASE_URL` | No | `http://localhost:3001` | Frontend env var to override backend URL |

---

## API Reference

All endpoints except `/auth/*` and `/health` require a `Bearer` token in the `Authorization` header.

### Auth

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/auth/signup` | Create account (email, password, firstName, lastName) |
| `POST` | `/auth/login` | Sign in, returns JWT + user |

### Profile

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/me` | Get current user profile |
| `PUT` | `/me` | Update profile (name, phone, currency, preferences) |

### Transactions

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/transactions` | List all user transactions (sorted by date desc) |
| `POST` | `/transactions` | Create a transaction |
| `PUT` | `/transactions/:id` | Update a transaction |
| `DELETE` | `/transactions/:id` | Delete a transaction |

### Budgets

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/budgets` | List all budgets |
| `GET` | `/budgets/insights` | Budget forecast insights (current + predicted spend) |
| `POST` | `/budgets` | Create a budget |
| `PUT` | `/budgets/:id` | Update a budget |
| `DELETE` | `/budgets/:id` | Delete a budget |

### Goals

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/goals` | List all savings goals |
| `POST` | `/goals` | Create a goal |
| `PUT` | `/goals/:id` | Update a goal |
| `DELETE` | `/goals/:id` | Delete a goal |

### Analytics

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/analytics/summary?from&to` | Income/expenses/net totals for period |
| `GET` | `/analytics/monthly?from&to` | Monthly income/expense breakdown |
| `GET` | `/analytics/categories?from&to` | Expense breakdown by category |

### Receipts

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/receipts/scan` | Upload receipt image (multipart). `?dryRun=1` for preview only. |

### Exports

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/exports/transactions.csv?from&to` | Download transactions as CSV |
| `GET` | `/exports/budgets.csv` | Download budgets as CSV |
| `GET` | `/exports/goals.csv` | Download goals as CSV |

### Admin (requires admin role)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/admin/users` | List all users |
| `GET` | `/admin/stats` | Platform-wide statistics |
| `GET` | `/admin/users/:id/transactions` | User's transactions |
| `GET` | `/admin/users/:id/analytics/summary` | User's analytics summary |
| `GET` | `/admin/users/:id/analytics/monthly` | User's monthly breakdown |
| `GET` | `/admin/users/:id/analytics/categories` | User's category breakdown |

### Health

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Server health check |

---

## Scripts

### Frontend (`package.json`)

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `vite` | Start Vite dev server on port 5173 |
| `build` | `vite build` | Production build |

### Backend (`backend/package.json`)

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `tsx watch src/index.ts` | Start backend with hot-reload |
| `start` | `node dist/index.js` | Run production build |
| `build` | `tsc -p tsconfig.json` | Compile TypeScript |
| `db:reset` | `npm run build && node dist/scripts/reset-db.js` | Reset the database |
| `admin:create` | `tsx src/scripts/create-admin.ts` | Create an admin user |

---

## License

This project is private and not licensed for redistribution.
