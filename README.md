# Sentinel Cam (WebRTC + Next.js + Turso + Vercel)

## Setup
1. Copy `.env.example` to `.env.local` and fill in `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Push Drizzle schema to Turso:
   ```bash
   npx drizzle-kit push
   ```
4. Run locally:
   ```bash
   npm run dev
   ```

## Deploy to Vercel
Push to GitHub, import into Vercel, add the env vars from `.env.example`, and deploy.
