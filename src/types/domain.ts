export type MuscleGroupName =
  | "Chest"
  | "Shoulder"
  | "Back"
  | "Biceps"
  | "Legs"
  | "Triceps";

export type DayOfWeek =
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday"
  | "Sunday";

export type SplitType =
  | "Double Muscle Split"
  | "Push Pull Legs"
  | "Bro Split"
  | "Upper Lower Split"
  | "Full Body"
  | "Custom Split";

export type NavTab =
  | "overview"
  | "workout"
  | "plan"
  | "history"
  | "progress"
  | "settings";

export interface MuscleGroupRecord {
  id: string;
  name: MuscleGroupName;
  displayOrder: number;
}

export interface MuscleCategoryRecord {
  id: string;
  muscleGroupId: string;
  name: string;
  displayOrder: number;
}

export interface ExerciseRecord {
  id: string;
  categoryId: string;
  muscleGroupId: string;
  muscleGroupName: MuscleGroupName;
  categoryName: string;
  name: string;
  ownerId: string | null;
  isDefault: boolean;
  isBodyweight: boolean;
  createdAt?: string;
}

export interface WorkoutPlanDay {
  id: string;
  dayOfWeek: DayOfWeek;
  isRestDay: boolean;
  muscles: MuscleGroupName[]; // Ordered: index 0 is First Muscle, index 1 is Second Muscle, etc.
}

export interface WorkoutPlan {
  id: string;
  userId: string;
  name: string;
  splitType: SplitType;
  isActive: boolean;
  days: Record<DayOfWeek, WorkoutPlanDay>;
  createdAt: string;
  updatedAt: string;
}

export type SetCountOption = 3 | 4;

export interface WorkoutSetRecord {
  id: string;
  setNumber: number; // 1..4
  weightKg: number | null; // null until user enters weight; decimals supported
  plannedReps: number; // 15/12/10 for 3 sets; 16/14/12/10 for 4 sets; 21 for 21s
  isCompleted: boolean;
  completedAt: string | null;
  updatedAt: string;
}

export interface WorkoutSessionExercise {
  id: string;
  exerciseId: string | null;
  exerciseNameSnapshot: string;
  muscleNameSnapshot: MuscleGroupName;
  categoryNameSnapshot: string;
  isBodyweight?: boolean;
  exerciseOrder: number;
  plannedSetCount: SetCountOption;
  status: "pending" | "in_progress" | "completed" | "skipped";
  sets: WorkoutSetRecord[];
}

export interface WorkoutSession {
  id: string;
  userId: string;
  planId: string | null;
  planNameSnapshot?: string;
  dayOfWeek?: DayOfWeek;
  workoutDate: string; // Local YYYY-MM-DD
  status: "in_progress" | "completed" | "abandoned";
  startedAt: string;
  completedAt: string | null;
  updatedAt: string;
  exercises: WorkoutSessionExercise[];
}

export interface UserProfile {
  id: string;
  displayName: string;
  email?: string;
  pinnedPrExerciseIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export type SaveSyncBadgeState =
  | "saving"
  | "saved"
  | "offline"
  | "sync_pending"
  | "sync_failed"
  | "synced";

export type SyncEntityType = "profile" | "plan" | "exercise" | "session";

export interface SyncQueueItem {
  queueId: string;
  userId: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: "upsert" | "delete";
  payload: unknown;
  updatedAt: string;
  retryCount: number;
  lastError?: string;
}

export interface SyncConflictNotice {
  id: string;
  entityType: "session" | "plan";
  entityId: string;
  message: string;
  localUpdatedAt: string;
  remoteUpdatedAt: string;
}
