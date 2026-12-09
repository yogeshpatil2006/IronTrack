import {
  ExerciseRecord,
  MuscleCategoryRecord,
  MuscleGroupName,
  MuscleGroupRecord,
  SetCountOption,
  WorkoutSetRecord,
} from "@/types/domain";
import { generateUuid } from "@/lib/uuid";

export const MUSCLE_GROUPS: MuscleGroupRecord[] = [
  { id: "10000000-0000-4000-8000-000000000001", name: "Chest", displayOrder: 1 },
  { id: "10000000-0000-4000-8000-000000000002", name: "Shoulder", displayOrder: 2 },
  { id: "10000000-0000-4000-8000-000000000003", name: "Back", displayOrder: 3 },
  { id: "10000000-0000-4000-8000-000000000004", name: "Biceps", displayOrder: 4 },
  { id: "10000000-0000-4000-8000-000000000005", name: "Legs", displayOrder: 5 },
  { id: "10000000-0000-4000-8000-000000000006", name: "Triceps", displayOrder: 6 },
];

export const MUSCLE_GROUP_NAMES: MuscleGroupName[] = MUSCLE_GROUPS.map((m) => m.name);

export const MUSCLE_GROUP_BY_NAME: Record<MuscleGroupName, MuscleGroupRecord> =
  MUSCLE_GROUPS.reduce((acc, g) => {
    acc[g.name] = g;
    return acc;
  }, {} as Record<MuscleGroupName, MuscleGroupRecord>);

export const MUSCLE_CATEGORIES: MuscleCategoryRecord[] = [
  // Chest (4)
  { id: "20000000-0000-4000-8000-000000000001", muscleGroupId: "10000000-0000-4000-8000-000000000001", name: "Upper Chest", displayOrder: 1 },
  { id: "20000000-0000-4000-8000-000000000002", muscleGroupId: "10000000-0000-4000-8000-000000000001", name: "Middle Chest", displayOrder: 2 },
  { id: "20000000-0000-4000-8000-000000000003", muscleGroupId: "10000000-0000-4000-8000-000000000001", name: "Lower Chest", displayOrder: 3 },
  { id: "20000000-0000-4000-8000-000000000004", muscleGroupId: "10000000-0000-4000-8000-000000000001", name: "Fly", displayOrder: 4 },
  // Shoulder (3)
  { id: "20000000-0000-4000-8000-000000000005", muscleGroupId: "10000000-0000-4000-8000-000000000002", name: "Front Delt", displayOrder: 1 },
  { id: "20000000-0000-4000-8000-000000000006", muscleGroupId: "10000000-0000-4000-8000-000000000002", name: "Side Delt", displayOrder: 2 },
  { id: "20000000-0000-4000-8000-000000000007", muscleGroupId: "10000000-0000-4000-8000-000000000002", name: "Rear Delt", displayOrder: 3 },
  // Back (6)
  { id: "20000000-0000-4000-8000-000000000008", muscleGroupId: "10000000-0000-4000-8000-000000000003", name: "Upper Lats", displayOrder: 1 },
  { id: "20000000-0000-4000-8000-000000000009", muscleGroupId: "10000000-0000-4000-8000-000000000003", name: "Lower Lats", displayOrder: 2 },
  { id: "20000000-0000-4000-8000-000000000010", muscleGroupId: "10000000-0000-4000-8000-000000000003", name: "Upper Back", displayOrder: 3 },
  { id: "20000000-0000-4000-8000-000000000011", muscleGroupId: "10000000-0000-4000-8000-000000000003", name: "Middle Back", displayOrder: 4 },
  { id: "20000000-0000-4000-8000-000000000012", muscleGroupId: "10000000-0000-4000-8000-000000000003", name: "Traps", displayOrder: 5 },
  { id: "20000000-0000-4000-8000-000000000013", muscleGroupId: "10000000-0000-4000-8000-000000000003", name: "Lower Back", displayOrder: 6 },
  // Biceps (4)
  { id: "20000000-0000-4000-8000-000000000014", muscleGroupId: "10000000-0000-4000-8000-000000000004", name: "Short Head", displayOrder: 1 },
  { id: "20000000-0000-4000-8000-000000000015", muscleGroupId: "10000000-0000-4000-8000-000000000004", name: "Long Head", displayOrder: 2 },
  { id: "20000000-0000-4000-8000-000000000016", muscleGroupId: "10000000-0000-4000-8000-000000000004", name: "Both Heads", displayOrder: 3 },
  { id: "20000000-0000-4000-8000-000000000017", muscleGroupId: "10000000-0000-4000-8000-000000000004", name: "Brachialis", displayOrder: 4 },
  // Legs (7)
  { id: "20000000-0000-4000-8000-000000000018", muscleGroupId: "10000000-0000-4000-8000-000000000005", name: "Inner Thigh", displayOrder: 1 },
  { id: "20000000-0000-4000-8000-000000000019", muscleGroupId: "10000000-0000-4000-8000-000000000005", name: "Outer Thigh", displayOrder: 2 },
  { id: "20000000-0000-4000-8000-000000000020", muscleGroupId: "10000000-0000-4000-8000-000000000005", name: "Upper Quads", displayOrder: 3 },
  { id: "20000000-0000-4000-8000-000000000021", muscleGroupId: "10000000-0000-4000-8000-000000000005", name: "Lower Quads", displayOrder: 4 },
  { id: "20000000-0000-4000-8000-000000000022", muscleGroupId: "10000000-0000-4000-8000-000000000005", name: "Hamstrings", displayOrder: 5 },
  { id: "20000000-0000-4000-8000-000000000023", muscleGroupId: "10000000-0000-4000-8000-000000000005", name: "Glutes", displayOrder: 6 },
  { id: "20000000-0000-4000-8000-000000000024", muscleGroupId: "10000000-0000-4000-8000-000000000005", name: "Calves", displayOrder: 7 },
  // Triceps (4)
  { id: "20000000-0000-4000-8000-000000000025", muscleGroupId: "10000000-0000-4000-8000-000000000006", name: "Long Head", displayOrder: 1 },
  { id: "20000000-0000-4000-8000-000000000026", muscleGroupId: "10000000-0000-4000-8000-000000000006", name: "Lateral Head", displayOrder: 2 },
  { id: "20000000-0000-4000-8000-000000000027", muscleGroupId: "10000000-0000-4000-8000-000000000006", name: "Medial Head", displayOrder: 3 },
  { id: "20000000-0000-4000-8000-000000000028", muscleGroupId: "10000000-0000-4000-8000-000000000006", name: "All Heads", displayOrder: 4 },
];

const mkEx = (
  id: string,
  categoryId: string,
  name: string,
  isBodyweight = false
): ExerciseRecord => {
  const cat = MUSCLE_CATEGORIES.find((c) => c.id === categoryId)!;
  const grp = MUSCLE_GROUPS.find((g) => g.id === cat.muscleGroupId)!;
  return {
    id,
    categoryId,
    muscleGroupId: grp.id,
    muscleGroupName: grp.name,
    categoryName: cat.name,
    name,
    ownerId: null,
    isDefault: true,
    isBodyweight,
  };
};

export const DEFAULT_EXERCISES: ExerciseRecord[] = [
  // CHEST — 11
  mkEx("30000000-0000-4000-8000-000000000001", "20000000-0000-4000-8000-000000000001", "Incline Dumbbell Press"),
  mkEx("30000000-0000-4000-8000-000000000002", "20000000-0000-4000-8000-000000000001", "Incline Smith Machine Press"),
  mkEx("30000000-0000-4000-8000-000000000003", "20000000-0000-4000-8000-000000000002", "Flat Dumbbell Press"),
  mkEx("30000000-0000-4000-8000-000000000004", "20000000-0000-4000-8000-000000000002", "Flat Smith Machine Press"),
  mkEx("30000000-0000-4000-8000-000000000005", "20000000-0000-4000-8000-000000000002", "Flat Chest Press Machine"),
  mkEx("30000000-0000-4000-8000-000000000006", "20000000-0000-4000-8000-000000000002", "Flat Barbell Bench Press"),
  mkEx("30000000-0000-4000-8000-000000000007", "20000000-0000-4000-8000-000000000003", "Decline Dumbbell Press"),
  mkEx("30000000-0000-4000-8000-000000000008", "20000000-0000-4000-8000-000000000003", "Decline Smith Machine Press"),
  mkEx("30000000-0000-4000-8000-000000000009", "20000000-0000-4000-8000-000000000004", "Incline Dumbbell Fly"),
  mkEx("30000000-0000-4000-8000-000000000010", "20000000-0000-4000-8000-000000000004", "Decline Dumbbell Fly"),
  mkEx("30000000-0000-4000-8000-000000000011", "20000000-0000-4000-8000-000000000004", "Pec Deck Fly"),

  // SHOULDER — 11
  mkEx("30000000-0000-4000-8000-000000000012", "20000000-0000-4000-8000-000000000005", "Seated Overhead Dumbbell Press"),
  mkEx("30000000-0000-4000-8000-000000000013", "20000000-0000-4000-8000-000000000005", "Shoulder Press Machine"),
  mkEx("30000000-0000-4000-8000-000000000014", "20000000-0000-4000-8000-000000000005", "Overhead Smith Machine Press"),
  mkEx("30000000-0000-4000-8000-000000000015", "20000000-0000-4000-8000-000000000005", "Dumbbell Front Raise"),
  mkEx("30000000-0000-4000-8000-000000000016", "20000000-0000-4000-8000-000000000005", "Cable Front Raise"),
  mkEx("30000000-0000-4000-8000-000000000017", "20000000-0000-4000-8000-000000000006", "Standing Dumbbell Lateral Raise"),
  mkEx("30000000-0000-4000-8000-000000000018", "20000000-0000-4000-8000-000000000006", "Seated Dumbbell Lateral Raise"),
  mkEx("30000000-0000-4000-8000-000000000019", "20000000-0000-4000-8000-000000000006", "Cable Upright Row"),
  mkEx("30000000-0000-4000-8000-000000000020", "20000000-0000-4000-8000-000000000006", "Fixed Barbell Upright Row"),
  mkEx("30000000-0000-4000-8000-000000000021", "20000000-0000-4000-8000-000000000007", "Cable Face Pull"),
  mkEx("30000000-0000-4000-8000-000000000022", "20000000-0000-4000-8000-000000000007", "Reverse Pec Deck Fly"),

  // BACK — 13
  mkEx("30000000-0000-4000-8000-000000000023", "20000000-0000-4000-8000-000000000008", "Wide-Grip Lat Pulldown"),
  mkEx("30000000-0000-4000-8000-000000000024", "20000000-0000-4000-8000-000000000009", "Reverse-Grip Lat Pulldown"),
  mkEx("30000000-0000-4000-8000-000000000025", "20000000-0000-4000-8000-000000000009", "Lever Lat Pulldown (Plate-Loaded Machine)"),
  mkEx("30000000-0000-4000-8000-000000000026", "20000000-0000-4000-8000-000000000010", "Wide-Grip Seated Cable Row"),
  mkEx("30000000-0000-4000-8000-000000000027", "20000000-0000-4000-8000-000000000010", "Wide-Grip T-Bar Row"),
  mkEx("30000000-0000-4000-8000-000000000028", "20000000-0000-4000-8000-000000000010", "Wide-Grip Bent-Over Barbell Row"),
  mkEx("30000000-0000-4000-8000-000000000029", "20000000-0000-4000-8000-000000000011", "Close-Grip Seated Cable Row"),
  mkEx("30000000-0000-4000-8000-000000000030", "20000000-0000-4000-8000-000000000011", "Close-Grip T-Bar Row"),
  mkEx("30000000-0000-4000-8000-000000000031", "20000000-0000-4000-8000-000000000011", "Close-Grip Bent-Over Barbell Row"),
  mkEx("30000000-0000-4000-8000-000000000032", "20000000-0000-4000-8000-000000000012", "Dumbbell Shrugs"),
  mkEx("30000000-0000-4000-8000-000000000033", "20000000-0000-4000-8000-000000000012", "Barbell Shrugs"),
  mkEx("30000000-0000-4000-8000-000000000034", "20000000-0000-4000-8000-000000000013", "Back Extension (Hyperextension)", true),
  mkEx("30000000-0000-4000-8000-000000000035", "20000000-0000-4000-8000-000000000013", "Conventional Barbell Deadlift"),

  // BICEPS — 6
  mkEx("30000000-0000-4000-8000-000000000036", "20000000-0000-4000-8000-000000000014", "Preacher Curl"),
  mkEx("30000000-0000-4000-8000-000000000037", "20000000-0000-4000-8000-000000000015", "Incline Dumbbell Curl"),
  mkEx("30000000-0000-4000-8000-000000000038", "20000000-0000-4000-8000-000000000016", "Standing Fixed Barbell Curl"),
  mkEx("30000000-0000-4000-8000-000000000039", "20000000-0000-4000-8000-000000000016", "Cable Biceps Curl – 21s"),
  mkEx("30000000-0000-4000-8000-000000000040", "20000000-0000-4000-8000-000000000017", "Dumbbell Hammer Curl"),
  mkEx("30000000-0000-4000-8000-000000000041", "20000000-0000-4000-8000-000000000017", "Reverse-Grip Cable Curl"),

  // LEGS — 13
  mkEx("30000000-0000-4000-8000-000000000042", "20000000-0000-4000-8000-000000000018", "Wide-Stance Leg Press"),
  mkEx("30000000-0000-4000-8000-000000000043", "20000000-0000-4000-8000-000000000018", "Dumbbell Sumo Squat"),
  mkEx("30000000-0000-4000-8000-000000000044", "20000000-0000-4000-8000-000000000019", "Narrow-Stance Leg Press"),
  mkEx("30000000-0000-4000-8000-000000000045", "20000000-0000-4000-8000-000000000019", "Narrow-Stance Dumbbell Squat"),
  mkEx("30000000-0000-4000-8000-000000000046", "20000000-0000-4000-8000-000000000020", "Leg Press"),
  mkEx("30000000-0000-4000-8000-000000000047", "20000000-0000-4000-8000-000000000020", "Barbell Back Squat"),
  mkEx("30000000-0000-4000-8000-000000000048", "20000000-0000-4000-8000-000000000021", "Leg Extension"),
  mkEx("30000000-0000-4000-8000-000000000049", "20000000-0000-4000-8000-000000000022", "Lying Leg Curl"),
  mkEx("30000000-0000-4000-8000-000000000050", "20000000-0000-4000-8000-000000000022", "Romanian Deadlift (RDL)"),
  mkEx("30000000-0000-4000-8000-000000000051", "20000000-0000-4000-8000-000000000022", "Stiff-Leg Deadlift (SLDL)"),
  mkEx("30000000-0000-4000-8000-000000000052", "20000000-0000-4000-8000-000000000023", "Lunges", true),
  mkEx("30000000-0000-4000-8000-000000000053", "20000000-0000-4000-8000-000000000023", "Bulgarian Split Squat", true),
  mkEx("30000000-0000-4000-8000-000000000054", "20000000-0000-4000-8000-000000000024", "Standing Calf Raise"),

  // TRICEPS — 6
  mkEx("30000000-0000-4000-8000-000000000055", "20000000-0000-4000-8000-000000000025", "Overhead Dumbbell Triceps Extension"),
  mkEx("30000000-0000-4000-8000-000000000056", "20000000-0000-4000-8000-000000000025", "Overhead Cable Triceps Extension"),
  mkEx("30000000-0000-4000-8000-000000000057", "20000000-0000-4000-8000-000000000026", "Cable Triceps Pushdown"),
  mkEx("30000000-0000-4000-8000-000000000058", "20000000-0000-4000-8000-000000000027", "Reverse-Grip Cable Triceps Pushdown"),
  mkEx("30000000-0000-4000-8000-000000000059", "20000000-0000-4000-8000-000000000028", "Machine Triceps Dip"),
  mkEx("30000000-0000-4000-8000-000000000060", "20000000-0000-4000-8000-000000000028", "Bodyweight Parallel Bar Dip", true),
];

export const CABLE_21S_ID = "30000000-0000-4000-8000-000000000039";

/**
 * Fixed internal planned repetition rules (Section 11):
 * - 3 sets: [15, 12, 10]
 * - 4 sets: [16, 14, 12, 10]
 * - Special case: Cable Biceps Curl – 21s uses 21 planned repetitions per set
 */
export function getPlannedRepsForSet(
  setCount: SetCountOption,
  setNumber: number,
  exerciseName: string,
  exerciseId?: string | null
): number {
  const is21s =
    exerciseId === CABLE_21S_ID ||
    exerciseName.toLowerCase().includes("21s") ||
    exerciseName === "Cable Biceps Curl – 21s";
  if (is21s) return 21;

  const schedule = setCount === 4 ? [16, 14, 12, 10] : [15, 12, 10];
  return schedule[setNumber - 1] ?? schedule[schedule.length - 1];
}

export function buildPlannedSets(
  setCount: SetCountOption,
  exerciseName: string,
  exerciseId?: string | null,
  existingSets: WorkoutSetRecord[] = []
): WorkoutSetRecord[] {
  const now = new Date().toISOString();
  const sets: WorkoutSetRecord[] = [];
  for (let i = 1; i <= setCount; i++) {
    const existing = existingSets.find((s) => s.setNumber === i);
    sets.push({
      id: existing?.id ?? generateUuid(),
      setNumber: i,
      weightKg: existing ? existing.weightKg : null,
      plannedReps: getPlannedRepsForSet(setCount, i, exerciseName, exerciseId),
      isCompleted: existing ? existing.isCompleted : false,
      completedAt: existing ? existing.completedAt : null,
      updatedAt: existing ? existing.updatedAt : now,
    });
  }
  return sets;
}

export function getCategoriesForMuscle(muscleName: MuscleGroupName): MuscleCategoryRecord[] {
  const group = MUSCLE_GROUP_BY_NAME[muscleName];
  if (!group) return [];
  return MUSCLE_CATEGORIES.filter((c) => c.muscleGroupId === group.id).sort(
    (a, b) => a.displayOrder - b.displayOrder
  );
}
