import { getSupabaseClient } from "@/lib/supabase";
import {
  DayOfWeek,
  ExerciseRecord,
  MuscleGroupName,
  SetCountOption,
  SplitType,
  UserProfile,
  WorkoutPlan,
  WorkoutPlanDay,
  WorkoutSession,
  WorkoutSessionExercise,
} from "@/types/domain";
import {
  MUSCLE_CATEGORIES,
  MUSCLE_GROUPS,
  MUSCLE_GROUP_BY_NAME,
} from "@/data/exerciseLibrary";
import { DAYS_OF_WEEK } from "@/lib/dateUtils";
import { generateUuid } from "@/lib/uuid";

export const SupabaseRepository = {
  async fetchProfile(userId: string): Promise<UserProfile | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    const { data, error } = await client
      .from("profiles")
      .select("id, display_name, pinned_pr_exercise_ids, created_at, updated_at")
      .eq("id", userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    return {
      id: data.id,
      displayName: data.display_name,
      pinnedPrExerciseIds: Array.isArray(data.pinned_pr_exercise_ids)
        ? (data.pinned_pr_exercise_ids as string[])
        : [],
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  },

  async upsertProfile(profile: UserProfile): Promise<void> {
    const client = getSupabaseClient();
    if (!client) throw new Error("Supabase not configured");

    const { error } = await client.from("profiles").upsert({
      id: profile.id,
      display_name: profile.displayName,
      pinned_pr_exercise_ids: profile.pinnedPrExerciseIds ?? [],
      updated_at: profile.updatedAt || new Date().toISOString(),
    });
    if (error) throw error;
  },

  async fetchCustomExercises(userId: string): Promise<ExerciseRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const { data, error } = await client
      .from("exercises")
      .select("id, category_id, name, owner_id, is_default, is_bodyweight, created_at")
      .eq("owner_id", userId)
      .eq("is_default", false)
      .order("created_at", { ascending: true });

    if (error) throw error;

    return (data || []).map((row) => {
      const cat = MUSCLE_CATEGORIES.find((c) => c.id === row.category_id);
      const grp = cat
        ? MUSCLE_GROUPS.find((g) => g.id === cat.muscleGroupId)
        : MUSCLE_GROUPS[0];
      return {
        id: row.id,
        categoryId: row.category_id,
        muscleGroupId: grp?.id ?? MUSCLE_GROUPS[0].id,
        muscleGroupName: grp?.name ?? "Chest",
        categoryName: cat?.name ?? "General",
        name: row.name,
        ownerId: row.owner_id,
        isDefault: false,
        isBodyweight: Boolean(row.is_bodyweight),
        createdAt: row.created_at,
      };
    });
  },

  async upsertCustomExercise(exercise: ExerciseRecord): Promise<void> {
    const client = getSupabaseClient();
    if (!client) throw new Error("Supabase not configured");

    const { error } = await client.from("exercises").upsert({
      id: exercise.id,
      category_id: exercise.categoryId,
      name: exercise.name,
      owner_id: exercise.ownerId,
      is_default: false,
      is_bodyweight: exercise.isBodyweight,
    });
    if (error) throw error;
  },

  async deleteCustomExercise(userId: string, exerciseId: string): Promise<void> {
    const client = getSupabaseClient();
    if (!client) throw new Error("Supabase not configured");

    const { error } = await client
      .from("exercises")
      .delete()
      .eq("id", exerciseId)
      .eq("owner_id", userId)
      .eq("is_default", false);
    if (error) throw error;
  },

  async fetchWorkoutPlans(userId: string): Promise<WorkoutPlan[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const { data, error } = await client
      .from("workout_plans")
      .select(
        `
        id, user_id, name, split_type, is_active, created_at, updated_at,
        workout_plan_days (
          id, day_of_week, is_rest_day,
          workout_plan_day_muscles ( id, muscle_group_id, muscle_order )
        )
      `
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: true });

    if (error) throw error;

    return (data || []).map((planRow) => {
      const days = {} as Record<DayOfWeek, WorkoutPlanDay>;
      const rawDays = (planRow.workout_plan_days || []) as Array<{
        id: string;
        day_of_week: DayOfWeek;
        is_rest_day: boolean;
        workout_plan_day_muscles?: Array<{
          id: string;
          muscle_group_id: string;
          muscle_order: number;
        }>;
      }>;

      for (const dow of DAYS_OF_WEEK) {
        const match = rawDays.find((d) => d.day_of_week === dow);
        if (match) {
          const orderedMuscles = (match.workout_plan_day_muscles || [])
            .slice()
            .sort((a, b) => a.muscle_order - b.muscle_order)
            .map((m) => MUSCLE_GROUPS.find((g) => g.id === m.muscle_group_id)?.name)
            .filter((name): name is MuscleGroupName => Boolean(name));

          days[dow] = {
            id: match.id,
            dayOfWeek: dow,
            isRestDay: Boolean(match.is_rest_day),
            muscles: orderedMuscles,
          };
        } else {
          days[dow] = {
            id: generateUuid(),
            dayOfWeek: dow,
            isRestDay: dow === "Sunday",
            muscles: [],
          };
        }
      }

      return {
        id: planRow.id,
        userId: planRow.user_id,
        name: planRow.name,
        splitType: planRow.split_type as SplitType,
        isActive: Boolean(planRow.is_active),
        days,
        createdAt: planRow.created_at,
        updatedAt: planRow.updated_at,
      };
    });
  },

  async upsertWorkoutPlan(plan: WorkoutPlan): Promise<void> {
    const client = getSupabaseClient();
    if (!client) throw new Error("Supabase not configured");

    const { error: planErr } = await client.from("workout_plans").upsert({
      id: plan.id,
      user_id: plan.userId,
      name: plan.name,
      split_type: plan.splitType,
      is_active: plan.isActive,
      updated_at: plan.updatedAt,
    });
    if (planErr) throw planErr;

    // Preserve any existing plan_day IDs already stored in Supabase for (plan_id, day_of_week)
    const { data: existingDays, error: fetchDaysErr } = await client
      .from("workout_plan_days")
      .select("id, day_of_week")
      .eq("plan_id", plan.id);
    if (fetchDaysErr) throw fetchDaysErr;

    const existingDayIdByDow = new Map<string, string>();
    for (const row of existingDays || []) {
      existingDayIdByDow.set(row.day_of_week as string, row.id as string);
    }

    const dayRows = DAYS_OF_WEEK.map((dow) => ({
      id: existingDayIdByDow.get(dow) ?? plan.days[dow].id,
      plan_id: plan.id,
      day_of_week: dow,
      is_rest_day: plan.days[dow].isRestDay,
    }));

    const { error: daysErr } = await client.from("workout_plan_days").upsert(dayRows, {
      onConflict: "plan_id,day_of_week",
    });
    if (daysErr) throw daysErr;

    const dayIds = dayRows.map((d) => d.id);
    if (dayIds.length > 0) {
      const { error: delMusclesErr } = await client
        .from("workout_plan_day_muscles")
        .delete()
        .in("plan_day_id", dayIds);
      if (delMusclesErr) throw delMusclesErr;
    }

    const muscleRows: Array<{
      id: string;
      plan_day_id: string;
      muscle_group_id: string;
      muscle_order: number;
    }> = [];

    for (const dow of DAYS_OF_WEEK) {
      const day = plan.days[dow];
      if (day.isRestDay) continue;
      const resolvedDayId = existingDayIdByDow.get(dow) ?? day.id;
      day.muscles.forEach((mName, idx) => {
        const grp = MUSCLE_GROUP_BY_NAME[mName];
        if (grp) {
          muscleRows.push({
            id: generateUuid(),
            plan_day_id: resolvedDayId,
            muscle_group_id: grp.id,
            muscle_order: idx + 1,
          });
        }
      });
    }

    if (muscleRows.length > 0) {
      const { error: insertMusclesErr } = await client
        .from("workout_plan_day_muscles")
        .insert(muscleRows);
      if (insertMusclesErr) throw insertMusclesErr;
    }
  },

  async deleteWorkoutPlan(userId: string, planId: string): Promise<void> {
    const client = getSupabaseClient();
    if (!client) throw new Error("Supabase not configured");

    const { error } = await client
      .from("workout_plans")
      .delete()
      .eq("id", planId)
      .eq("user_id", userId);
    if (error) throw error;
  },

  async fetchWorkoutSessions(userId: string): Promise<WorkoutSession[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const { data, error } = await client
      .from("workout_sessions")
      .select(
        `
        id, user_id, plan_id, plan_name_snapshot, workout_date, status, started_at, completed_at, updated_at,
        workout_session_exercises (
          id, exercise_id, exercise_name_snapshot, muscle_name_snapshot, category_name_snapshot,
          exercise_order, planned_set_count, status,
          workout_sets (
            id, set_number, weight_kg, planned_reps, is_completed, completed_at, updated_at
          )
        )
      `
      )
      .eq("user_id", userId)
      .order("workout_date", { ascending: false })
      .order("started_at", { ascending: false });

    if (error) throw error;

    return (data || []).map((row) => {
      const rawExercises = (row.workout_session_exercises || []) as Array<{
        id: string;
        exercise_id: string | null;
        exercise_name_snapshot: string;
        muscle_name_snapshot: string;
        category_name_snapshot: string;
        exercise_order: number;
        planned_set_count: number;
        status: "pending" | "in_progress" | "completed" | "skipped";
        workout_sets?: Array<{
          id: string;
          set_number: number;
          weight_kg: number | null;
          planned_reps: number;
          is_completed: boolean;
          completed_at: string | null;
          updated_at: string;
        }>;
      }>;

      const exercises: WorkoutSessionExercise[] = rawExercises
        .slice()
        .sort((a, b) => a.exercise_order - b.exercise_order)
        .map((ex) => ({
          id: ex.id,
          exerciseId: ex.exercise_id,
          exerciseNameSnapshot: ex.exercise_name_snapshot,
          muscleNameSnapshot: ex.muscle_name_snapshot as MuscleGroupName,
          categoryNameSnapshot: ex.category_name_snapshot,
          exerciseOrder: ex.exercise_order,
          plannedSetCount: (ex.planned_set_count === 4 ? 4 : 3) as SetCountOption,
          status: ex.status,
          sets: (ex.workout_sets || [])
            .slice()
            .sort((a, b) => a.set_number - b.set_number)
            .map((s) => ({
              id: s.id,
              setNumber: s.set_number,
              weightKg: s.weight_kg === null ? null : Number(s.weight_kg),
              plannedReps: s.planned_reps,
              isCompleted: Boolean(s.is_completed),
              completedAt: s.completed_at,
              updatedAt: s.updated_at,
            })),
        }));

      return {
        id: row.id,
        userId: row.user_id,
        planId: row.plan_id,
        planNameSnapshot: row.plan_name_snapshot ?? undefined,
        workoutDate: row.workout_date,
        status: row.status as WorkoutSession["status"],
        startedAt: row.started_at,
        completedAt: row.completed_at,
        updatedAt: row.updated_at,
        exercises,
      };
    });
  },

  async upsertWorkoutSession(session: WorkoutSession): Promise<void> {
    const client = getSupabaseClient();
    if (!client) throw new Error("Supabase not configured");

    // Attempt upsert; gracefully null out FK references if parent plan/custom exercise was deleted
    let planIdToSave = session.planId;
    const baseSessionPayload = {
      id: session.id,
      user_id: session.userId,
      plan_id: planIdToSave,
      plan_name_snapshot: session.planNameSnapshot ?? null,
      workout_date: session.workoutDate,
      status: session.status,
      started_at: session.startedAt,
      completed_at: session.completedAt,
      updated_at: session.updatedAt,
    };

    let { error: sessionErr } = await client
      .from("workout_sessions")
      .upsert(baseSessionPayload);

    if (sessionErr && sessionErr.code === "23503") {
      // FK violation on plan_id: preserve session without plan_id FK
      planIdToSave = null;
      const retry = await client.from("workout_sessions").upsert({
        ...baseSessionPayload,
        plan_id: null,
      });
      sessionErr = retry.error;
    }
    if (sessionErr) throw sessionErr;

    // Fetch current remote exercise IDs for this session to remove any deleted/replaced rows
    const { data: existingExRows } = await client
      .from("workout_session_exercises")
      .select("id")
      .eq("session_id", session.id);

    const keepExIds = new Set(session.exercises.map((e) => e.id));
    const exIdsToDelete = (existingExRows || [])
      .map((r) => r.id as string)
      .filter((id) => !keepExIds.has(id));

    if (exIdsToDelete.length > 0) {
      const { error: delExErr } = await client
        .from("workout_session_exercises")
        .delete()
        .in("id", exIdsToDelete);
      if (delExErr) throw delExErr;
    }

    if (session.exercises.length === 0) return;

    const exPayloads = session.exercises.map((ex) => ({
      id: ex.id,
      session_id: session.id,
      exercise_id: ex.exerciseId,
      exercise_name_snapshot: ex.exerciseNameSnapshot,
      muscle_name_snapshot: ex.muscleNameSnapshot,
      category_name_snapshot: ex.categoryNameSnapshot,
      exercise_order: ex.exerciseOrder,
      planned_set_count: ex.plannedSetCount,
      status: ex.status,
    }));

    let { error: exErr } = await client.from("workout_session_exercises").upsert(exPayloads);
    if (exErr && exErr.code === "23503") {
      // FK violation on custom exercise_id that may have been deleted; preserve snapshot with null exercise_id
      const safePayloads = exPayloads.map((p) => ({ ...p, exercise_id: null }));
      const retryEx = await client.from("workout_session_exercises").upsert(safePayloads);
      exErr = retryEx.error;
    }
    if (exErr) throw exErr;

    // Upsert sets and prune extra set 4 rows if user switched 4 sets -> 3 sets
    for (const ex of session.exercises) {
      const { error: pruneSetErr } = await client
        .from("workout_sets")
        .delete()
        .eq("session_exercise_id", ex.id)
        .gt("set_number", ex.plannedSetCount);
      if (pruneSetErr) throw pruneSetErr;

      if (ex.sets.length > 0) {
        const setRows = ex.sets.map((s) => ({
          id: s.id,
          session_exercise_id: ex.id,
          set_number: s.setNumber,
          weight_kg: s.weightKg,
          planned_reps: s.plannedReps,
          is_completed: s.isCompleted,
          completed_at: s.completedAt,
          updated_at: s.updatedAt,
        }));

        const { error: setsErr } = await client
          .from("workout_sets")
          .upsert(setRows, { onConflict: "session_exercise_id,set_number" });
        if (setsErr) throw setsErr;
      }
    }
  },

  async deleteWorkoutSession(userId: string, sessionId: string): Promise<void> {
    const client = getSupabaseClient();
    if (!client) throw new Error("Supabase not configured");

    const { error } = await client
      .from("workout_sessions")
      .delete()
      .eq("id", sessionId)
      .eq("user_id", userId);
    if (error) throw error;
  },
};
