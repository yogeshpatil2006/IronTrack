# IronTrack — Strength & Workout Tracker

IronTrack is a dark-themed Progressive Web App (PWA) for daily gym exercise selection, weight-focused live tracking, automatic GitHub-style workout attendance, historical editing, and long-term strength progression analytics.

## Tech Stack

- **Frontend:** React 18 + Vite + TypeScript
- **Styling & Animation:** Tailwind CSS + Framer Motion (`prefers-reduced-motion` aware)
- **Charts & Icons:** Recharts + Lucide React
- **Database & Auth:** Supabase PostgreSQL + Supabase Authentication + Strict RLS
- **Offline Storage:** IndexedDB (`irontrack_idb_v2`) + Persistent Sync Queue
- **PWA:** `vite-plugin-pwa` + Web App Manifest + Icons

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure Supabase credentials and mandatory email verification (see [SUPABASE_SETUP.md](SUPABASE_SETUP.md)):
   ```bash
   cp .env.example .env.local
   ```
   Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` inside `.env.local`, apply all migrations in `supabase/migrations/` (`001`–`005`), and enable **Confirm email** in Supabase Authentication settings.
3. Start development server:
   ```bash
   npm run dev
   ```
4. Run unit tests, linting, type-checking, and production build:
   ```bash
   npm test
   npm run lint
   npm run build
   ```

## Deploying to Vercel

1. Push this repository to **GitHub**.
2. Import the repository in **Vercel** (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist`). `vercel.json` is included for SPA fallback routing.
3. Add environment variables in **Vercel → Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy, then add your production `https://your-app.vercel.app/**` URL to **Supabase → Authentication → URL Configuration → Redirect URLs**.
