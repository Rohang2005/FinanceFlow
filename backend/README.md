# Backend (Express + SQLite)

## Setup

```bash
cd backend
npm i
copy .env.example .env
```

Edit `.env` and set a strong `JWT_SECRET`.

## Run (dev)

```bash
cd backend
npm run dev
```

Backend listens on `http://localhost:3001` by default.

## API Overview

### Health
- `GET /health` → `{ ok: true }`

### Auth
- `POST /auth/signup` → `{ token, user }`
  - body: `{ "email": "...", "password": "...", "firstName": "...?", "lastName": "...?" }`
- `POST /auth/login` → `{ token, user }`
  - body: `{ "email": "...", "password": "..." }`

### Profile
- `GET /me` (Bearer token)
- `PUT /me` (Bearer token)
  - body: `{ "firstName": "..."?, "lastName": "..."?, "phone": "..."? }`

### Transactions
- `GET /transactions` (Bearer token)
- `POST /transactions` (Bearer token)
  - body: `{ "type": "income|expense", "category": "...", "amount": 12.34, "date": "YYYY-MM-DD", "description": "...?", "recurring": true? }`
- `PUT /transactions/:id` (Bearer token)
- `DELETE /transactions/:id` (Bearer token)

### Budgets
- `GET /budgets` (Bearer token)
- `POST /budgets` (Bearer token)
  - body: `{ "category": "...", "monthlyLimit": 500, "color": "#0066cc"? }`
- `PUT /budgets/:id` (Bearer token)
- `DELETE /budgets/:id` (Bearer token)

### Goals
- `GET /goals` (Bearer token)
- `POST /goals` (Bearer token)
  - body: `{ "name": "...", "target": 10000, "current": 2500?, "deadline": "YYYY-MM-DD"?, "color": "#00b894"? }`
- `PUT /goals/:id` (Bearer token)
- `DELETE /goals/:id` (Bearer token)

### Analytics
- `GET /analytics/summary?from=YYYY-MM-DD&to=YYYY-MM-DD` (Bearer token)
- `GET /analytics/monthly?from=YYYY-MM-DD&to=YYYY-MM-DD` (Bearer token)
- `GET /analytics/categories?from=YYYY-MM-DD&to=YYYY-MM-DD` (Bearer token)

## Notes
- Money is stored as **integer cents** in SQLite; the API uses **dollars as numbers**.
- CORS is restricted to `FRONTEND_ORIGIN` from `.env` (default `http://localhost:5173`).

