import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Layers,
  Moon,
  Plus,
  Trash2,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { DAYS_OF_WEEK } from "@/lib/dateUtils";
import { MUSCLE_GROUP_NAMES } from "@/data/exerciseLibrary";
import { SPLIT_TEMPLATES } from "@/data/splitTemplates";
import {
  DayOfWeek,
  MuscleGroupName,
  SplitType,
  WorkoutPlan,
} from "@/types/domain";
import { ConfirmModal } from "@/components/common/ConfirmModal";

export const MyPlanPage: React.FC = () => {
  const { plans, activePlan, createPlan, updatePlan, activatePlan, deletePlan } = useApp();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSplit, setNewSplit] = useState<SplitType>("Push Pull Legs");
  const [createError, setCreateError] = useState<string | null>(null);

  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [draftPlan, setDraftPlan] = useState<WorkoutPlan | null>(null);
  const [planToDelete, setPlanToDelete] = useState<WorkoutPlan | null>(null);

  const openEditor = (plan: WorkoutPlan) => {
    setEditingPlanId(plan.id);
    setDraftPlan(JSON.parse(JSON.stringify(plan)) as WorkoutPlan);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError("Please enter a plan name.");
      return;
    }
    const created = await createPlan(trimmed, newSplit);
    setNewName("");
    setIsCreateOpen(false);
    openEditor(created);
  };

  const toggleDayRest = (day: DayOfWeek) => {
    if (!draftPlan) return;
    const target = draftPlan.days[day];
    setDraftPlan({
      ...draftPlan,
      days: {
        ...draftPlan.days,
        [day]: {
          ...target,
          isRestDay: !target.isRestDay,
          muscles: !target.isRestDay ? [] : target.muscles,
        },
      },
    });
  };

  const toggleDayMuscle = (day: DayOfWeek, muscle: MuscleGroupName) => {
    if (!draftPlan) return;
    const target = draftPlan.days[day];
    const exists = target.muscles.includes(muscle);
    const nextMuscles = exists
      ? target.muscles.filter((m) => m !== muscle)
      : [...target.muscles, muscle];

    setDraftPlan({
      ...draftPlan,
      days: {
        ...draftPlan.days,
        [day]: {
          ...target,
          isRestDay: false,
          muscles: nextMuscles,
        },
      },
    });
  };

  const moveMuscleOrder = (day: DayOfWeek, index: number, direction: -1 | 1) => {
    if (!draftPlan) return;
    const target = draftPlan.days[day];
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= target.muscles.length) return;
    const nextMuscles = [...target.muscles];
    const [removed] = nextMuscles.splice(index, 1);
    nextMuscles.splice(newIndex, 0, removed);

    setDraftPlan({
      ...draftPlan,
      days: {
        ...draftPlan.days,
        [day]: {
          ...target,
          muscles: nextMuscles,
        },
      },
    });
  };

  const saveDraftPlan = async () => {
    if (!draftPlan) return;
    if (!draftPlan.name.trim()) return;
    await updatePlan({
      ...draftPlan,
      name: draftPlan.name.trim(),
    });
    setEditingPlanId(null);
    setDraftPlan(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F1F5F9]">Workout Plans</h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Configure your weekly muscle schedule and muscle sequence. Daily exercise variations are
            chosen fresh when you start each workout.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateOpen((v) => !v)}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-brand-gradient px-5 py-2.5 text-sm font-semibold text-[#090B12] shadow-accent-glow transition hover:opacity-95 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>New Workout Plan</span>
        </button>
      </div>

      {/* Create Plan Panel */}
      {isCreateOpen && (
        <motion.form
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleCreateSubmit}
          className="glass-card rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F1F5F9]">Create Workout Plan</h2>
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
          </div>

          {createError && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
              {createError}
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs font-medium text-[#94A3B8]">Plan Name</label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Hypertrophy Double Muscle, 6-Day PPL"
              className="min-h-[46px] w-full rounded-xl border border-[#252A38] bg-[#090B12] px-4 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:border-[#818CF8] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-[#94A3B8]">Split Template</label>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {SPLIT_TEMPLATES.map((tpl) => {
                const selected = newSplit === tpl.splitType;
                return (
                  <button
                    key={tpl.splitType}
                    type="button"
                    onClick={() => setNewSplit(tpl.splitType)}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? "border-[#818CF8] bg-brand-gradient-soft"
                        : "border-[#252A38] bg-[#090B12] hover:border-[#3B4258]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#F1F5F9]">
                        {tpl.splitType}
                      </span>
                      <span className="text-[11px] font-medium text-[#A78BFA]">
                        {tpl.frequencyLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                      {tpl.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[46px] rounded-xl bg-brand-gradient px-6 text-sm font-semibold text-[#090B12] transition hover:opacity-95"
            >
              Create & Customize
            </button>
          </div>
        </motion.form>
      )}

      {/* Plan Editor Modal / Section */}
      {editingPlanId && draftPlan && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-2xl p-5 sm:p-6 space-y-5 border-[#818CF8]/40"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#252A38] pb-4">
            <div className="flex-1 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#818CF8]">
                Editing Plan Schedule
              </p>
              <input
                type="text"
                value={draftPlan.name}
                onChange={(e) => setDraftPlan({ ...draftPlan, name: e.target.value })}
                className="min-h-[42px] w-full max-w-md rounded-xl border border-[#252A38] bg-[#090B12] px-3.5 text-base font-semibold text-[#F1F5F9] focus:border-[#818CF8] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setEditingPlanId(null);
                  setDraftPlan(null);
                }}
                className="min-h-[42px] rounded-xl border border-[#252A38] bg-[#090B12] px-4 text-sm font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveDraftPlan}
                className="min-h-[42px] rounded-xl bg-brand-gradient px-5 text-sm font-semibold text-[#090B12] hover:opacity-95"
              >
                Save Schedule
              </button>
            </div>
          </div>

          <div className="grid gap-4">
            {DAYS_OF_WEEK.map((day) => {
              const dayCfg = draftPlan.days[day];
              return (
                <div
                  key={day}
                  className="rounded-xl border border-[#252A38] bg-[#090B12]/70 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold text-[#F1F5F9] w-24">
                        {day}
                      </span>
                      {dayCfg.isRestDay ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#141824] border border-[#252A38] px-2.5 py-1 text-xs text-[#94A3B8]">
                          <Moon className="h-3.5 w-3.5 text-[#A78BFA]" />
                          Rest Day
                        </span>
                      ) : dayCfg.muscles.length === 0 ? (
                        <span className="text-xs text-amber-400">
                          Select at least one muscle group or mark as Rest Day
                        </span>
                      ) : (
                        <span className="text-xs text-[#94A3B8]">
                          Order:{" "}
                          <span className="font-medium text-[#F1F5F9]">
                            {dayCfg.muscles.join(" → ")}
                          </span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleDayRest(day)}
                      className={`min-h-[36px] rounded-lg border px-3 text-xs font-medium transition ${
                        dayCfg.isRestDay
                          ? "border-[#A78BFA]/45 bg-[#A78BFA]/15 text-[#A78BFA]"
                          : "border-[#252A38] bg-[#141824] text-[#94A3B8] hover:text-[#F1F5F9]"
                      }`}
                    >
                      {dayCfg.isRestDay ? "Rest Day Active" : "Set Rest Day"}
                    </button>
                  </div>

                  {!dayCfg.isRestDay && (
                    <div className="space-y-3 pt-1">
                      <div className="flex flex-wrap gap-2">
                        {MUSCLE_GROUP_NAMES.map((muscle) => {
                          const active = dayCfg.muscles.includes(muscle);
                          const orderNum = dayCfg.muscles.indexOf(muscle) + 1;
                          return (
                            <button
                              key={muscle}
                              type="button"
                              onClick={() => toggleDayMuscle(day, muscle)}
                              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition ${
                                active
                                  ? "border-[#818CF8]/60 bg-[#818CF8]/15 text-[#F1F5F9]"
                                  : "border-[#252A38] bg-[#141824] text-[#94A3B8] hover:border-[#3B4258]"
                              }`}
                            >
                              {active && (
                                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#818CF8] text-[10px] font-bold text-[#090B12]">
                                  {orderNum}
                                </span>
                              )}
                              <span>{muscle}</span>
                            </button>
                          );
                        })}
                      </div>

                      {dayCfg.muscles.length > 1 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[11px] text-[#94A3B8]">
                            Training Sequence:
                          </span>
                          {dayCfg.muscles.map((muscle, idx) => (
                            <div
                              key={muscle}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#252A38] bg-[#141824] px-2.5 py-1 text-xs text-[#F1F5F9]"
                            >
                              <span className="text-[#818CF8] font-mono font-semibold">
                                #{idx + 1}
                              </span>
                              <span>{muscle}</span>
                              <button
                                type="button"
                                onClick={() => moveMuscleOrder(day, idx, -1)}
                                disabled={idx === 0}
                                aria-label={`Move ${muscle} earlier`}
                                className="rounded p-0.5 text-[#94A3B8] hover:text-[#F1F5F9] disabled:opacity-25"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveMuscleOrder(day, idx, 1)}
                                disabled={idx === dayCfg.muscles.length - 1}
                                aria-label={`Move ${muscle} later`}
                                className="rounded p-0.5 text-[#94A3B8] hover:text-[#F1F5F9] disabled:opacity-25"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* Existing Plans Grid */}
      <div className="grid gap-5 lg:grid-cols-2">
        {plans.map((plan) => {
          const isActive = activePlan?.id === plan.id;
          return (
            <div
              key={plan.id}
              className={`rounded-2xl border p-5 sm:p-6 transition ${
                isActive
                  ? "border-[#818CF8]/50 bg-[#141824] shadow-glass"
                  : "border-[#252A38] bg-[#141824]/80"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-[#F1F5F9]">{plan.name}</h2>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#34D399]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#34D399]">
                        <Check className="h-3 w-3" />
                        Active
                      </span>
                    )}
                  </div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A78BFA]">
                    <Layers className="h-3.5 w-3.5" />
                    {plan.splitType}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditor(plan)}
                    aria-label={`Edit ${plan.name}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#252A38] bg-[#090B12] text-[#94A3B8] transition hover:border-[#3B4258] hover:text-[#F1F5F9]"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  {plans.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPlanToDelete(plan)}
                      aria-label={`Delete ${plan.name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#252A38] bg-[#090B12] text-[#94A3B8] transition hover:border-red-500/40 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 divide-y divide-[#252A38]/70 rounded-xl border border-[#252A38] bg-[#090B12]/70">
                {DAYS_OF_WEEK.map((day) => {
                  const cfg = plan.days[day];
                  return (
                    <div
                      key={day}
                      className="flex items-center justify-between px-3.5 py-2 text-xs"
                    >
                      <span className="font-medium text-[#94A3B8] w-24">{day}</span>
                      {cfg.isRestDay ? (
                        <span className="text-[#64748B] italic">Rest Day</span>
                      ) : (
                        <span className="text-right font-medium text-[#F1F5F9]">
                          {cfg.muscles.length > 0 ? cfg.muscles.join(" → ") : "Unassigned"}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {!isActive && (
                <button
                  type="button"
                  onClick={() => activatePlan(plan.id)}
                  className="mt-4 min-h-[44px] w-full rounded-xl border border-[#818CF8]/45 bg-[#818CF8]/15 text-sm font-semibold text-[#F1F5F9] transition hover:bg-[#818CF8]/25"
                >
                  Activate Plan
                </button>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmModal
        isOpen={Boolean(planToDelete)}
        title="Delete Workout Plan?"
        description={`Are you sure you want to delete "${planToDelete?.name}"? Your historical workout records remain completely preserved.`}
        confirmLabel="Delete Plan"
        onCancel={() => setPlanToDelete(null)}
        onConfirm={async () => {
          if (planToDelete) {
            await deletePlan(planToDelete.id);
          }
          setPlanToDelete(null);
        }}
      />
    </div>
  );
};
