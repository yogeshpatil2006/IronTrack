-- ============================================================================
-- IRONTRACK: 004_pr_preferences.sql
-- Stores per-user private Personal Records display preferences on profiles,
-- protected by existing auth.uid() = id AND public.is_email_verified_user() RLS.
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pinned_pr_exercise_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
