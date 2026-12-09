import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Dumbbell,
  ListChecks,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { useMobileKeyboardOpen } from "@/lib/useMobileKeyboardOpen";
import { sortSelectedExercisesByMuscleSequence } from "@/lib/workoutHelpers";
import {
  DAYS_OF_WEEK,
  getLocalDayOfWeek,
  toLocalDateString,
} from "@/lib/dateUtils";
import {
  MUSCLE_GROUP_NAMES,
  getCategoriesForMuscle,
} from "@/data/exerciseLibrary";
import { getPreviousPerformanceForExercise } from "@/services/analyticsService";
import { DayOfWeek, ExerciseRecord, MuscleGroupName } from "@/types/domain";

export const DailyExerciseSelector: React.FC = () => {
  const {
    activePlan,
    allExercises,
    sessions,
    addCustomExercise,
    startWorkoutSession,
    setActiveTab,
  } = useApp();

  const todayLocal = toLocalDateString();
  const todayDow = getLocalDayOfWeek(todayLocal);

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(todayDow);
  const [customMusclesOverride, setCustomMusclesOverride] = useState<
    MuscleGroupName[] | null
  >(null);

  const scheduledDayConfig = activePlan?.days[selectedDay];
  const scheduledMuscles: MuscleGroupName[] = useMemo(() => {
    if (customMusclesOverride && customMusclesOverride.length > 0) {
      return customMusclesOverride;
    }
    if (scheduledDayConfig && !scheduledDayConfig.isRestDay && scheduledDayConfig.muscles.length > 0) {
      return scheduledDayConfig.muscles;
    }
    return [];
  }, [customMusclesOverride, scheduledDayConfig]);

  // Selection state (fresh every workout day — no forced previous assignments)
  const [selectedExercises, setSelectedExercises] = useState<ExerciseRecord[]>([]);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState("");

  // Custom exercise inline form
  const [addingCustomForCategoryId, setAddingCustomForCategoryId] = useState<string | null>(null);
  const [customExName, setCustomExName] = useState("");
  const [customExBodyweight, setCustomExBodyweight] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const isKeyboardOpen = useMobileKeyboardOpen();

  const orderedSelected = useMemo(
    () => sortSelectedExercisesByMuscleSequence(selectedExercises, scheduledMuscles),
    [selectedExercises, scheduledMuscles]
  );

  const selectedIdSet = useMemo(
    () => new Set(selectedExercises.map((e) => e.id)),
    [selectedExercises]
  );

  const toggleExerciseSelection = (exercise: ExerciseRecord) => {
    setSelectedExercises((prev) => {
      const exists = prev.some((e) => e.id === exercise.id);
      if (exists) {
        return prev.filter((e) => e.id !== exercise.id);
      }
      return [...prev, exercise];
    });
  };

  const toggleCategory = (catId: string) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [catId]: !(prev[catId] ?? true),
    }));
  };

  const moveWithinMuscleGroup = (
    muscle: MuscleGroupName,
    indexInMuscle: number,
    direction: -1 | 1
  ) => {
    const targetIdx = indexInMuscle + direction;
    const withinMuscle = orderedSelected.filter((e) => e.muscleGroupName === muscle);
    if (targetIdx < 0 || targetIdx >= withinMuscle.length) return;

    const reorderedMuscle = [...withinMuscle];
    const [moved] = reorderedMuscle.splice(indexInMuscle, 1);
    reorderedMuscle.splice(targetIdx, 0, moved);

    // Rebuild full list maintaining strict muscle sequence
    const rebuilt: ExerciseRecord[] = [];
    for (const m of scheduledMuscles) {
      if (m === muscle) {
        rebuilt.push(...reorderedMuscle);
      } else {
        rebuilt.push(...orderedSelected.filter((e) => e.muscleGroupName === m));
      }
    }
    setSelectedExercises(rebuilt);
  };

  const handleSaveCustomExercise = async (categoryId: string) => {
    if (!customExName.trim()) return;
    const created = await addCustomExercise({
      name: customExName.trim(),
      categoryId,
      isBodyweight: customExBodyweight,
    });
    setSelectedExercises((prev) => [...prev, created]);
    setCustomExName("");
    setCustomExBodyweight(false);
    setAddingCustomForCategoryId(null);
  };

  const handleBeginWorkout = async () => {
    if (orderedSelected.length === 0 || isStarting) return;
    setIsStarting(true);
    try {
      await startWorkoutSession({
        selectedExercises: orderedSelected,
        workoutDate: todayLocal,
        dayOfWeek: selectedDay,
        planId: activePlan?.id ?? null,
        planNameSnapshot: activePlan?.name,
      });
    } finally {
      setIsStarting(false);
    }
  };

  const toggleManualMuscle = (m: MuscleGroupName) => {
    const base = customMusclesOverride ?? [];
    if (base.includes(m)) {
      const next = base.filter((item) => item !== m);
      setCustomMusclesOverride(next.length > 0 ? next : null);
      setSelectedExercises((prev) => prev.filter((ex) => ex.muscleGroupName !== m));
    } else {
      setCustomMusclesOverride([...base, m]);
    }
  };

  return (
    <div
      className={`space-y-6 ${
        orderedSelected.length > 0 ? "pb-28 lg:pb-8" : "pb-8"
      }`}
    >
      {/* Header */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#818CF8]">
              Daily Exercise Selection
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#F1F5F9]">
              Build Today&apos;s Session
            </h1>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Select variations by target category based on equipment availability. Muscle
              groups stay cleanly separated in sequential order.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Select schedule day"
              value={selectedDay}
              onChange={(e) => {
                setSelectedDay(e.target.value as DayOfWeek);
                setCustomMusclesOverride(null);
                setSelectedExercises([]);
              }}
              className="min-h-[42px] rounded-xl border border-[#252A38] bg-[#090B12] px-3 text-sm font-medium text-[#F1F5F9] focus:border-[#818CF8] focus:outline-none"
            >
              {DAYS_OF_WEEK.map((d) => (
                <option key={d} value={d}>
                  {d} {d === todayDow ? "(Today)" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Scheduled Muscle Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#252A38] bg-[#090B12]/70 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#94A3B8]">Sequence:</span>
            {scheduledMuscles.length > 0 ? (
              scheduledMuscles.map((muscle, idx) => (
                <React.Fragment key={muscle}>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#818CF8]/40 bg-[#818CF8]/15 px-2.5 py-1 text-xs font-semibold text-[#F1F5F9]">
                    <span className="text-[#818CF8]">{idx + 1}.</span>
                    {muscle}
                  </span>
                  {idx < scheduledMuscles.length - 1 && (
                    <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" />
                  )}
                </React.Fragment>
              ))
            ) : (
              <span className="text-xs font-medium text-[#A78BFA]">
                Scheduled Rest Day — pick muscles below if training today
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("plan")}
            className="text-xs font-medium text-[#818CF8] hover:text-[#A78BFA]"
          >
            Edit Split Schedule
          </button>
        </div>

        {/* Rest Day Override / Quick Custom Muscle Selector */}
        {scheduledMuscles.length === 0 && (
          <div className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-4 space-y-3">
            <p className="text-xs font-medium text-[#94A3B8]">
              Select one or more muscle groups to train today in sequence:
            </p>
            <div className="flex flex-wrap gap-2">
              {MUSCLE_GROUP_NAMES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleManualMuscle(m)}
                  className="min-h-[40px] rounded-xl border border-[#252A38] bg-[#141824] px-3.5 text-xs font-semibold text-[#F1F5F9] transition hover:border-[#818CF8]"
                >
                  + {m}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Search Input */}
        {scheduledMuscles.length > 0 && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search exercise variations across today's categories..."
              className="min-h-[44px] w-full rounded-xl border border-[#252A38] bg-[#090B12] pl-10 pr-4 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:border-[#818CF8] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Main Split Grid: Category Picker (Left) + Selected Queue (Right) */}
      {scheduledMuscles.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Categories & Variations */}
          <div className="lg:col-span-7 space-y-6">
            {scheduledMuscles.map((muscle, muscleIdx) => {
              const categories = getCategoriesForMuscle(muscle);
              const selectedForMuscleCount = orderedSelected.filter(
                (e) => e.muscleGroupName === muscle
              ).length;

              return (
                <div
                  key={muscle}
                  className="rounded-2xl border border-[#252A38] bg-[#141824] overflow-hidden"
                >
                  <div className="flex items-center justify-between border-b border-[#252A38] bg-[#0E121D] px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-gradient text-xs font-bold text-[#090B12]">
                        {muscleIdx + 1}
                      </span>
                      <h2 className="text-base font-bold text-[#F1F5F9]">{muscle}</h2>
                    </div>
                    <span className="text-xs font-medium text-[#94A3B8]">
                      {selectedForMuscleCount} selected
                    </span>
                  </div>

                  <div className="divide-y divide-[#252A38]">
                    {categories.map((cat) => {
                      const exercisesInCat = allExercises.filter(
                        (ex) =>
                          ex.categoryId === cat.id &&
                          (!searchQuery.trim() ||
                            ex.name
                              .toLowerCase()
                              .includes(searchQuery.trim().toLowerCase()))
                      );

                      if (searchQuery.trim() && exercisesInCat.length === 0) {
                        return null;
                      }

                      const isExpanded = expandedCategories[cat.id] ?? true;
                      const catSelectedCount = exercisesInCat.filter((ex) =>
                        selectedIdSet.has(ex.id)
                      ).length;

                      return (
                        <div key={cat.id} className="p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleCategory(cat.id)}
                              className="flex flex-1 items-center gap-2 text-left"
                            >
                              <ChevronDown
                                className={`h-4 w-4 text-[#94A3B8] transition-transform ${
                                  isExpanded ? "rotate-0" : "-rotate-90"
                                }`}
                              />
                              <span className="text-sm font-semibold text-[#F1F5F9]">
                                {cat.name}
                              </span>
                              {catSelectedCount > 0 ? (
                                <span className="rounded-full bg-[#34D399]/15 px-2 py-0.5 text-[11px] font-semibold text-[#34D399]">
                                  {catSelectedCount}
                                </span>
                              ) : (
                                <span className="text-[11px] text-[#64748B]">
                                  Optional — skip or pick multiple
                                </span>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setAddingCustomForCategoryId(
                                  addingCustomForCategoryId === cat.id ? null : cat.id
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#252A38] bg-[#090B12] px-2.5 py-1 text-[11px] font-medium text-[#818CF8] hover:border-[#818CF8]/40"
                            >
                              <Plus className="h-3 w-3" />
                              Custom
                            </button>
                          </div>

                          <AnimatePresence initial={false}>
                            {addingCustomForCategoryId === cat.id && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                className="overflow-hidden"
                              >
                                <div className="rounded-xl border border-[#818CF8]/35 bg-[#090B12] p-3 space-y-2.5">
                                  <input
                                    type="text"
                                    value={customExName}
                                    onChange={(e) => setCustomExName(e.target.value)}
                                    placeholder={`New ${cat.name} variation name...`}
                                    className="min-h-[40px] w-full rounded-lg border border-[#252A38] bg-[#141824] px-3 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-[#818CF8] focus:outline-none"
                                  />
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="inline-flex items-center gap-2 text-xs text-[#94A3B8]">
                                      <input
                                        type="checkbox"
                                        checked={customExBodyweight}
                                        onChange={(e) =>
                                          setCustomExBodyweight(e.target.checked)
                                        }
                                        className="rounded border-[#252A38] bg-[#141824]"
                                      />
                                      Bodyweight exercise (optional extra weight)
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => handleSaveCustomExercise(cat.id)}
                                      disabled={!customExName.trim()}
                                      className="rounded-lg bg-brand-gradient px-3 py-1.5 text-xs font-semibold text-[#090B12] disabled:opacity-40"
                                    >
                                      Add & Select
                                    </button>
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>

                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.18 }}
                                className="grid gap-2 sm:grid-cols-2 overflow-hidden"
                              >
                                {exercisesInCat.map((ex) => {
                                  const isSelected = selectedIdSet.has(ex.id);
                                  const prevPerf = getPreviousPerformanceForExercise(
                                    sessions,
                                    ex.id,
                                    ex.name
                                  );
                                  const prevMax = prevPerf
                                    ? Math.max(
                                        ...prevPerf.setWeights.map((s) => s.weightKg ?? 0)
                                      )
                                    : null;

                                  return (
                                    <button
                                      key={ex.id}
                                      type="button"
                                      onClick={() => toggleExerciseSelection(ex)}
                                      className={`flex min-h-[52px] items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                                        isSelected
                                          ? "border-[#818CF8] bg-brand-gradient-soft text-[#F1F5F9]"
                                          : "border-[#252A38] bg-[#090B12] text-[#F1F5F9] hover:border-[#3B4258]"
                                      }`}
                                    >
                                      <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium leading-snug">
                                          {ex.name}
                                        </p>
                                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#94A3B8]">
                                          {ex.isBodyweight && (
                                            <span className="text-[#A78BFA]">Bodyweight</span>
                                          )}
                                          {!ex.isDefault && (
                                            <span className="text-[#818CF8]">Custom</span>
                                          )}
                                          {prevMax !== null && (
                                            <span>Last top: {prevMax} kg</span>
                                          )}
                                        </div>
                                      </div>

                                      <div
                                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                                          isSelected
                                            ? "border-[#818CF8] bg-[#818CF8] text-[#090B12]"
                                            : "border-[#3B4258] bg-transparent"
                                        }`}
                                      >
                                        {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                                      </div>
                                    </button>
                                  );
                                })}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Panel: Ordered Selected Exercises & Begin Workout */}
          <div className="lg:col-span-5">
            <div className="glass-card rounded-2xl p-5 space-y-4 lg:sticky lg:top-6">
              <div className="flex items-center justify-between border-b border-[#252A38] pb-3.5">
                <div className="flex items-center gap-2">
                  <ListChecks className="h-5 w-5 text-[#818CF8]" />
                  <h2 className="text-base font-bold text-[#F1F5F9]">Workout Queue</h2>
                </div>
                <span className="rounded-full border border-[#818CF8]/40 bg-[#818CF8]/15 px-3 py-1 text-xs font-semibold text-[#F1F5F9]">
                  {orderedSelected.length}{" "}
                  {orderedSelected.length === 1 ? "Exercise" : "Exercises"}
                </span>
              </div>

              {orderedSelected.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#252A38] bg-[#090B12]/50 py-10 px-4 text-center space-y-2">
                  <Dumbbell className="mx-auto h-8 w-8 text-[#64748B]" />
                  <p className="text-sm font-medium text-[#F1F5F9]">
                    No exercises selected yet
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    Pick variations from the categories on the left. You can pick multiple
                    from a category or skip any category.
                  </p>
                </div>
              ) : (
                <div className="space-y-4 max-h-[55vh] overflow-y-auto pr-1">
                  {scheduledMuscles.map((muscle) => {
                    const items = orderedSelected.filter(
                      (e) => e.muscleGroupName === muscle
                    );
                    if (items.length === 0) return null;

                    return (
                      <div key={muscle} className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#A78BFA]">
                          {muscle} Block ({items.length})
                        </p>
                        {items.map((ex, idx) => (
                          <div
                            key={ex.id}
                            className="flex items-center gap-2 rounded-xl border border-[#252A38] bg-[#090B12] px-3 py-2.5"
                          >
                            <div className="flex flex-col gap-0.5">
                              <button
                                type="button"
                                onClick={() => moveWithinMuscleGroup(muscle, idx, -1)}
                                disabled={idx === 0}
                                aria-label={`Move ${ex.name} up`}
                                className="rounded p-0.5 text-[#94A3B8] hover:text-[#F1F5F9] disabled:opacity-25"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveWithinMuscleGroup(muscle, idx, 1)}
                                disabled={idx === items.length - 1}
                                aria-label={`Move ${ex.name} down`}
                                className="rounded p-0.5 text-[#94A3B8] hover:text-[#F1F5F9] disabled:opacity-25"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-[#F1F5F9]">
                                {ex.name}
                              </p>
                              <p className="text-[11px] text-[#94A3B8]">{ex.categoryName}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleExerciseSelection(ex)}
                              aria-label={`Remove ${ex.name}`}
                              className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-red-500/10 hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={handleBeginWorkout}
                disabled={orderedSelected.length === 0 || isStarting}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient px-5 py-3 text-sm font-bold text-[#090B12] shadow-accent-glow transition hover:opacity-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isStarting ? (
                  <>
                    <Sparkles className="h-4 w-4 animate-pulse" />
                    <span>Starting Workout...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" />
                    <span>Begin Workout ({orderedSelected.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Mobile One-Handed Floating Begin Workout Bar above Bottom Nav */}
      {orderedSelected.length > 0 && !isKeyboardOpen && (
        <div className="fixed inset-x-0 bottom-[70px] z-30 px-3 pb-safe lg:hidden">
          <div className="mx-auto flex max-w-lg items-center gap-2 rounded-2xl border border-[#818CF8]/40 bg-[#141824]/95 p-2 shadow-glass backdrop-blur-xl">
            <div className="min-w-0 flex-1 pl-2">
              <p className="truncate text-xs font-bold text-[#F1F5F9]">
                {orderedSelected.length}{" "}
                {orderedSelected.length === 1 ? "Exercise" : "Exercises"} Ready
              </p>
              <p className="truncate text-[11px] text-[#94A3B8]">
                {scheduledMuscles.join(" → ")}
              </p>
            </div>
            <button
              type="button"
              onClick={handleBeginWorkout}
              disabled={isStarting}
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-gradient px-4 text-sm font-bold text-[#090B12] shadow-accent-glow transition hover:opacity-95 active:scale-[0.98] disabled:opacity-45"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{isStarting ? "Starting..." : "Begin Workout"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
