import {
  ExerciseRecord,
  MuscleGroupName,
  WorkoutPlan,
  WorkoutSession,
} from "@/types/domain";
import {
  addDaysToLocalDate,
  getLocalDayOfWeek,
  getStartDateForRange,
  toLocalDateString,
} from "@/lib/dateUtils";
import { MUSCLE_GROUP_NAMES } from "@/data/exerciseLibrary";

export type TimeRangeKey = "1M" | "3M" | "6M" | "1Y" | "ALL";

export interface DashboardSummaryStats {
  totalCompletedWorkouts: number;
  currentStreak: number;
  totalCompletedSets: number;
  monthlyAttendanceDays: number;
  totalExercisesPerformed: number;
  activeMonthCompletedDates: Set<string>;
}

export interface ExerciseProgressPoint {
  sessionId: string;
  date: string; // YYYY-MM-DD
  maxWeightKg: number;
  completedSets: number;
  setWeights: Array<number | null>;
}

export interface ExerciseProgressAnalytics {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: MuscleGroupName;
  category: string;
  isBodyweight: boolean;
  points: ExerciseProgressPoint[];
  startingMaxWeight: number | null;
  latestMaxWeight: number | null;
  highestWeight: number | null;
  absoluteImprovement: number | null;
  percentageImprovement: number | null;
  totalSessionsInRange: number;
}

export interface PreviousExercisePerformance {
  workoutDate: string;
  setWeights: Array<{ setNumber: number; weightKg: number | null }>;
}

export function isValidCompletedSession(session: WorkoutSession): boolean {
  if (session.status !== "completed") return false;
  return session.exercises.some((ex) => ex.sets.some((s) => s.isCompleted));
}

export function getCompletedSessions(sessions: WorkoutSession[]): WorkoutSession[] {
  return sessions
    .filter(isValidCompletedSession)
    .sort((a, b) => {
      const dateCmp = b.workoutDate.localeCompare(a.workoutDate);
      if (dateCmp !== 0) return dateCmp;
      return (b.completedAt ?? b.startedAt).localeCompare(a.completedAt ?? a.startedAt);
    });
}

export function getCompletedDatesSet(sessions: WorkoutSession[]): Set<string> {
  const dates = new Set<string>();
  for (const s of getCompletedSessions(sessions)) {
    dates.add(s.workoutDate);
  }
  return dates;
}

/**
 * Computes current workout streak dynamically from completed sessions using local calendar dates.
 * Scheduled rest days in the active plan do not break an active streak.
 */
export function computeWorkoutStreak(
  sessions: WorkoutSession[],
  activePlan: WorkoutPlan | null,
  referenceDateStr: string = toLocalDateString()
): number {
  const completedDates = getCompletedDatesSet(sessions);
  if (completedDates.size === 0) return 0;

  let cursor = referenceDateStr;
  // Find most recent allowed start day (today if completed, otherwise allow stepping back across unmissed today / rest day)
  if (!completedDates.has(cursor)) {
    const yesterday = addDaysToLocalDate(cursor, -1);
    if (completedDates.has(yesterday)) {
      cursor = yesterday;
    } else if (activePlan) {
      // Allow stepping back across scheduled rest days if user hasn't trained today yet
      let temp = cursor;
      let foundStart = false;
      for (let i = 0; i < 4; i++) {
        if (completedDates.has(temp)) {
          cursor = temp;
          foundStart = true;
          break;
        }
        const dow = getLocalDayOfWeek(temp);
        const dayPlan = activePlan.days[dow];
        if (temp !== referenceDateStr && !dayPlan?.isRestDay) {
          break;
        }
        temp = addDaysToLocalDate(temp, -1);
      }
      if (!foundStart) return 0;
    } else {
      return 0;
    }
  }

  let streak = 0;
  let consecutiveRestSkips = 0;
  for (let i = 0; i < 730; i++) {
    if (completedDates.has(cursor)) {
      streak++;
      consecutiveRestSkips = 0;
    } else {
      const dow = getLocalDayOfWeek(cursor);
      const isRest = activePlan ? Boolean(activePlan.days[dow]?.isRestDay) : false;
      if (isRest && consecutiveRestSkips < 3) {
        consecutiveRestSkips++;
      } else {
        break;
      }
    }
    cursor = addDaysToLocalDate(cursor, -1);
  }

  return streak;
}

export function computeDashboardStats(
  sessions: WorkoutSession[],
  activePlan: WorkoutPlan | null,
  todayStr: string = toLocalDateString()
): DashboardSummaryStats {
  const completed = getCompletedSessions(sessions);
  const currentMonthPrefix = todayStr.slice(0, 7); // YYYY-MM
  const activeMonthCompletedDates = new Set<string>();

  let totalCompletedSets = 0;
  let totalExercisesPerformed = 0;

  for (const sess of completed) {
    if (sess.workoutDate.startsWith(currentMonthPrefix)) {
      activeMonthCompletedDates.add(sess.workoutDate);
    }
    for (const ex of sess.exercises) {
      const doneSets = ex.sets.filter((s) => s.isCompleted);
      totalCompletedSets += doneSets.length;
      if (doneSets.length > 0 || ex.status === "completed") {
        totalExercisesPerformed += 1;
      }
    }
  }

  return {
    totalCompletedWorkouts: completed.length,
    currentStreak: computeWorkoutStreak(completed, activePlan, todayStr),
    totalCompletedSets,
    monthlyAttendanceDays: activeMonthCompletedDates.size,
    totalExercisesPerformed,
    activeMonthCompletedDates,
  };
}

export function getPreviousPerformanceForExercise(
  sessions: WorkoutSession[],
  exerciseId: string | null,
  exerciseName: string,
  excludeSessionId?: string
): PreviousExercisePerformance | null {
  const completed = getCompletedSessions(sessions);
  const normalizedTargetName = exerciseName.trim().toLowerCase();

  for (const sess of completed) {
    if (excludeSessionId && sess.id === excludeSessionId) continue;

    const matchedEx = sess.exercises.find((ex) => {
      const isSameVariation =
        exerciseId && ex.exerciseId
          ? ex.exerciseId === exerciseId
          : ex.exerciseNameSnapshot.trim().toLowerCase() === normalizedTargetName;
      return isSameVariation && ex.sets.some((s) => s.isCompleted);
    });

    if (matchedEx) {
      return {
        workoutDate: sess.workoutDate,
        setWeights: matchedEx.sets
          .slice()
          .sort((a, b) => a.setNumber - b.setNumber)
          .map((s) => ({
            setNumber: s.setNumber,
            weightKg: s.isCompleted ? s.weightKg : null,
          })),
      };
    }
  }

  return null;
}

export function computeExerciseProgress(
  sessions: WorkoutSession[],
  exercise: ExerciseRecord,
  range: TimeRangeKey,
  referenceDateStr: string = toLocalDateString()
): ExerciseProgressAnalytics {
  const startDate = getStartDateForRange(range, referenceDateStr);
  const completed = getCompletedSessions(sessions)
    .slice()
    .sort((a, b) => a.workoutDate.localeCompare(b.workoutDate));

  const points: ExerciseProgressPoint[] = [];
  const normalizedName = exercise.name.trim().toLowerCase();

  for (const sess of completed) {
    if (startDate && sess.workoutDate < startDate) continue;

    const matched = sess.exercises.find((ex) => {
      if (ex.exerciseId) return ex.exerciseId === exercise.id;
      return ex.exerciseNameSnapshot.trim().toLowerCase() === normalizedName;
    });

    if (!matched) continue;
    const completedSets = matched.sets.filter((s) => s.isCompleted);
    if (completedSets.length === 0) continue;

    const numericWeights = completedSets.map((s) => s.weightKg ?? 0);
    const maxWeightKg = Math.max(...numericWeights);

    points.push({
      sessionId: sess.id,
      date: sess.workoutDate,
      maxWeightKg,
      completedSets: completedSets.length,
      setWeights: completedSets
        .slice()
        .sort((a, b) => a.setNumber - b.setNumber)
        .map((s) => s.weightKg),
    });
  }

  if (points.length === 0) {
    return {
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      muscleGroup: exercise.muscleGroupName,
      category: exercise.categoryName,
      isBodyweight: exercise.isBodyweight,
      points: [],
      startingMaxWeight: null,
      latestMaxWeight: null,
      highestWeight: null,
      absoluteImprovement: null,
      percentageImprovement: null,
      totalSessionsInRange: 0,
    };
  }

  const startingMaxWeight = points[0].maxWeightKg;
  const latestMaxWeight = points[points.length - 1].maxWeightKg;
  const highestWeight = Math.max(...points.map((p) => p.maxWeightKg));
  const absoluteImprovement = Number((latestMaxWeight - startingMaxWeight).toFixed(2));

  const percentageImprovement =
    startingMaxWeight > 0 && points.length >= 2
      ? Number((((latestMaxWeight - startingMaxWeight) / startingMaxWeight) * 100).toFixed(1))
      : null;

  return {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    muscleGroup: exercise.muscleGroupName,
    category: exercise.categoryName,
    isBodyweight: exercise.isBodyweight,
    points,
    startingMaxWeight,
    latestMaxWeight,
    highestWeight,
    absoluteImprovement,
    percentageImprovement,
    totalSessionsInRange: points.length,
  };
}

export function computeMuscleTrainingFrequency(
  sessions: WorkoutSession[],
  range: TimeRangeKey = "ALL",
  referenceDateStr: string = toLocalDateString()
): Array<{ muscle: MuscleGroupName; sessions: number; completedSets: number }> {
  const startDate = getStartDateForRange(range, referenceDateStr);
  const map = new Map<MuscleGroupName, { sessions: number; completedSets: number }>();

  for (const m of MUSCLE_GROUP_NAMES) {
    map.set(m, { sessions: 0, completedSets: 0 });
  }

  for (const sess of getCompletedSessions(sessions)) {
    if (startDate && sess.workoutDate < startDate) continue;
    const trainedInSess = new Set<MuscleGroupName>();

    for (const ex of sess.exercises) {
      const completedCount = ex.sets.filter((s) => s.isCompleted).length;
      if (completedCount === 0) continue;

      const entry = map.get(ex.muscleNameSnapshot);
      if (entry) {
        entry.completedSets += completedCount;
        trainedInSess.add(ex.muscleNameSnapshot);
      }
    }

    for (const m of trainedInSess) {
      const entry = map.get(m);
      if (entry) entry.sessions += 1;
    }
  }

  return MUSCLE_GROUP_NAMES.map((muscle) => ({
    muscle,
    sessions: map.get(muscle)?.sessions ?? 0,
    completedSets: map.get(muscle)?.completedSets ?? 0,
  }));
}

export interface PersonalWeightRecordItem {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: MuscleGroupName;
  category: string;
  bestWeightKg: number;
  hasNumericWeight: boolean;
  achievedDate: string;
  isBodyweight: boolean;
  previousBestKg: number | null;
  isNewInLatestSession: boolean;
  sessionsCount: number;
}

export function computePersonalWeightRecords(
  sessions: WorkoutSession[],
  allExercises: ExerciseRecord[]
): PersonalWeightRecordItem[] {
  const chronological = getCompletedSessions(sessions)
    .slice()
    .sort((a, b) => {
      const dateCmp = a.workoutDate.localeCompare(b.workoutDate);
      if (dateCmp !== 0) return dateCmp;
      return (a.completedAt ?? a.startedAt).localeCompare(b.completedAt ?? b.startedAt);
    });

  const latestSessionId =
    chronological.length > 0 ? chronological[chronological.length - 1].id : null;

  const bestByKey = new Map<
    string,
    PersonalWeightRecordItem & { achievedSessionId: string }
  >();

  for (const sess of chronological) {
    for (const ex of sess.exercises) {
      const completedSets = ex.sets.filter((s) => s.isCompleted);
      if (completedSets.length === 0) continue;

      const hasNumericWeight = completedSets.some((s) => s.weightKg !== null);
      const sessionMax = hasNumericWeight
        ? Math.max(...completedSets.map((s) => s.weightKg ?? 0))
        : 0;

      const key = ex.exerciseId ?? `name:${ex.exerciseNameSnapshot.toLowerCase()}`;
      const matchedDef = allExercises.find(
        (d) =>
          (ex.exerciseId && d.id === ex.exerciseId) ||
          d.name.toLowerCase() === ex.exerciseNameSnapshot.toLowerCase()
      );

      const existing = bestByKey.get(key);
      if (!existing) {
        bestByKey.set(key, {
          exerciseId: ex.exerciseId ?? key,
          exerciseName: matchedDef?.name ?? ex.exerciseNameSnapshot,
          muscleGroup: matchedDef?.muscleGroupName ?? ex.muscleNameSnapshot,
          category: matchedDef?.categoryName ?? ex.categoryNameSnapshot,
          bestWeightKg: sessionMax,
          hasNumericWeight,
          achievedDate: sess.workoutDate,
          isBodyweight: Boolean(matchedDef?.isBodyweight ?? ex.isBodyweight),
          previousBestKg: null,
          isNewInLatestSession: sess.id === latestSessionId,
          sessionsCount: 1,
          achievedSessionId: sess.id,
        });
      } else {
        const nextSessionsCount = existing.sessionsCount + 1;
        const beatWeight =
          (hasNumericWeight && !existing.hasNumericWeight) ||
          sessionMax > existing.bestWeightKg;

        if (beatWeight) {
          bestByKey.set(key, {
            ...existing,
            bestWeightKg: sessionMax,
            hasNumericWeight: existing.hasNumericWeight || hasNumericWeight,
            achievedDate: sess.workoutDate,
            previousBestKg: existing.hasNumericWeight ? existing.bestWeightKg : null,
            isNewInLatestSession: sess.id === latestSessionId,
            sessionsCount: nextSessionsCount,
            achievedSessionId: sess.id,
          });
        } else {
          bestByKey.set(key, {
            ...existing,
            sessionsCount: nextSessionsCount,
            isNewInLatestSession: existing.achievedSessionId === latestSessionId,
          });
        }
      }
    }
  }

  return Array.from(bestByKey.values())
    .map(({ achievedSessionId: _sid, ...rest }) => rest)
    .sort((a, b) => b.bestWeightKg - a.bestWeightKg || a.exerciseName.localeCompare(b.exerciseName));
}

/**
 * Generates clean CSV export with ONLY workout dates, muscle groups, exercise names, set numbers,
 * and completed weights (explicitly excludes repetition tracking per Section 20).
 */
export function exportWorkoutsToCSV(sessions: WorkoutSession[]): string {
  const headers = [
    "Workout Date",
    "Muscle Groups",
    "Exercise Name",
    "Set Number",
    "Completed Weight (kg)",
  ];
  const rows: string[] = [headers.join(",")];

  for (const sess of getCompletedSessions(sessions)) {
    const muscles = Array.from(
      new Set(
        sess.exercises
          .filter((e) => e.sets.some((s) => s.isCompleted))
          .map((e) => e.muscleNameSnapshot)
      )
    ).join(" + ");

    for (const ex of sess.exercises) {
      const completedSets = ex.sets
        .filter((s) => s.isCompleted)
        .sort((a, b) => a.setNumber - b.setNumber);

      for (const s of completedSets) {
        const weightCell = s.weightKg === null ? (ex.isBodyweight ? "BW" : "0") : String(s.weightKg);
        rows.push(
          [
            sess.workoutDate,
            `"${muscles.replace(/"/g, '""')}"`,
            `"${ex.exerciseNameSnapshot.replace(/"/g, '""')}"`,
            String(s.setNumber),
            weightCell,
          ].join(",")
        );
      }
    }
  }

  return rows.join("\n");
}
