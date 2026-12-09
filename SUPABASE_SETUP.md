# IronTrack — Supabase Database & Authentication Setup Guide

Follow these steps to configure **Supabase Authentication with mandatory email verification**, **PostgreSQL storage**, and **strict Row Level Security (RLS)** for **IronTrack**.

---

## 1. Create Your Supabase Project

1. Sign in at [https://supabase.com/dashboard](https://supabase.com/dashboard).
2. Click **New Project**, select your organization, set a project name (e.g., `irontrack`), enter a database password, and choose a region.
3. Wait ~1–2 minutes for PostgreSQL provisioning to finish.

---

## 2. Apply Database Schema, Exercise Seed, and Verified-User RLS

Open your Supabase Project Dashboard → **SQL Editor** → **New Query**, then execute the three migrations in order (or paste `supabase/schema.sql` directly):

1. [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) — Normalized schema (`profiles`, `muscle_groups`, `muscle_categories`, `exercises`, `workout_plans`, `workout_plan_days`, `workout_plan_day_muscles`, `workout_sessions`, `workout_session_exercises`, `workout_sets`), triggers, and baseline RLS.
2. [`supabase/migrations/002_seed_exercise_library.sql`](supabase/migrations/002_seed_exercise_library.sql) — Seeds the exact 6 muscle groups, 28 target categories, and 60 exercise variations with deterministic UUIDs.
3. [`supabase/migrations/003_enforce_email_verification_rls.sql`](supabase/migrations/003_enforce_email_verification_rls.sql) — Enforces `public.is_email_verified_user()` across all RLS policies so unconfirmed accounts cannot query or mutate database rows even at the API level.
4. [`supabase/migrations/004_pr_preferences.sql`](supabase/migrations/004_pr_preferences.sql) — Adds per-user `pinned_pr_exercise_ids` JSONB column on `public.profiles` so Personal Records dashboard preferences synchronize privately across devices under existing RLS.
5. [`supabase/migrations/005_grant_authenticated_permissions.sql`](supabase/migrations/005_grant_authenticated_permissions.sql) — Grants explicit `public` schema and table permissions to the `authenticated` role (preventing PostgreSQL `42501` permission denied errors while preserving RLS, email verification, and row isolation).

---

## 3. Enable Mandatory Email Verification (Required)

In your Supabase Dashboard → **Authentication**:

1. Go to **Providers → Email**:
   - Ensure **Email** provider is **Enabled**.
   - **Enable "Confirm email"** (ON). This requires new users to click the verification link in their inbox before Supabase issues an active verified session.
   - Optionally configure **Minimum password length** in Auth Settings to `8` characters to match the client validation (`8+` chars, uppercase, lowercase, number, and special character).
2. Go to **Emails → Templates** (Optional customization):
   - Customize **Confirm signup** and **Reset password** templates if desired (ensure `{{ .ConfirmationURL }}` remains intact).
   - Note: Supabase's built-in email server has strict hourly rate limits for testing; configure a custom **SMTP Server** under **Project Settings → Authentication → SMTP Settings** for reliable production delivery.

---

## 4. Configure Redirect URLs & Google Sign In

In **Authentication → URL Configuration**:

1. **Site URL**:
   - Local development: `http://localhost:5173`
   - Production (Vercel): `https://your-app.vercel.app`
2. **Redirect URLs** (add all that apply):
   - `http://localhost:5173/**`
   - `https://your-app.vercel.app/**`

### Enabling Genuine Google Sign In

1. In **Google Cloud Console**, create an **OAuth 2.0 Client ID** (Web application) and set Authorized Redirect URI to:
   `https://<your-project-id>.supabase.co/auth/v1/callback`
2. In **Supabase → Authentication → Providers → Google**:
   - Toggle **Google Enabled** ON.
   - Paste your Google **Client ID** and **Client Secret**, and save.

---

## 5. Configure Environment Variables

In the project root, copy `.env.example` to `.env.local` and fill in values from **Supabase → Project Settings → API**:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-public-key
```

> **Security Rule:** Never expose the `service_role` secret key in frontend code or `.env` files prefixed with `VITE_`. Only use `VITE_SUPABASE_ANON_KEY`.

Restart the Vite server after editing `.env.local`:

```bash
npm run dev
```
