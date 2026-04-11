# PG Finder

MongoDB-backed version of the PG Finder site.

## Run locally

1. Copy `.env.example` to `.env` and set `MONGODB_URI` and `JWT_SECRET`.
2. Install dependencies with `npm install`.
3. Start the app with `npm start`.
4. Open `http://localhost:3000/homepage.html` (or whichever `PORT` is configured in `.env`).

Notes:
- Default `PORT` is `3000`.
- If the configured port is busy, the server automatically retries on the next port.

## What changed

- Replaced the PHP login, registration, and contact handlers with a Node.js/Express API.
- Added MongoDB collections for users and contact enquiries.
- Added MongoDB-backed PG listing APIs and removed hardcoded listing arrays from pages.
- Added separate owner and student dashboards after registration and login.
- Added owner dashboard listing management so owners can create PG entries with images stored directly in MongoDB.

## PG listings data

- Endpoint: `GET /api/pg-listings?category=boys|girls`
- Data source: MongoDB collection `pg_listings`
- On first startup, sample listings are seeded automatically if the collection is empty.

## Owner listing management

- Owner dashboard supports creating new PG listings.
- Endpoint: `POST /api/owner/listings` (owner auth required)
- Endpoint: `GET /api/owner/listings` (owner auth required)
- Images are uploaded from the browser, converted to data URLs, and stored in MongoDB under `pg_listings.images`.
- Limits: up to 4 images per listing, up to 2MB per image.

## Always-on server

- `npm run dev` now keeps the Node process alive even if MongoDB is temporarily unavailable.
- Health endpoint: `GET /api/health`
  - `status: "ok"` when MongoDB is connected
  - `status: "degraded"` when server is up but waiting for MongoDB
- The app retries MongoDB connection automatically every 10 seconds (configurable with `MONGO_RECONNECT_INTERVAL_MS`).

### Run as persistent service (PM2)

1. `npm run pm2:start`
2. `npm run pm2:save`
3. Optional startup on reboot: `npx pm2 startup`
