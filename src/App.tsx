import React from "react";
import { MotionConfig, motion } from "framer-motion";
import { Dumbbell } from "lucide-react";
import { AppProvider, useApp } from "@/context/AppContext";
import { useMobileKeyboardOpen } from "@/lib/useMobileKeyboardOpen";
import { AuthView } from "@/components/auth/AuthView";
import { Sidebar } from "@/components/common/Sidebar";
import { MobileNav } from "@/components/common/MobileNav";
import { SyncBadge } from "@/components/common/SyncBadge";
import { ConflictBanner } from "@/components/common/ConflictBanner";
import { PwaUpdateToast } from "@/components/common/PwaUpdateToast";
import { DashboardSkeleton } from "@/components/common/Skeletons";
import { OverviewPage } from "@/components/dashboard/OverviewPage";
import { WorkoutPage } from "@/components/workout/WorkoutPage";
import { MyPlanPage } from "@/components/plans/MyPlanPage";
import { HistoryPage } from "@/components/history/HistoryPage";
import { ProgressPage } from "@/components/progress/ProgressPage";
import { SettingsPage } from "@/components/settings/SettingsPage";

const AppShell: React.FC = () => {
  const { isBooting, authInfo, activeTab } = useApp();
  const isKeyboardOpen = useMobileKeyboardOpen();

  if (isBooting) {
    return (
      <div className="min-h-screen bg-[#090B12] p-6 sm:p-10">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-gradient text-[#090B12]">
              <Dumbbell className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold text-[#F1F5F9]">IronTrack</span>
          </div>
          <DashboardSkeleton />
        </div>
      </div>
    );
  }

  if (!authInfo) {
    return <AuthView />;
  }

  const renderActivePage = () => {
    switch (activeTab) {
      case "overview":
        return <OverviewPage />;
      case "workout":
        return <WorkoutPage />;
      case "plan":
        return <MyPlanPage />;
      case "history":
        return <HistoryPage />;
      case "progress":
        return <ProgressPage />;
      case "settings":
        return <SettingsPage />;
      default:
        return <OverviewPage />;
    }
  };

  return (
    <div className="relative min-h-screen bg-[#090B12] text-[#F1F5F9]">
      {/* Subtle Ambient Background Gradients */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="ambient-orb absolute -left-32 top-0 h-96 w-96 rounded-full bg-[#818CF8]/10 blur-3xl" />
        <div className="ambient-orb absolute bottom-0 right-0 h-96 w-96 rounded-full bg-[#A78BFA]/10 blur-3xl" />
      </div>

      <Sidebar />

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#252A38] bg-[#090B12]/90 px-4 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-gradient text-[#090B12]">
            <Dumbbell className="h-4 w-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-[#F1F5F9]">
            IronTrack
          </span>
        </div>
        <SyncBadge compact />
      </header>

      {/* Main Content Container */}
      <main
        className={`relative z-10 lg:pl-64 ${
          isKeyboardOpen ? "pb-6" : "pb-24"
        } lg:pb-10`}
      >
        <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
          <ConflictBanner />

          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
          >
            {renderActivePage()}
          </motion.div>
        </div>
      </main>

      <MobileNav />
    </div>
  );
};

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <AppShell />
        <PwaUpdateToast />
      </AppProvider>
    </MotionConfig>
  );
}

export default App;
