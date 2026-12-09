import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarClock,
  Check,
  ChevronDown,
  Dumbbell,
  Edit3,
  Trash2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  TimeRangeKey,
  getCompletedSessions,
} from "@/services/analyticsService";
import { formatReadableDate, getStartDateForRange } from "@/lib/dateUtils";
import { normalizeDecimalWeightDraft } from "@/lib/workoutHelpers";
import { WorkoutSession } from "@/types/domain";
import { ConfirmModal } from "@/components/common/ConfirmModal";

const HISTORY_FILTERS: Array<{ key: TimeRangeKey; label: string }> = [
  { key: "1M", label: "Last 1 Month" },
  { key: "3M", label: "Last 3 Months" },
  { key: "6M", label: "Last 6 Months" },
  { key: "1Y", label: "Last 1 Year" },
  { key: "ALL", label: "All Time" },
];

export const HistoryPage: React.FC = () => {
  const { sessions, updateHistoricalSetWeight, deleteSession } = useApp();

  const [filterRange, setFilterRange] = useState<TimeRangeKey>("3M");
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [weightEdits, setWeightEdits] = useState<Record<string, string>>({});
  const [sessionToDelete, setSessionToDelete] = useState<WorkoutSession | null>(null);

  const filteredSessions = useMemo(() => {
    const completed = getCompletedSessions(sessions);
    const startDate = getStartDateForRange(filterRange);
    if (!startDate) return completed;
    return completed.filter((s) => s.workoutDate >= startDate);
  }, [sessions, filterRange]);

  const handleWeightSave = async (
    sessionId: string,
    sessionExerciseId: string,
    setId: string,
    setNumber: number,
    raw: string
  ) => {
    setWeightEdits((prev) => ({ ...prev, [setId]: raw }));
    const cleaned = raw.trim();
    if (cleaned === "") {
      await updateHistoricalSetWeight(sessionId, sessionExerciseId, setNumber, null);
      return;
    }
    const parsed = Number(cleaned);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      await updateHistoricalSetWeight(sessionId, sessionExerciseId, setNumber, parsed);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Range Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F1F5F9]">Workout History</h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Every completed session stored with historical exercise snapshots. Edit weights or
            remove incorrect entries anytime.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#252A38] bg-[#141824] p-1">
          {HISTORY_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilterRange(f.key)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
                filterRange === f.key
                  ? "bg-brand-gradient text-[#090B12]"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State */}
      {filteredSessions.length === 0 ? (
        <div className="glass-card rounded-2xl py-16 px-6 text-center space-y-3">
          <CalendarClock className="mx-auto h-10 w-10 text-[#64748B]" />
          <h2 className="text-lg font-bold text-[#F1F5F9]">No workouts found</h2>
          <p className="mx-auto max-w-md text-sm text-[#94A3B8]">
            No completed sessions exist within the selected time range. Start a workout and mark
            sets complete to record real history here.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredSessions.map((sess) => {
            const isExpanded = expandedSessionId === sess.id;
            const isEditing = editingSessionId === sess.id;

            const completedExercises = sess.exercises.filter((ex) =>
              ex.sets.some((s) => s.isCompleted)
            );
            const totalCompletedSets = completedExercises.reduce(
              (sum, ex) => sum + ex.sets.filter((s) => s.isCompleted).length,
              0
            );
            const musclesTrained = Array.from(
              new Set(completedExercises.map((e) => e.muscleNameSnapshot))
            );

            return (
              <div
                key={sess.id}
                className="glass-card rounded-2xl overflow-hidden transition hover:border-[#3B4258]"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    setExpandedSessionId((prev) => (prev === sess.id ? null : sess.id))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setExpandedSessionId((prev) => (prev === sess.id ? null : sess.id));
                    }
                  }}
                  className="flex w-full cursor-pointer flex-col gap-3 p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#34D399]/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#34D399]">
                        {sess.workoutDate}
                      </span>
                      <span className="text-sm font-bold text-[#F1F5F9]">
                        {formatReadableDate(sess.workoutDate)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#818CF8]">
                        <Dumbbell className="h-3.5 w-3.5" />
                        {musclesTrained.join(" + ")}
                      </span>
                      <span>•</span>
                      <span>
                        {completedExercises.length}{" "}
                        {completedExercises.length === 1 ? "exercise" : "exercises"}
                      </span>
                      <span>•</span>
                      <span>{totalCompletedSets} completed sets</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <ChevronDown
                      className={`h-5 w-5 text-[#94A3B8] transition-transform ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden border-t border-[#252A38] bg-[#090B12]/70 p-4 sm:p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#94A3B8]">
                          {sess.planNameSnapshot
                            ? `Plan: ${sess.planNameSnapshot}`
                            : "Recorded Exercise Details"}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingSessionId((prev) =>
                                prev === sess.id ? null : sess.id
                              )
                            }
                            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                              isEditing
                                ? "border-[#34D399] bg-[#34D399]/15 text-[#34D399]"
                                : "border-[#252A38] bg-[#141824] text-[#F1F5F9] hover:border-[#818CF8]"
                            }`}
                          >
                            {isEditing ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                <span>Done Editing</span>
                              </>
                            ) : (
                              <>
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Edit Weights</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setSessionToDelete(sess)}
                            aria-label="Delete workout record"
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#252A38] bg-[#141824] px-3 text-xs font-semibold text-red-400 hover:border-red-500/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid gap-3 md:grid-cols-2">
                        {completedExercises.map((ex) => {
                          const doneSets = ex.sets
                            .filter((s) => s.isCompleted)
                            .sort((a, b) => a.setNumber - b.setNumber);

                          return (
                            <div
                              key={ex.id}
                              className="rounded-xl border border-[#252A38] bg-[#141824] p-3.5 space-y-2.5"
                            >
                              <div>
                                <p className="text-sm font-semibold text-[#F1F5F9]">
                                  {ex.exerciseNameSnapshot}
                                </p>
                                <p className="text-[11px] text-[#A78BFA]">
                                  {ex.muscleNameSnapshot} • {ex.categoryNameSnapshot}
                                </p>
                              </div>

                              <div className="space-y-1.5">
                                {doneSets.map((s) => {
                                  const draft =
                                    weightEdits[s.id] !== undefined
                                      ? weightEdits[s.id]
                                      : s.weightKg !== null
                                        ? String(s.weightKg)
                                        : "";
                                  return (
                                    <div
                                      key={s.id}
                                      className="flex items-center justify-between rounded-lg border border-[#252A38] bg-[#090B12]/70 px-3 py-1.5 text-xs"
                                    >
                                      <span className="font-mono text-[#94A3B8]">
                                        Set {s.setNumber}
                                      </span>
                                      {isEditing ? (
                                        <div className="flex items-center gap-1.5">
                                          <input
                                            type="text"
                                            inputMode="decimal"
                                            value={draft}
                                            onChange={(e) =>
                                              handleWeightSave(
                                                sess.id,
                                                ex.id,
                                                s.id,
                                                s.setNumber,
                                                normalizeDecimalWeightDraft(
                                                  e.target.value
                                                )
                                              )
                                            }
                                            className="w-24 rounded-lg border border-[#818CF8]/45 bg-[#141824] px-2.5 py-1.5 text-right font-mono text-base sm:text-xs font-semibold text-[#F1F5F9] focus:outline-none"
                                          />
                                          <span className="text-[#94A3B8]">kg</span>
                                        </div>
                                      ) : (
                                        <span className="font-mono font-semibold text-[#F1F5F9]">
                                          {s.weightKg === null
                                            ? "Bodyweight"
                                            : `${s.weightKg} kg`}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(sessionToDelete)}
        title="Delete Workout Record?"
        description={`Deleting your session from ${sessionToDelete?.workoutDate} permanently removes it and recalculates attendance calendar dates, streaks, and strength progression graphs.`}
        confirmLabel="Delete Record"
        onCancel={() => setSessionToDelete(null)}
        onConfirm={async () => {
          if (sessionToDelete) {
            await deleteSession(sessionToDelete.id);
          }
          setSessionToDelete(null);
        }}
      />
    </div>
  );
};
