import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, ChevronLeft, ChevronRight, Dumbbell, X } from "lucide-react";
import {
  formatReadableDate,
  getLocalMonthMatrix,
  toLocalDateString,
} from "@/lib/dateUtils";
import { getCompletedSessions } from "@/services/analyticsService";
import { WorkoutSession } from "@/types/domain";

interface AttendanceCalendarProps {
  sessions: WorkoutSession[];
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const AttendanceCalendar: React.FC<AttendanceCalendarProps> = ({ sessions }) => {
  const todayStr = toLocalDateString();
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth0, setViewMonth0] = useState(() => new Date().getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const completedSessions = useMemo(() => getCompletedSessions(sessions), [sessions]);

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, WorkoutSession[]>();
    for (const s of completedSessions) {
      const list = map.get(s.workoutDate) || [];
      list.push(s);
      map.set(s.workoutDate, list);
    }
    return map;
  }, [completedSessions]);

  const yearOptions = useMemo(() => {
    const minFromHistory = completedSessions.reduce((minY, s) => {
      const y = Number(s.workoutDate.slice(0, 4));
      return y && y < minY ? y : minY;
    }, currentYear - 2);
    const startYear = Math.min(currentYear - 2, minFromHistory);
    const years: number[] = [];
    for (let y = startYear; y <= currentYear + 1; y++) {
      years.push(y);
    }
    return years;
  }, [completedSessions, currentYear]);

  const monthMatrix = useMemo(
    () => getLocalMonthMatrix(viewYear, viewMonth0),
    [viewYear, viewMonth0]
  );

  const monthPrefix = `${viewYear}-${String(viewMonth0 + 1).padStart(2, "0")}`;
  const monthlyTrainedDays = useMemo(() => {
    let count = 0;
    for (const d of sessionsByDate.keys()) {
      if (d.startsWith(monthPrefix)) count++;
    }
    return count;
  }, [sessionsByDate, monthPrefix]);

  const goPrevMonth = () => {
    if (viewMonth0 === 0) {
      setViewMonth0(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth0((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth0 === 11) {
      setViewMonth0(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth0((m) => m + 1);
    }
  };

  const selectedDaySessions = selectedDate ? sessionsByDate.get(selectedDate) ?? [] : [];

  return (
    <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Calendar className="h-4 w-4 text-[#34D399]" />
            <h2 className="text-base font-bold text-[#F1F5F9]">Attendance Calendar</h2>
          </div>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            {monthlyTrainedDays}{" "}
            {monthlyTrainedDays === 1 ? "completed workout day" : "completed workout days"} in{" "}
            {MONTH_NAMES[viewMonth0]} {viewYear}
          </p>
        </div>

        <div className="flex w-full sm:w-auto flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Previous month"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#252A38] bg-[#090B12] text-[#94A3B8] hover:border-[#3B4258] hover:text-[#F1F5F9]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <select
            aria-label="Select month"
            value={viewMonth0}
            onChange={(e) => setViewMonth0(Number(e.target.value))}
            className="h-10 min-w-0 flex-1 sm:flex-initial rounded-xl border border-[#252A38] bg-[#090B12] px-2.5 text-sm sm:text-xs font-medium text-[#F1F5F9] focus:border-[#818CF8] focus:outline-none"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Select year"
            value={viewYear}
            onChange={(e) => setViewYear(Number(e.target.value))}
            className="h-10 min-w-[74px] rounded-xl border border-[#252A38] bg-[#090B12] px-2.5 text-sm sm:text-xs font-medium text-[#F1F5F9] focus:border-[#818CF8] focus:outline-none"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Next month"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#252A38] bg-[#090B12] text-[#94A3B8] hover:border-[#3B4258] hover:text-[#F1F5F9]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Weekday Column Titles */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center">
        {WEEKDAY_HEADERS.map((w) => (
          <div key={w} className="text-[11px] font-medium text-[#64748B]">
            {w}
          </div>
        ))}
      </div>

      {/* Calendar Date Squares (GitHub-style: green = completed workout, dark = none) */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {monthMatrix.map((cell, idx) => {
          if (!cell.dateStr || cell.dayNumber === null) {
            return <div key={`empty-${idx}`} className="aspect-square" />;
          }

          const hasWorkout = sessionsByDate.has(cell.dateStr);
          const isToday = cell.dateStr === todayStr;
          const isSelected = cell.dateStr === selectedDate;

          return (
            <button
              key={cell.dateStr}
              type="button"
              onClick={() =>
                setSelectedDate((prev) => (prev === cell.dateStr ? null : cell.dateStr))
              }
              aria-label={`${cell.dateStr} ${hasWorkout ? "Completed workout" : "No workout"}`}
              className={`aspect-square flex items-center justify-center rounded-lg border text-xs font-semibold tabular-nums transition-colors duration-200 ${
                hasWorkout
                  ? "border-[#34D399]/60 bg-[#34D399] text-[#090B12] shadow-emerald-glow hover:bg-[#34D399]/90"
                  : "border-[#252A38] bg-[#090B12] text-[#94A3B8] hover:border-[#3B4258] hover:text-[#F1F5F9]"
              } ${
                isSelected
                  ? "ring-2 ring-[#818CF8] ring-offset-2 ring-offset-[#141824]"
                  : isToday && !hasWorkout
                    ? "border-[#818CF8]/70 text-[#F1F5F9]"
                    : ""
              }`}
            >
              {cell.dayNumber}
            </button>
          );
        })}
      </div>

      {/* Minimal Legend */}
      <div className="flex items-center justify-between text-[11px] text-[#94A3B8] pt-1">
        <span>Click any date to inspect session records</span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-[#252A38] bg-[#090B12]" />
            Rest / None
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#34D399]" />
            Completed
          </span>
        </div>
      </div>

      {/* Selected Date Detail Drawer */}
      <AnimatePresence>
        {selectedDate && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="rounded-xl border border-[#252A38] bg-[#090B12]/90 p-4 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#252A38] pb-2.5">
              <div>
                <p className="text-sm font-bold text-[#F1F5F9]">
                  {formatReadableDate(selectedDate)}
                </p>
                <p className="text-xs text-[#94A3B8] font-mono">{selectedDate}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                aria-label="Close day workout details"
                className="rounded-lg p-1 text-[#94A3B8] hover:text-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedDaySessions.length === 0 ? (
              <div className="py-5 text-center space-y-1.5">
                <Dumbbell className="mx-auto h-6 w-6 text-[#64748B]" />
                <p className="text-sm font-medium text-[#F1F5F9]">
                  No completed workouts on this date
                </p>
                <p className="text-xs text-[#94A3B8]">
                  Attendance turns green automatically when a valid workout session is saved.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {selectedDaySessions.map((sess, sIdx) => {
                  const completedExercises = sess.exercises.filter((ex) =>
                    ex.sets.some((s) => s.isCompleted)
                  );
                  const totalSets = completedExercises.reduce(
                    (sum, ex) => sum + ex.sets.filter((s) => s.isCompleted).length,
                    0
                  );
                  const muscles = Array.from(
                    new Set(completedExercises.map((e) => e.muscleNameSnapshot))
                  );

                  return (
                    <div
                      key={sess.id}
                      className="rounded-xl border border-[#252A38] bg-[#141824] p-3.5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-[#34D399]">
                            Session #{sIdx + 1}
                          </span>
                          <span className="text-[#64748B]">•</span>
                          <span className="text-xs font-medium text-[#F1F5F9]">
                            {muscles.join(" + ")}
                          </span>
                        </div>
                        <span className="text-xs text-[#94A3B8]">
                          {completedExercises.length} exercises • {totalSets} sets
                        </span>
                      </div>

                      <div className="space-y-2">
                        {completedExercises.map((ex) => {
                          const doneSets = ex.sets
                            .filter((s) => s.isCompleted)
                            .sort((a, b) => a.setNumber - b.setNumber);
                          return (
                            <div
                              key={ex.id}
                              className="rounded-lg border border-[#252A38] bg-[#090B12]/70 px-3 py-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[#F1F5F9]">
                                  {ex.exerciseNameSnapshot}
                                </span>
                                <span className="text-[11px] text-[#A78BFA]">
                                  {doneSets.length} sets
                                </span>
                              </div>
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {doneSets.map((s) => (
                                  <span
                                    key={s.id}
                                    className="rounded-md border border-[#252A38] bg-[#141824] px-2 py-0.5 font-mono text-[11px] text-[#F1F5F9]"
                                  >
                                    S{s.setNumber}:{" "}
                                    {s.weightKg === null ? "BW" : `${s.weightKg} kg`}
                                  </span>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
