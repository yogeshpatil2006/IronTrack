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
-- ============================================================================
-- IRONTRACK: 002_seed_exercise_library.sql
-- Exact 6 Muscle Groups, 28 Target Categories, and 60 Default Exercises
-- Deterministic UUIDs matching frontend library definitions for offline sync
-- ============================================================================

-- 1. MUSCLE GROUPS (6)
INSERT INTO public.muscle_groups (id, name, display_order) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Chest', 1),
  ('10000000-0000-4000-8000-000000000002', 'Shoulder', 2),
  ('10000000-0000-4000-8000-000000000003', 'Back', 3),
  ('10000000-0000-4000-8000-000000000004', 'Biceps', 4),
  ('10000000-0000-4000-8000-000000000005', 'Legs', 5),
  ('10000000-0000-4000-8000-000000000006', 'Triceps', 6)
ON CONFLICT (id) DO NOTHING;

-- 2. MUSCLE CATEGORIES (28)
INSERT INTO public.muscle_categories (id, muscle_group_id, name, display_order) VALUES
  -- Chest (4)
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Upper Chest', 1),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Middle Chest', 2),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Lower Chest', 3),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Fly', 4),
  -- Shoulder (3)
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002', 'Front Delt', 1),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002', 'Side Delt', 2),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000002', 'Rear Delt', 3),
  -- Back (6)
  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000003', 'Upper Lats', 1),
  ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000003', 'Lower Lats', 2),
  ('20000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000003', 'Upper Back', 3),
  ('20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000003', 'Middle Back', 4),
  ('20000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000003', 'Traps', 5),
  ('20000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000003', 'Lower Back', 6),
  -- Biceps (4)
  ('20000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000004', 'Short Head', 1),
  ('20000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000004', 'Long Head', 2),
  ('20000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000004', 'Both Heads', 3),
  ('20000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000004', 'Brachialis', 4),
  -- Legs (7)
  ('20000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000000005', 'Inner Thigh', 1),
  ('20000000-0000-4000-8000-000000000019', '10000000-0000-4000-8000-000000000005', 'Outer Thigh', 2),
  ('20000000-0000-4000-8000-000000000020', '10000000-0000-4000-8000-000000000005', 'Upper Quads', 3),
  ('20000000-0000-4000-8000-000000000021', '10000000-0000-4000-8000-000000000005', 'Lower Quads', 4),
  ('20000000-0000-4000-8000-000000000022', '10000000-0000-4000-8000-000000000005', 'Hamstrings', 5),
  ('20000000-0000-4000-8000-000000000023', '10000000-0000-4000-8000-000000000005', 'Glutes', 6),
  ('20000000-0000-4000-8000-000000000024', '10000000-0000-4000-8000-000000000005', 'Calves', 7),
  -- Triceps (4)
  ('20000000-0000-4000-8000-000000000025', '10000000-0000-4000-8000-000000000006', 'Long Head', 1),
  ('20000000-0000-4000-8000-000000000026', '10000000-0000-4000-8000-000000000006', 'Lateral Head', 2),
  ('20000000-0000-4000-8000-000000000027', '10000000-0000-4000-8000-000000000006', 'Medial Head', 3),
  ('20000000-0000-4000-8000-000000000028', '10000000-0000-4000-8000-000000000006', 'All Heads', 4)
ON CONFLICT (id) DO NOTHING;

-- 3. EXERCISES (60)
INSERT INTO public.exercises (id, category_id, name, owner_id, is_default, is_bodyweight) VALUES
  -- CHEST (11)
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Incline Dumbbell Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'Incline Smith Machine Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', 'Flat Dumbbell Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000002', 'Flat Smith Machine Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000002', 'Flat Chest Press Machine', NULL, true, false),
  ('30000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000002', 'Flat Barbell Bench Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000003', 'Decline Dumbbell Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000003', 'Decline Smith Machine Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000009', '20000000-0000-4000-8000-000000000004', 'Incline Dumbbell Fly', NULL, true, false),
  ('30000000-0000-4000-8000-000000000010', '20000000-0000-4000-8000-000000000004', 'Decline Dumbbell Fly', NULL, true, false),
  ('30000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000004', 'Pec Deck Fly', NULL, true, false),

  -- SHOULDER (11)
  ('30000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000005', 'Seated Overhead Dumbbell Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000013', '20000000-0000-4000-8000-000000000005', 'Shoulder Press Machine', NULL, true, false),
  ('30000000-0000-4000-8000-000000000014', '20000000-0000-4000-8000-000000000005', 'Overhead Smith Machine Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000015', '20000000-0000-4000-8000-000000000005', 'Dumbbell Front Raise', NULL, true, false),
  ('30000000-0000-4000-8000-000000000016', '20000000-0000-4000-8000-000000000005', 'Cable Front Raise', NULL, true, false),
  ('30000000-0000-4000-8000-000000000017', '20000000-0000-4000-8000-000000000006', 'Standing Dumbbell Lateral Raise', NULL, true, false),
  ('30000000-0000-4000-8000-000000000018', '20000000-0000-4000-8000-000000000006', 'Seated Dumbbell Lateral Raise', NULL, true, false),
  ('30000000-0000-4000-8000-000000000019', '20000000-0000-4000-8000-000000000006', 'Cable Upright Row', NULL, true, false),
  ('30000000-0000-4000-8000-000000000020', '20000000-0000-4000-8000-000000000006', 'Fixed Barbell Upright Row', NULL, true, false),
  ('30000000-0000-4000-8000-000000000021', '20000000-0000-4000-8000-000000000007', 'Cable Face Pull', NULL, true, false),
  ('30000000-0000-4000-8000-000000000022', '20000000-0000-4000-8000-000000000007', 'Reverse Pec Deck Fly', NULL, true, false),

  -- BACK (13)
  ('30000000-0000-4000-8000-000000000023', '20000000-0000-4000-8000-000000000008', 'Wide-Grip Lat Pulldown', NULL, true, false),
  ('30000000-0000-4000-8000-000000000024', '20000000-0000-4000-8000-000000000009', 'Reverse-Grip Lat Pulldown', NULL, true, false),
  ('30000000-0000-4000-8000-000000000025', '20000000-0000-4000-8000-000000000009', 'Lever Lat Pulldown (Plate-Loaded Machine)', NULL, true, false),
  ('30000000-0000-4000-8000-000000000026', '20000000-0000-4000-8000-000000000010', 'Wide-Grip Seated Cable Row', NULL, true, false),
  ('30000000-0000-4000-8000-000000000027', '20000000-0000-4000-8000-000000000010', 'Wide-Grip T-Bar Row', NULL, true, false),
  ('30000000-0000-4000-8000-000000000028', '20000000-0000-4000-8000-000000000010', 'Wide-Grip Bent-Over Barbell Row', NULL, true, false),
  ('30000000-0000-4000-8000-000000000029', '20000000-0000-4000-8000-000000000011', 'Close-Grip Seated Cable Row', NULL, true, false),
  ('30000000-0000-4000-8000-000000000030', '20000000-0000-4000-8000-000000000011', 'Close-Grip T-Bar Row', NULL, true, false),
  ('30000000-0000-4000-8000-000000000031', '20000000-0000-4000-8000-000000000011', 'Close-Grip Bent-Over Barbell Row', NULL, true, false),
  ('30000000-0000-4000-8000-000000000032', '20000000-0000-4000-8000-000000000012', 'Dumbbell Shrugs', NULL, true, false),
  ('30000000-0000-4000-8000-000000000033', '20000000-0000-4000-8000-000000000012', 'Barbell Shrugs', NULL, true, false),
  ('30000000-0000-4000-8000-000000000034', '20000000-0000-4000-8000-000000000013', 'Back Extension (Hyperextension)', NULL, true, true),
  ('30000000-0000-4000-8000-000000000035', '20000000-0000-4000-8000-000000000013', 'Conventional Barbell Deadlift', NULL, true, false),

  -- BICEPS (6)
  ('30000000-0000-4000-8000-000000000036', '20000000-0000-4000-8000-000000000014', 'Preacher Curl', NULL, true, false),
  ('30000000-0000-4000-8000-000000000037', '20000000-0000-4000-8000-000000000015', 'Incline Dumbbell Curl', NULL, true, false),
  ('30000000-0000-4000-8000-000000000038', '20000000-0000-4000-8000-000000000016', 'Standing Fixed Barbell Curl', NULL, true, false),
  ('30000000-0000-4000-8000-000000000039', '20000000-0000-4000-8000-000000000016', 'Cable Biceps Curl – 21s', NULL, true, false),
  ('30000000-0000-4000-8000-000000000040', '20000000-0000-4000-8000-000000000017', 'Dumbbell Hammer Curl', NULL, true, false),
  ('30000000-0000-4000-8000-000000000041', '20000000-0000-4000-8000-000000000017', 'Reverse-Grip Cable Curl', NULL, true, false),

  -- LEGS (13)
  ('30000000-0000-4000-8000-000000000042', '20000000-0000-4000-8000-000000000018', 'Wide-Stance Leg Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000043', '20000000-0000-4000-8000-000000000018', 'Dumbbell Sumo Squat', NULL, true, false),
  ('30000000-0000-4000-8000-000000000044', '20000000-0000-4000-8000-000000000019', 'Narrow-Stance Leg Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000045', '20000000-0000-4000-8000-000000000019', 'Narrow-Stance Dumbbell Squat', NULL, true, false),
  ('30000000-0000-4000-8000-000000000046', '20000000-0000-4000-8000-000000000020', 'Leg Press', NULL, true, false),
  ('30000000-0000-4000-8000-000000000047', '20000000-0000-4000-8000-000000000020', 'Barbell Back Squat', NULL, true, false),
  ('30000000-0000-4000-8000-000000000048', '20000000-0000-4000-8000-000000000021', 'Leg Extension', NULL, true, false),
  ('30000000-0000-4000-8000-000000000049', '20000000-0000-4000-8000-000000000022', 'Lying Leg Curl', NULL, true, false),
  ('30000000-0000-4000-8000-000000000050', '20000000-0000-4000-8000-000000000022', 'Romanian Deadlift (RDL)', NULL, true, false),
  ('30000000-0000-4000-8000-000000000051', '20000000-0000-4000-8000-000000000022', 'Stiff-Leg Deadlift (SLDL)', NULL, true, false),
  ('30000000-0000-4000-8000-000000000052', '20000000-0000-4000-8000-000000000023', 'Lunges', NULL, true, true),
  ('30000000-0000-4000-8000-000000000053', '20000000-0000-4000-8000-000000000023', 'Bulgarian Split Squat', NULL, true, true),
  ('30000000-0000-4000-8000-000000000054', '20000000-0000-4000-8000-000000000024', 'Standing Calf Raise', NULL, true, false),

  -- TRICEPS (6)
  ('30000000-0000-4000-8000-000000000055', '20000000-0000-4000-8000-000000000025', 'Overhead Dumbbell Triceps Extension', NULL, true, false),
  ('30000000-0000-4000-8000-000000000056', '20000000-0000-4000-8000-000000000025', 'Overhead Cable Triceps Extension', NULL, true, false),
  ('30000000-0000-4000-8000-000000000057', '20000000-0000-4000-8000-000000000026', 'Cable Triceps Pushdown', NULL, true, false),
  ('30000000-0000-4000-8000-000000000058', '20000000-0000-4000-8000-000000000027', 'Reverse-Grip Cable Triceps Pushdown', NULL, true, false),
  ('30000000-0000-4000-8000-000000000059', '20000000-0000-4000-8000-000000000028', 'Machine Triceps Dip', NULL, true, false),
  ('30000000-0000-4000-8000-000000000060', '20000000-0000-4000-8000-000000000028', 'Bodyweight Parallel Bar Dip', NULL, true, true)
ON CONFLICT (id) DO NOTHING;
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
-- ============================================================================
-- IRONTRACK: 004_pr_preferences.sql
-- Stores per-user private Personal Records display preferences on profiles,
-- protected by existing auth.uid() = id AND public.is_email_verified_user() RLS.
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pinned_pr_exercise_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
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
