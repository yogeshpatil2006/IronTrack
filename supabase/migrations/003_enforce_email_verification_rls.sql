-- ============================================================================
-- IRONTRACK: 003_enforce_email_verification_rls.sql
-- Enforces mandatory email verification at the PostgreSQL RLS layer so
-- unconfirmed accounts cannot query or mutate application tables even via REST.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_email_verified_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = auth.uid()
      AND (
        u.email_confirmed_at IS NOT NULL
        OR (
          COALESCE(u.raw_app_meta_data->>'provider', '') = 'google'
          AND COALESCE((u.raw_user_meta_data->>'email_verified')::boolean, false) = true
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_email_verified_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_email_verified_user() TO authenticated;

-- Profiles
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id AND public.is_email_verified_user());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id AND public.is_email_verified_user());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id AND public.is_email_verified_user())
  WITH CHECK (auth.uid() = id AND public.is_email_verified_user());

-- Shared taxonomy (verified users only)
DROP POLICY IF EXISTS "muscle_groups_read_authenticated" ON public.muscle_groups;
CREATE POLICY "muscle_groups_read_authenticated" ON public.muscle_groups
  FOR SELECT TO authenticated
  USING (public.is_email_verified_user());

DROP POLICY IF EXISTS "muscle_categories_read_authenticated" ON public.muscle_categories;
CREATE POLICY "muscle_categories_read_authenticated" ON public.muscle_categories
  FOR SELECT TO authenticated
  USING (public.is_email_verified_user());

-- Exercises
DROP POLICY IF EXISTS "exercises_select_accessible" ON public.exercises;
CREATE POLICY "exercises_select_accessible" ON public.exercises
  FOR SELECT TO authenticated
  USING (public.is_email_verified_user() AND (is_default = true OR owner_id = auth.uid()));

DROP POLICY IF EXISTS "exercises_insert_custom" ON public.exercises;
CREATE POLICY "exercises_insert_custom" ON public.exercises
  FOR INSERT TO authenticated
  WITH CHECK (public.is_email_verified_user() AND is_default = false AND owner_id = auth.uid());

DROP POLICY IF EXISTS "exercises_update_custom" ON public.exercises;
CREATE POLICY "exercises_update_custom" ON public.exercises
  FOR UPDATE TO authenticated
  USING (public.is_email_verified_user() AND is_default = false AND owner_id = auth.uid())
  WITH CHECK (public.is_email_verified_user() AND is_default = false AND owner_id = auth.uid());

DROP POLICY IF EXISTS "exercises_delete_custom" ON public.exercises;
CREATE POLICY "exercises_delete_custom" ON public.exercises
  FOR DELETE TO authenticated
  USING (public.is_email_verified_user() AND is_default = false AND owner_id = auth.uid());

-- Workout Plans & Schedule
DROP POLICY IF EXISTS "workout_plans_own" ON public.workout_plans;
CREATE POLICY "workout_plans_own" ON public.workout_plans
  FOR ALL TO authenticated
  USING (public.is_email_verified_user() AND user_id = auth.uid())
  WITH CHECK (public.is_email_verified_user() AND user_id = auth.uid());

DROP POLICY IF EXISTS "workout_plan_days_own" ON public.workout_plan_days;
CREATE POLICY "workout_plan_days_own" ON public.workout_plan_days
  FOR ALL TO authenticated
  USING (
    public.is_email_verified_user()
    AND EXISTS (
      SELECT 1 FROM public.workout_plans p
      WHERE p.id = plan_id AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_email_verified_user()
    AND EXISTS (
      SELECT 1 FROM public.workout_plans p
      WHERE p.id = plan_id AND p.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "workout_plan_day_muscles_own" ON public.workout_plan_day_muscles;
CREATE POLICY "workout_plan_day_muscles_own" ON public.workout_plan_day_muscles
  FOR ALL TO authenticated
  USING (
    public.is_email_verified_user()
    AND EXISTS (
      SELECT 1
      FROM public.workout_plan_days d
      JOIN public.workout_plans p ON p.id = d.plan_id
      WHERE d.id = plan_day_id AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_email_verified_user()
    AND EXISTS (
      SELECT 1
      FROM public.workout_plan_days d
      JOIN public.workout_plans p ON p.id = d.plan_id
      WHERE d.id = plan_day_id AND p.user_id = auth.uid()
    )
  );

-- Workout Sessions, Exercises & Sets
DROP POLICY IF EXISTS "workout_sessions_own" ON public.workout_sessions;
CREATE POLICY "workout_sessions_own" ON public.workout_sessions
  FOR ALL TO authenticated
  USING (public.is_email_verified_user() AND user_id = auth.uid())
  WITH CHECK (public.is_email_verified_user() AND user_id = auth.uid());

DROP POLICY IF EXISTS "workout_session_exercises_own" ON public.workout_session_exercises;
CREATE POLICY "workout_session_exercises_own" ON public.workout_session_exercises
  FOR ALL TO authenticated
  USING (
    public.is_email_verified_user()
    AND EXISTS (
      SELECT 1 FROM public.workout_sessions s
      WHERE s.id = session_id AND s.user_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_email_verified_user()
    AND EXISTS (
      SELECT 1 FROM public.workout_sessions s
      WHERE s.id = session_id AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "workout_sets_own" ON public.workout_sets;
CREATE POLICY "workout_sets_own" ON public.workout_sets
  FOR ALL TO authenticated
  USING (
    public.is_email_verified_user()
    AND EXISTS (
      SELECT 1
      FROM public.workout_session_exercises se
      JOIN public.workout_sessions s ON s.id = se.session_id
      WHERE se.id = session_exercise_id AND s.user_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_email_verified_user()
    AND EXISTS (
      SELECT 1
      FROM public.workout_session_exercises se
      JOIN public.workout_sessions s ON s.id = se.session_id
      WHERE se.id = session_exercise_id AND s.user_id = auth.uid()
    )
  );
