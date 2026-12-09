import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Award,
  CalendarCheck2,
  CheckCircle2,
  Dumbbell,
  Flame,
  Layers,
  Moon,
  Play,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "@/context/AppContext";
import {
  TimeRangeKey,
  computeDashboardStats,
  computeExerciseProgress,
  getCompletedSessions,
} from "@/services/analyticsService";
import {
  DAYS_OF_WEEK,
  addDaysToLocalDate,
  formatReadableDate,
  formatShortDate,
  getLocalDayOfWeek,
  parseLocalDateString,
  toLocalDateString,
} from "@/lib/dateUtils";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { PersonalRecordsSection } from "./PersonalRecordsSection";
import { DashboardSkeleton } from "@/components/common/Skeletons";

const TIME_RANGES: TimeRangeKey[] = ["1M", "3M", "6M", "1Y", "ALL"];

export const OverviewPage: React.FC = () => {
  const {
    isSyncingInitial,
    activePlan,
    sessions,
    activeSession,
    allExercises,
    setActiveTab,
    profile,
  } = useApp();

  const todayStr = toLocalDateString();
  const todayDow = getLocalDayOfWeek(todayStr);
  const todaySchedule = activePlan?.days[todayDow];

  const stats = useMemo(
    () => computeDashboardStats(sessions, activePlan, todayStr),
    [sessions, activePlan, todayStr]
  );

  const completedToday = useMemo(
    () =>
      getCompletedSessions(sessions).some((s) => s.workoutDate === todayStr),
    [sessions, todayStr]
  );

  // Pick initial featured exercise: one with logged history if available, else first exercise
  const defaultFeaturedId = useMemo(() => {
    const completed = getCompletedSessions(sessions);
    for (const s of completed) {
      const firstEx = s.exercises.find((e) => e.exerciseId && e.sets.some((st) => st.isCompleted));
      if (firstEx?.exerciseId) return firstEx.exerciseId;
    }
    return allExercises[0]?.id || "";
  }, [sessions, allExercises]);

  const [selectedExerciseId, setSelectedExerciseId] = useState<string>("");
  const [timeRange, setTimeRange] = useState<TimeRangeKey>("3M");

  const effectiveExercise =
    allExercises.find((e) => e.id === (selectedExerciseId || defaultFeaturedId)) ??
    allExercises[0];

  const strengthProgress = useMemo(() => {
    if (!effectiveExercise) return null;
    return computeExerciseProgress(sessions, effectiveExercise, timeRange, todayStr);
  }, [sessions, effectiveExercise, timeRange, todayStr]);

  // Compute Monday..Sunday dates for current local week
  const currentWeekDates = useMemo(() => {
    const d = parseLocalDateString(todayStr);
    const dayIdxFromMon = d.getDay() === 0 ? 6 : d.getDay() - 1;
    const mondayStr = addDaysToLocalDate(todayStr, -dayIdxFromMon);
    const completedSet = new Set(getCompletedSessions(sessions).map((s) => s.workoutDate));

    return DAYS_OF_WEEK.map((dow, i) => {
      const dateStr = addDaysToLocalDate(mondayStr, i);
      return {
        dayOfWeek: dow,
        dateStr,
        isToday: dateStr === todayStr,
        isCompleted: completedSet.has(dateStr),
        schedule: activePlan?.days[dow],
      };
    });
  }, [todayStr, sessions, activePlan]);

  if (isSyncingInitial && sessions.length === 0 && !activePlan) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-6">
      {/* Header Greeting */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#818CF8]">
            {formatReadableDate(todayStr)}
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5F9]">
            Welcome back, {profile?.displayName || "Athlete"}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab("plan")}
          className="inline-flex min-h-[40px] self-start sm:self-auto items-center gap-2 rounded-xl border border-[#252A38] bg-[#141824] px-3.5 text-xs font-semibold text-[#F1F5F9] transition hover:border-[#818CF8]/45"
        >
          <Layers className="h-3.5 w-3.5 text-[#A78BFA]" />
          <span>{activePlan?.name || "Manage Split"}</span>
        </button>
      </div>

      {/* Today's Workout Hero Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="relative overflow-hidden rounded-2xl border border-[#252A38] bg-[#141824] p-5 sm:p-7 shadow-glass"
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#818CF8]/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 left-1/3 h-40 w-40 rounded-full bg-[#A78BFA]/10 blur-2xl" />

        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-brand-gradient-soft border border-[#818CF8]/35 px-2.5 py-1 text-xs font-semibold text-[#F1F5F9]">
                {activePlan?.splitType || "Double Muscle Split"}
              </span>
              {completedToday ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#34D399]/15 px-2.5 py-1 text-xs font-semibold text-[#34D399]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Completed Today
                </span>
              ) : activeSession ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-300">
                  <Activity className="h-3.5 w-3.5" />
                  Unfinished Workout Ready
                </span>
              ) : todaySchedule?.isRestDay ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#252A38] bg-[#090B12] px-2.5 py-1 text-xs font-medium text-[#94A3B8]">
                  <Moon className="h-3.5 w-3.5 text-[#A78BFA]" />
                  Rest Day
                </span>
              ) : (
                <span className="rounded-lg border border-[#252A38] bg-[#090B12] px-2.5 py-1 text-xs font-medium text-[#94A3B8]">
                  Scheduled Today
                </span>
              )}
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[#94A3B8]">
                Today&apos;s Focus ({todayDow})
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#F1F5F9]">
                {todaySchedule?.isRestDay
                  ? "Recovery & Rest Day"
                  : todaySchedule?.muscles && todaySchedule.muscles.length > 0
                    ? todaySchedule.muscles.join(" + ")
                    : "Custom Training Day"}
              </h2>
            </div>

            <p className="text-sm text-[#94A3B8] max-w-xl">
              {activeSession
                ? `You have an in-progress session from ${activeSession.workoutDate}. Resume right where you left off.`
                : todaySchedule?.isRestDay
                  ? "Take time to recover, or start an optional session on the Workout tab."
                  : "Pick fresh exercise variations for each target category based on your gym equipment availability."}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            {activeSession ? (
              <button
                type="button"
                onClick={() => setActiveTab("workout")}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-brand-gradient px-6 py-3 text-sm font-bold text-[#090B12] shadow-accent-glow transition hover:opacity-95 active:scale-[0.98]"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume Workout</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab("workout")}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-brand-gradient px-6 py-3 text-sm font-bold text-[#090B12] shadow-accent-glow transition hover:opacity-95 active:scale-[0.98]"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start Workout</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>

      {/* Statistics Cards (5 Genuine Metrics) */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-5">
        {[
          {
            label: "Completed Workouts",
            value: stats.totalCompletedWorkouts,
            icon: Award,
            accent: "text-[#818CF8]",
          },
          {
            label: "Workout Streak",
            value: stats.currentStreak,
            suffix: "d",
            icon: Flame,
            accent: "text-[#34D399]",
          },
          {
            label: "Completed Sets",
            value: stats.totalCompletedSets,
            icon: CheckCircle2,
            accent: "text-[#A78BFA]",
          },
          {
            label: "Monthly Attendance",
            value: stats.monthlyAttendanceDays,
            suffix: "d",
            icon: CalendarCheck2,
            accent: "text-[#34D399]",
          },
          {
            label: "Exercises Performed",
            value: stats.totalExercisesPerformed,
            icon: Dumbbell,
            accent: "text-[#818CF8]",
          },
        ].map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: idx * 0.04 }}
              className="glass-card rounded-2xl p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#94A3B8]">{item.label}</span>
                <Icon className={`h-4 w-4 ${item.accent}`} />
              </div>
              <p className="text-2xl font-bold text-[#F1F5F9]">
                <AnimatedNumber value={item.value} suffix={item.suffix || ""} />
              </p>
            </motion.div>
          );
        })}
      </div>

      {/* Customizable Personal Records */}
      <PersonalRecordsSection />

      {/* Attendance Calendar & Strength Progress */}
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-6">
          <AttendanceCalendar sessions={sessions} />
        </div>

        <div className="xl:col-span-6">
          <div className="glass-card h-full rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 whitespace-nowrap">
                <TrendingUp className="h-4 w-4 text-[#818CF8]" />
                <h2 className="text-base font-bold text-[#F1F5F9]">Strength Progress</h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Select exercise for dashboard chart"
                  value={effectiveExercise?.id || ""}
                  onChange={(e) => setSelectedExerciseId(e.target.value)}
                  className="max-w-[200px] h-9 rounded-xl border border-[#252A38] bg-[#090B12] px-2.5 text-xs font-medium text-[#F1F5F9] focus:border-[#818CF8] focus:outline-none"
                >
                  {allExercises.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>

                <div className="inline-flex rounded-xl border border-[#252A38] bg-[#090B12] p-0.5">
                  {TIME_RANGES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setTimeRange(r)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                        timeRange === r
                          ? "bg-brand-gradient text-[#090B12]"
                          : "text-[#94A3B8] hover:text-[#F1F5F9]"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {strengthProgress && strengthProgress.points.length > 0 ? (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-3">
                    <p className="text-[11px] text-[#94A3B8]">Latest Top</p>
                    <p className="mt-0.5 text-lg font-bold font-mono text-[#F1F5F9]">
                      {strengthProgress.latestMaxWeight} kg
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-3">
                    <p className="text-[11px] text-[#94A3B8]">Peak</p>
                    <p className="mt-0.5 text-lg font-bold font-mono text-[#818CF8]">
                      {strengthProgress.highestWeight} kg
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-3">
                    <p className="text-[11px] text-[#94A3B8]">Change</p>
                    <p
                      className={`mt-0.5 text-lg font-bold font-mono ${
                        (strengthProgress.absoluteImprovement ?? 0) >= 0
                          ? "text-[#34D399]"
                          : "text-red-400"
                      }`}
                    >
                      {(strengthProgress.absoluteImprovement ?? 0) > 0 ? "+" : ""}
                      {strengthProgress.absoluteImprovement} kg
                    </p>
                  </div>
                </div>

                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={strengthProgress.points}
                      margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="overviewStrengthGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#818CF8" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#A78BFA" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#252A38" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="date"
                        tickFormatter={formatShortDate}
                        tick={{ fill: "#94A3B8", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: "#94A3B8", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        unit=" kg"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#141824",
                          border: "1px solid #252A38",
                          borderRadius: "12px",
                          fontSize: "12px",
                          color: "#F1F5F9",
                        }}
                        formatter={(val: number) => [`${val} kg`, "Top Set"]}
                        labelFormatter={(label) => formatReadableDate(String(label))}
                      />
                      <Area
                        type="monotone"
                        dataKey="maxWeightKg"
                        stroke="#818CF8"
                        strokeWidth={2.5}
                        fill="url(#overviewStrengthGrad)"
                        activeDot={{ r: 5, fill: "#A78BFA" }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#252A38] bg-[#090B12]/50 py-12 px-4 text-center space-y-2">
                <TrendingUp className="h-8 w-8 text-[#64748B]" />
                <p className="text-sm font-semibold text-[#F1F5F9]">
                  No recorded sets yet for {effectiveExercise?.name}
                </p>
                <p className="text-xs text-[#94A3B8] max-w-xs">
                  Complete sets with this exact variation to plot genuine weight progression over
                  time.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Weekly Overview */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#F1F5F9]">Weekly Overview</h2>
            <p className="text-xs text-[#94A3B8]">
              Active training schedule and completed sessions for this week
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className="text-xs font-semibold text-[#818CF8] hover:text-[#A78BFA]"
          >
            View All History →
          </button>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
          {currentWeekDates.map((item) => (
            <div
              key={item.dayOfWeek}
              className={`rounded-xl border p-3.5 transition ${
                item.isCompleted
                  ? "border-[#34D399]/45 bg-[#34D399]/10"
                  : item.isToday
                    ? "border-[#818CF8]/55 bg-brand-gradient-soft"
                    : "border-[#252A38] bg-[#090B12]/70"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#F1F5F9]">
                  {item.dayOfWeek.slice(0, 3)}
                </span>
                {item.isCompleted ? (
                  <CheckCircle2 className="h-4 w-4 text-[#34D399]" />
                ) : item.schedule?.isRestDay ? (
                  <Moon className="h-3.5 w-3.5 text-[#64748B]" />
                ) : null}
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-[#94A3B8]">
                {formatShortDate(item.dateStr)}
              </p>
              <p className="mt-2 text-xs font-medium text-[#F1F5F9] leading-snug">
                {item.schedule?.isRestDay
                  ? "Rest Day"
                  : item.schedule?.muscles.join(" + ") || "Open"}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
