import React, { useState } from "react";
import { useApp } from "@/context/AppContext";
import { DailyExerciseSelector } from "./DailyExerciseSelector";
import {
  LiveWorkoutTracker,
  WorkoutCompletionCelebration,
} from "./LiveWorkoutTracker";
import { WorkoutSession } from "@/types/domain";

export const WorkoutPage: React.FC = () => {
  const { activeSession, setActiveTab } = useApp();
  const [justCompletedSession, setJustCompletedSession] =
    useState<WorkoutSession | null>(null);

  if (justCompletedSession && !activeSession) {
    return (
      <WorkoutCompletionCelebration
        session={justCompletedSession}
        onViewOverview={() => {
          setJustCompletedSession(null);
          setActiveTab("overview");
        }}
        onViewHistory={() => {
          setJustCompletedSession(null);
          setActiveTab("history");
        }}
      />
    );
  }

  if (activeSession) {
    return (
      <LiveWorkoutTracker
        onWorkoutCompleted={(sess) => setJustCompletedSession(sess)}
      />
    );
  }

  return <DailyExerciseSelector />;
};
