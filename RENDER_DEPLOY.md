# Render Deployment Guide

## 1. Create Backend Web Service

Repository: this GitHub repo

- Environment: Node
- Root Directory: `server`
- Build Command: `npm install`
- Start Command: `npm start`

Required environment variables:

- `MONGO_URI=<your-mongodb-connection-string>`
- `MONGODB_DB=pg_finder`
- `JWT_SECRET=<strong-random-secret>`
- `CORS_ORIGIN=https://<your-frontend-service>.onrender.com`
- `PORT=10000` (Render usually sets this automatically)

## 2. Create Frontend Static Site

- Type: Static Site
- Root Directory: `frontend/pg-frontend`
- Build Command: `npm install && npm run build`
- Publish Directory: `dist`

Required environment variables:

- `VITE_API_URL=https://<your-backend-service>.onrender.com`

## 3. Verify

1. Backend health: `https://<backend>.onrender.com/api/health`
2. Frontend opens without CORS errors
3. Login/register/contact APIs work from frontend
4. Listings load from backend API

## 4. Notes

- Frontend API base URL is injected from `VITE_API_URL`.
- Backend CORS is controlled using `CORS_ORIGIN`.
- Backend can still read `MONGODB_URI` for legacy compatibility, but `MONGO_URI` is preferred.
