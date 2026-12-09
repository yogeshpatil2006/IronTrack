import { describe, expect, it } from "vitest";
import {
  DEFAULT_EXERCISES,
  MUSCLE_CATEGORIES,
  MUSCLE_GROUPS,
  buildPlannedSets,
  getPlannedRepsForSet,
} from "../data/exerciseLibrary";
import { createPlanFromSplit } from "../data/splitTemplates";
import {
  computeDashboardStats,
  computeExerciseProgress,
  computePersonalWeightRecords,
  exportWorkoutsToCSV,
  getPreviousPerformanceForExercise,
} from "../services/analyticsService";
import {
  areAllExercisesResolved,
  buildPrefilledPlannedSets,
  countUnfinishedWorkoutProgress,
  findFirstUnresolvedExerciseIndex,
  normalizeDecimalWeightDraft,
  parseSetWeightInput,
  resolveEnterProgressionTarget,
  sortSelectedExercisesByMuscleSequence,
} from "../lib/workoutHelpers";
import {
  getLocalDayOfWeek,
  getLocalMonthMatrix,
  toLocalDateString,
} from "../lib/dateUtils";
import {
  isSupabaseUserEmailVerified,
  validateEmailFormat,
  validatePasswordStrength,
} from "../lib/validation";
import {
  isValidSupabaseClientKey,
  isValidSupabaseUrl,
} from "../lib/supabase";
import { WorkoutSession } from "../types/domain";

describe("IronTrack Exercise Library & Domain Rules", () => {
  it("contains exact 6 muscle groups, 28 target categories, and 60 exercises", () => {
    expect(MUSCLE_GROUPS).toHaveLength(6);
    expect(MUSCLE_CATEGORIES).toHaveLength(28);
    expect(DEFAULT_EXERCISES).toHaveLength(60);

    const names = MUSCLE_GROUPS.map((m) => m.name);
    expect(names).toEqual(["Chest", "Shoulder", "Back", "Biceps", "Legs", "Triceps"]);
    expect(names).not.toContain("Abs");
    expect(names).not.toContain("Forearms");
    expect(names).not.toContain("Neck");

    // Verify per-muscle exercise counts match spec
    const countFor = (muscle: string) =>
      DEFAULT_EXERCISES.filter((e) => e.muscleGroupName === muscle).length;
    expect(countFor("Chest")).toBe(11);
    expect(countFor("Shoulder")).toBe(11);
    expect(countFor("Back")).toBe(13);
    expect(countFor("Biceps")).toBe(6);
    expect(countFor("Legs")).toBe(13);
    expect(countFor("Triceps")).toBe(6);
  });

  it("enforces planned repetition rules internally without exposing them", () => {
    const sets3 = buildPlannedSets(3, "Flat Dumbbell Press");
    expect(sets3.map((s) => s.plannedReps)).toEqual([15, 12, 10]);

    const sets4 = buildPlannedSets(4, "Flat Dumbbell Press");
    expect(sets4.map((s) => s.plannedReps)).toEqual([16, 14, 12, 10]);

    const sets21s3 = buildPlannedSets(3, "Cable Biceps Curl – 21s");
    expect(sets21s3.map((s) => s.plannedReps)).toEqual([21, 21, 21]);

    const sets21s4 = buildPlannedSets(4, "Cable Biceps Curl – 21s");
    expect(sets21s4.map((s) => s.plannedReps)).toEqual([21, 21, 21, 21]);

    expect(getPlannedRepsForSet(3, 2, "Incline Dumbbell Press")).toBe(12);
    expect(getPlannedRepsForSet(4, 1, "Leg Press")).toBe(16);
  });

  it("builds default Double Muscle Split with exact weekday muscle sequence", () => {
    const plan = createPlanFromSplit("user-1", "Double Muscle Split", "Default", true);
    expect(plan.days.Monday.muscles).toEqual(["Back", "Biceps"]);
    expect(plan.days.Tuesday.muscles).toEqual(["Chest", "Shoulder"]);
    expect(plan.days.Wednesday.muscles).toEqual(["Legs", "Triceps"]);
    expect(plan.days.Thursday.muscles).toEqual(["Back", "Biceps"]);
    expect(plan.days.Friday.muscles).toEqual(["Chest", "Shoulder"]);
    expect(plan.days.Saturday.muscles).toEqual(["Legs", "Triceps"]);
    expect(plan.days.Sunday.isRestDay).toBe(true);
    expect(plan.days.Sunday.muscles).toEqual([]);
  });

  it("formats local dates without UTC shift and builds accurate calendar matrices", () => {
    const d = new Date(2026, 11, 9, 0, 15, 0); // Dec 9 2026 00:15 local
    expect(toLocalDateString(d)).toBe("2026-12-09");
    expect(getLocalDayOfWeek("2026-12-09")).toBe("Wednesday");

    const dec2026 = getLocalMonthMatrix(2026, 11);
    const validDays = dec2026.filter((c) => c.dayNumber !== null);
    expect(validDays).toHaveLength(31);
    expect(validDays[0].dateStr).toBe("2026-12-01");
    expect(validDays[30].dateStr).toBe("2026-12-31");
  });

  it("keeps variation progress strictly separate and exports CSV without reps", () => {
    const inclineDb = DEFAULT_EXERCISES.find((e) => e.name === "Incline Dumbbell Press")!;
    const inclineSmith = DEFAULT_EXERCISES.find((e) => e.name === "Incline Smith Machine Press")!;
    const bwDip = DEFAULT_EXERCISES.find((e) => e.name === "Bodyweight Parallel Bar Dip")!;
    const plan = createPlanFromSplit("user-1", "Double Muscle Split", "Default", true);

    const sessions: WorkoutSession[] = [
      {
        id: "s-1",
        userId: "user-1",
        planId: plan.id,
        workoutDate: "2026-12-01",
        status: "completed",
        startedAt: "2026-12-01T10:00:00Z",
        completedAt: "2026-12-01T11:00:00Z",
        updatedAt: "2026-12-01T11:00:00Z",
        exercises: [
          {
            id: "se-1",
            exerciseId: inclineDb.id,
            exerciseNameSnapshot: inclineDb.name,
            muscleNameSnapshot: "Chest",
            categoryNameSnapshot: "Upper Chest",
            exerciseOrder: 1,
            plannedSetCount: 3,
            status: "completed",
            sets: [
              { id: "set-1", setNumber: 1, weightKg: 20, plannedReps: 15, isCompleted: true, completedAt: "2026-12-01T10:10:00Z", updatedAt: "2026-12-01T10:10:00Z" },
              { id: "set-2", setNumber: 2, weightKg: 22.5, plannedReps: 12, isCompleted: true, completedAt: "2026-12-01T10:15:00Z", updatedAt: "2026-12-01T10:15:00Z" },
              { id: "set-3", setNumber: 3, weightKg: 25, plannedReps: 10, isCompleted: true, completedAt: "2026-12-01T10:20:00Z", updatedAt: "2026-12-01T10:20:00Z" },
            ],
          },
          {
            id: "se-2",
            exerciseId: bwDip.id,
            exerciseNameSnapshot: bwDip.name,
            muscleNameSnapshot: "Triceps",
            categoryNameSnapshot: "All Heads",
            isBodyweight: true,
            exerciseOrder: 2,
            plannedSetCount: 3,
            status: "completed",
            sets: [
              { id: "set-4", setNumber: 1, weightKg: null, plannedReps: 15, isCompleted: true, completedAt: "2026-12-01T10:30:00Z", updatedAt: "2026-12-01T10:30:00Z" },
              { id: "set-5", setNumber: 2, weightKg: null, plannedReps: 12, isCompleted: false, completedAt: null, updatedAt: "2026-12-01T10:31:00Z" },
              { id: "set-6", setNumber: 3, weightKg: null, plannedReps: 10, isCompleted: false, completedAt: null, updatedAt: "2026-12-01T10:31:00Z" },
            ],
          },
        ],
      },
      {
        id: "s-2",
        userId: "user-1",
        planId: plan.id,
        workoutDate: "2026-12-08",
        status: "completed",
        startedAt: "2026-12-08T10:00:00Z",
        completedAt: "2026-12-08T11:00:00Z",
        updatedAt: "2026-12-08T11:00:00Z",
        exercises: [
          {
            id: "se-3",
            exerciseId: inclineDb.id,
            exerciseNameSnapshot: inclineDb.name,
            muscleNameSnapshot: "Chest",
            categoryNameSnapshot: "Upper Chest",
            exerciseOrder: 1,
            plannedSetCount: 3,
            status: "completed",
            sets: [
              { id: "set-7", setNumber: 1, weightKg: 25, plannedReps: 15, isCompleted: true, completedAt: "2026-12-08T10:10:00Z", updatedAt: "2026-12-08T10:10:00Z" },
              { id: "set-8", setNumber: 2, weightKg: 27.5, plannedReps: 12, isCompleted: true, completedAt: "2026-12-08T10:15:00Z", updatedAt: "2026-12-08T10:15:00Z" },
              { id: "set-9", setNumber: 3, weightKg: 30, plannedReps: 10, isCompleted: true, completedAt: "2026-12-08T10:20:00Z", updatedAt: "2026-12-08T10:20:00Z" },
            ],
          },
        ],
      },
    ];

    const dbProgress = computeExerciseProgress(sessions, inclineDb, "ALL", "2026-12-09");
    expect(dbProgress.startingMaxWeight).toBe(25);
    expect(dbProgress.latestMaxWeight).toBe(30);
    expect(dbProgress.highestWeight).toBe(30);
    expect(dbProgress.absoluteImprovement).toBe(5);
    expect(dbProgress.percentageImprovement).toBe(20);
    expect(dbProgress.totalSessionsInRange).toBe(2);

    // Separate equipment variation has zero shared progress!
    const smithProgress = computeExerciseProgress(sessions, inclineSmith, "ALL", "2026-12-09");
    expect(smithProgress.totalSessionsInRange).toBe(0);
    expect(smithProgress.highestWeight).toBeNull();

    // Zero starting weight percentage improvement is safely null (not Infinity/NaN)
    const dipProgress = computeExerciseProgress(sessions, bwDip, "ALL", "2026-12-09");
    expect(dipProgress.percentageImprovement).toBeNull();

    // Previous workout lookup matches exact variation
    const prevDb = getPreviousPerformanceForExercise(sessions, inclineDb.id, inclineDb.name);
    expect(prevDb?.workoutDate).toBe("2026-12-08");
    expect(prevDb?.setWeights.map((s) => s.weightKg)).toEqual([25, 27.5, 30]);

    const prevSmith = getPreviousPerformanceForExercise(sessions, inclineSmith.id, inclineSmith.name);
    expect(prevSmith).toBeNull();

    // Dashboard stats count genuine completed workouts & sets accurately
    const stats = computeDashboardStats(sessions, plan, "2026-12-09");
    expect(stats.totalCompletedWorkouts).toBe(2);
    expect(stats.totalCompletedSets).toBe(7); // 3 + 1 + 3
    expect(stats.monthlyAttendanceDays).toBe(2);
    expect(stats.totalExercisesPerformed).toBe(3);

    // CSV Export contains NO repetition tracking header or column
    const csv = exportWorkoutsToCSV(sessions);
    expect(csv.toLowerCase()).not.toContain("rep");
    expect(csv).toContain("Workout Date,Muscle Groups,Exercise Name,Set Number,Completed Weight (kg)");
    expect(csv).toContain("2026-12-08");
    expect(csv).toContain("Incline Dumbbell Press");
    expect(csv).toContain(",3,30");
    expect(csv).toContain(",1,BW");
  });

  it("enforces strict email validation, strong password policy, and verified user checks", () => {
    expect(validateEmailFormat("").isValid).toBe(false);
    expect(validateEmailFormat("not-an-email").isValid).toBe(false);
    expect(validateEmailFormat("athlete@irontrack").isValid).toBe(false);
    expect(validateEmailFormat(" Athlete@Domain.com ").isValid).toBe(true);
    expect(validateEmailFormat(" Athlete@Domain.com ").normalized).toBe("Athlete@Domain.com");

    expect(validatePasswordStrength("short1!A").isValid).toBe(true);
    expect(validatePasswordStrength("Ab1!").isValid).toBe(false);
    expect(validatePasswordStrength("lowercase1!").isValid).toBe(false);
    expect(validatePasswordStrength("UPPERCASE1!").isValid).toBe(false);
    expect(validatePasswordStrength("NoNumbers!!").isValid).toBe(false);
    expect(validatePasswordStrength("NoSpecial123").isValid).toBe(false);

    // Unverified email/password user must be blocked
    expect(
      isSupabaseUserEmailVerified({
        id: "u-1",
        email_confirmed_at: undefined,
        app_metadata: { provider: "email" },
        user_metadata: { email_verified: true },
      } as never)
    ).toBe(false);

    // Email confirmed user is permitted
    expect(
      isSupabaseUserEmailVerified({
        id: "u-2",
        email_confirmed_at: "2026-12-09T10:00:00Z",
        app_metadata: { provider: "email" },
        user_metadata: {},
      } as never)
    ).toBe(true);

    // Google OAuth verified user is permitted
    expect(
      isSupabaseUserEmailVerified({
        id: "u-3",
        app_metadata: { provider: "google" },
        user_metadata: { email_verified: true },
      } as never)
    ).toBe(true);
  });

  it("supports skipping optional muscle categories and picking multiple variations within one category", () => {
    const legPress = DEFAULT_EXERCISES.find((e) => e.name === "Leg Press")!;
    const backSquat = DEFAULT_EXERCISES.find((e) => e.name === "Barbell Back Squat")!;
    const tricepPushdown = DEFAULT_EXERCISES.find((e) => e.name === "Cable Triceps Pushdown")!;

    expect(legPress.categoryName).toBe("Upper Quads");
    expect(backSquat.categoryName).toBe("Upper Quads");

    // Pick only Upper Quads (2 variations) + Lateral Head (1 variation), skipping Inner Thigh, Outer Thigh, Hamstrings, Glutes, Calves, etc.
    const ordered = sortSelectedExercisesByMuscleSequence(
      [tricepPushdown, legPress, backSquat],
      ["Legs", "Triceps"]
    );

    expect(ordered.map((e) => e.name)).toEqual([
      "Leg Press",
      "Barbell Back Squat",
      "Cable Triceps Pushdown",
    ]);
  });

  it("computes customizable Personal Records strictly from performed completed sets and detects new PRs", () => {
    const legPress = DEFAULT_EXERCISES.find((e) => e.name === "Leg Press")!;
    const backSquat = DEFAULT_EXERCISES.find((e) => e.name === "Barbell Back Squat")!;
    const unperformedExercise = DEFAULT_EXERCISES.find((e) => e.name === "Flat Barbell Bench Press")!;
    const bwDip = DEFAULT_EXERCISES.find((e) => e.name === "Bodyweight Parallel Bar Dip")!;
    const plan = createPlanFromSplit("user-1", "Double Muscle Split", "Default", true);

    const sessions: WorkoutSession[] = [
      {
        id: "sess-a",
        userId: "user-1",
        planId: plan.id,
        workoutDate: "2026-12-01",
        status: "completed",
        startedAt: "2026-12-01T10:00:00Z",
        completedAt: "2026-12-01T11:00:00Z",
        updatedAt: "2026-12-01T11:00:00Z",
        exercises: [
          {
            id: "e1",
            exerciseId: legPress.id,
            exerciseNameSnapshot: legPress.name,
            muscleNameSnapshot: "Legs",
            categoryNameSnapshot: "Upper Quads",
            exerciseOrder: 1,
            plannedSetCount: 3,
            status: "completed",
            sets: [
              { id: "st1", setNumber: 1, weightKg: 100, plannedReps: 15, isCompleted: true, completedAt: "2026-12-01T10:10:00Z", updatedAt: "2026-12-01T10:10:00Z" },
              { id: "st2", setNumber: 2, weightKg: 140, plannedReps: 12, isCompleted: false, completedAt: null, updatedAt: "2026-12-01T10:12:00Z" }, // uncompleted must NOT count as PR
            ],
          },
          {
            id: "e2",
            exerciseId: backSquat.id,
            exerciseNameSnapshot: backSquat.name,
            muscleNameSnapshot: "Legs",
            categoryNameSnapshot: "Upper Quads",
            exerciseOrder: 2,
            plannedSetCount: 3,
            status: "completed",
            sets: [
              { id: "st3", setNumber: 1, weightKg: 80, plannedReps: 15, isCompleted: true, completedAt: "2026-12-01T10:20:00Z", updatedAt: "2026-12-01T10:20:00Z" },
            ],
          },
        ],
      },
      {
        id: "sess-b",
        userId: "user-1",
        planId: plan.id,
        workoutDate: "2026-12-08",
        status: "completed",
        startedAt: "2026-12-08T10:00:00Z",
        completedAt: "2026-12-08T11:00:00Z",
        updatedAt: "2026-12-08T11:00:00Z",
        exercises: [
          {
            id: "e3",
            exerciseId: legPress.id,
            exerciseNameSnapshot: legPress.name,
            muscleNameSnapshot: "Legs",
            categoryNameSnapshot: "Upper Quads",
            exerciseOrder: 1,
            plannedSetCount: 3,
            status: "completed",
            sets: [
              { id: "st4", setNumber: 1, weightKg: 120, plannedReps: 15, isCompleted: true, completedAt: "2026-12-08T10:10:00Z", updatedAt: "2026-12-08T10:10:00Z" },
            ],
          },
          {
            id: "e4",
            exerciseId: bwDip.id,
            exerciseNameSnapshot: bwDip.name,
            muscleNameSnapshot: "Triceps",
            categoryNameSnapshot: "All Heads",
            isBodyweight: true,
            exerciseOrder: 2,
            plannedSetCount: 3,
            status: "completed",
            sets: [
              { id: "st5", setNumber: 1, weightKg: null, plannedReps: 15, isCompleted: true, completedAt: "2026-12-08T10:25:00Z", updatedAt: "2026-12-08T10:25:00Z" },
            ],
          },
        ],
      },
    ];

    const records = computePersonalWeightRecords(sessions, DEFAULT_EXERCISES);

    // Unperformed exercises never appear
    expect(records.some((r) => r.exerciseId === unperformedExercise.id)).toBe(false);
    expect(records).toHaveLength(3);

    const legPressPr = records.find((r) => r.exerciseId === legPress.id)!;
    expect(legPressPr.bestWeightKg).toBe(120); // ignored uncompleted 140kg set
    expect(legPressPr.previousBestKg).toBe(100);
    expect(legPressPr.isNewInLatestSession).toBe(true);
    expect(legPressPr.achievedDate).toBe("2026-12-08");
    expect(legPressPr.sessionsCount).toBe(2);

    const squatPr = records.find((r) => r.exerciseId === backSquat.id)!;
    expect(squatPr.bestWeightKg).toBe(80);
    expect(squatPr.isNewInLatestSession).toBe(false);

    const dipPr = records.find((r) => r.exerciseId === bwDip.id)!;
    expect(dipPr.hasNumericWeight).toBe(false);
    expect(dipPr.isNewInLatestSession).toBe(true);

    // Filtering displayed records by pinned preferences keeps history intact
    const pinnedIds = [legPress.id];
    const displayed = records.filter((r) => pinnedIds.includes(r.exerciseId));
    expect(displayed.map((d) => d.exerciseId)).toEqual([legPress.id]);
    expect(sessions).toHaveLength(2);
  });

  it("supports Supabase publishable keys and rejects secret or placeholder keys", () => {
    expect(isValidSupabaseUrl("https://exampleproject.supabase.co")).toBe(true);
    expect(isValidSupabaseUrl("https://your-project-id.supabase.co")).toBe(false);
    expect(isValidSupabaseUrl("")).toBe(false);

    expect(
      isValidSupabaseClientKey("sb_publishable_exampleClientKey1234567890")
    ).toBe(true);
    expect(
      isValidSupabaseClientKey("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.sig123")
    ).toBe(true);
    expect(isValidSupabaseClientKey("sb_secret_not_allowed_on_client_123456")).toBe(false);
    expect(isValidSupabaseClientKey("your-supabase-anon-key")).toBe(false);
    expect(isValidSupabaseClientKey("")).toBe(false);
  });

  it("prefills prior variation weights without completing sets or overwriting edits, and supports 4-set expansion", () => {
    const legPress = DEFAULT_EXERCISES.find((e) => e.name === "Leg Press")!;
    const rdl = DEFAULT_EXERCISES.find((e) => e.name === "Romanian Deadlift (RDL)")!;
    const pushdown = DEFAULT_EXERCISES.find((e) => e.name === "Cable Triceps Pushdown")!;

    const priorSession: WorkoutSession = {
      id: "prior-1",
      userId: "user-1",
      planId: null,
      workoutDate: "2026-12-07",
      status: "completed",
      startedAt: "2026-12-07T09:00:00Z",
      completedAt: "2026-12-07T10:00:00Z",
      updatedAt: "2026-12-07T10:00:00Z",
      exercises: [
        {
          id: "pe-1",
          exerciseId: legPress.id,
          exerciseNameSnapshot: legPress.name,
          muscleNameSnapshot: "Legs",
          categoryNameSnapshot: legPress.categoryName,
          exerciseOrder: 1,
          plannedSetCount: 3,
          status: "completed",
          sets: [
            { id: "ps-1", setNumber: 1, weightKg: 20, plannedReps: 15, isCompleted: true, completedAt: "2026-12-07T09:05:00Z", updatedAt: "2026-12-07T09:05:00Z" },
            { id: "ps-2", setNumber: 2, weightKg: 40, plannedReps: 12, isCompleted: true, completedAt: "2026-12-07T09:10:00Z", updatedAt: "2026-12-07T09:10:00Z" },
            { id: "ps-3", setNumber: 3, weightKg: 60, plannedReps: 10, isCompleted: true, completedAt: "2026-12-07T09:15:00Z", updatedAt: "2026-12-07T09:15:00Z" },
          ],
        },
        {
          id: "pe-2",
          exerciseId: pushdown.id,
          exerciseNameSnapshot: pushdown.name,
          muscleNameSnapshot: "Triceps",
          categoryNameSnapshot: pushdown.categoryName,
          exerciseOrder: 2,
          plannedSetCount: 4,
          status: "completed",
          sets: [
            { id: "ps-4", setNumber: 1, weightKg: 15, plannedReps: 16, isCompleted: true, completedAt: "2026-12-07T09:20:00Z", updatedAt: "2026-12-07T09:20:00Z" },
            { id: "ps-5", setNumber: 2, weightKg: 20, plannedReps: 14, isCompleted: true, completedAt: "2026-12-07T09:25:00Z", updatedAt: "2026-12-07T09:25:00Z" },
            { id: "ps-6", setNumber: 3, weightKg: 25, plannedReps: 12, isCompleted: true, completedAt: "2026-12-07T09:30:00Z", updatedAt: "2026-12-07T09:30:00Z" },
            { id: "ps-7", setNumber: 4, weightKg: 30, plannedReps: 10, isCompleted: true, completedAt: "2026-12-07T09:35:00Z", updatedAt: "2026-12-07T09:35:00Z" },
          ],
        },
      ],
    };

    const legPressPrev = getPreviousPerformanceForExercise([priorSession], legPress.id, legPress.name);
    const legSets = buildPrefilledPlannedSets(3, legPress.name, legPress.id, legPressPrev);
    expect(legSets.map((s) => s.weightKg)).toEqual([20, 40, 60]);
    expect(legSets.every((s) => s.isCompleted === false)).toBe(true);

    // Separate variation with no history stays empty
    const rdlPrev = getPreviousPerformanceForExercise([priorSession], rdl.id, rdl.name);
    expect(rdlPrev).toBeNull();
    const rdlSets = buildPrefilledPlannedSets(3, rdl.name, rdl.id, rdlPrev);
    expect(rdlSets.map((s) => s.weightKg)).toEqual([null, null, null]);

    // Never overwrite user-edited set weights when upgrading from 3 sets to 4 sets
    const userEditedSets = [
      { ...legSets[0], weightKg: 25, isCompleted: true, completedAt: "2026-12-09T10:01:00Z" },
      legSets[1],
      { ...legSets[2], weightKg: null }, // intentionally cleared by user
    ];
    const legExpanded4 = buildPrefilledPlannedSets(4, legPress.name, legPress.id, legPressPrev, userEditedSets);
    expect(legExpanded4.map((s) => s.weightKg)).toEqual([25, 40, null, null]); // Set 4 didn't exist previously
    expect(legExpanded4[0].isCompleted).toBe(true);

    // Expanding 3 -> 4 sets prefills Set 4 when prior performance had 4 sets
    const pushdownPrev = getPreviousPerformanceForExercise([priorSession], pushdown.id, pushdown.name);
    const pushdown3 = buildPrefilledPlannedSets(3, pushdown.name, pushdown.id, pushdownPrev);
    const editedPushdown = [{ ...pushdown3[0], weightKg: 17.5, isCompleted: true }, pushdown3[1], pushdown3[2]];
    const pushdown4 = buildPrefilledPlannedSets(4, pushdown.name, pushdown.id, pushdownPrev, editedPushdown);
    expect(pushdown4.map((s) => s.weightKg)).toEqual([17.5, 20, 25, 30]);
    expect(pushdown4[3].isCompleted).toBe(false);
  });

  it("handles 8-exercise sequential execution (5 Legs + 3 Triceps), Enter progression, and early finish summaries", () => {
    const legsExercises = DEFAULT_EXERCISES.filter((e) => e.muscleGroupName === "Legs").slice(0, 5);
    const tricepsExercises = DEFAULT_EXERCISES.filter((e) => e.muscleGroupName === "Triceps").slice(0, 3);
    // Input mixed selection order -> sorted strictly Legs block then Triceps block
    const queueOrder = sortSelectedExercisesByMuscleSequence(
      [tricepsExercises[0], ...legsExercises, tricepsExercises[1], tricepsExercises[2]],
      ["Legs", "Triceps"]
    );
    expect(queueOrder).toHaveLength(8);
    expect(queueOrder.slice(0, 5).every((e) => e.muscleGroupName === "Legs")).toBe(true);
    expect(queueOrder.slice(5).every((e) => e.muscleGroupName === "Triceps")).toBe(true);

    // Weight validation & decimal comma normalization (mobile regional keyboards)
    expect(normalizeDecimalWeightDraft("7,5")).toBe("7.5");
    expect(normalizeDecimalWeightDraft("12.5kg")).toBe("12.5");
    expect(normalizeDecimalWeightDraft("17..5")).toBe("17.5");
    expect(parseSetWeightInput("7,5", 1, false)).toEqual({ ok: true, weightKg: 7.5 });
    expect(parseSetWeightInput("17.5", 2, false)).toEqual({ ok: true, weightKg: 17.5 });
    expect(parseSetWeightInput("", 1, false).ok).toBe(false);
    expect(parseSetWeightInput("0", 1, false).ok).toBe(false);
    expect(parseSetWeightInput(".", 1, false).ok).toBe(false);
    expect(parseSetWeightInput("42.5", 1, false)).toEqual({ ok: true, weightKg: 42.5 });
    expect(parseSetWeightInput("", 1, true)).toEqual({ ok: true, weightKg: null });

    const sessionExercises = queueOrder.map((ex, i) => ({
      id: `sx-${i + 1}`,
      exerciseId: ex.id,
      exerciseNameSnapshot: ex.name,
      muscleNameSnapshot: ex.muscleGroupName,
      categoryNameSnapshot: ex.categoryName,
      isBodyweight: ex.isBodyweight,
      exerciseOrder: i + 1,
      plannedSetCount: 3 as const,
      status: (i === 0 ? "in_progress" : "pending") as "in_progress" | "pending" | "completed" | "skipped",
      sets: buildPrefilledPlannedSets(3, ex.name, ex.id, null),
    }));

    expect(areAllExercisesResolved(sessionExercises)).toBe(false);

    // Simulate Enter-key completion across all 8 exercises * 3 sets = 24 sets
    let exIdx = 0;
    let setNum = 1;
    let steps = 0;
    while (steps < 24) {
      const current = sessionExercises[exIdx];
      const nextTarget = resolveEnterProgressionTarget(sessionExercises, exIdx, setNum, false);

      // Commit completion on current set
      const targetSet = current.sets.find((s) => s.setNumber === setNum)!;
      targetSet.weightKg = current.isBodyweight ? null : 20 + steps;
      targetSet.isCompleted = true;
      current.status = current.sets.every((s) => s.isCompleted) ? "completed" : "in_progress";
      steps++;

      if (steps < 24) {
        expect(nextTarget).not.toBeNull();
        // When partial, workout must NOT be marked ready to Finish
        expect(areAllExercisesResolved(sessionExercises)).toBe(false);
        exIdx = nextTarget!.exerciseIndex;
        setNum = nextTarget!.setNumber;
      } else {
        // Completing final 24th set on 8th exercise returns null (never auto-finishes!)
        expect(nextTarget).toBeNull();
      }
    }

    expect(areAllExercisesResolved(sessionExercises)).toBe(true);
    expect(countUnfinishedWorkoutProgress(sessionExercises)).toEqual({
      completedExercisesCount: 8,
      skippedExercisesCount: 0,
      unfinishedExercisesCount: 0,
      completedSetsCount: 24,
      unfinishedSetsCount: 0,
      totalSetsPlanned: 24,
    });

    // Save entire session as 1 workout
    const completedSession: WorkoutSession = {
      id: "sess-8ex",
      userId: "user-1",
      planId: null,
      workoutDate: "2026-12-09",
      status: "completed",
      startedAt: "2026-12-09T09:00:00Z",
      completedAt: "2026-12-09T10:15:00Z",
      updatedAt: "2026-12-09T10:15:00Z",
      exercises: sessionExercises,
    };
    const stats = computeDashboardStats([completedSession], null, "2026-12-09");
    expect(stats.totalCompletedWorkouts).toBe(1);
    expect(stats.totalCompletedSets).toBe(24);
    expect(stats.totalExercisesPerformed).toBe(8);

    // Verify unfinished summary counts for End Workout Early confirmation
    const partialExercises = queueOrder.map((ex, i) => ({
      id: `px-${i + 1}`,
      exerciseId: ex.id,
      exerciseNameSnapshot: ex.name,
      muscleNameSnapshot: ex.muscleGroupName,
      categoryNameSnapshot: ex.categoryName,
      isBodyweight: ex.isBodyweight,
      exerciseOrder: i + 1,
      plannedSetCount: 3 as const,
      status: (i === 0 ? "completed" : i === 2 ? "skipped" : i === 1 ? "in_progress" : "pending") as
        | "in_progress"
        | "pending"
        | "completed"
        | "skipped",
      sets: buildPrefilledPlannedSets(3, ex.name, ex.id, null).map((s) => ({
        ...s,
        isCompleted: i === 0 || (i === 1 && s.setNumber === 1),
        weightKg: i === 0 || (i === 1 && s.setNumber === 1) ? 30 : null,
      })),
    }));

    expect(areAllExercisesResolved(partialExercises)).toBe(false);
    expect(findFirstUnresolvedExerciseIndex(partialExercises)).toBe(1);
    expect(countUnfinishedWorkoutProgress(partialExercises)).toEqual({
      completedExercisesCount: 1,
      skippedExercisesCount: 1,
      unfinishedExercisesCount: 6,
      completedSetsCount: 4,
      unfinishedSetsCount: 17,
      totalSetsPlanned: 24,
    });
  });
});
