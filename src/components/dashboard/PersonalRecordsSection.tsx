import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { computePersonalWeightRecords } from "@/services/analyticsService";
import { formatShortDate } from "@/lib/dateUtils";

export const PersonalRecordsSection: React.FC = () => {
  const {
    sessions,
    allExercises,
    pinnedPrExerciseIds,
    togglePinnedPrExercise,
  } = useApp();

  const [isCustomizing, setIsCustomizing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Strictly only exercises that the authenticated user has previously performed
  const performedRecords = useMemo(
    () => computePersonalWeightRecords(sessions, allExercises),
    [sessions, allExercises]
  );

  const selectedRecords = useMemo(() => {
    const selectedSet = new Set(pinnedPrExerciseIds);
    return performedRecords.filter((rec) => selectedSet.has(rec.exerciseId));
  }, [performedRecords, pinnedPrExerciseIds]);

  const filteredPerformedForPicker = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return performedRecords;
    return performedRecords.filter(
      (r) =>
        r.exerciseName.toLowerCase().includes(q) ||
        r.muscleGroup.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
    );
  }, [performedRecords, searchQuery]);

  return (
    <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#A78BFA]" />
            <h2 className="text-base font-bold text-[#F1F5F9]">Personal Records</h2>
          </div>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            {performedRecords.length === 0
              ? "All-time highest weights across your performed variations"
              : `${selectedRecords.length} displayed • ${performedRecords.length} performed variations`}
          </p>
        </div>

        {performedRecords.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setIsCustomizing((prev) => !prev);
              setSearchQuery("");
            }}
            aria-expanded={isCustomizing}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition ${
              isCustomizing
                ? "border-[#818CF8] bg-brand-gradient text-[#090B12]"
                : "border-[#252A38] bg-[#090B12] text-[#F1F5F9] hover:border-[#818CF8]/45"
            }`}
          >
            {isCustomizing ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Done</span>
              </>
            ) : (
              <>
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#818CF8]" />
                <span>Customize</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Checkbox Selection Drawer (Strictly Only Previously Performed Exercises) */}
      <AnimatePresence initial={false}>
        {isCustomizing && performedRecords.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="rounded-xl border border-[#818CF8]/35 bg-[#090B12]/90 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#F1F5F9]">
                    Choose Exercises to Pin on Dashboard
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    Only exercises you have previously logged appear here. Deselecting never
                    deletes workout history.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCustomizing(false)}
                  aria-label="Close personal records customizer"
                  className="rounded-lg p-1 text-[#94A3B8] hover:text-[#F1F5F9]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {performedRecords.length > 5 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter performed exercises..."
                    className="min-h-[38px] w-full rounded-lg border border-[#252A38] bg-[#141824] pl-8 pr-3 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-[#818CF8] focus:outline-none"
                  />
                </div>
              )}

              <div className="grid max-h-64 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {filteredPerformedForPicker.map((rec) => {
                  const isChecked = pinnedPrExerciseIds.includes(rec.exerciseId);
                  return (
                    <label
                      key={rec.exerciseId}
                      className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 transition ${
                        isChecked
                          ? "border-[#818CF8]/60 bg-brand-gradient-soft"
                          : "border-[#252A38] bg-[#141824] hover:border-[#3B4258]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => togglePinnedPrExercise(rec.exerciseId)}
                          className="h-4 w-4 shrink-0 rounded border-[#3B4258] bg-[#090B12] accent-[#818CF8]"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#F1F5F9]">
                            {rec.exerciseName}
                          </p>
                          <p className="truncate text-[11px] text-[#94A3B8]">
                            {rec.muscleGroup} • {rec.category}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-[#34D399]">
                        {rec.hasNumericWeight ? `${rec.bestWeightKg} kg` : "BW"}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Selected Personal Records Grid */}
      {performedRecords.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#252A38] bg-[#090B12]/50 py-10 px-4 text-center space-y-2">
          <Trophy className="mx-auto h-7 w-7 text-[#64748B]" />
          <p className="text-sm font-semibold text-[#F1F5F9]">No exercises performed yet</p>
          <p className="mx-auto max-w-md text-xs text-[#94A3B8]">
            Complete a workout to unlock Personal Records calculated from your completed sets,
            then choose which variations appear here.
          </p>
        </div>
      ) : selectedRecords.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#252A38] bg-[#090B12]/50 py-8 px-4 text-center space-y-3">
          <p className="text-sm font-semibold text-[#F1F5F9]">
            Select exercises to pin to Personal Records
          </p>
          <p className="mx-auto max-w-md text-xs text-[#94A3B8]">
            You have {performedRecords.length} performed exercise{" "}
            {performedRecords.length === 1 ? "variation" : "variations"} available. Choose
            which ones to display on your dashboard.
          </p>
          {!isCustomizing && (
            <button
              type="button"
              onClick={() => setIsCustomizing(true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#818CF8]/45 bg-[#818CF8]/15 px-4 text-xs font-semibold text-[#F1F5F9] hover:bg-[#818CF8]/25"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#818CF8]" />
              <span>Select Exercises</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {selectedRecords.map((pr) => {
            const isRecentPr = pr.isNewInLatestSession && pr.previousBestKg !== null;
            const gainKg =
              isRecentPr && pr.previousBestKg !== null
                ? Number((pr.bestWeightKg - pr.previousBestKg).toFixed(2))
                : null;

            return (
              <motion.div
                key={`${pr.exerciseId}-${pr.bestWeightKg}`}
                initial={{ opacity: 0.75, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 360, damping: 28 }}
                className={`relative overflow-hidden rounded-xl border p-4 transition ${
                  isRecentPr
                    ? "border-[#34D399]/50 bg-[#090B12]/90 shadow-emerald-glow"
                    : "border-[#252A38] bg-[#090B12]/75 hover:border-[#3B4258]"
                }`}
              >
                {isRecentPr && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-2 inline-flex items-center gap-1 rounded-full bg-[#34D399]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#34D399]"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>
                      New PR{gainKg && gainKg > 0 ? ` (+${gainKg} kg)` : ""}
                    </span>
                  </motion.div>
                )}

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <h3 className="truncate text-sm font-bold text-[#F1F5F9]">
                      {pr.exerciseName}
                    </h3>
                    <p className="truncate text-[11px] text-[#94A3B8]">
                      {pr.muscleGroup} • {pr.category}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-lg font-bold text-[#34D399]">
                      {pr.hasNumericWeight ? `${pr.bestWeightKg} kg` : "Bodyweight"}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {formatShortDate(pr.achievedDate)}
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
