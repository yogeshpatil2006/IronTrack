-- ============================================================================
-- IRONTRACK: 005_grant_authenticated_permissions.sql
-- Explicit API table & schema grants for the authenticated role (resolves
-- PostgreSQL error 42501 while keeping RLS, email verification, and user
-- isolation strictly enabled).
-- ============================================================================

GRANT USAGE ON SCHEMA public TO authenticated;

-- Read-only exercise taxonomy tables (gated by verified-user RLS)
GRANT SELECT ON public.muscle_groups, public.muscle_categories TO authenticated;

-- User-owned & custom-record tables (strictly isolated per verified auth.uid())
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.profiles,
  public.exercises,
  public.workout_plans,
  public.workout_plan_days,
  public.workout_plan_day_muscles,
  public.workout_sessions,
  public.workout_session_exercises,
  public.workout_sets
TO authenticated;

-- Keep anon role blocked from direct table queries
REVOKE ALL ON
  public.profiles,
  public.muscle_groups,
  public.muscle_categories,
  public.exercises,
  public.workout_plans,
  public.workout_plan_days,
  public.workout_plan_day_muscles,
  public.workout_sessions,
  public.workout_session_exercises,
  public.workout_sets
FROM anon;

GRANT EXECUTE ON FUNCTION public.is_email_verified_user() TO authenticated;

-- Notify PostgREST to reload schema and privileges immediately
NOTIFY pgrst, 'reload schema';
