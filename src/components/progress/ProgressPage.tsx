import React, { useMemo, useState } from "react";
import { Award, Calendar, Flame, TrendingUp, Trophy } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "@/context/AppContext";
import {
  MUSCLE_GROUP_NAMES,
  getCategoriesForMuscle,
} from "@/data/exerciseLibrary";
import {
  TimeRangeKey,
  computeDashboardStats,
  computeExerciseProgress,
  computeMuscleTrainingFrequency,
  computePersonalWeightRecords,
} from "@/services/analyticsService";
import { formatReadableDate, formatShortDate, toLocalDateString } from "@/lib/dateUtils";
import { MuscleGroupName } from "@/types/domain";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";

const TIME_RANGES: Array<{ key: TimeRangeKey; label: string }> = [
  { key: "1M", label: "1 Month" },
  { key: "3M", label: "3 Months" },
  { key: "6M", label: "6 Months" },
  { key: "1Y", label: "1 Year" },
  { key: "ALL", label: "All Time" },
];

export const ProgressPage: React.FC = () => {
  const { sessions, activePlan, allExercises } = useApp();
  const todayStr = toLocalDateString();

  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroupName>("Chest");
  const categories = useMemo(
    () => getCategoriesForMuscle(selectedMuscle),
    [selectedMuscle]
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    () => getCategoriesForMuscle("Chest")[0]?.id || ""
  );

  const effectiveCategoryId = useMemo(() => {
    if (categories.some((c) => c.id === selectedCategoryId)) return selectedCategoryId;
    return categories[0]?.id || "";
  }, [categories, selectedCategoryId]);

  const exercisesInCategory = useMemo(
    () => allExercises.filter((ex) => ex.categoryId === effectiveCategoryId),
    [allExercises, effectiveCategoryId]
  );

  const [selectedExerciseId, setSelectedExerciseId] = useState<string>("");
  const effectiveExercise = useMemo(() => {
    return (
      exercisesInCategory.find((ex) => ex.id === selectedExerciseId) ??
      exercisesInCategory[0]
    );
  }, [exercisesInCategory, selectedExerciseId]);

  const [timeRange, setTimeRange] = useState<TimeRangeKey>("3M");

  const summaryStats = useMemo(
    () => computeDashboardStats(sessions, activePlan, todayStr),
    [sessions, activePlan, todayStr]
  );

  const exerciseAnalytics = useMemo(() => {
    if (!effectiveExercise) return null;
    return computeExerciseProgress(sessions, effectiveExercise, timeRange, todayStr);
  }, [sessions, effectiveExercise, timeRange, todayStr]);

  const muscleFrequency = useMemo(
    () => computeMuscleTrainingFrequency(sessions, timeRange, todayStr),
    [sessions, timeRange, todayStr]
  );

  const personalRecords = useMemo(
    () => computePersonalWeightRecords(sessions, allExercises),
    [sessions, allExercises]
  );

  const percentageLabel = useMemo(() => {
    if (!exerciseAnalytics || exerciseAnalytics.percentageImprovement === null) {
      return "N/A";
    }
    const v = exerciseAnalytics.percentageImprovement;
    return `${v > 0 ? "+" : ""}${v}%`;
  }, [exerciseAnalytics]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#F1F5F9]">
          Strength Progress & Analytics
        </h1>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Independent progression analytics per exercise variation calculated exclusively from
          completed sets.
        </p>
      </div>

      {/* Overall Summary KPIs */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        <div className="glass-card rounded-2xl p-4 space-y-1">
          <span className="text-xs text-[#94A3B8]">Total Workouts</span>
          <p className="text-2xl font-bold text-[#F1F5F9]">
            <AnimatedNumber value={summaryStats.totalCompletedWorkouts} />
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4 space-y-1">
          <span className="text-xs text-[#94A3B8]">Completed Sets</span>
          <p className="text-2xl font-bold text-[#F1F5F9]">
            <AnimatedNumber value={summaryStats.totalCompletedSets} />
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4 space-y-1">
          <span className="text-xs text-[#94A3B8]">Exercises Performed</span>
          <p className="text-2xl font-bold text-[#F1F5F9]">
            <AnimatedNumber value={summaryStats.totalExercisesPerformed} />
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4 space-y-1">
          <span className="text-xs text-[#94A3B8] inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 text-[#34D399]" /> Monthly Days
          </span>
          <p className="text-2xl font-bold text-[#34D399]">
            <AnimatedNumber value={summaryStats.monthlyAttendanceDays} />
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4 space-y-1">
          <span className="text-xs text-[#94A3B8] inline-flex items-center gap-1">
            <Flame className="h-3.5 w-3.5 text-[#818CF8]" /> Streak
          </span>
          <p className="text-2xl font-bold text-[#818CF8]">
            <AnimatedNumber value={summaryStats.currentStreak} suffix="d" />
          </p>
        </div>
      </div>

      {/* Exercise-Specific Analytics Card */}
      <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-4 border-b border-[#252A38] pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#818CF8]" />
              <h2 className="text-base font-bold text-[#F1F5F9]">
                Exercise-Specific Weight Progression
              </h2>
            </div>

            <div className="flex flex-wrap gap-1 rounded-xl border border-[#252A38] bg-[#090B12] p-1">
              {TIME_RANGES.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setTimeRange(r.key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    timeRange === r.key
                      ? "bg-brand-gradient text-[#090B12]"
                      : "text-[#94A3B8] hover:text-[#F1F5F9]"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#94A3B8]">Muscle Group</label>
              <select
                aria-label="Filter by muscle group"
                value={selectedMuscle}
                onChange={(e) => {
                  const nextMuscle = e.target.value as MuscleGroupName;
                  setSelectedMuscle(nextMuscle);
                  const firstCat = getCategoriesForMuscle(nextMuscle)[0]?.id || "";
                  setSelectedCategoryId(firstCat);
                  setSelectedExerciseId("");
                }}
                className="min-h-[42px] w-full rounded-xl border border-[#252A38] bg-[#090B12] px-3 text-sm text-[#F1F5F9] focus:border-[#818CF8] focus:outline-none"
              >
                {MUSCLE_GROUP_NAMES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#94A3B8]">Target Category</label>
              <select
                aria-label="Filter by target category"
                value={effectiveCategoryId}
                onChange={(e) => {
                  setSelectedCategoryId(e.target.value);
                  setSelectedExerciseId("");
                }}
                className="min-h-[42px] w-full rounded-xl border border-[#252A38] bg-[#090B12] px-3 text-sm text-[#F1F5F9] focus:border-[#818CF8] focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#94A3B8]">
                Exercise Variation
              </label>
              <select
                aria-label="Select exact exercise variation"
                value={effectiveExercise?.id || ""}
                onChange={(e) => setSelectedExerciseId(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#252A38] bg-[#090B12] px-3 text-sm text-[#F1F5F9] focus:border-[#818CF8] focus:outline-none"
              >
                {exercisesInCategory.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Metrics for Selected Exercise */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-3.5">
            <p className="text-[11px] text-[#94A3B8]">Starting Max</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#F1F5F9]">
              {exerciseAnalytics?.startingMaxWeight !== null &&
              exerciseAnalytics?.startingMaxWeight !== undefined
                ? `${exerciseAnalytics.startingMaxWeight} kg`
                : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-3.5">
            <p className="text-[11px] text-[#94A3B8]">Latest Max</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#F1F5F9]">
              {exerciseAnalytics?.latestMaxWeight !== null &&
              exerciseAnalytics?.latestMaxWeight !== undefined
                ? `${exerciseAnalytics.latestMaxWeight} kg`
                : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-3.5">
            <p className="text-[11px] text-[#94A3B8]">Highest Recorded</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#818CF8]">
              {exerciseAnalytics?.highestWeight !== null &&
              exerciseAnalytics?.highestWeight !== undefined
                ? `${exerciseAnalytics.highestWeight} kg`
                : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-3.5">
            <p className="text-[11px] text-[#94A3B8]">Improvement</p>
            <p
              className={`mt-1 font-mono text-lg font-bold ${
                (exerciseAnalytics?.absoluteImprovement ?? 0) >= 0
                  ? "text-[#34D399]"
                  : "text-red-400"
              }`}
            >
              {exerciseAnalytics?.absoluteImprovement !== null &&
              exerciseAnalytics?.absoluteImprovement !== undefined
                ? `${exerciseAnalytics.absoluteImprovement > 0 ? "+" : ""}${exerciseAnalytics.absoluteImprovement} kg`
                : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-3.5">
            <p className="text-[11px] text-[#94A3B8]">% Improvement</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#A78BFA]">
              {percentageLabel}
            </p>
          </div>
          <div className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-3.5">
            <p className="text-[11px] text-[#94A3B8]">Sessions</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#F1F5F9]">
              {exerciseAnalytics?.totalSessionsInRange ?? 0}
            </p>
          </div>
        </div>

        {/* Interactive Line Chart */}
        {exerciseAnalytics && exerciseAnalytics.points.length > 0 ? (
          <div className="h-72 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={exerciseAnalytics.points}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid stroke="#252A38" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDate}
                  tick={{ fill: "#94A3B8", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#94A3B8", fontSize: 12 }}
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
                  labelFormatter={(label) => formatReadableDate(String(label))}
                  formatter={(value: number) => [`${value} kg`, "Highest Completed Set"]}
                />
                <Line
                  type="monotone"
                  dataKey="maxWeightKg"
                  stroke="#818CF8"
                  strokeWidth={3}
                  dot={{ r: 4, fill: "#A78BFA", stroke: "#090B12", strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: "#34D399" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#252A38] bg-[#090B12]/50 py-14 text-center space-y-2">
            <Award className="mx-auto h-8 w-8 text-[#64748B]" />
            <p className="text-sm font-semibold text-[#F1F5F9]">
              No progression records for {effectiveExercise?.name}
            </p>
            <p className="text-xs text-[#94A3B8]">
              Complete sets for this variation to generate its independent weight timeline.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Analytics: Muscle Frequency + Personal Records */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-[#F1F5F9]">
            Muscle-Wise Training Frequency
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={muscleFrequency}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid stroke="#252A38" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="muscle"
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#141824",
                    border: "1px solid #252A38",
                    borderRadius: "12px",
                    fontSize: "12px",
                    color: "#F1F5F9",
                  }}
                />
                <Bar
                  dataKey="completedSets"
                  name="Completed Sets"
                  fill="#818CF8"
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#A78BFA]" />
            <h2 className="text-base font-bold text-[#F1F5F9]">
              Personal Weight Records
            </h2>
          </div>

          {personalRecords.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#252A38] bg-[#090B12]/50 py-14 text-center text-xs text-[#94A3B8]">
              Complete workouts to unlock genuine exercise-by-exercise personal records.
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-[#252A38]/70 pr-1">
              {personalRecords.map((pr) => (
                <div
                  key={pr.exerciseId}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#F1F5F9]">{pr.exerciseName}</p>
                    <p className="text-[11px] text-[#94A3B8]">
                      {pr.muscleGroup} • {pr.category} • {formatShortDate(pr.achievedDate)}
                    </p>
                  </div>
                  <span className="rounded-lg border border-[#34D399]/35 bg-[#34D399]/10 px-2.5 py-1 font-mono font-bold text-[#34D399]">
                    {pr.hasNumericWeight ? `${pr.bestWeightKg} kg` : "Bodyweight"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
