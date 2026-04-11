# Affordable PG Finder

Deployment-ready split structure for Render.

## Project Structure

```
server/                  # Node.js + Express + MongoDB API
frontend/pg-frontend/    # Frontend (Vite build for static deployment)
```

## Backend Setup (server)

1. Go to `server/`
2. Copy `.env.example` to `.env`
3. Set `MONGO_URI`, `JWT_SECRET`, and `CORS_ORIGIN`
4. Install dependencies: `npm install`
5. Start API: `npm start`

API health endpoint: `GET /api/health`

## Frontend Setup (frontend/pg-frontend)

1. Go to `frontend/pg-frontend/`
2. Copy `.env.example` to `.env`
3. Set `VITE_API_URL` to your backend URL (local: `http://localhost:3000`)
4. Install dependencies: `npm install`
5. Build production bundle: `npm run build`
6. For local preview: `npm run preview`

## Workspace Shortcuts (root)

From the repository root, you can run:

- `npm run dev` (starts backend from `server`)
- `npm run start` (starts backend from `server`)
- `npm run dev:frontend` (starts Vite dev server from `frontend/pg-frontend`)
- `npm run build` (builds frontend from `frontend/pg-frontend`)

## Render Deployment

Backend service:
- Root Directory: `server`
- Build Command: `npm install`
- Start Command: `npm start`

Frontend static site:
- Root Directory: `frontend/pg-frontend`
- Build Command: `npm install && npm run build`
- Publish Directory: `dist`

Set these environment variables on Render:
- Backend: `MONGO_URI`, `MONGODB_DB`, `JWT_SECRET`, `CORS_ORIGIN`, `PORT`
- Frontend: `VITE_API_URL`

## Notes

- `server` supports both `MONGO_URI` (preferred) and `MONGODB_URI` (legacy fallback).
- Seed PG listings are loaded from `server/seed-data/pgListings.js`.
