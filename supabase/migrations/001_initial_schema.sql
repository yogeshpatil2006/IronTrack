-- ============================================================================
-- IRONTRACK: 001_initial_schema.sql
-- Normalized PostgreSQL schema with strict Row Level Security (RLS)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Athlete',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. MUSCLE GROUPS (Shared read-only taxonomy: 6 groups)
CREATE TABLE IF NOT EXISTS public.muscle_groups (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  display_order INTEGER NOT NULL
);

-- 3. MUSCLE CATEGORIES (Shared read-only taxonomy: 28 categories)
CREATE TABLE IF NOT EXISTS public.muscle_categories (
  id UUID PRIMARY KEY,
  muscle_group_id UUID NOT NULL REFERENCES public.muscle_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  display_order INTEGER NOT NULL,
  UNIQUE (muscle_group_id, name)
);

-- 4. EXERCISES (60 shared defaults + user-owned custom exercises)
CREATE TABLE IF NOT EXISTS public.exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.muscle_categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_bodyweight BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_exercise_ownership CHECK (
    (is_default = true AND owner_id IS NULL) OR
    (is_default = false AND owner_id IS NOT NULL)
  )
);

-- 5. WORKOUT PLANS
CREATE TABLE IF NOT EXISTS public.workout_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  split_type TEXT NOT NULL CHECK (
    split_type IN (
      'Double Muscle Split',
      'Push Pull Legs',
      'Bro Split',
      'Upper Lower Split',
      'Full Body',
      'Custom Split'
    )
  ),
  is_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. WORKOUT PLAN DAYS (Weekly schedule per plan, 7 days)
CREATE TABLE IF NOT EXISTS public.workout_plan_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES public.workout_plans(id) ON DELETE CASCADE,
  day_of_week TEXT NOT NULL CHECK (
    day_of_week IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday')
  ),
  is_rest_day BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (plan_id, day_of_week)
);

-- 7. WORKOUT PLAN DAY MUSCLES (Ordered muscle sequence for a day)
CREATE TABLE IF NOT EXISTS public.workout_plan_day_muscles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_day_id UUID NOT NULL REFERENCES public.workout_plan_days(id) ON DELETE CASCADE,
  muscle_group_id UUID NOT NULL REFERENCES public.muscle_groups(id) ON DELETE RESTRICT,
  muscle_order INTEGER NOT NULL CHECK (muscle_order >= 1),
  UNIQUE (plan_day_id, muscle_group_id),
  UNIQUE (plan_day_id, muscle_order)
);

-- 8. WORKOUT SESSIONS
CREATE TABLE IF NOT EXISTS public.workout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id UUID REFERENCES public.workout_plans(id) ON DELETE SET NULL,
  plan_name_snapshot TEXT,
  workout_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (
    status IN ('in_progress', 'completed', 'abandoned')
  ),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. WORKOUT SESSION EXERCISES (Daily selected exercises with historical name snapshots)
CREATE TABLE IF NOT EXISTS public.workout_session_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.workout_sessions(id) ON DELETE CASCADE,
  exercise_id UUID REFERENCES public.exercises(id) ON DELETE SET NULL,
  exercise_name_snapshot TEXT NOT NULL,
  muscle_name_snapshot TEXT NOT NULL,
  category_name_snapshot TEXT NOT NULL,
  exercise_order INTEGER NOT NULL CHECK (exercise_order >= 1),
  planned_set_count INTEGER NOT NULL DEFAULT 3 CHECK (planned_set_count IN (3, 4)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'in_progress', 'completed', 'skipped')
  )
);

-- 10. WORKOUT SETS (Individual sets with weight and internal planned reps)
CREATE TABLE IF NOT EXISTS public.workout_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_exercise_id UUID NOT NULL REFERENCES public.workout_session_exercises(id) ON DELETE CASCADE,
  set_number INTEGER NOT NULL CHECK (set_number BETWEEN 1 AND 4),
  weight_kg NUMERIC(6, 2) CHECK (weight_kg IS NULL OR weight_kg >= 0),
  planned_reps INTEGER NOT NULL CHECK (planned_reps IN (10, 12, 14, 15, 16, 21)),
  is_completed BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_exercise_id, set_number)
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_muscle_categories_group ON public.muscle_categories(muscle_group_id, display_order);
CREATE INDEX IF NOT EXISTS idx_exercises_category ON public.exercises(category_id);
CREATE INDEX IF NOT EXISTS idx_exercises_owner ON public.exercises(owner_id);
CREATE INDEX IF NOT EXISTS idx_workout_plans_user ON public.workout_plans(user_id);
CREATE INDEX IF NOT EXISTS idx_workout_plan_days_plan ON public.workout_plan_days(plan_id);
CREATE INDEX IF NOT EXISTS idx_workout_plan_day_muscles_day ON public.workout_plan_day_muscles(plan_day_id, muscle_order);
CREATE INDEX IF NOT EXISTS idx_workout_sessions_user_date ON public.workout_sessions(user_id, workout_date DESC);
CREATE INDEX IF NOT EXISTS idx_workout_sessions_user_status ON public.workout_sessions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_session_exercises_session ON public.workout_session_exercises(session_id, exercise_order);
CREATE INDEX IF NOT EXISTS idx_session_exercises_ex_id ON public.workout_session_exercises(exercise_id);
CREATE INDEX IF NOT EXISTS idx_workout_sets_exercise ON public.workout_sets(session_exercise_id, set_number);

-- ============================================================================
-- UPDATED_AT & SINGLE ACTIVE PLAN TRIGGERS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_workout_plans_updated_at ON public.workout_plans;
CREATE TRIGGER trg_workout_plans_updated_at
  BEFORE UPDATE ON public.workout_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_workout_sessions_updated_at ON public.workout_sessions;
CREATE TRIGGER trg_workout_sessions_updated_at
  BEFORE UPDATE ON public.workout_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_workout_sets_updated_at ON public.workout_sets;
CREATE TRIGGER trg_workout_sets_updated_at
  BEFORE UPDATE ON public.workout_sets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.ensure_single_active_plan()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_active = true AND pg_trigger_depth() <= 1 THEN
    UPDATE public.workout_plans
    SET is_active = false
    WHERE user_id = NEW.user_id AND id <> NEW.id AND is_active = true;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ensure_single_active_plan ON public.workout_plans;
CREATE TRIGGER trg_ensure_single_active_plan
  BEFORE INSERT OR UPDATE ON public.workout_plans
  FOR EACH ROW EXECUTE FUNCTION public.ensure_single_active_plan();

-- Auto-create profile when a user registers via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1), 'Athlete')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.muscle_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.muscle_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_plan_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_plan_day_muscles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_session_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_sets ENABLE ROW LEVEL SECURITY;

-- Profiles
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT USING (auth.uid() = id);
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Muscle Groups & Categories (read-only for authenticated users)
DROP POLICY IF EXISTS "muscle_groups_read_authenticated" ON public.muscle_groups;
CREATE POLICY "muscle_groups_read_authenticated" ON public.muscle_groups FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "muscle_categories_read_authenticated" ON public.muscle_categories;
CREATE POLICY "muscle_categories_read_authenticated" ON public.muscle_categories FOR SELECT TO authenticated USING (true);

-- Exercises (read shared defaults or own custom; write ONLY own custom)
DROP POLICY IF EXISTS "exercises_select_accessible" ON public.exercises;
CREATE POLICY "exercises_select_accessible" ON public.exercises
  FOR SELECT TO authenticated
  USING (is_default = true OR owner_id = auth.uid());

DROP POLICY IF EXISTS "exercises_insert_custom" ON public.exercises;
CREATE POLICY "exercises_insert_custom" ON public.exercises
  FOR INSERT TO authenticated
  WITH CHECK (is_default = false AND owner_id = auth.uid());

DROP POLICY IF EXISTS "exercises_update_custom" ON public.exercises;
CREATE POLICY "exercises_update_custom" ON public.exercises
  FOR UPDATE TO authenticated
  USING (is_default = false AND owner_id = auth.uid())
  WITH CHECK (is_default = false AND owner_id = auth.uid());

DROP POLICY IF EXISTS "exercises_delete_custom" ON public.exercises;
CREATE POLICY "exercises_delete_custom" ON public.exercises
  FOR DELETE TO authenticated
  USING (is_default = false AND owner_id = auth.uid());

-- Workout Plans
DROP POLICY IF EXISTS "workout_plans_own" ON public.workout_plans;
CREATE POLICY "workout_plans_own" ON public.workout_plans
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Workout Plan Days (verified via parent workout_plans)
DROP POLICY IF EXISTS "workout_plan_days_own" ON public.workout_plan_days;
CREATE POLICY "workout_plan_days_own" ON public.workout_plan_days
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.workout_plans p
      WHERE p.id = plan_id AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workout_plans p
      WHERE p.id = plan_id AND p.user_id = auth.uid()
    )
  );

-- Workout Plan Day Muscles (verified via parent plan day -> plan)
DROP POLICY IF EXISTS "workout_plan_day_muscles_own" ON public.workout_plan_day_muscles;
CREATE POLICY "workout_plan_day_muscles_own" ON public.workout_plan_day_muscles
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.workout_plan_days d
      JOIN public.workout_plans p ON p.id = d.plan_id
      WHERE d.id = plan_day_id AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.workout_plan_days d
      JOIN public.workout_plans p ON p.id = d.plan_id
      WHERE d.id = plan_day_id AND p.user_id = auth.uid()
    )
  );

-- Workout Sessions
DROP POLICY IF EXISTS "workout_sessions_own" ON public.workout_sessions;
CREATE POLICY "workout_sessions_own" ON public.workout_sessions
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Workout Session Exercises (verified via parent session)
DROP POLICY IF EXISTS "workout_session_exercises_own" ON public.workout_session_exercises;
CREATE POLICY "workout_session_exercises_own" ON public.workout_session_exercises
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.workout_sessions s
      WHERE s.id = session_id AND s.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workout_sessions s
      WHERE s.id = session_id AND s.user_id = auth.uid()
    )
  );

-- Workout Sets (verified via parent session_exercise -> session)
DROP POLICY IF EXISTS "workout_sets_own" ON public.workout_sets;
CREATE POLICY "workout_sets_own" ON public.workout_sets
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.workout_session_exercises se
      JOIN public.workout_sessions s ON s.id = se.session_id
      WHERE se.id = session_exercise_id AND s.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.workout_session_exercises se
      JOIN public.workout_sessions s ON s.id = se.session_id
      WHERE se.id = session_exercise_id AND s.user_id = auth.uid()
    )
  );
