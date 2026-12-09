import React, { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Dumbbell,
  Flag,
  Plus,
  RefreshCw,
  Search,
  SkipForward,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  computePersonalWeightRecords,
  getPreviousPerformanceForExercise,
} from "@/services/analyticsService";
import { formatShortDate } from "@/lib/dateUtils";
import {
  areAllExercisesResolved,
  countUnfinishedWorkoutProgress,
  findFirstUnresolvedExerciseIndex,
  isExerciseCompleted,
  normalizeDecimalWeightDraft,
  parseSetWeightInput,
  resolveEnterProgressionTarget,
} from "@/lib/workoutHelpers";
import { ExerciseRecord, SetCountOption, WorkoutSession } from "@/types/domain";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import { SyncBadge } from "@/components/common/SyncBadge";

interface LiveWorkoutTrackerProps {
  onWorkoutCompleted: (session: WorkoutSession) => void;
}

export const LiveWorkoutTracker: React.FC<LiveWorkoutTrackerProps> = ({
  onWorkoutCompleted,
}) => {
  const {
    activeSession,
    sessions,
    allExercises,
    updateSetWeight,
    toggleSetCompleted,
    completeSetWithWeight,
    changeExerciseSetCount,
    setSessionExerciseStatus,
    addExerciseToActiveSession,
    replaceActiveSessionExercise,
    completeActiveWorkout,
    discardActiveWorkout,
  } = useApp();

  const [currentIndex, setCurrentIndex] = useState<number>(() =>
    findFirstUnresolvedExerciseIndex(activeSession?.exercises ?? [])
  );
  const [weightDrafts, setWeightDrafts] = useState<Record<string, string>>({});
  const [validationError, setValidationError] = useState<string | null>(null);

  // Refs for sequential keyboard navigation and preventing duplicate Enter/Submit triggers
  const weightInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const focusNonceCounterRef = useRef(0);
  const executedFocusNonceRef = useRef(0);
  const enterHandlingRef = useRef(false);
  const lastEnterSubmitAtRef = useRef(0);
  const initializedSessionIdRef = useRef<string | null>(activeSession?.id ?? null);
  const [focusTarget, setFocusTarget] = useState<{
    exerciseId: string;
    setNumber: number;
    nonce: number;
  } | null>(null);

  // Modals & Confirmations
  const [pendingReduceSetsExId, setPendingReduceSetsExId] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const [confirmEarlyFinishOpen, setConfirmEarlyFinishOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<
    null | { type: "add" } | { type: "replace"; targetExId: string; hasDoneSets: boolean }
  >(null);
  const [confirmReplaceTarget, setConfirmReplaceTarget] = useState<{
    targetExId: string;
    replacement: ExerciseRecord;
  } | null>(null);
  const [pickerSearch, setPickerSearch] = useState("");
  const [showExerciseList, setShowExerciseList] = useState(false);

  const exercises = useMemo(
    () => activeSession?.exercises ?? [],
    [activeSession?.exercises]
  );
  const safeIndex = Math.min(currentIndex, Math.max(0, exercises.length - 1));
  const currentEx = exercises[safeIndex];

  // Re-initialize index only when switching to a brand-new workout session
  useEffect(() => {
    if (!activeSession) return;
    if (initializedSessionIdRef.current !== activeSession.id) {
      initializedSessionIdRef.current = activeSession.id;
      setCurrentIndex(findFirstUnresolvedExerciseIndex(activeSession.exercises));
      setWeightDrafts({});
      setValidationError(null);
    }
  }, [activeSession]);

  // Clear validation message on exercise change
  useEffect(() => {
    setValidationError(null);
  }, [currentEx?.id]);

  const scrollInputSafely = (el: HTMLElement) => {
    if (typeof el.scrollIntoView === "function") {
      try {
        el.scrollIntoView({
          block: "center",
          inline: "nearest",
          behavior: "smooth",
        });
      } catch {
        el.scrollIntoView();
      }
    }
  };

  const focusAndSelectWeightInput = (exId: string, setNum: number): boolean => {
    const key = `${exId}:${setNum}`;
    const el = weightInputRefs.current.get(key);
    if (!el) return false;
    el.focus({ preventScroll: true });
    try {
      el.select();
      el.setSelectionRange(0, el.value.length);
    } catch {
      // Ignore if selection range unsupported by browser
    }
    scrollInputSafely(el);
    return true;
  };

  // Programmatic focus + selection fallback & keep focused weight row visible when soft keyboard resizes viewport
  useEffect(() => {
    const handleViewportResize = () => {
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && active.inputMode === "decimal") {
        scrollInputSafely(active);
      }
    };
    window.visualViewport?.addEventListener("resize", handleViewportResize);
    return () => {
      window.visualViewport?.removeEventListener("resize", handleViewportResize);
    };
  }, []);

  useEffect(() => {
    if (!focusTarget || focusTarget.nonce <= executedFocusNonceRef.current) {
      return;
    }
    if (!currentEx || focusTarget.exerciseId !== currentEx.id) {
      return;
    }

    const key = `${focusTarget.exerciseId}:${focusTarget.setNumber}`;
    const inputEl = weightInputRefs.current.get(key);
    if (!inputEl) return;

    executedFocusNonceRef.current = focusTarget.nonce;
    if (document.activeElement !== inputEl) {
      inputEl.focus({ preventScroll: true });
    }
    try {
      inputEl.select();
      inputEl.setSelectionRange(0, inputEl.value.length);
    } catch {
      // Ignore selection edge case
    }
    scrollInputSafely(inputEl);
    const rafId = window.requestAnimationFrame(() => {
      const liveEl = weightInputRefs.current.get(key);
      if (liveEl && document.activeElement === liveEl) {
        try {
          liveEl.select();
          liveEl.setSelectionRange(0, liveEl.value.length);
        } catch {
          // Ignore selection edge case
        }
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [focusTarget, currentEx]);

  // Previous workout weights strictly for this exact exercise variation
  const prevPerf = useMemo(() => {
    if (!currentEx || !activeSession) return null;
    return getPreviousPerformanceForExercise(
      sessions,
      currentEx.exerciseId,
      currentEx.exerciseNameSnapshot,
      activeSession.id
    );
  }, [sessions, currentEx, activeSession]);

  // All-time prior PR for live subtle PR badge detection
  const priorAllTimeMaxKg = useMemo(() => {
    if (!currentEx || !activeSession) return null;
    const priorSessions = sessions.filter((s) => s.id !== activeSession.id);
    const recs = computePersonalWeightRecords(priorSessions, allExercises);
    const match = recs.find((r) =>
      currentEx.exerciseId
        ? r.exerciseId === currentEx.exerciseId
        : r.exerciseName.toLowerCase() === currentEx.exerciseNameSnapshot.toLowerCase()
    );
    return match && match.hasNumericWeight ? match.bestWeightKg : null;
  }, [sessions, activeSession, currentEx, allExercises]);

  const currentMuscleName = currentEx?.muscleNameSnapshot;
  const filteredPickerExercises = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return allExercises
      .filter((ex) => {
        if (q && !ex.name.toLowerCase().includes(q) && !ex.categoryName.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aSame = a.muscleGroupName === currentMuscleName ? 0 : 1;
        const bSame = b.muscleGroupName === currentMuscleName ? 0 : 1;
        if (aSame !== bSame) return aSame - bSame;
        return a.name.localeCompare(b.name);
      });
  }, [allExercises, pickerSearch, currentMuscleName]);

  // Overall progress metrics (count sets & exercises without displaying reps)
  const totalExercises = exercises.length;
  const progressSummary = useMemo(
    () => countUnfinishedWorkoutProgress(exercises),
    [exercises]
  );
  const allExercisesResolved = useMemo(
    () => areAllExercisesResolved(exercises),
    [exercises]
  );
  const hasNextExercise = safeIndex < exercises.length - 1;
  const totalSetsPlanned = progressSummary.totalSetsPlanned;
  const totalSetsCompleted = progressSummary.completedSetsCount;
  const completedExercisesCount = progressSummary.completedExercisesCount;
  const progressPct =
    totalSetsPlanned > 0 ? Math.round((totalSetsCompleted / totalSetsPlanned) * 100) : 0;

  if (!activeSession || !currentEx) return null;

  const isBodyweight = Boolean(
    currentEx.isBodyweight ??
      allExercises.find((e) => e.id === currentEx.exerciseId)?.isBodyweight
  );

  const handleWeightInputChange = (
    setId: string,
    setNumber: number,
    rawValue: string
  ) => {
    const sanitized = normalizeDecimalWeightDraft(rawValue);

    setWeightDrafts((prev) => ({ ...prev, [setId]: sanitized }));
    setValidationError(null);

    if (sanitized === "") {
      updateSetWeight(currentEx.id, setNumber, null);
      return;
    }

    const numeric = Number(sanitized);
    if (!Number.isNaN(numeric) && numeric >= 0) {
      updateSetWeight(currentEx.id, setNumber, numeric);
    }
  };

  const handleWeightInputBlur = (setId: string) => {
    setWeightDrafts((prev) => {
      if (prev[setId] === undefined) return prev;
      const next = { ...prev };
      delete next[setId];
      return next;
    });
  };

  const handleSetCountSelect = async (newCount: SetCountOption) => {
    if (currentEx.plannedSetCount === newCount) return;
    if (newCount === 3) {
      const set4 = currentEx.sets.find((s) => s.setNumber === 4);
      if (set4 && (set4.isCompleted || set4.weightKg !== null)) {
        setPendingReduceSetsExId(currentEx.id);
        return;
      }
    }
    await changeExerciseSetCount(currentEx.id, newCount);
  };

  const handleToggleComplete = async (
    setId: string,
    setNumber: number,
    rawValue: string,
    currentlyDone: boolean
  ) => {
    if (currentlyDone) {
      setValidationError(null);
      await toggleSetCompleted(currentEx.id, setNumber);
      return;
    }

    const parsed = parseSetWeightInput(rawValue, setNumber, isBodyweight);
    if (!parsed.ok) {
      setValidationError(parsed.error);
      return;
    }

    setValidationError(null);
    setWeightDrafts((prev) => {
      if (prev[setId] === undefined) return prev;
      const next = { ...prev };
      delete next[setId];
      return next;
    });
    await completeSetWithWeight(currentEx.id, setNumber, parsed.weightKg);
  };

  const commitSetViaKeyboardAction = (
    setId: string,
    setNumber: number,
    rawValue: string,
    wasAlreadyCompleted: boolean
  ) => {
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (enterHandlingRef.current || nowMs - lastEnterSubmitAtRef.current < 120) {
      return;
    }
    lastEnterSubmitAtRef.current = nowMs;
    enterHandlingRef.current = true;

    try {
      const parsed = parseSetWeightInput(rawValue, setNumber, isBodyweight);
      if (!parsed.ok) {
        setValidationError(parsed.error);
        focusAndSelectWeightInput(currentEx.id, setNumber);
        return;
      }

      setValidationError(null);
      setWeightDrafts((prev) => {
        if (prev[setId] === undefined) return prev;
        const next = { ...prev };
        delete next[setId];
        return next;
      });

      const target = resolveEnterProgressionTarget(
        exercises,
        safeIndex,
        setNumber,
        wasAlreadyCompleted
      );

      // Persist asynchronously (snapshotRef updates synchronously inside AppContext)
      void completeSetWithWeight(currentEx.id, setNumber, parsed.weightKg);

      if (target) {
        const targetEx = exercises[target.exerciseIndex];
        if (targetEx) {
          focusNonceCounterRef.current += 1;
          const nonce = focusNonceCounterRef.current;

          if (target.exerciseIndex !== safeIndex) {
            // Flush DOM switch synchronously inside user gesture so mobile keyboards remain open
            flushSync(() => {
              setCurrentIndex(target.exerciseIndex);
              setFocusTarget({
                exerciseId: targetEx.id,
                setNumber: target.setNumber,
                nonce,
              });
            });
          } else {
            setFocusTarget({
              exerciseId: targetEx.id,
              setNumber: target.setNumber,
              nonce,
            });
          }

          if (focusAndSelectWeightInput(targetEx.id, target.setNumber)) {
            executedFocusNonceRef.current = nonce;
          }
        }
      } else {
        // Final set of final exercise completed: dismiss keyboard cleanly without finishing workout
        weightInputRefs.current.get(`${currentEx.id}:${setNumber}`)?.blur();
      }
    } finally {
      enterHandlingRef.current = false;
    }
  };

  const handleWeightKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    setId: string,
    setNumber: number,
    rawValue: string,
    wasAlreadyCompleted: boolean
  ) => {
    const isEnterKey =
      e.key === "Enter" || e.key === "NumpadEnter" || e.keyCode === 13;
    if (!isEnterKey) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.repeat || e.nativeEvent.isComposing) {
      return;
    }

    commitSetViaKeyboardAction(
      setId,
      setNumber,
      rawValue,
      wasAlreadyCompleted
    );
  };

  const handleSkipExercise = async () => {
    await setSessionExerciseStatus(currentEx.id, "skipped");
    if (safeIndex < exercises.length - 1) {
      setCurrentIndex(safeIndex + 1);
    }
  };

  const handleAttemptFinish = () => {
    if (totalSetsCompleted === 0) {
      setValidationError(
        "Complete at least one set before finishing the workout, or discard this session."
      );
      return;
    }
    setConfirmFinishOpen(true);
  };

  const handleAttemptEarlyFinish = () => {
    if (totalSetsCompleted === 0) {
      setValidationError(
        "Complete at least one set before ending early and saving, or discard this session."
      );
      return;
    }
    setConfirmEarlyFinishOpen(true);
  };

  const handleConfirmFinish = async () => {
    setConfirmFinishOpen(false);
    setConfirmEarlyFinishOpen(false);
    const finished = await completeActiveWorkout();
    if (finished) {
      try {
        confetti({
          particleCount: 75,
          spread: 70,
          origin: { y: 0.65 },
          colors: ["#818CF8", "#A78BFA", "#34D399", "#F1F5F9"],
        });
      } catch {
        // Confetti optional if reduced motion / headless
      }
      onWorkoutCompleted(finished);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-10">
      {/* Top Progress Bar & Session Status */}
      <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A78BFA]">
              {activeSession.workoutDate} • Active Session
            </p>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-[#94A3B8]">
              <span>
                Exercise{" "}
                <strong className="text-[#F1F5F9]">
                  {safeIndex + 1} of {totalExercises}
                </strong>
              </span>
              <span>•</span>
              <span>
                <strong className="text-[#34D399]">{totalSetsCompleted}</strong> /{" "}
                {totalSetsPlanned} sets done
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <SyncBadge compact />
            <button
              type="button"
              onClick={() => setShowExerciseList((v) => !v)}
              className="rounded-xl border border-[#252A38] bg-[#090B12] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#3B4258]"
            >
              Queue ({totalExercises})
            </button>
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-[#090B12]">
          <motion.div
            className="h-full rounded-full bg-brand-gradient"
            initial={false}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.25 }}
          />
        </div>

        {/* Collapsible Exercise Switcher Drawer */}
        <AnimatePresence>
          {showExerciseList && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden pt-2 border-t border-[#252A38] space-y-1.5"
            >
              {exercises.map((ex, idx) => {
                const doneCount = ex.sets.filter((s) => s.isCompleted).length;
                const isCurrent = idx === safeIndex;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setShowExerciseList(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                      isCurrent
                        ? "border border-[#818CF8]/45 bg-brand-gradient-soft text-[#F1F5F9]"
                        : "bg-[#090B12]/70 text-[#94A3B8] hover:text-[#F1F5F9]"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <span className="font-semibold text-[#F1F5F9]">
                        {idx + 1}. {ex.exerciseNameSnapshot}
                      </span>
                      <span className="ml-2 text-[11px] text-[#A78BFA]">
                        {ex.muscleNameSnapshot}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px]">
                      {ex.status === "skipped" ? (
                        <span className="text-amber-300">Skipped</span>
                      ) : isExerciseCompleted(ex) ? (
                        <span className="text-[#34D399]">
                          Done ({doneCount}/{ex.plannedSetCount})
                        </span>
                      ) : (
                        `${doneCount}/${ex.plannedSetCount}`
                      )}
                    </span>
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Active Single-Exercise Card */}
      <motion.div
        key={currentEx.id}
        initial={{ opacity: 0.85, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.14 }}
        className="glass-card rounded-2xl p-3.5 sm:p-6 space-y-4 sm:space-y-5 shadow-glass"
      >
          {/* Exercise Metadata */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-[#818CF8]/35 bg-[#818CF8]/15 px-2.5 py-0.5 text-xs font-semibold text-[#818CF8]">
                  {currentEx.muscleNameSnapshot}
                </span>
                <span className="rounded-lg border border-[#252A38] bg-[#090B12] px-2.5 py-0.5 text-xs font-medium text-[#94A3B8]">
                  {currentEx.categoryNameSnapshot}
                </span>
                {isBodyweight && (
                  <span className="rounded-lg border border-[#A78BFA]/35 bg-[#A78BFA]/15 px-2.5 py-0.5 text-xs font-medium text-[#A78BFA]">
                    Bodyweight
                  </span>
                )}
                {currentEx.status === "skipped" && (
                  <span className="rounded-lg bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                    Skipped
                  </span>
                )}
              </div>

              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F1F5F9]">
                {currentEx.exerciseNameSnapshot}
              </h2>

              <p className="text-xs text-[#94A3B8]">
                {prevPerf ? (
                  <>
                    Previous workout:{" "}
                    <span className="font-medium text-[#F1F5F9]">
                      {formatShortDate(prevPerf.workoutDate)}
                    </span>
                  </>
                ) : (
                  "First recorded session for this variation"
                )}
              </p>
            </div>

            {/* 3 Sets / 4 Sets Selector */}
            <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
                Sets
              </span>
              <div className="inline-flex rounded-xl border border-[#252A38] bg-[#090B12] p-1">
                {([3, 4] as SetCountOption[]).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => handleSetCountSelect(cnt)}
                    className={`min-h-[36px] min-w-[66px] rounded-lg px-3 text-xs font-semibold transition ${
                      currentEx.plannedSetCount === cnt
                        ? "bg-brand-gradient text-[#090B12]"
                        : "text-[#94A3B8] hover:text-[#F1F5F9]"
                    }`}
                  >
                    {cnt} Sets
                  </button>
                ))}
              </div>
            </div>
          </div>

          {validationError && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              {validationError}
            </div>
          )}

          {/* Weight Logging Table (NO repetition counts displayed!) */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-[38px_minmax(0,1fr)_96px_48px] sm:grid-cols-12 items-center gap-2 px-2.5 sm:px-3 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              <div className="sm:col-span-2">Set</div>
              <div className="sm:col-span-4">Previous</div>
              <div className="sm:col-span-4">Weight (kg)</div>
              <div className="sm:col-span-2 text-right">Done</div>
            </div>

            {currentEx.sets.map((setItem, setIdx) => {
              const prevSet = prevPerf?.setWeights.find(
                (p) => p.setNumber === setItem.setNumber
              );
              const prevLabel =
                prevSet === undefined
                  ? "—"
                  : prevSet.weightKg === null
                    ? isBodyweight
                      ? "BW"
                      : "—"
                    : `${prevSet.weightKg} kg`;

              const draftValue =
                weightDrafts[setItem.id] !== undefined
                  ? weightDrafts[setItem.id]
                  : setItem.weightKg !== null
                    ? String(setItem.weightKg)
                    : "";

              const hasNextActionAfterSet =
                setIdx < currentEx.sets.length - 1 || hasNextExercise;

              return (
                <div
                  key={setItem.id}
                  className={`grid grid-cols-[38px_minmax(0,1fr)_96px_48px] sm:grid-cols-12 items-center gap-2 rounded-xl border px-2.5 sm:px-3 py-2 sm:py-2.5 transition ${
                    setItem.isCompleted
                      ? "border-[#34D399]/40 bg-[#34D399]/10"
                      : "border-[#252A38] bg-[#090B12]/80"
                  }`}
                >
                  <div className="sm:col-span-2 flex items-center justify-center sm:justify-start">
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold font-mono ${
                        setItem.isCompleted
                          ? "bg-[#34D399] text-[#090B12]"
                          : "bg-[#141824] text-[#F1F5F9]"
                      }`}
                    >
                      {setItem.setNumber}
                    </span>
                  </div>

                  <div className="sm:col-span-4 min-w-0 flex items-center gap-1.5 font-mono text-xs sm:text-sm text-[#94A3B8]">
                    <span className="truncate">{prevLabel}</span>
                    {setItem.isCompleted &&
                      setItem.weightKg !== null &&
                      priorAllTimeMaxKg !== null &&
                      setItem.weightKg > priorAllTimeMaxKg && (
                        <motion.span
                          initial={{ scale: 0.7, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          className="shrink-0 rounded-md bg-[#34D399]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#34D399]"
                        >
                          PR
                        </motion.span>
                      )}
                  </div>

                  <form
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      commitSetViaKeyboardAction(
                        setItem.id,
                        setItem.setNumber,
                        draftValue,
                        setItem.isCompleted
                      );
                    }}
                    className="sm:col-span-4 m-0"
                  >
                    <input
                      ref={(el) => {
                        const key = `${currentEx.id}:${setItem.setNumber}`;
                        if (el) {
                          weightInputRefs.current.set(key, el);
                        } else {
                          weightInputRefs.current.delete(key);
                        }
                      }}
                      type="text"
                      inputMode="decimal"
                      pattern="[0-9]*([.,][0-9]*)?"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint={hasNextActionAfterSet ? "go" : "done"}
                      aria-label={`Set ${setItem.setNumber} weight in kg`}
                      value={draftValue}
                      onFocus={(e) => scrollInputSafely(e.currentTarget)}
                      onChange={(e) =>
                        handleWeightInputChange(
                          setItem.id,
                          setItem.setNumber,
                          e.target.value
                        )
                      }
                      onKeyDown={(e) =>
                        handleWeightKeyDown(
                          e,
                          setItem.id,
                          setItem.setNumber,
                          draftValue,
                          setItem.isCompleted
                        )
                      }
                      onBlur={() => handleWeightInputBlur(setItem.id)}
                      placeholder={isBodyweight ? "BW/+kg" : "0.0"}
                      className="min-h-[48px] w-full rounded-xl border border-[#252A38] bg-[#141824] px-2.5 sm:px-3 text-base sm:text-sm font-mono font-semibold text-[#F1F5F9] placeholder-[#64748B] focus:border-[#818CF8] focus:outline-none"
                    />
                    <button
                      type="submit"
                      tabIndex={-1}
                      aria-hidden="true"
                      className="sr-only"
                    >
                      Complete Set
                    </button>
                  </form>

                  <div className="sm:col-span-2 flex justify-end">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={() =>
                        void handleToggleComplete(
                          setItem.id,
                          setItem.setNumber,
                          draftValue,
                          setItem.isCompleted
                        )
                      }
                      aria-label={`Mark set ${setItem.setNumber} completed`}
                      className={`flex h-12 w-12 items-center justify-center rounded-xl border transition ${
                        setItem.isCompleted
                          ? "border-[#34D399] bg-[#34D399] text-[#090B12] shadow-emerald-glow"
                          : "border-[#3B4258] bg-[#141824] text-[#94A3B8] hover:border-[#818CF8]"
                      }`}
                    >
                      <Check className="h-5 w-5 stroke-[2.75]" />
                    </motion.button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Exercise-level Controls */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={handleSkipExercise}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#252A38] bg-[#090B12] px-2 text-xs font-medium text-[#94A3B8] transition hover:border-[#3B4258] hover:text-[#F1F5F9]"
            >
              <SkipForward className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Skip</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPickerSearch("");
                setPickerMode({
                  type: "replace",
                  targetExId: currentEx.id,
                  hasDoneSets: currentEx.sets.some((s) => s.isCompleted),
                });
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#252A38] bg-[#090B12] px-2 text-xs font-medium text-[#94A3B8] transition hover:border-[#818CF8]/45 hover:text-[#F1F5F9]"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Replace</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPickerSearch("");
                setPickerMode({ type: "add" });
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#252A38] bg-[#090B12] px-2 text-xs font-medium text-[#818CF8] transition hover:border-[#818CF8]/45"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add Variation</span>
            </button>
          </div>
        </motion.div>

      {/* Unfinished Exercises / Ready-to-Finish Helper Banner */}
      {allExercisesResolved ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#34D399]/35 bg-[#34D399]/10 px-4 py-3 text-xs text-[#F1F5F9]">
          <span>
            All <strong>{totalExercises}</strong> exercises reviewed (
            <strong className="text-[#34D399]">{totalSetsCompleted}</strong> sets
            logged). Review your session and click{" "}
            <strong className="text-[#34D399]">Finish Workout</strong> to save.
          </span>
        </div>
      ) : (
        !hasNextExercise &&
        progressSummary.unfinishedExercisesCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#818CF8]/35 bg-[#818CF8]/10 px-4 py-3 text-xs text-[#F1F5F9]">
            <span>
              <strong>{progressSummary.unfinishedExercisesCount}</strong> exercise(s) and{" "}
              <strong>{progressSummary.unfinishedSetsCount}</strong> set(s) still
              unfinished in your queue.
            </span>
            <button
              type="button"
              onClick={() =>
                setCurrentIndex(findFirstUnresolvedExerciseIndex(exercises))
              }
              className="rounded-lg border border-[#818CF8]/45 bg-[#141824] px-3 py-1.5 font-semibold text-[#818CF8] hover:text-[#F1F5F9]"
            >
              Jump to Unfinished
            </button>
          </div>
        )
      )}

      {/* Previous / Next Navigation & Finish Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <button
            type="button"
            disabled={safeIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-[#252A38] bg-[#141824] px-3 sm:px-4 text-sm font-semibold text-[#F1F5F9] transition hover:border-[#3B4258] active:scale-[0.98] disabled:opacity-35"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Previous</span>
          </button>
          <button
            type="button"
            disabled={!hasNextExercise}
            onClick={() =>
              setCurrentIndex((i) => Math.min(exercises.length - 1, i + 1))
            }
            className={`flex min-h-[50px] items-center justify-center gap-2 rounded-xl px-3 sm:px-4 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-35 ${
              !allExercisesResolved && hasNextExercise
                ? "bg-brand-gradient font-bold text-[#090B12] shadow-accent-glow hover:opacity-95"
                : "border border-[#252A38] bg-[#141824] text-[#F1F5F9] hover:border-[#3B4258]"
            }`}
          >
            <span>Next Exercise</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setConfirmDiscardOpen(true)}
            aria-label="Discard active workout"
            className="flex min-h-[50px] min-w-[50px] items-center justify-center rounded-xl border border-[#252A38] bg-[#141824] text-[#94A3B8] transition hover:border-red-500/40 hover:text-red-400 active:scale-[0.98]"
          >
            <Trash2 className="h-4 w-4" />
          </button>

          {allExercisesResolved ? (
            <button
              type="button"
              onClick={handleAttemptFinish}
              className="flex min-h-[50px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-brand-gradient px-6 text-sm font-bold text-[#090B12] shadow-accent-glow transition hover:opacity-95 active:scale-[0.98]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Finish Workout</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAttemptEarlyFinish}
              className="flex min-h-[50px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl border border-[#252A38] bg-[#141824] px-5 text-sm font-semibold text-[#F1F5F9] transition hover:border-amber-500/45 hover:text-amber-200 active:scale-[0.98]"
            >
              <Flag className="h-4 w-4 shrink-0 text-amber-400" />
              <span>End Workout Early</span>
            </button>
          )}
        </div>
      </div>

      {/* Add / Replace Variation Modal */}
      <AnimatePresence>
        {pickerMode && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPickerMode(null)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="relative z-10 w-full max-w-lg rounded-2xl border border-[#252A38] bg-[#141824] p-5 shadow-glass space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#F1F5F9]">
                  {pickerMode.type === "add"
                    ? "Add Exercise Variation"
                    : `Replace "${currentEx.exerciseNameSnapshot}"`}
                </h3>
                <button
                  type="button"
                  onClick={() => setPickerMode(null)}
                  className="rounded-lg p-1.5 text-[#94A3B8] hover:text-[#F1F5F9]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search exercise name or category..."
                  className="min-h-[42px] w-full rounded-xl border border-[#252A38] bg-[#090B12] pl-9 pr-3 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:border-[#818CF8] focus:outline-none"
                />
              </div>

              <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                {filteredPickerExercises.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={async () => {
                      if (pickerMode.type === "add") {
                        await addExerciseToActiveSession(ex);
                        setPickerMode(null);
                      } else if (pickerMode.hasDoneSets) {
                        setConfirmReplaceTarget({
                          targetExId: pickerMode.targetExId,
                          replacement: ex,
                        });
                      } else {
                        await replaceActiveSessionExercise(pickerMode.targetExId, ex);
                        setPickerMode(null);
                      }
                    }}
                    className="flex w-full items-center justify-between rounded-xl border border-[#252A38] bg-[#090B12] px-3.5 py-2.5 text-left transition hover:border-[#818CF8]"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#F1F5F9]">{ex.name}</p>
                      <p className="text-[11px] text-[#94A3B8]">
                        {ex.muscleGroupName} • {ex.categoryName}
                      </p>
                    </div>
                    <Plus className="h-4 w-4 text-[#818CF8]" />
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Confirmation Dialogs */}
      <ConfirmModal
        isOpen={Boolean(pendingReduceSetsExId)}
        title="Remove Set 4?"
        description="Set 4 already contains logged weight or completion status. Switching back to 3 sets will discard Set 4."
        confirmLabel="Remove Set 4"
        onCancel={() => setPendingReduceSetsExId(null)}
        onConfirm={async () => {
          if (pendingReduceSetsExId) {
            await changeExerciseSetCount(pendingReduceSetsExId, 3);
          }
          setPendingReduceSetsExId(null);
        }}
      />

      <ConfirmModal
        isOpen={Boolean(confirmReplaceTarget)}
        title="Replace Exercise?"
        description="This exercise already has completed sets recorded. Replacing it resets this slot to 3 uncompleted sets."
        confirmLabel="Replace Exercise"
        onCancel={() => setConfirmReplaceTarget(null)}
        onConfirm={async () => {
          if (confirmReplaceTarget) {
            await replaceActiveSessionExercise(
              confirmReplaceTarget.targetExId,
              confirmReplaceTarget.replacement
            );
          }
          setConfirmReplaceTarget(null);
          setPickerMode(null);
        }}
      />

      <ConfirmModal
        isOpen={confirmFinishOpen}
        title="Finish & Save Workout?"
        description={`Save ${completedExercisesCount} completed exercise(s)${
          progressSummary.skippedExercisesCount > 0
            ? `, ${progressSummary.skippedExercisesCount} skipped,`
            : ""
        } and ${totalSetsCompleted} completed set(s) under one session to your workout history and mark today's attendance green.`}
        confirmLabel="Confirm & Save Workout"
        variant="primary"
        onCancel={() => setConfirmFinishOpen(false)}
        onConfirm={handleConfirmFinish}
      />

      <ConfirmModal
        isOpen={confirmEarlyFinishOpen}
        title="End Workout Early?"
        description={`${progressSummary.unfinishedExercisesCount} unfinished exercise(s) and ${progressSummary.unfinishedSetsCount} unfinished set(s) remain in this workout. Ending now will save your ${totalSetsCompleted} completed set(s) to history without discarding logged data, and exercises without completed sets will be marked skipped.`}
        confirmLabel="End Early & Save"
        variant="danger"
        onCancel={() => setConfirmEarlyFinishOpen(false)}
        onConfirm={handleConfirmFinish}
      />

      <ConfirmModal
        isOpen={confirmDiscardOpen}
        title="Discard Active Workout?"
        description="All unsaved sets from this active workout session will be permanently removed."
        confirmLabel="Discard Session"
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={async () => {
          setConfirmDiscardOpen(false);
          await discardActiveWorkout();
        }}
      />
    </div>
  );
};

export const WorkoutCompletionCelebration: React.FC<{
  session: WorkoutSession;
  onViewOverview: () => void;
  onViewHistory: () => void;
}> = ({ session, onViewOverview, onViewHistory }) => {
  const completedExercises = session.exercises.filter((e) =>
    e.sets.some((s) => s.isCompleted)
  );
  const completedSetsCount = session.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.isCompleted).length,
    0
  );
  const trainedMuscles = Array.from(
    new Set(completedExercises.map((e) => e.muscleNameSnapshot))
  );

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      className="mx-auto max-w-lg glass-card rounded-2xl p-6 sm:p-8 text-center space-y-6 shadow-glass"
    >
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#34D399]/15 text-[#34D399] shadow-emerald-glow">
        <Sparkles className="h-8 w-8" />
      </div>

      <div className="space-y-2">
        <h2 className="text-2xl font-bold text-[#F1F5F9]">Workout Completed!</h2>
        <p className="text-sm text-[#94A3B8]">
          Attendance recorded automatically for{" "}
          <span className="font-semibold text-[#34D399]">{session.workoutDate}</span>.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#252A38] bg-[#090B12]/70 p-4 text-left">
        <div>
          <p className="text-xs text-[#94A3B8]">Exercises Completed</p>
          <p className="mt-0.5 text-xl font-bold text-[#F1F5F9]">
            {completedExercises.length}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#94A3B8]">Sets Completed</p>
          <p className="mt-0.5 text-xl font-bold text-[#34D399]">
            {completedSetsCount}
          </p>
        </div>
        <div className="col-span-2 pt-1 border-t border-[#252A38]">
          <p className="text-xs text-[#94A3B8]">Muscle Groups Trained</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {trainedMuscles.map((m) => (
              <span
                key={m}
                className="inline-flex items-center gap-1 rounded-lg bg-[#818CF8]/15 px-2.5 py-0.5 text-xs font-semibold text-[#818CF8]"
              >
                <Dumbbell className="h-3 w-3" />
                {m}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onViewHistory}
          className="min-h-[46px] rounded-xl border border-[#252A38] bg-[#090B12] px-4 text-sm font-semibold text-[#F1F5F9] hover:border-[#3B4258]"
        >
          View History
        </button>
        <button
          type="button"
          onClick={onViewOverview}
          className="min-h-[46px] rounded-xl bg-brand-gradient px-4 text-sm font-semibold text-[#090B12] hover:opacity-95"
        >
          Back to Overview
        </button>
      </div>
    </motion.div>
  );
};
