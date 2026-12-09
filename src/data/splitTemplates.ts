import {
  DayOfWeek,
  MuscleGroupName,
  SplitType,
  WorkoutPlan,
  WorkoutPlanDay,
} from "@/types/domain";
import { DAYS_OF_WEEK } from "@/lib/dateUtils";
import { generateUuid } from "@/lib/uuid";

export interface SplitPresetMeta {
  splitType: SplitType;
  tagline: string;
  frequencyLabel: string;
  description: string;
  defaultDays: Record<DayOfWeek, { isRestDay: boolean; muscles: MuscleGroupName[] }>;
}

export const SPLIT_TEMPLATES: SplitPresetMeta[] = [
  {
    splitType: "Double Muscle Split",
    tagline: "Default 6-Day Split",
    frequencyLabel: "6 Days / Week",
    description:
      "Targets two distinct muscle groups per session in strict sequential order: Back & Biceps, Chest & Shoulder, and Legs & Triceps twice weekly.",
    defaultDays: {
      Monday: { isRestDay: false, muscles: ["Back", "Biceps"] },
      Tuesday: { isRestDay: false, muscles: ["Chest", "Shoulder"] },
      Wednesday: { isRestDay: false, muscles: ["Legs", "Triceps"] },
      Thursday: { isRestDay: false, muscles: ["Back", "Biceps"] },
      Friday: { isRestDay: false, muscles: ["Chest", "Shoulder"] },
      Saturday: { isRestDay: false, muscles: ["Legs", "Triceps"] },
      Sunday: { isRestDay: true, muscles: [] },
    },
  },
  {
    splitType: "Push Pull Legs",
    tagline: "Classic 6-Day PPL",
    frequencyLabel: "6 Days / Week",
    description:
      "Separates pushing movements (Chest, Shoulder, Triceps), pulling movements (Back, Biceps), and lower body (Legs).",
    defaultDays: {
      Monday: { isRestDay: false, muscles: ["Chest", "Shoulder", "Triceps"] },
      Tuesday: { isRestDay: false, muscles: ["Back", "Biceps"] },
      Wednesday: { isRestDay: false, muscles: ["Legs"] },
      Thursday: { isRestDay: false, muscles: ["Chest", "Shoulder", "Triceps"] },
      Friday: { isRestDay: false, muscles: ["Back", "Biceps"] },
      Saturday: { isRestDay: false, muscles: ["Legs"] },
      Sunday: { isRestDay: true, muscles: [] },
    },
  },
  {
    splitType: "Bro Split",
    tagline: "Single-Focus 5-Day",
    frequencyLabel: "5 Days / Week",
    description:
      "Dedicated high-focus training days for Chest, Back, Shoulder, Arms, and Legs with weekend recovery.",
    defaultDays: {
      Monday: { isRestDay: false, muscles: ["Chest"] },
      Tuesday: { isRestDay: false, muscles: ["Back"] },
      Wednesday: { isRestDay: false, muscles: ["Shoulder"] },
      Thursday: { isRestDay: false, muscles: ["Biceps", "Triceps"] },
      Friday: { isRestDay: false, muscles: ["Legs"] },
      Saturday: { isRestDay: true, muscles: [] },
      Sunday: { isRestDay: true, muscles: [] },
    },
  },
  {
    splitType: "Upper Lower Split",
    tagline: "Balanced 4-Day Split",
    frequencyLabel: "4 Days / Week",
    description:
      "Alternates Upper and Lower body sessions for optimal strength progression and multi-day recovery.",
    defaultDays: {
      Monday: { isRestDay: false, muscles: ["Chest", "Back", "Shoulder", "Biceps", "Triceps"] },
      Tuesday: { isRestDay: false, muscles: ["Legs"] },
      Wednesday: { isRestDay: true, muscles: [] },
      Thursday: { isRestDay: false, muscles: ["Chest", "Back", "Shoulder", "Biceps", "Triceps"] },
      Friday: { isRestDay: false, muscles: ["Legs"] },
      Saturday: { isRestDay: true, muscles: [] },
      Sunday: { isRestDay: true, muscles: [] },
    },
  },
  {
    splitType: "Full Body",
    tagline: "High-Frequency 3-Day",
    frequencyLabel: "3 Days / Week",
    description:
      "Trains major muscle groups every session with full rest days between workouts.",
    defaultDays: {
      Monday: { isRestDay: false, muscles: ["Chest", "Back", "Shoulder", "Legs"] },
      Tuesday: { isRestDay: true, muscles: [] },
      Wednesday: { isRestDay: false, muscles: ["Back", "Chest", "Legs", "Biceps", "Triceps"] },
      Thursday: { isRestDay: true, muscles: [] },
      Friday: { isRestDay: false, muscles: ["Legs", "Chest", "Shoulder", "Back"] },
      Saturday: { isRestDay: true, muscles: [] },
      Sunday: { isRestDay: true, muscles: [] },
    },
  },
  {
    splitType: "Custom Split",
    tagline: "Build From Scratch",
    frequencyLabel: "Flexible Schedule",
    description:
      "Design your own 7-day training and rest schedule with custom muscle combinations and sequence order.",
    defaultDays: {
      Monday: { isRestDay: false, muscles: ["Chest", "Triceps"] },
      Tuesday: { isRestDay: false, muscles: ["Back", "Biceps"] },
      Wednesday: { isRestDay: true, muscles: [] },
      Thursday: { isRestDay: false, muscles: ["Shoulder", "Legs"] },
      Friday: { isRestDay: true, muscles: [] },
      Saturday: { isRestDay: true, muscles: [] },
      Sunday: { isRestDay: true, muscles: [] },
    },
  },
];

export function createPlanFromSplit(
  userId: string,
  splitType: SplitType,
  customName?: string,
  isActive = false
): WorkoutPlan {
  const template =
    SPLIT_TEMPLATES.find((t) => t.splitType === splitType) ?? SPLIT_TEMPLATES[0];
  const now = new Date().toISOString();

  const days = {} as Record<DayOfWeek, WorkoutPlanDay>;
  for (const day of DAYS_OF_WEEK) {
    const def = template.defaultDays[day];
    days[day] = {
      id: generateUuid(),
      dayOfWeek: day,
      isRestDay: def.isRestDay,
      muscles: [...def.muscles],
    };
  }

  return {
    id: generateUuid(),
    userId,
    name: customName?.trim() || template.splitType,
    splitType,
    isActive,
    days,
    createdAt: now,
    updatedAt: now,
  };
}
