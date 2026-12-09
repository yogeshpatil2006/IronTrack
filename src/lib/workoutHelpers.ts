import { buildPlannedSets } from "@/data/exerciseLibrary";
import { PreviousExercisePerformance } from "@/services/analyticsService";
import {
  ExerciseRecord,
  MuscleGroupName,
  SetCountOption,
  WorkoutSessionExercise,
  WorkoutSetRecord,
} from "@/types/domain";

export function sortSelectedExercisesByMuscleSequence(
  selected: ExerciseRecord[],
  muscleOrder: MuscleGroupName[]
): ExerciseRecord[] {
  const rank = new Map<MuscleGroupName, number>();
  muscleOrder.forEach((m, i) => rank.set(m, i));
  return selected
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const ra = rank.get(a.item.muscleGroupName) ?? 99;
      const rb = rank.get(b.item.muscleGroupName) ?? 99;
      if (ra !== rb) return ra - rb;
      return a.idx - b.idx;
    })
    .map((x) => x.item);
}

/**
 * Builds planned sets (3 or 4) and prefills newly created set weights strictly from
 * the most recent completed performance of that exact exercise variation.
 * Never overwrites sets already present in `existingSets` and never auto-completes sets.
 */
export function buildPrefilledPlannedSets(
  setCount: SetCountOption,
  exerciseName: string,
  exerciseId: string | null | undefined,
  previousPerformance: PreviousExercisePerformance | null,
  existingSets: WorkoutSetRecord[] = []
): WorkoutSetRecord[] {
  const existingSetNumbers = new Set(existingSets.map((s) => s.setNumber));
  const baseSets = buildPlannedSets(setCount, exerciseName, exerciseId, existingSets);

  if (!previousPerformance) return baseSets;

  return baseSets.map((s) => {
    if (existingSetNumbers.has(s.setNumber)) {
      return s;
    }
    const prevSet = previousPerformance.setWeights.find(
      (p) => p.setNumber === s.setNumber
    );
    return {
      ...s,
      weightKg: prevSet ? prevSet.weightKg : null,
      isCompleted: false,
      completedAt: null,
    };
  });
}

export function isExerciseCompleted(ex: WorkoutSessionExercise): boolean {
  if (ex.status === "skipped") return false;
  return ex.sets.length > 0 && ex.sets.every((s) => s.isCompleted);
}

export function isExerciseResolved(ex: WorkoutSessionExercise): boolean {
  return ex.status === "skipped" || isExerciseCompleted(ex);
}

export function areAllExercisesResolved(exercises: WorkoutSessionExercise[]): boolean {
  return exercises.length > 0 && exercises.every(isExerciseResolved);
}

export interface UnfinishedWorkoutProgress {
  completedExercisesCount: number;
  skippedExercisesCount: number;
  unfinishedExercisesCount: number;
  completedSetsCount: number;
  unfinishedSetsCount: number;
  totalSetsPlanned: number;
}

export function countUnfinishedWorkoutProgress(
  exercises: WorkoutSessionExercise[]
): UnfinishedWorkoutProgress {
  let completedExercisesCount = 0;
  let skippedExercisesCount = 0;
  let unfinishedExercisesCount = 0;
  let completedSetsCount = 0;
  let unfinishedSetsCount = 0;
  let totalSetsPlanned = 0;

  for (const ex of exercises) {
    const doneCount = ex.sets.filter((s) => s.isCompleted).length;
    completedSetsCount += doneCount;
    totalSetsPlanned += ex.sets.length;

    if (ex.status === "skipped") {
      skippedExercisesCount += 1;
    } else if (isExerciseCompleted(ex)) {
      completedExercisesCount += 1;
    } else {
      unfinishedExercisesCount += 1;
      unfinishedSetsCount += ex.sets.length - doneCount;
    }
  }

  return {
    completedExercisesCount,
    skippedExercisesCount,
    unfinishedExercisesCount,
    completedSetsCount,
    unfinishedSetsCount,
    totalSetsPlanned,
  };
}

export function findFirstUnresolvedExerciseIndex(
  exercises: WorkoutSessionExercise[]
): number {
  const idx = exercises.findIndex((ex) => !isExerciseResolved(ex));
  return idx >= 0 ? idx : 0;
}

export function normalizeDecimalWeightDraft(rawValue: string): string {
  const withDot = rawValue.replace(/,/g, ".");
  const cleaned = withDot.replace(/[^0-9.]/g, "");
  const parts = cleaned.split(".");
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : cleaned;
}

export type WeightParseResult =
  | { ok: true; weightKg: number | null }
  | { ok: false; error: string };

export function parseSetWeightInput(
  rawValue: string,
  setNumber: number,
  isBodyweight: boolean
): WeightParseResult {
  const trimmed = rawValue.trim().replace(/,/g, ".");

  if (trimmed === "") {
    if (isBodyweight) {
      return { ok: true, weightKg: null };
    }
    return {
      ok: false,
      error: `Enter a valid weight (kg) for Set ${setNumber} before completing it.`,
    };
  }

  if (trimmed === ".") {
    return {
      ok: false,
      error: `Enter a valid weight (kg) for Set ${setNumber} before completing it.`,
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || Number.isNaN(parsed)) {
    return {
      ok: false,
      error: `Enter a valid numeric weight (kg) for Set ${setNumber}.`,
    };
  }

  if (isBodyweight ? parsed < 0 : parsed <= 0) {
    return {
      ok: false,
      error: isBodyweight
        ? `Additional weight for Set ${setNumber} cannot be negative.`
        : `Enter a weight greater than 0 kg for Set ${setNumber} before completing it.`,
    };
  }

  return { ok: true, weightKg: parsed };
}

export interface EnterFocusTarget {
  exerciseIndex: number;
  setNumber: number;
}

/**
 * Determines where focus should move after validating & completing `currentSetNumber`
 * via Enter:
 * - Next incomplete set (or next sequential set when re-editing already-completed sets)
 * - Or after finishing the exercise's sets, the first incomplete set of the next exercise
 * - Never auto-completes or finishes the entire workout session.
 */
export function resolveEnterProgressionTarget(
  exercises: WorkoutSessionExercise[],
  currentExerciseIndex: number,
  currentSetNumber: number,
  wasAlreadyCompleted: boolean
): EnterFocusTarget | null {
  const currentEx = exercises[currentExerciseIndex];
  if (!currentEx) return null;

  const sortedSets = currentEx.sets
    .slice()
    .sort((a, b) => a.setNumber - b.setNumber);

  const simulatedSets = sortedSets.map((s) =>
    s.setNumber === currentSetNumber ? { ...s, isCompleted: true } : s
  );

  // 1. Prefer first incomplete set after the current set
  const nextIncompleteAfter = simulatedSets.find(
    (s) => s.setNumber > currentSetNumber && !s.isCompleted
  );
  if (nextIncompleteAfter) {
    return {
      exerciseIndex: currentExerciseIndex,
      setNumber: nextIncompleteAfter.setNumber,
    };
  }

  // 2. If re-editing an already-completed non-final set (e.g. tweaking Set 1 when all done),
  // advance focus sequentially to the next set in this exercise.
  const maxSetNumber = sortedSets[sortedSets.length - 1]?.setNumber ?? currentSetNumber;
  if (wasAlreadyCompleted && currentSetNumber < maxSetNumber) {
    return {
      exerciseIndex: currentExerciseIndex,
      setNumber: currentSetNumber + 1,
    };
  }

  // 3. If an earlier set within this same exercise is still incomplete, move to it
  const earlierIncomplete = simulatedSets.find((s) => !s.isCompleted);
  if (earlierIncomplete) {
    return {
      exerciseIndex: currentExerciseIndex,
      setNumber: earlierIncomplete.setNumber,
    };
  }

  // 4. All sets in the current exercise are completed -> move to next exercise
  if (currentExerciseIndex < exercises.length - 1) {
    const nextUnresolvedIdx = exercises.findIndex(
      (ex, idx) => idx > currentExerciseIndex && !isExerciseResolved(ex)
    );
    const targetIdx =
      nextUnresolvedIdx >= 0 ? nextUnresolvedIdx : currentExerciseIndex + 1;
    const targetEx = exercises[targetIdx];
    const targetSortedSets = targetEx.sets
      .slice()
      .sort((a, b) => a.setNumber - b.setNumber);
    const firstIncomplete =
      targetSortedSets.find((s) => !s.isCompleted)?.setNumber ??
      targetSortedSets[0]?.setNumber ??
      1;
    return {
      exerciseIndex: targetIdx,
      setNumber: firstIncomplete,
    };
  }

  return null;
}
